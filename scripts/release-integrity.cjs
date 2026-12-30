const { createHash } = require('node:crypto')
const { closeSync, existsSync, openSync, readFileSync, readSync, statSync } = require('node:fs')
const { join } = require('node:path')
const { gunzipSync } = require('node:zlib')

const MANIFEST_NAME = 'release-manifest.json'
const READ_CHUNK_SIZE = 1024 * 1024
const EXTRA_RESOURCES = {
  mcpBundle: { file: 'resources/mcp/studynext-mcp.cjs', label: 'mcp bundle' },
  reminderCompanion: {
    file: 'resources/companion/studynext-reminder.exe',
    label: 'reminder companion'
  }
}
const ARTIFACT_FILE_NAMES = {
  'win32-x64': (version) => `StudyNext-Setup-${version}.exe`,
  'darwin-arm64': (version) => `StudyNext-${version}-arm64.dmg`,
  'darwin-x64': (version) => `StudyNext-${version}-x64.dmg`,
  'linux-x64-appimage': (version) => `StudyNext-${version}-x86_64.AppImage`,
  'linux-x64-deb': (version) => `StudyNext-${version}-amd64.deb`
}
const PLATFORM_ARTIFACT_KEYS = {
  win32: ['win32-x64'],
  darwin: ['darwin-arm64', 'darwin-x64'],
  linux: ['linux-x64-appimage', 'linux-x64-deb']
}
const DARWIN_APP_CANDIDATES = [
  ['mac-arm64', 'StudyNext.app'],
  ['mac', 'StudyNext.app']
]
const DARWIN_APP_RESOURCES = {
  appAsar: ['Contents', 'Resources', 'app.asar'],
  mcpBundle: ['Contents', 'Resources', 'mcp', 'studynext-mcp.cjs'],
  trayTemplate: ['Contents', 'Resources', 'trayTemplate.png']
}
const LINUX_UNPACKED_RESOURCES = {
  appAsar: ['resources', 'app.asar'],
  mcpBundle: ['resources', 'mcp', 'studynext-mcp.cjs']
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function artifactFileName(artifactId, version) {
  const fileName = ARTIFACT_FILE_NAMES[artifactId]
  if (!fileName) throw new Error(`不支持的产物键名：${artifactId}`)
  return fileName(version)
}

function platformArtifactPaths(releaseDir, version, platform) {
  const keys = PLATFORM_ARTIFACT_KEYS[platform]
  if (!keys) throw new Error(`不支持的发布平台：${platform}`)
  return keys.map((key) => {
    const file = artifactFileName(key, version)
    return { key, file, path: join(releaseDir, file) }
  })
}

function darwinUnpackedCandidates(releaseDir) {
  return DARWIN_APP_CANDIDATES.map(([dir, appName]) => {
    const appRoot = join(releaseDir, dir, appName)
    const paths = {
      appRoot,
      appAsar: join(appRoot, ...DARWIN_APP_RESOURCES.appAsar),
      mcpBundle: join(appRoot, ...DARWIN_APP_RESOURCES.mcpBundle),
      trayTemplate: join(appRoot, ...DARWIN_APP_RESOURCES.trayTemplate)
    }
    return {
      ...paths,
      appAsarInfo: fileInfo(paths.appAsar),
      mcpBundleInfo: fileInfo(paths.mcpBundle),
      trayTemplateInfo: fileInfo(paths.trayTemplate)
    }
  })
}

function linuxUnpackedPaths(releaseDir) {
  const unpackedDir = join(releaseDir, 'linux-unpacked')
  return {
    unpackedDir,
    appAsar: join(unpackedDir, ...LINUX_UNPACKED_RESOURCES.appAsar),
    mcpBundle: join(unpackedDir, ...LINUX_UNPACKED_RESOURCES.mcpBundle)
  }
}

function releasePaths(releaseDir, version) {
  const unpackedDir = join(releaseDir, 'win-unpacked')
  return {
    installer: join(releaseDir, `StudyNext-Setup-${version}.exe`),
    blockmap: join(releaseDir, `StudyNext-Setup-${version}.exe.blockmap`),
    unpackedExe: join(unpackedDir, 'StudyNext.exe'),
    appAsar: join(unpackedDir, 'resources', 'app.asar'),
    mcpBundle: join(unpackedDir, EXTRA_RESOURCES.mcpBundle.file),
    reminderCompanion: join(unpackedDir, EXTRA_RESOURCES.reminderCompanion.file)
  }
}

function sha256File(path) {
  const buffer = Buffer.alloc(READ_CHUNK_SIZE)
  const hash = createHash('sha256')
  const fd = openSync(path, 'r')
  try {
    let length
    while ((length = readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, length))
    }
    return hash.digest('hex').toUpperCase()
  } finally {
    closeSync(fd)
  }
}

function fileInfo(path) {
  const stat = statSync(path, { throwIfNoEntry: false })
  if (!stat?.isFile()) return null
  return {
    path,
    size: stat.size,
    sha256: sha256File(path)
  }
}

function isMz(path) {
  if (!existsSync(path)) return false
  const header = Buffer.alloc(2)
  const fd = openSync(path, 'r')
  try {
    return (
      readSync(fd, header, 0, header.length, 0) === 2 && header[0] === 0x4d && header[1] === 0x5a
    )
  } finally {
    closeSync(fd)
  }
}

function inspectBlockmap(installerPath, blockmapPath) {
  if (!existsSync(installerPath)) return { ok: false, detail: `缺少安装包：${installerPath}` }
  if (!existsSync(blockmapPath)) return { ok: false, detail: `缺少 blockmap：${blockmapPath}` }

  let payload
  try {
    payload = JSON.parse(gunzipSync(readFileSync(blockmapPath)).toString('utf8'))
  } catch (error) {
    return { ok: false, detail: `blockmap 无法解压/解析：${error.message}` }
  }

  if (
    !payload ||
    payload.version !== '2' ||
    !Array.isArray(payload.files) ||
    payload.files.length !== 1
  ) {
    return { ok: false, detail: 'blockmap 必须是 version=2 且仅包含一个文件' }
  }
  const file = payload.files[0]
  if (!file || file.name !== 'file' || file.offset !== 0) {
    return { ok: false, detail: 'blockmap 文件项必须是 name=file、offset=0' }
  }
  if (!Array.isArray(file.sizes) || !Array.isArray(file.checksums) || file.sizes.length === 0) {
    return { ok: false, detail: 'blockmap 缺少 sizes/checksums' }
  }
  if (file.sizes.length !== file.checksums.length) {
    return { ok: false, detail: 'blockmap 的 sizes/checksums 数量不一致' }
  }

  const installerSize = statSync(installerPath).size
  let buffer = Buffer.alloc(0)
  let offset = 0
  let minBlock = Number.POSITIVE_INFINITY
  let maxBlock = 0
  const { blake2b } = require('@noble/hashes/blake2.js')
  const fd = openSync(installerPath, 'r')
  try {
    for (let index = 0; index < file.sizes.length; index += 1) {
      const size = file.sizes[index]
      const checksum = file.checksums[index]
      if (!Number.isSafeInteger(size) || size <= 0) {
        return { ok: false, detail: `block ${index} 的 size 不是正整数` }
      }
      if (typeof checksum !== 'string' || checksum.length !== 24) {
        return { ok: false, detail: `block ${index} 的 checksum 不是 24 字符串` }
      }
      if (size > installerSize - offset) {
        return { ok: false, detail: `block ${index} 超出安装包范围` }
      }
      const capacity = Math.min(size, READ_CHUNK_SIZE)
      if (buffer.length < capacity) buffer = Buffer.alloc(capacity)
      const hash = blake2b.create({ dkLen: 18 })
      let remaining = size
      while (remaining > 0) {
        const length = readSync(fd, buffer, 0, Math.min(remaining, buffer.length), null)
        if (length === 0) return { ok: false, detail: `block ${index} 超出安装包范围` }
        hash.update(buffer.subarray(0, length))
        remaining -= length
      }
      const actual = Buffer.from(hash.digest()).toString('base64')
      if (actual !== checksum) {
        return { ok: false, detail: `block ${index} 校验和不匹配` }
      }
      minBlock = Math.min(minBlock, size)
      maxBlock = Math.max(maxBlock, size)
      offset += size
    }
  } finally {
    closeSync(fd)
  }
  if (offset !== installerSize) {
    return { ok: false, detail: `blockmap 覆盖 ${offset} 字节，安装包为 ${installerSize} 字节` }
  }
  return {
    ok: true,
    detail: `blocks=${file.sizes.length} bytes=${offset} min=${minBlock} max=${maxBlock}`
  }
}

function createReleaseManifest(releaseDir, version, now = new Date()) {
  const paths = releasePaths(releaseDir, version)
  const installer = fileInfo(paths.installer)
  const blockmap = fileInfo(paths.blockmap)
  if (!installer) throw new Error(`缺少安装包：${paths.installer}`)
  if (!blockmap) throw new Error(`缺少 blockmap：${paths.blockmap}`)
  const coverage = inspectBlockmap(paths.installer, paths.blockmap)
  if (!coverage.ok) throw new Error(`blockmap 校验失败，拒绝生成清单：${coverage.detail}`)

  const extraResources = {}
  for (const [key, { file }] of Object.entries(EXTRA_RESOURCES)) {
    const info = fileInfo(paths[key])
    if (info) extraResources[key] = { file, size: info.size, sha256: info.sha256 }
  }
  return {
    schemaVersion: 1,
    version,
    generatedAt: now.toISOString(),
    installer: {
      file: `StudyNext-Setup-${version}.exe`,
      size: installer.size,
      sha256: installer.sha256
    },
    blockmap: {
      file: `StudyNext-Setup-${version}.exe.blockmap`,
      size: blockmap.size,
      sha256: blockmap.sha256
    },
    ...(extraResources.mcpBundle && extraResources.reminderCompanion && { extraResources }),
    artifacts: {
      'win32-x64': {
        file: `StudyNext-Setup-${version}.exe`,
        size: installer.size,
        sha256: installer.sha256
      }
    }
  }
}

function validateManifestItemAt(errors, item, path, expectedFile) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    errors.push(`${path} 缺失或格式不是对象`)
    return
  }
  if (item.file !== expectedFile) errors.push(`${path}.file 必须是 ${expectedFile}`)
  if (!Number.isSafeInteger(item.size) || item.size <= 0) {
    errors.push(`${path}.size 必须是正整数`)
  }
  if (typeof item.sha256 !== 'string' || !/^[0-9A-F]{64}$/.test(item.sha256)) {
    errors.push(`${path}.sha256 必须是 64 位十六进制大写字符串`)
  }
}

function validateManifestItem(errors, item, key, expectedFile) {
  validateManifestItemAt(errors, item, `manifest.${key}`, expectedFile)
}

function validateArtifacts(errors, artifacts, version) {
  if (!isPlainObject(artifacts)) {
    errors.push('manifest.artifacts 必须是对象')
    return
  }
  for (const [key, item] of Object.entries(artifacts)) {
    if (!Object.hasOwn(ARTIFACT_FILE_NAMES, key)) {
      errors.push(`manifest.artifacts.${key} 不是支持的产物键名`)
      continue
    }
    validateManifestItemAt(
      errors,
      item,
      `manifest.artifacts.${key}`,
      ARTIFACT_FILE_NAMES[key](version)
    )
  }
}

function validateManifest(manifest, version) {
  const errors = []
  if (!manifest || typeof manifest !== 'object') {
    return ['缺少 release-manifest.json 或格式不是对象']
  }
  if (manifest.schemaVersion !== 1) errors.push('manifest.schemaVersion 必须为 1')
  if (manifest.version !== version) errors.push(`manifest.version 必须是 ${version}`)
  if (typeof manifest.generatedAt !== 'string' || Number.isNaN(Date.parse(manifest.generatedAt))) {
    errors.push('manifest.generatedAt 必须是有效 ISO 时间')
  }
  validateManifestItem(errors, manifest.installer, 'installer', `StudyNext-Setup-${version}.exe`)
  validateManifestItem(
    errors,
    manifest.blockmap,
    'blockmap',
    `StudyNext-Setup-${version}.exe.blockmap`
  )
  if (Object.hasOwn(manifest, 'extraResources')) {
    const resources = manifest.extraResources
    if (!resources || typeof resources !== 'object' || Array.isArray(resources)) {
      errors.push('manifest.extraResources 必须是对象')
    } else {
      for (const [key, { file }] of Object.entries(EXTRA_RESOURCES)) {
        validateManifestItem(errors, resources[key], `extraResources.${key}`, file)
      }
    }
  }
  if (Object.hasOwn(manifest, 'artifacts')) {
    validateArtifacts(errors, manifest.artifacts, version)
  }
  return errors
}

function createPlatformFragment({ releaseDir, version, platform, now = new Date() }) {
  if (platform === 'win32') {
    return {
      ...createReleaseManifest(releaseDir, version, now),
      platform: 'win32'
    }
  }

  const artifacts = {}
  for (const { key, file, path } of platformArtifactPaths(releaseDir, version, platform)) {
    const info = fileInfo(path)
    if (!info || info.size <= 0) {
      throw new Error(`缺少或为空的 ${platform} 安装包：${path}`)
    }
    artifacts[key] = { file, size: info.size, sha256: info.sha256 }
  }

  if (platform === 'darwin') {
    const candidate = darwinUnpackedCandidates(releaseDir).find(
      (item) => item.appAsarInfo && item.mcpBundleInfo && item.trayTemplateInfo
    )
    if (!candidate) {
      throw new Error(
        '缺少 macOS unpacked 资源：mac-arm64/StudyNext.app 或 mac/StudyNext.app 必须包含 Contents/Resources/app.asar、Contents/Resources/mcp/studynext-mcp.cjs 与 Contents/Resources/trayTemplate.png'
      )
    }
  } else if (platform === 'linux') {
    const paths = linuxUnpackedPaths(releaseDir)
    if (!fileInfo(paths.appAsar) || !fileInfo(paths.mcpBundle)) {
      throw new Error(`缺少 Linux unpacked 资源：${paths.appAsar} 与 ${paths.mcpBundle} 必须存在`)
    }
  } else {
    throw new Error(`不支持的发布平台：${platform}`)
  }

  return {
    schemaVersion: 1,
    version,
    platform,
    generatedAt: now.toISOString(),
    artifacts
  }
}

function resolveFragmentPlatform(fragment) {
  if (!isPlainObject(fragment)) return null
  if (Object.hasOwn(PLATFORM_ARTIFACT_KEYS, fragment.platform)) return fragment.platform
  if (
    fragment.platform === undefined &&
    Object.hasOwn(fragment, 'installer') &&
    Object.hasOwn(fragment, 'blockmap')
  ) {
    return 'win32'
  }
  return null
}

function validateFragment(fragment, version, platform, index) {
  const errors = []
  const label = `fragment[${index}]`
  if (!isPlainObject(fragment)) return [`${label} 缺失或格式不是对象`]

  if (platform === 'win32') {
    errors.push(...validateManifest(fragment, version))
  } else {
    if (fragment.schemaVersion !== 1) errors.push(`${label}.schemaVersion 必须为 1`)
    if (fragment.version !== version) errors.push(`${label}.version 必须是 ${version}`)
    if (
      typeof fragment.generatedAt !== 'string' ||
      Number.isNaN(Date.parse(fragment.generatedAt))
    ) {
      errors.push(`${label}.generatedAt 必须是有效 ISO 时间`)
    }
    if (!Object.hasOwn(fragment, 'artifacts')) {
      errors.push(`${label}.artifacts 缺失`)
    } else {
      const artifactErrors = []
      validateArtifacts(artifactErrors, fragment.artifacts, version)
      errors.push(...artifactErrors.map((message) => message.replace(/^manifest\./, `${label}.`)))
    }
  }

  if (!isPlainObject(fragment.artifacts)) {
    errors.push(`${label}.artifacts 必须是对象`)
  } else {
    for (const key of PLATFORM_ARTIFACT_KEYS[platform]) {
      if (!Object.hasOwn(fragment.artifacts, key)) {
        errors.push(`${label}.artifacts 缺少 ${key}`)
      }
    }
  }
  return errors
}

function mergeReleaseManifests(fragments, version, now = new Date()) {
  if (!Array.isArray(fragments)) throw new Error('fragments 必须是数组')
  const errors = []
  const byPlatform = {}
  const mergedArtifacts = {}

  fragments.forEach((fragment, index) => {
    const platform = resolveFragmentPlatform(fragment)
    if (!platform) {
      errors.push(`fragment[${index}].platform 不支持或缺失`)
      return
    }
    if (byPlatform[platform]) {
      errors.push(`存在重复的 ${platform} fragment`)
      return
    }
    byPlatform[platform] = fragment
    errors.push(...validateFragment(fragment, version, platform, index))
    if (isPlainObject(fragment.artifacts)) {
      for (const [key, item] of Object.entries(fragment.artifacts)) {
        if (Object.hasOwn(mergedArtifacts, key)) {
          errors.push(`artifact ${key} 在多个 fragment 中重复出现`)
          continue
        }
        mergedArtifacts[key] = { ...item }
      }
    }
  })

  if (!byPlatform.win32) {
    errors.push('mergeReleaseManifests 需要包含 win32 fragment 以兼容 installer/blockmap')
  }
  for (const platform of Object.keys(PLATFORM_ARTIFACT_KEYS)) {
    if (!byPlatform[platform] && platform !== 'win32') {
      errors.push(`缺少 ${platform} fragment，无法生成完整发布清单`)
    }
  }
  for (const key of Object.keys(ARTIFACT_FILE_NAMES)) {
    if (!Object.hasOwn(mergedArtifacts, key)) {
      errors.push(`缺少产物 ${key}`)
    }
  }
  if (errors.length > 0) {
    throw new Error(`release fragment 校验失败：${errors.join('；')}`)
  }

  const sortedArtifacts = {}
  for (const key of Object.keys(mergedArtifacts).sort()) {
    sortedArtifacts[key] = mergedArtifacts[key]
  }

  const win32 = byPlatform.win32
  return {
    schemaVersion: 1,
    version,
    generatedAt: now.toISOString(),
    installer: { ...win32.installer },
    blockmap: { ...win32.blockmap },
    ...(win32.extraResources && {
      extraResources: Object.fromEntries(
        Object.entries(win32.extraResources).map(([key, item]) => [key, { ...item }])
      )
    }),
    artifacts: sortedArtifacts
  }
}

function formatSha256Sums(manifest) {
  let entries
  if (isPlainObject(manifest?.artifacts) && Object.keys(manifest.artifacts).length > 0) {
    entries = Object.entries(manifest.artifacts)
  } else if (manifest?.installer?.file && manifest?.installer?.sha256) {
    entries = [['win32-x64', manifest.installer]]
  } else {
    throw new Error('release-manifest.json 缺少 artifacts 与 installer.sha256')
  }

  entries.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
  const lines = entries.map(([, item]) => {
    if (!isPlainObject(item) || !item.file || !item.sha256) {
      throw new Error('release manifest 产物缺少 file 或 sha256')
    }
    return `${item.sha256}  ${item.file}`
  })
  return `${lines.join('\n')}\n`
}

function validatePlatformManifest(manifest, version, platform) {
  const errors = []
  if (!isPlainObject(manifest)) return ['缺少 release manifest 或格式不是对象']
  if (manifest.schemaVersion !== 1) errors.push('manifest.schemaVersion 必须为 1')
  if (manifest.version !== version) errors.push(`manifest.version 必须是 ${version}`)
  if (typeof manifest.generatedAt !== 'string' || Number.isNaN(Date.parse(manifest.generatedAt))) {
    errors.push('manifest.generatedAt 必须是有效 ISO 时间')
  }
  if (manifest.platform !== undefined && manifest.platform !== platform) {
    errors.push(`manifest.platform 必须是 ${platform}`)
  }
  if (!Object.hasOwn(manifest, 'artifacts')) {
    errors.push('manifest.artifacts 缺失')
    return errors
  }
  validateArtifacts(errors, manifest.artifacts, version)
  if (isPlainObject(manifest.artifacts)) {
    for (const key of PLATFORM_ARTIFACT_KEYS[platform]) {
      if (!Object.hasOwn(manifest.artifacts, key)) {
        errors.push(`manifest.artifacts 缺少 ${key}`)
      }
    }
  }
  return errors
}

function verifyPlatformRelease({ releaseDir, version, platform, manifest }) {
  if (platform === 'win32') {
    return verifyReleaseArtifacts({ releaseDir, version, manifest })
  }
  if (platform !== 'darwin' && platform !== 'linux') {
    throw new Error(`不支持的发布平台：${platform}`)
  }

  const checks = []
  const manifestErrors = validatePlatformManifest(manifest, version, platform)
  checks.push({
    label: 'release manifest is valid',
    ok: manifestErrors.length === 0,
    detail: manifestErrors.join('；') || 'platform manifest is valid'
  })

  const actual = {
    releaseDir,
    version,
    platform,
    artifacts: {},
    appAsar: null,
    mcpBundle: null
  }
  const expectedArtifacts = isPlainObject(manifest?.artifacts) ? manifest.artifacts : {}

  for (const { key, file, path } of platformArtifactPaths(releaseDir, version, platform)) {
    const info = fileInfo(path)
    actual.artifacts[key] = info ? { path: info.path, size: info.size, sha256: info.sha256 } : null
    checks.push({
      label: `${file} exists`,
      ok: Boolean(info) && info.size > 0,
      detail: path
    })

    const expected = expectedArtifacts[key]
    if (isPlainObject(expected)) {
      checks.push({
        label: `${file} size matches build manifest`,
        ok: Boolean(info) && info.size === expected.size,
        detail: `actual=${info?.size ?? 'missing'} expected=${expected.size}`
      })
      checks.push({
        label: `${file} sha256 matches build manifest`,
        ok: Boolean(info) && info.sha256 === expected.sha256,
        detail: `actual=${info?.sha256 ?? 'missing'} expected=${expected.sha256}`
      })
    }
  }

  if (platform === 'darwin') {
    const candidates = darwinUnpackedCandidates(releaseDir)
    const usable = candidates.find((item) => item.appAsarInfo && item.mcpBundleInfo)
    const appAsarInfo = usable?.appAsarInfo ?? null
    const mcpBundleInfo = usable?.mcpBundleInfo ?? null
    const appAsarDetail = usable?.appAsar ?? candidates.map((item) => item.appAsar).join(', ')
    const mcpBundleDetail = usable?.mcpBundle ?? candidates.map((item) => item.mcpBundle).join(', ')
    actual.appAsar = appAsarInfo
      ? { path: appAsarInfo.path, size: appAsarInfo.size, sha256: appAsarInfo.sha256 }
      : null
    actual.mcpBundle = mcpBundleInfo
      ? { path: mcpBundleInfo.path, size: mcpBundleInfo.size, sha256: mcpBundleInfo.sha256 }
      : null
    checks.push({
      label: 'app.asar exists',
      ok: Boolean(appAsarInfo),
      detail: appAsarDetail
    })
    checks.push({
      label: 'mcp bundle exists',
      ok: Boolean(mcpBundleInfo),
      detail: mcpBundleDetail
    })
  } else {
    const paths = linuxUnpackedPaths(releaseDir)
    const appAsarInfo = fileInfo(paths.appAsar)
    const mcpBundleInfo = fileInfo(paths.mcpBundle)
    actual.appAsar = appAsarInfo
      ? { path: appAsarInfo.path, size: appAsarInfo.size, sha256: appAsarInfo.sha256 }
      : null
    actual.mcpBundle = mcpBundleInfo
      ? { path: mcpBundleInfo.path, size: mcpBundleInfo.size, sha256: mcpBundleInfo.sha256 }
      : null
    checks.push({
      label: 'app.asar exists',
      ok: Boolean(appAsarInfo),
      detail: paths.appAsar
    })
    checks.push({
      label: 'mcp bundle exists',
      ok: Boolean(mcpBundleInfo),
      detail: paths.mcpBundle
    })
  }

  return {
    ok: checks.every((item) => item.ok),
    checks,
    actual
  }
}

function verifyReleaseArtifacts({ releaseDir, version, manifest, requireManifest = true }) {
  const checks = []
  const manifestErrors = validateManifest(manifest, version)
  if (!manifest) {
    if (requireManifest) {
      checks.push({
        label: 'release manifest exists',
        ok: false,
        detail: join(releaseDir, MANIFEST_NAME)
      })
    }
  } else {
    checks.push({
      label: 'release manifest is valid',
      ok: manifestErrors.length === 0,
      detail: manifestErrors.join('；') || join(releaseDir, MANIFEST_NAME)
    })
  }

  const paths = releasePaths(releaseDir, version)
  const installer = fileInfo(paths.installer)
  const blockmap = fileInfo(paths.blockmap)
  const unpackedExe = fileInfo(paths.unpackedExe)
  const appAsar = fileInfo(paths.appAsar)
  const extraResources = {
    mcpBundle: fileInfo(paths.mcpBundle),
    reminderCompanion: fileInfo(paths.reminderCompanion)
  }

  checks.push({
    label: 'installer exists',
    ok: Boolean(installer),
    detail: paths.installer
  })
  checks.push({
    label: 'installer has MZ header',
    ok: isMz(paths.installer),
    detail: paths.installer
  })
  checks.push({
    label: 'blockmap exists',
    ok: Boolean(blockmap),
    detail: paths.blockmap
  })
  const blockmapCoverage = inspectBlockmap(paths.installer, paths.blockmap)
  checks.push({
    label: 'blockmap covers installer with valid block checksums',
    ok: blockmapCoverage.ok,
    detail: blockmapCoverage.detail
  })
  checks.push({
    label: 'win-unpacked executable exists',
    ok: Boolean(unpackedExe),
    detail: paths.unpackedExe
  })
  checks.push({
    label: 'win-unpacked executable has MZ header',
    ok: isMz(paths.unpackedExe),
    detail: paths.unpackedExe
  })
  checks.push({
    label: 'app.asar exists',
    ok: Boolean(appAsar),
    detail: paths.appAsar
  })

  for (const [key, { label }] of Object.entries(EXTRA_RESOURCES)) {
    checks.push({
      label: `${label} exists`,
      ok: (extraResources[key]?.size ?? 0) > 0,
      detail: paths[key]
    })
  }
  checks.push({
    label: 'reminder companion has MZ header',
    ok: Boolean(extraResources.reminderCompanion) && isMz(paths.reminderCompanion),
    detail: paths.reminderCompanion
  })

  if (manifest && manifestErrors.length === 0) {
    checks.push({
      label: 'installer size matches build manifest',
      ok: Boolean(installer) && installer.size === manifest.installer.size,
      detail: `actual=${installer?.size ?? 'missing'} expected=${manifest.installer.size}`
    })
    checks.push({
      label: 'installer sha256 matches build manifest',
      ok: Boolean(installer) && installer.sha256 === manifest.installer.sha256,
      detail: `actual=${installer?.sha256 ?? 'missing'} expected=${manifest.installer.sha256}`
    })
    checks.push({
      label: 'blockmap size matches build manifest',
      ok: Boolean(blockmap) && blockmap.size === manifest.blockmap.size,
      detail: `actual=${blockmap?.size ?? 'missing'} expected=${manifest.blockmap.size}`
    })
    checks.push({
      label: 'blockmap sha256 matches build manifest',
      ok: Boolean(blockmap) && blockmap.sha256 === manifest.blockmap.sha256,
      detail: `actual=${blockmap?.sha256 ?? 'missing'} expected=${manifest.blockmap.sha256}`
    })
    if (manifest.extraResources) {
      for (const [key, { label }] of Object.entries(EXTRA_RESOURCES)) {
        const actual = extraResources[key]
        const expected = manifest.extraResources[key]
        checks.push({
          label: `${label} size matches build manifest`,
          ok: actual?.size === expected.size,
          detail: `actual=${actual?.size ?? 'missing'} expected=${expected.size}`
        })
        checks.push({
          label: `${label} sha256 matches build manifest`,
          ok: actual?.sha256 === expected.sha256,
          detail: `actual=${actual?.sha256 ?? 'missing'} expected=${expected.sha256}`
        })
      }
    }
  }

  return {
    ok: checks.every((item) => item.ok),
    checks,
    actual: {
      releaseDir,
      version,
      installer,
      blockmap,
      unpackedExe,
      appAsar,
      ...extraResources,
      manifestPath: join(releaseDir, MANIFEST_NAME)
    }
  }
}

module.exports = {
  MANIFEST_NAME,
  createPlatformFragment,
  createReleaseManifest,
  fileInfo,
  formatSha256Sums,
  inspectBlockmap,
  mergeReleaseManifests,
  releasePaths,
  validateManifest,
  verifyPlatformRelease,
  verifyReleaseArtifacts
}
