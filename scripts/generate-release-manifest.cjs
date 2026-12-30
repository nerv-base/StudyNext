const { mkdirSync, readFileSync, readdirSync, writeFileSync } = require('node:fs')
const { dirname, join, resolve } = require('node:path')
const {
  createPlatformFragment,
  createReleaseManifest,
  formatSha256Sums,
  MANIFEST_NAME,
  mergeReleaseManifests
} = require('./release-integrity.cjs')

const root = resolve(__dirname, '..')
const packageJson = require(join(root, 'package.json'))
const version = packageJson.version
const VALID_PLATFORMS = ['win32', 'darwin', 'linux']

function parseArgs(argv) {
  const options = {
    platform: undefined,
    releaseDir: undefined,
    out: undefined,
    merge: undefined,
    checksums: undefined,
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
      case '--out':
        options.out = readValue()
        break
      case '--merge':
        options.merge = readValue()
        break
      case '--checksums':
        options.checksums = readValue()
        break
      default:
        throw new Error(`未知参数：${name}`)
    }
  }

  return options
}

function writeManifestFile(filePath, manifest) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  console.log(`Wrote ${filePath}`)
  console.log(JSON.stringify(manifest))
}

function runLegacy(releaseDirArg) {
  const releaseDir = resolve(root, releaseDirArg || 'release')
  const manifest = createReleaseManifest(releaseDir, version)
  writeManifestFile(join(releaseDir, MANIFEST_NAME), manifest)
}

function runPlatform(options) {
  if (!VALID_PLATFORMS.includes(options.platform)) {
    throw new Error(`--platform 必须是 ${VALID_PLATFORMS.join(' / ')} 之一`)
  }
  if (options.positionals.length > 0) {
    throw new Error('--platform 模式不支持位置参数')
  }
  if (options.checksums) {
    throw new Error('--checksums 仅支持与 --merge 一起使用')
  }

  const releaseDir = resolve(root, options.releaseDir || 'release')
  const manifest = createPlatformFragment({
    releaseDir,
    version,
    platform: options.platform
  })
  const outPath = options.out
    ? resolve(root, options.out)
    : join(releaseDir, `manifest-${options.platform}.json`)
  writeManifestFile(outPath, manifest)
}

function runMerge(options) {
  if (!options.out) throw new Error('--merge 模式必须指定 --out <manifestPath>')
  if (options.platform || options.releaseDir) {
    throw new Error('--merge 模式不能同时使用 --platform 或 --release-dir')
  }
  if (options.positionals.length > 0) {
    throw new Error('--merge 模式不支持位置参数')
  }

  const fragmentsDir = resolve(root, options.merge)
  const fragmentFiles = readdirSync(fragmentsDir)
    .filter((name) => /^manifest-.*\.json$/.test(name))
    .sort()
  if (fragmentFiles.length === 0) {
    throw new Error(`未在 ${fragmentsDir} 找到 manifest-*.json`)
  }

  const fragments = fragmentFiles.map((name) => {
    const filePath = join(fragmentsDir, name)
    try {
      return JSON.parse(readFileSync(filePath, 'utf8'))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`无法读取 fragment ${filePath}：${message}`)
    }
  })

  const manifest = mergeReleaseManifests(fragments, version)
  const outPath = resolve(root, options.out)
  writeManifestFile(outPath, manifest)
  if (options.checksums) {
    const checksumsPath = resolve(root, options.checksums)
    mkdirSync(dirname(checksumsPath), { recursive: true })
    writeFileSync(checksumsPath, formatSha256Sums(manifest), 'utf8')
    console.log(`Wrote ${checksumsPath}`)
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.merge) {
    runMerge(options)
    return
  }
  if (options.platform) {
    runPlatform(options)
    return
  }
  if (options.releaseDir || options.out || options.checksums) {
    throw new Error('--release-dir / --out / --checksums 需要配合 --platform 或 --merge 使用')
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
