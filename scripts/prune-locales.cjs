const { lstatSync, readdirSync, unlinkSync } = require('node:fs')
const { basename, join, resolve, sep } = require('node:path')

const REQUIRED_LOCALES = ['zh-CN.pak', 'en-US.pak']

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

async function afterPack(context) {
  const localesDir = join(context.appOutDir, 'locales')
  return pruneLocalesDir(localesDir)
}

module.exports = afterPack
module.exports.pruneLocalesDir = pruneLocalesDir
