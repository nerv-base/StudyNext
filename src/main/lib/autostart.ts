import { randomUUID } from 'node:crypto'
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
  type Stats
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import * as electron from 'electron'

export interface LoginItemSettingsInput {
  openAtLogin: boolean
  args?: string[]
  openAsHidden?: boolean
}

export interface LaunchAtLoginOptions {
  platform: NodeJS.Platform
  isPackaged: boolean
  isolated?: boolean
  openAtLogin: boolean
  execPath: string
  env?: NodeJS.ProcessEnv
  homeDir?: string
  setLoginItemSettings?: (settings: LoginItemSettingsInput) => void
}

export function resolveLinuxAutostartPath(env: NodeJS.ProcessEnv, homeDir: string): string {
  const xdg = env.XDG_CONFIG_HOME?.trim()
  const base = xdg && isAbsolute(xdg) ? xdg : join(homeDir, '.config')
  return join(base, 'autostart', 'studynext.desktop')
}

function quoteDesktopExec(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$')
}

function isUsableAppImage(value: string | undefined): value is string {
  if (!value) return false
  const trimmed = value.trim()
  return trimmed.length > 0 && isAbsolute(trimmed) && !/[\r\n]/.test(trimmed)
}

export function buildLinuxDesktopEntry(input: {
  execPath: string
  appImagePath?: string | null
}): string {
  const appImage = input.appImagePath ?? undefined
  const command = isUsableAppImage(appImage) ? appImage.trim() : input.execPath
  const quoted = quoteDesktopExec(command)
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=StudyNext',
    `Exec="${quoted}" --hidden`,
    'X-GNOME-Autostart-enabled=true',
    'StartupWMClass=StudyNext',
    ''
  ].join('\n')
}

function safeLstat(path: string): Stats | null {
  try {
    return lstatSync(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

function assertContainedPath(autostartDir: string, target: string): void {
  const dir = resolve(autostartDir)
  const resolvedTarget = resolve(target)
  const rel = relative(dir, resolvedTarget)
  if (
    !rel ||
    rel === '..' ||
    rel.startsWith(`..${sep}`) ||
    isAbsolute(rel) ||
    rel.includes(sep) ||
    rel.includes('/') ||
    rel.includes('\\')
  ) {
    throw new Error('拒绝操作 Linux autostart 目录之外的路径')
  }
}

function assertSafeDirectory(dir: string): void {
  const stat = safeLstat(dir)
  if (stat?.isSymbolicLink()) {
    throw new Error('拒绝操作符号链接形式的 Linux 自启动目录')
  }
  if (stat && !stat.isDirectory()) {
    throw new Error('Linux 自启动路径不是目录')
  }
}

function assertSafeTarget(path: string): Stats | null {
  const stat = safeLstat(path)
  if (stat?.isSymbolicLink()) {
    throw new Error('拒绝操作符号链接形式的 Linux 自启动文件')
  }
  if (stat && !stat.isFile()) {
    throw new Error('Linux 自启动路径不是普通文件')
  }
  return stat
}

function hasStudyNextMarker(content: string): boolean {
  return content
    .split(/\r?\n/)
    .some((line) => line.trim() === 'Name=StudyNext' || line.trim() === 'StartupWMClass=StudyNext')
}

function defaultSetLoginItemSettings(settings: LoginItemSettingsInput): void {
  const app = (electron as unknown as { app?: { setLoginItemSettings?: (s: unknown) => void } }).app
  app?.setLoginItemSettings?.(settings)
}

function applyLinuxAutostart(options: LaunchAtLoginOptions): void {
  const env = options.env ?? process.env
  const home = options.homeDir ?? homedir()
  const autostartPath = resolveLinuxAutostartPath(env, home)
  const autostartDir = dirname(autostartPath)
  assertContainedPath(autostartDir, autostartPath)

  if (!options.openAtLogin) {
    assertSafeDirectory(autostartDir)
    const stat = safeLstat(autostartPath)
    if (!stat) return
    if (stat.isSymbolicLink()) {
      throw new Error('拒绝操作符号链接形式的 Linux 自启动文件')
    }
    if (!stat.isFile()) return
    const content = readFileSync(autostartPath, 'utf8')
    if (hasStudyNextMarker(content)) unlinkSync(autostartPath)
    return
  }

  assertSafeDirectory(autostartDir)
  if (!safeLstat(autostartDir)) mkdirSync(autostartDir, { recursive: true, mode: 0o755 })
  assertSafeDirectory(autostartDir)
  assertSafeTarget(autostartPath)

  const content = buildLinuxDesktopEntry({
    execPath: options.execPath,
    appImagePath: env.APPIMAGE ?? null
  })
  const temporary = `${autostartPath}.tmp-${randomUUID()}`
  try {
    writeFileSync(temporary, content, { encoding: 'utf8', mode: 0o644 })
    renameSync(temporary, autostartPath)
  } finally {
    rmSync(temporary, { force: true })
  }
}

export function applyLaunchAtLogin(options: LaunchAtLoginOptions): void {
  if (!options.isPackaged || options.isolated === true) return
  if (options.platform === 'linux') {
    applyLinuxAutostart(options)
    return
  }
  const apply = options.setLoginItemSettings ?? defaultSetLoginItemSettings
  if (options.platform === 'win32') {
    apply({ openAtLogin: options.openAtLogin, args: ['--hidden'] })
    return
  }
  if (options.platform === 'darwin') {
    apply({ openAtLogin: options.openAtLogin, openAsHidden: true })
  }
}
