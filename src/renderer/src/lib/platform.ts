/** 平台判定与快捷键文案：纯函数，Windows 行为与历史逐字一致。 */

/** 是否 macOS（`process.platform` 的 `darwin`）。 */
export function isMacPlatform(platform?: string): boolean {
  return platform === 'darwin'
}

/** 是否 Linux。 */
export function isLinuxPlatform(platform?: string): boolean {
  return platform === 'linux'
}

/** 修饰键键帽：macOS 用 ⌘，其余平台保持 Ctrl。 */
export function modKeyLabel(platform?: string): '⌘' | 'Ctrl' {
  return isMacPlatform(platform) ? '⌘' : 'Ctrl'
}

/** 组合键文案：仅 macOS 把 `Ctrl` 换成 `⌘`，其余平台原样返回。 */
export function formatShortcutLabel(combo: string, platform?: string): string {
  if (!isMacPlatform(platform)) return combo
  return combo.replace(/Ctrl/g, '⌘')
}

/** 运行平台展示：Windows 保持 `win32` 原样，macOS / Linux 给出可读名称。 */
export function formatPlatformDisplay(platform: string, arch?: string): string {
  if (platform === 'win32') return platform
  if (platform === 'darwin') return arch ? `macOS (${arch})` : 'macOS'
  if (platform === 'linux') return arch ? `Linux (${arch})` : 'Linux'
  return platform
}
