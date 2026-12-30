const { existsSync, readFileSync } = require('node:fs')
const { dirname, join, resolve } = require('node:path')
const {
  MANIFEST_NAME,
  releasePaths,
  verifyPlatformRelease,
  verifyReleaseArtifacts
} = require('./release-integrity.cjs')

const root = resolve(__dirname, '..')
const packageJson = require(join(root, 'package.json'))
const version = packageJson.version
const VALID_PLATFORMS = ['win32', 'darwin', 'linux']

function parseArgs(argv) {
  const options = {
    platform: undefined,
    releaseDir: undefined,
    manifest: undefined,
    positionals: []
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (!arg.startsWith('--')) {
      options.positionals.push(arg)
      continue
    }

    const separator = arg.indexOf('=')
    const name = separator === -1 ? arg : arg.slice(0, separator)
    const inlineValue = separator === -1 ? undefined : arg.slice(separator + 1)
    const readValue = () => {
      if (inlineValue !== undefined) return inlineValue
      const next = argv[index + 1]
      if (!next || next.startsWith('--')) throw new Error(`参数 ${name} 缺少取值`)
      index += 1
      return next
    }

    switch (name) {
      case '--platform':
        options.platform = readValue()
        break
      case '--release-dir':
        options.releaseDir = readValue()
        break
      case '--manifest':
        options.manifest = readValue()
        break
      default:
        throw new Error(`未知参数：${name}`)
    }
  }

  return options
}

function loadManifest(manifestPath, legacyMessage) {
  if (!existsSync(manifestPath)) {
    return {
      manifest: null,
      error: legacyMessage
        ? `缺少 ${MANIFEST_NAME}；必须在构建成功时由 generate-release-manifest.cjs 生成`
        : `缺少 ${manifestPath}；必须在构建成功时由 generate-release-manifest.cjs 生成`
    }
  }
  try {
    return { manifest: JSON.parse(readFileSync(manifestPath, 'utf8')), error: null }
  } catch (error) {
    return {
      manifest: null,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

function printChecks(result) {
  for (const item of result.checks) {
    console.log(`${item.ok ? 'OK' : 'FAIL'} ${item.label}: ${item.detail}`)
  }
}

function printWindowsSummary(result, manifest) {
  const { installer, blockmap, unpackedExe, appAsar, mcpBundle, reminderCompanion } = result.actual
  console.log(
    JSON.stringify({
      releaseDir: result.actual.releaseDir,
      version: result.actual.version,
      installerSize: installer?.size ?? 0,
      blockmapSize: blockmap?.size ?? 0,
      unpackedExeSize: unpackedExe?.size ?? 0,
      asarSize: appAsar?.size ?? 0,
      installerSha256: installer?.sha256 ?? null,
      blockmapSha256: blockmap?.sha256 ?? null,
      mcpBundleSize: mcpBundle?.size ?? 0,
      mcpBundleSha256: mcpBundle?.sha256 ?? null,
      reminderCompanionSize: reminderCompanion?.size ?? 0,
      reminderCompanionSha256: reminderCompanion?.sha256 ?? null,
      manifestGeneratedAt: manifest?.generatedAt ?? null
    })
  )
}

function runLegacy(releaseDirArg) {
  const releaseDir = resolve(root, releaseDirArg || 'release')
  const manifestPath = join(releaseDir, MANIFEST_NAME)
  const { manifest, error: manifestError } = loadManifest(manifestPath, true)

  if (manifestError) {
    const paths = releasePaths(releaseDir, version)
    console.log(`FAIL release manifest: ${manifestPath} (${manifestError})`)
    console.log(`FAIL installer exists: ${paths.installer}`)
    console.log(`FAIL blockmap exists: ${paths.blockmap}`)
    process.exitCode = 1
    return
  }

  const result = verifyReleaseArtifacts({ releaseDir, version, manifest })
  printChecks(result)
  printWindowsSummary(result, manifest)
  if (!result.ok) process.exitCode = 1
}

function runPlatform(options) {
  if (!VALID_PLATFORMS.includes(options.platform)) {
    throw new Error(`--platform 必须是 ${VALID_PLATFORMS.join(' / ')} 之一`)
  }
  if (options.positionals.length > 0) {
    throw new Error('--platform 模式不支持位置参数')
  }

  const manifestOption = options.manifest ? resolve(root, options.manifest) : undefined
  const releaseDir = options.releaseDir
    ? resolve(root, options.releaseDir)
    : manifestOption
      ? dirname(manifestOption)
      : resolve(root, 'release')
  const manifestPath = manifestOption || join(releaseDir, MANIFEST_NAME)
  const { manifest, error: manifestError } = loadManifest(manifestPath, false)
  if (manifestError) {
    console.log(`FAIL release manifest: ${manifestPath} (${manifestError})`)
  }

  const result = verifyPlatformRelease({
    releaseDir,
    version,
    platform: options.platform,
    manifest
  })
  printChecks(result)
  if (options.platform === 'win32') {
    printWindowsSummary(result, manifest)
  } else {
    console.log(
      JSON.stringify({
        releaseDir,
        version,
        platform: options.platform,
        manifestPath,
        manifestGeneratedAt: manifest?.generatedAt ?? null,
        artifacts: result.actual.artifacts,
        appAsarSize: result.actual.appAsar?.size ?? 0,
        appAsarSha256: result.actual.appAsar?.sha256 ?? null,
        mcpBundleSize: result.actual.mcpBundle?.size ?? 0,
        mcpBundleSha256: result.actual.mcpBundle?.sha256 ?? null
      })
    )
  }
  if (!result.ok) process.exitCode = 1
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.platform) {
    runPlatform(options)
    return
  }
  if (options.releaseDir || options.manifest) {
    throw new Error('--release-dir / --manifest 需要配合 --platform 使用')
  }
  if (options.positionals.length > 1) {
    throw new Error('最多支持一个 [releaseDir] 位置参数')
  }
  runLegacy(options.positionals[0])
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

module.exports = { main, parseArgs }
