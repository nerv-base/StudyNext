import { buildReminderToastXml } from '@shared/task-activation'

export interface MainWindowPlatformOptions {
  titleBarStyle?: 'hiddenInset'
  trafficLightPosition?: { x: number; y: number }
  frame?: boolean
  autoHideMenuBar?: boolean
  icon?: string
}

export function buildMainWindowPlatformOptions(input: {
  platform: NodeJS.Platform
  windowIcon?: string | undefined
}): MainWindowPlatformOptions {
  const { platform, windowIcon } = input
  if (platform === 'darwin') {
    return {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 16, y: 19 }
    }
  }
  if (platform === 'win32') {
    return {
      frame: false,
      ...(windowIcon ? { icon: windowIcon } : {})
    }
  }
  return {
    frame: false,
    autoHideMenuBar: true,
    ...(windowIcon ? { icon: windowIcon } : {})
  }
}

export function shouldHideMainWindowOnClose(input: {
  platform: NodeJS.Platform
  isQuitting: boolean
  installingUpdate: boolean
  closeToTray: boolean
  trayAvailable: boolean
}): boolean {
  if (input.isQuitting || input.installingUpdate) return false
  if (input.platform === 'darwin') return true
  if (input.platform === 'win32') return input.closeToTray
  return input.closeToTray && input.trayAvailable
}

export function shouldQuitOnMainWindowClosed(input: {
  platform: NodeJS.Platform
  isQuitting: boolean
}): boolean {
  return !input.isQuitting && input.platform !== 'darwin'
}

export interface TrayIconConfig {
  path: string
  isTemplate: boolean
}

export function resolveTrayIconConfig(input: {
  platform: NodeJS.Platform
  resourcePath: (fileName: string) => string
  exists: (filePath: string) => boolean
}): TrayIconConfig {
  if (input.platform === 'darwin') {
    const templatePath = input.resourcePath('trayTemplate.png')
    if (input.exists(templatePath)) {
      return { path: templatePath, isTemplate: true }
    }
    return { path: input.resourcePath('tray.png'), isTemplate: false }
  }
  return { path: input.resourcePath('tray.png'), isTemplate: false }
}

export interface HeadlessReminderNotificationOptions {
  toastXml?: string
  title?: string
  body?: string
  icon?: string
}

export function buildHeadlessReminderNotificationOptions(input: {
  platform: NodeJS.Platform
  title: string
  body: string
  taskId: string
  iconFilePath: string
  iconFileUrl: string
}): HeadlessReminderNotificationOptions {
  if (input.platform === 'win32') {
    return {
      toastXml: buildReminderToastXml({
        title: input.title,
        body: input.body,
        taskId: input.taskId,
        iconPath: input.iconFileUrl
      })
    }
  }
  return {
    title: input.title,
    body: input.body,
    icon: input.iconFilePath
  }
}

export function formatReminderRuntimeNote(input: {
  platform: NodeJS.Platform
  notificationsEnabled: boolean
  systemActive: boolean
  systemSupported: boolean
  systemRegistered: boolean
  needsReregister: boolean
}): string {
  if (input.platform !== 'win32') {
    return input.notificationsEnabled
      ? '应用运行期间由本地调度器实时提醒；关闭窗口保持应用在后台运行可继续触发，重新打开时会自动补发最近 10 分钟内错过的提醒。'
      : 'DDL 提醒已关闭，当前不会发送通知。'
  }
  if (!input.notificationsEnabled) {
    return 'DDL 提醒已关闭，当前不会发送通知或注册系统计划任务。'
  }
  if (input.systemActive) {
    return '应用运行时由进程内调度器提醒；完全退出后由 Windows 任务计划程序启动无界面检查。'
  }
  if (input.systemSupported && input.needsReregister) {
    return '应用运行时由进程内调度器提醒；Windows 计划任务需要重新注册，修复前退出应用后可能无法提醒。'
  }
  if (input.systemSupported && !input.systemRegistered) {
    return '应用运行时由进程内调度器提醒；Windows 计划任务尚未注册成功，当前退出应用后不会触发提醒。'
  }
  return '提醒仅在 StudyNext 运行期间调度；完全退出应用后定时器停止，不会在退出后发送通知。重新启动时会检查并补发最近 10 分钟内错过的提醒。'
}

export function formatTestNotificationBody(input: {
  platform: NodeJS.Platform
  systemSupported: boolean
}): string {
  if (input.platform === 'win32' && input.systemSupported) {
    return '通知可用。应用运行期间实时提醒，完全退出后由 Windows 任务计划程序继续检查到期任务。'
  }
  return '通知可用。应用运行期间自动调度提醒，重新打开时会补发最近 10 分钟内错过的提醒。'
}
