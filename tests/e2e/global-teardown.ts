import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const MAX_ATTEMPTS = 5
const RETRY_DELAY_MS = 200
const E2E_TEMP_PREFIXES = [
  '.tmp-e2e-',
  '.tmp-account-e2e-',
  '.tmp-account-restart-e2e-',
  '.tmp-chaoxing-ui-',
  '.tmp-features-',
  '.tmp-legacy-readonly-e2e-',
  '.tmp-navigation-',
  '.tmp-small-',
  '.tmp-views-'
]

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function removeStaleTempDirs(root: string): void {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !E2E_TEMP_PREFIXES.some((prefix) => entry.name.startsWith(prefix)))
      continue
    // E2E specs create these workspace directories in the project root. Some
    // specs already remove theirs, but a crashed worker can leave one behind.
    // recursive+force with retries tolerates Windows EBUSY/EPERM lock races.
    rmSync(join(root, entry.name), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
  }
}

function removeHijackedElectronShortcut(root: string): void {
  if (process.platform !== 'win32') return
  const appData = process.env.APPDATA
  if (!appData) return
  const shortcut = join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Electron.lnk')
  if (!existsSync(shortcut)) return
  const script = String.raw`
$ErrorActionPreference = 'Stop'
$link = $env:STUDYNEXT_E2E_ELECTRON_LINK
if (-not (Test-Path -LiteralPath $link -PathType Leaf)) { exit 0 }
$shell = New-Object -ComObject WScript.Shell
$target = ''
try { $target = [string]$shell.CreateShortcut($link).TargetPath } catch { exit 0 }
if (-not $target -or ([IO.Path]::GetFileName($target) -ine 'electron.exe')) { exit 0 }
$root = [IO.Path]::GetFullPath($env:STUDYNEXT_E2E_REPO_ROOT).TrimEnd([IO.Path]::DirectorySeparatorChar)
$targetFull = [IO.Path]::GetFullPath($target)
$inRepo = $targetFull.Equals($root, [StringComparison]::OrdinalIgnoreCase) -or $targetFull.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)
$mentionsStudyNext = $targetFull.IndexOf('StudyNext', [StringComparison]::OrdinalIgnoreCase) -ge 0
if ($inRepo -or $mentionsStudyNext) {
  Remove-Item -LiteralPath $link -Force
}
`
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  try {
    const result = spawnSync(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      {
        encoding: 'utf8',
        timeout: 15_000,
        env: {
          ...process.env,
          STUDYNEXT_E2E_ELECTRON_LINK: shortcut,
          STUDYNEXT_E2E_REPO_ROOT: root
        }
      }
    )
    if (result.error || result.status !== 0) {
      console.warn(
        `[global-teardown] 未能清理 Electron.lnk: ${result.error?.message ?? result.stderr ?? result.stdout}`
      )
    }
  } catch (error) {
    console.warn(`[global-teardown] 未能清理 Electron.lnk: ${String(error)}`)
  }
}

export default async function globalTeardown(): Promise<void> {
  const root = process.cwd()
  removeHijackedElectronShortcut(root)
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      removeStaleTempDirs(root)
      return
    } catch (error) {
      if (attempt === MAX_ATTEMPTS) {
        // Electron/Chromium may still hold a handle just after the last
        // worker exits. Leftovers are git-ignored and `npm run clean:tmp`
        // can remove them later, so teardown must not fail the run.
        console.warn(`[global-teardown] 未能清理 E2E 临时目录: ${String(error)}`)
        return
      }
      await sleep(RETRY_DELAY_MS)
    }
  }
}
