const { lstatSync, readdirSync, rmSync, unlinkSync } = require('node:fs')
const { basename, join, resolve, sep } = require('node:path')

const REQUIRED_LOCALES = ['zh-CN.pak', 'en-US.pak']
const DARWIN_REQUIRED_LPROJ = {
  english: ['en.lproj', 'en_US.lproj'],
  simplifiedChinese: ['zh_CN.lproj', 'zh-Hans.lproj']
}
const DARWIN_KEEP_LPROJ = [
  ...DARWIN_REQUIRED_LPROJ.english,
  ...DARWIN_REQUIRED_LPROJ.simplifiedChinese,
  'Base.lproj'
]

function listPakFiles(localesDir) {
  return readdirSync(localesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.pak'))
    .map((entry) => entry.name)
    .sort()
}

function pruneLocalesDir(localesDir, keep = REQUIRED_LOCALES) {
  const emptyResult = { kept: [], removed: [] }
  const resolvedDir = resolve(localesDir)

  let dirStat
  try {
    dirStat = lstatSync(resolvedDir)
  } catch (error) {
    if (error.code === 'ENOENT') return emptyResult
    throw error
  }
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) return emptyResult

  const pakFiles = listPakFiles(resolvedDir)
  if (pakFiles.length === 0) return emptyResult

  const keepSet = new Set(keep.map((name) => name.toLowerCase()))
  const presentLower = new Set(pakFiles.map((name) => name.toLowerCase()))
  const missingRequired = REQUIRED_LOCALES.filter(
    (name) => !presentLower.has(name.toLowerCase()) || !keepSet.has(name.toLowerCase())
  )
  if (missingRequired.length > 0) {
    throw new Error(
      `Refusing to prune locales: missing required locale pack(s) ${missingRequired.join(', ')} in ${resolvedDir}`
    )
  }

  const kept = []
  const removed = []
  for (const name of pakFiles) {
    const fullPath = join(resolvedDir, name)
    if (basename(name) !== name || !fullPath.startsWith(resolvedDir + sep)) continue
    if (keepSet.has(name.toLowerCase())) {
      kept.push(name)
      continue
    }
    const fileStat = lstatSync(fullPath)
    if (fileStat.isSymbolicLink() || !fileStat.isFile()) continue
    unlinkSync(fullPath)
    removed.push(name)
  }

  const remainingLower = new Set(listPakFiles(resolvedDir).map((name) => name.toLowerCase()))
  const missingAfter = REQUIRED_LOCALES.filter((name) => !remainingLower.has(name.toLowerCase()))
  if (missingAfter.length > 0) {
    throw new Error(
      `Locale pruning left required locale pack(s) missing: ${missingAfter.join(', ')} in ${resolvedDir}`
    )
  }

  return { kept, removed }
}

function getRealDirectoryStat(dir) {
  let dirStat
  try {
    dirStat = lstatSync(dir)
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null
    throw error
  }
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) return null
  return dirStat
}

function listLprojDirs(resourcesDir) {
  return readdirSync(resourcesDir, { withFileTypes: true })
    .filter(
      (entry) =>
        !entry.isSymbolicLink() &&
        entry.isDirectory() &&
        entry.name.toLowerCase().endsWith('.lproj')
    )
    .map((entry) => entry.name)
    .sort()
}

function hasLocaleVariant(presentLower, variants) {
  return variants.some((name) => presentLower.has(name.toLowerCase()))
}

function missingDarwinLocales(presentLower) {
  const missing = []
  if (!hasLocaleVariant(presentLower, DARWIN_REQUIRED_LPROJ.english)) {
    missing.push(DARWIN_REQUIRED_LPROJ.english.join('/'))
  }
  if (!hasLocaleVariant(presentLower, DARWIN_REQUIRED_LPROJ.simplifiedChinese)) {
    missing.push(DARWIN_REQUIRED_LPROJ.simplifiedChinese.join('/'))
  }
  return missing
}

function pruneDarwinLprojDirs(appBundlePath) {
  const resolvedBundle = resolve(appBundlePath)
  const targetDirs = [
    {
      dir: join(
        resolvedBundle,
        'Contents',
        'Frameworks',
        'Electron Framework.framework',
        'Versions',
        'A',
        'Resources'
      ),
      requireLocales: true
    },
    {
      dir: join(resolvedBundle, 'Contents', 'Resources'),
      requireLocales: false
    }
  ]

  const plans = []
  for (const target of targetDirs) {
    if (!getRealDirectoryStat(target.dir)) continue
    const lprojDirs = listLprojDirs(target.dir)
    if (lprojDirs.length === 0) continue

    const presentLower = new Set(lprojDirs.map((name) => name.toLowerCase()))
    const originallyHasEnOrZh =
      hasLocaleVariant(presentLower, DARWIN_REQUIRED_LPROJ.english) ||
      hasLocaleVariant(presentLower, DARWIN_REQUIRED_LPROJ.simplifiedChinese)
    const requireLocales = target.requireLocales || originallyHasEnOrZh
    if (requireLocales) {
      const missing = missingDarwinLocales(presentLower)
      if (missing.length > 0) {
        throw new Error(
          `Refusing to prune macOS localizations: missing required locale(s) ${missing.join(', ')} in ${target.dir}`
        )
      }
    }
    plans.push({ dir: target.dir, lprojDirs, requireLocales })
  }

  const keepSet = new Set(DARWIN_KEEP_LPROJ.map((name) => name.toLowerCase()))
  const kept = []
  const removed = []

  for (const plan of plans) {
    for (const name of plan.lprojDirs) {
      const fullPath = join(plan.dir, name)
      if (basename(name) !== name || !fullPath.startsWith(plan.dir + sep)) continue
      const entryStat = lstatSync(fullPath)
      if (entryStat.isSymbolicLink() || !entryStat.isDirectory()) continue
      if (keepSet.has(name.toLowerCase())) {
        kept.push(name)
        continue
      }
      rmSync(fullPath, { recursive: true, force: true })
      removed.push(name)
    }
  }

  for (const plan of plans) {
    if (!plan.requireLocales) continue
    const remainingLower = new Set(listLprojDirs(plan.dir).map((name) => name.toLowerCase()))
    const missing = missingDarwinLocales(remainingLower)
    if (missing.length > 0) {
      throw new Error(
        `macOS locale pruning left required locale(s) missing: ${missing.join(', ')} in ${plan.dir}`
      )
    }
  }

  return { kept: kept.sort(), removed: removed.sort() }
}

async function afterPack(context) {
  if (context.electronPlatformName === 'darwin') {
    const productFilename = context.packager?.appInfo?.productFilename || 'StudyNext'
    return pruneDarwinLprojDirs(join(context.appOutDir, `${productFilename}.app`))
  }
  const localesDir = join(context.appOutDir, 'locales')
  return pruneLocalesDir(localesDir)
}

module.exports = afterPack
module.exports.pruneLocalesDir = pruneLocalesDir
module.exports.pruneDarwinLprojDirs = pruneDarwinLprojDirs
