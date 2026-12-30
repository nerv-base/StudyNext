const { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { _electron: electron } = require('playwright')

const DARWIN_EXECUTABLE_SEGMENTS = ['StudyNext.app', 'Contents', 'MacOS', 'StudyNext']

function resolvePackagedExecutable({
  root = process.cwd(),
  platform = process.platform,
  arch = process.arch,
  releaseDir = join(root, 'release'),
  explicitPath,
  exists = existsSync
} = {}) {
  if (explicitPath) {
    return resolve(root, explicitPath)
  }

  if (platform === 'win32') {
    return join(releaseDir, 'win-unpacked', 'StudyNext.exe')
  }

  if (platform === 'darwin') {
    const candidateDirs =
      arch === 'arm64'
        ? ['mac-arm64', 'mac', 'mac-universal']
        : ['mac', 'mac-x64', 'mac-arm64', 'mac-universal']
    const candidates = candidateDirs.map((dir) =>
      join(releaseDir, dir, ...DARWIN_EXECUTABLE_SEGMENTS)
    )
    return candidates.find((candidate) => exists(candidate)) ?? candidates[0]
  }

  if (platform === 'linux') {
    const candidateDirs =
      arch === 'arm64'
        ? ['linux-arm64-unpacked', 'linux-unpacked']
        : ['linux-unpacked', 'linux-arm64-unpacked']
    const candidates = candidateDirs.flatMap((dir) => [
      join(releaseDir, dir, 'studynext'),
      join(releaseDir, dir, 'StudyNext')
    ])
    return candidates.find((candidate) => exists(candidate)) ?? candidates[0]
  }

  throw new Error(`Unsupported platform for packaged executable resolution: ${platform}`)
}

function parseExecutableArg(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--executable') {
      const value = argv[index + 1]
      if (!value) throw new Error('Missing value for --executable')
      return value
    }
    if (arg.startsWith('--executable=')) {
      const value = arg.slice('--executable='.length)
      if (!value) throw new Error('Missing value for --executable')
      return value
    }
  }
  return undefined
}

async function main() {
  const root = process.cwd()
  const releaseDir = join(root, 'release')
  const executablePath = resolvePackagedExecutable({
    root,
    platform: process.platform,
    arch: process.arch,
    releaseDir,
    explicitPath: parseExecutableArg(process.argv.slice(2)),
    exists: existsSync
  })
  if (!existsSync(executablePath)) {
    throw new Error(`Packaged executable not found: ${executablePath}`)
  }

  mkdirSync(join(root, 'test-results'), { recursive: true })
  const dataDir = mkdtempSync(join(root, '.tmp-packaged-'))
  const env = Object.fromEntries(
    Object.entries(process.env).filter((entry) => typeof entry[1] === 'string')
  )
  delete env.ELECTRON_RUN_AS_NODE
  env.STUDYNEXT_DATA_DIR = dataDir
  env.STUDYNEXT_TEST_BACKGROUND = process.env.STUDYNEXT_TEST_BACKGROUND || '1'

  let app
  try {
    app = await electron.launch({
      executablePath,
      args: ['--no-sandbox', '--disable-gpu', `--user-data-dir=${dataDir}`],
      cwd: root,
      env
    })
    const page = await app.firstWindow()
    await page.waitForSelector('[data-testid="app-shell"]', { timeout: 20000 })
    await page.waitForTimeout(450)
    const title = (await page.locator('.page-title, h1').first().textContent())?.trim() ?? ''
    const version = await app.evaluate(({ app: electronApp }) => electronApp.getVersion())
    const screenshotPath = join(root, 'test-results', `packaged-${process.platform}.png`)
    await page.screenshot({ path: screenshotPath })
    if (process.platform === 'win32') {
      copyFileSync(screenshotPath, join(root, 'test-results', 'packaged.png'))
    }
    console.log(JSON.stringify({ title, version, packaged: true }))
  } finally {
    if (app) await app.close().catch(() => undefined)
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

module.exports = {
  resolvePackagedExecutable
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}
