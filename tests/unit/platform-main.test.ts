import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'
import { APP_NAME } from '../../src/shared/constants'
import {
  buildMainWindowPlatformOptions,
  buildHeadlessReminderNotificationOptions,
  formatReminderRuntimeNote,
  formatTestNotificationBody,
  resolveTrayIconConfig,
  shouldHideMainWindowOnClose,
  shouldQuitOnMainWindowClosed
} from '../../src/main/lib/platform-window'
import {
  applyLaunchAtLogin,
  buildLinuxDesktopEntry,
  resolveLinuxAutostartPath
} from '../../src/main/lib/autostart'
import {
  decryptConnectorSecret,
  encryptConnectorSecret,
  getConnectorSecretStorageStatus,
  type ConnectorSafeStorage
} from '../../src/main/storage/domain/external-connectors'
import { UserFacingError } from '../../src/main/lib/errors'
import { buildAppMenuTemplate, installAppMenu } from '../../src/main/lib/app-menu'

const electronMock = vi.hoisted(() => ({
  setApplicationMenu: vi.fn(),
  buildFromTemplate: vi.fn((template: unknown) => ({ template }))
}))

vi.mock('electron', () => ({
  Menu: {
    setApplicationMenu: electronMock.setApplicationMenu,
    buildFromTemplate: electronMock.buildFromTemplate
  },
  app: { setLoginItemSettings: vi.fn() }
}))

const tempDirs: string[] = []

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'studynext-platform-main-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
  electronMock.setApplicationMenu.mockReset()
  electronMock.buildFromTemplate.mockClear()
})

describe('app-menu', () => {
  it('returns null outside macOS', () => {
    const handlers = {
      onShowWindow: vi.fn(),
      onNavigateSettings: vi.fn(),
      onQuit: vi.fn()
    }
    expect(buildAppMenuTemplate({ platform: 'win32', ...handlers })).toBeNull()
    expect(buildAppMenuTemplate({ platform: 'linux', ...handlers })).toBeNull()
  })

  it('builds the standard macOS menu with working settings and quit actions', () => {
    const onShowWindow = vi.fn()
    const onNavigateSettings = vi.fn()
    const onQuit = vi.fn()
    const template = buildAppMenuTemplate({
      platform: 'darwin',
      onShowWindow,
      onNavigateSettings,
      onQuit
    })
    expect(template).not.toBeNull()
    const menus = template as MenuItemConstructorOptions[]
    expect(menus.map((item) => item.label)).toEqual([APP_NAME, '编辑', '视图', '窗口'])

    const appMenu = menus[0]?.submenu as MenuItemConstructorOptions[]
    expect(appMenu[0]).toMatchObject({ role: 'about' })
    const settings = appMenu.find((item) => item.label === '设置…')
    expect(settings).toMatchObject({ label: '设置…', accelerator: 'CmdOrCtrl+,' })
    settings?.click?.({} as never, undefined as never, {} as never)
    expect(onShowWindow).toHaveBeenCalledTimes(1)
    expect(onNavigateSettings).toHaveBeenCalledTimes(1)
    expect(appMenu.some((item) => item.role === 'services')).toBe(true)
    expect(appMenu.some((item) => item.role === 'hide')).toBe(true)
    expect(appMenu.some((item) => item.role === 'hideOthers')).toBe(true)
    expect(appMenu.some((item) => item.role === 'unhide')).toBe(true)
    const quit = appMenu.find((item) => item.label === '退出 StudyNext')
    expect(quit).toMatchObject({ accelerator: 'Command+Q' })
    quit?.click?.({} as never, undefined as never, {} as never)
    expect(onQuit).toHaveBeenCalledTimes(1)

    const editRoles = (menus[1]?.submenu as MenuItemConstructorOptions[]).map((item) => item.role)
    expect(editRoles).toEqual([
      'undo',
      'redo',
      undefined,
      'cut',
      'copy',
      'paste',
      'pasteAndMatchStyle',
      'selectAll'
    ])
    expect((menus[2]?.submenu as MenuItemConstructorOptions[])[0]).toMatchObject({
      role: 'togglefullscreen'
    })
    const windowItems = menus[3]?.submenu as MenuItemConstructorOptions[]
    expect(windowItems.map((item) => item.role)).toEqual([
      'minimize',
      'zoom',
      'close',
      undefined,
      'front'
    ])
    expect(windowItems.find((item) => item.role === 'close')).toMatchObject({
      accelerator: 'Cmd+W'
    })
  })

  it('installs no native menu outside macOS and builds the template on macOS', () => {
    const options = {
      onShowWindow: vi.fn(),
      onNavigateSettings: vi.fn(),
      onQuit: vi.fn()
    }
    installAppMenu({ platform: 'win32', ...options })
    expect(electronMock.buildFromTemplate).not.toHaveBeenCalled()
    expect(electronMock.setApplicationMenu).toHaveBeenLastCalledWith(null)

    installAppMenu({ platform: 'darwin', ...options })
    expect(electronMock.buildFromTemplate).toHaveBeenCalledTimes(1)
    expect(electronMock.setApplicationMenu).toHaveBeenLastCalledWith(
      expect.objectContaining({ template: expect.any(Array) })
    )
  })
})

describe('autostart', () => {
  it('resolves the XDG autostart path with a home fallback', () => {
    const home = '/home/student'
    const defaultPath = join(home, '.config', 'autostart', 'studynext.desktop')
    expect(resolveLinuxAutostartPath({ XDG_CONFIG_HOME: '/tmp/xdg' }, home)).toBe(
      join('/tmp/xdg', 'autostart', 'studynext.desktop')
    )
    expect(resolveLinuxAutostartPath({ XDG_CONFIG_HOME: '' }, home)).toBe(defaultPath)
    expect(resolveLinuxAutostartPath({ XDG_CONFIG_HOME: 'relative/path' }, home)).toBe(defaultPath)
    expect(resolveLinuxAutostartPath({}, home)).toBe(defaultPath)
  })

  it('builds a desktop entry preferring a valid AppImage path', () => {
    const fromAppImage = buildLinuxDesktopEntry({
      execPath: '/opt/StudyNext/studynext',
      appImagePath: '/home/student/StudyNext.AppImage'
    })
    expect(fromAppImage).toContain('[Desktop Entry]')
    expect(fromAppImage).toContain('Type=Application')
    expect(fromAppImage).toContain('Name=StudyNext')
    expect(fromAppImage).toContain('Exec="/home/student/StudyNext.AppImage" --hidden')
    expect(fromAppImage).toContain('X-GNOME-Autostart-enabled=true')
    expect(fromAppImage).toContain('StartupWMClass=StudyNext')

    const fallbackRelative = buildLinuxDesktopEntry({
      execPath: '/opt/StudyNext/studynext',
      appImagePath: 'relative/StudyNext.AppImage'
    })
    expect(fallbackRelative).toContain('Exec="/opt/StudyNext/studynext" --hidden')

    const fallbackNewline = buildLinuxDesktopEntry({
      execPath: '/opt/StudyNext/studynext',
      appImagePath: '/tmp/StudyNext.AppImage\nEvil=1'
    })
    expect(fallbackNewline).toContain('Exec="/opt/StudyNext/studynext" --hidden')

    const quoted = buildLinuxDesktopEntry({ execPath: '/opt/My "App" $HOME/studynext' })
    expect(quoted).toContain('Exec="/opt/My \\"App\\" \\$HOME/studynext" --hidden')
  })

  it('does nothing for unpackaged or isolated runtimes', () => {
    const setLoginItemSettings = vi.fn()
    const homeDir = tempDir()
    applyLaunchAtLogin({
      platform: 'linux',
      isPackaged: false,
      openAtLogin: true,
      execPath: '/opt/StudyNext/studynext',
      env: {},
      homeDir,
      setLoginItemSettings
    })
    applyLaunchAtLogin({
      platform: 'win32',
      isPackaged: true,
      isolated: true,
      openAtLogin: true,
      execPath: 'C:\\StudyNext.exe',
      setLoginItemSettings
    })
    expect(setLoginItemSettings).not.toHaveBeenCalled()
    expect(existsSync(join(homeDir, '.config', 'autostart', 'studynext.desktop'))).toBe(false)
  })

  it('configures login items on Windows and macOS', () => {
    const setLoginItemSettings = vi.fn()
    applyLaunchAtLogin({
      platform: 'win32',
      isPackaged: true,
      openAtLogin: true,
      execPath: 'C:\\StudyNext.exe',
      setLoginItemSettings
    })
    expect(setLoginItemSettings).toHaveBeenLastCalledWith({
      openAtLogin: true,
      args: ['--hidden']
    })
    applyLaunchAtLogin({
      platform: 'darwin',
      isPackaged: true,
      openAtLogin: false,
      execPath: '/Applications/StudyNext.app',
      setLoginItemSettings
    })
    expect(setLoginItemSettings).toHaveBeenLastCalledWith({
      openAtLogin: false,
      openAsHidden: true
    })
  })

  it('creates, updates and removes the Linux XDG autostart entry', () => {
    const homeDir = tempDir()
    const env = { XDG_CONFIG_HOME: join(homeDir, 'xdg') }
    applyLaunchAtLogin({
      platform: 'linux',
      isPackaged: true,
      openAtLogin: true,
      execPath: '/opt/StudyNext/studynext',
      env,
      homeDir
    })
    const entryPath = join(homeDir, 'xdg', 'autostart', 'studynext.desktop')
    expect(readFileSync(entryPath, 'utf8')).toContain('Exec="/opt/StudyNext/studynext" --hidden')

    applyLaunchAtLogin({
      platform: 'linux',
      isPackaged: true,
      openAtLogin: true,
      execPath: '/opt/StudyNext/studynext',
      env: { ...env, APPIMAGE: join(homeDir, 'StudyNext.AppImage') },
      homeDir
    })
    const appImage = join(homeDir, 'StudyNext.AppImage').replace(/\\/g, '\\\\')
    expect(readFileSync(entryPath, 'utf8')).toContain(`Exec="${appImage}" --hidden`)

    applyLaunchAtLogin({
      platform: 'linux',
      isPackaged: true,
      openAtLogin: false,
      execPath: '/opt/StudyNext/studynext',
      env,
      homeDir
    })
    expect(existsSync(entryPath)).toBe(false)
  })

  it('keeps autostart entries it does not own', () => {
    const homeDir = tempDir()
    const autostartDir = join(homeDir, '.config', 'autostart')
    mkdirSync(autostartDir, { recursive: true })
    const entryPath = join(autostartDir, 'studynext.desktop')
    writeFileSync(entryPath, '[Desktop Entry]\nName=OtherApp\nExec="other"\n', 'utf8')
    applyLaunchAtLogin({
      platform: 'linux',
      isPackaged: true,
      openAtLogin: false,
      execPath: '/opt/StudyNext/studynext',
      env: {},
      homeDir
    })
    expect(readFileSync(entryPath, 'utf8')).toContain('Name=OtherApp')
  })

  it('refuses to follow a symlinked autostart directory', () => {
    const homeDir = tempDir()
    const target = join(homeDir, 'real-target')
    mkdirSync(target, { recursive: true })
    const configDir = join(homeDir, '.config')
    mkdirSync(configDir, { recursive: true })
    const linkPath = join(configDir, 'autostart')
    try {
      symlinkSync(target, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
    } catch {
      return
    }
    expect(lstatSync(linkPath).isSymbolicLink()).toBe(true)
    expect(() =>
      applyLaunchAtLogin({
        platform: 'linux',
        isPackaged: true,
        openAtLogin: true,
        execPath: '/opt/StudyNext/studynext',
        env: {},
        homeDir
      })
    ).toThrow(/符号链接/)
    expect(existsSync(join(target, 'studynext.desktop'))).toBe(false)
  })

  it('refuses to touch a symlinked autostart file', () => {
    const homeDir = tempDir()
    const autostartDir = join(homeDir, '.config', 'autostart')
    mkdirSync(autostartDir, { recursive: true })
    const realFile = join(homeDir, 'real.desktop')
    writeFileSync(realFile, '[Desktop Entry]\nName=StudyNext\n', 'utf8')
    const linkPath = join(autostartDir, 'studynext.desktop')
    try {
      symlinkSync(realFile, linkPath, 'file')
    } catch {
      return
    }
    expect(() =>
      applyLaunchAtLogin({
        platform: 'linux',
        isPackaged: true,
        openAtLogin: true,
        execPath: '/opt/StudyNext/studynext',
        env: {},
        homeDir
      })
    ).toThrow(/符号链接/)
    expect(() =>
      applyLaunchAtLogin({
        platform: 'linux',
        isPackaged: true,
        openAtLogin: false,
        execPath: '/opt/StudyNext/studynext',
        env: {},
        homeDir
      })
    ).toThrow(/符号链接/)
    expect(existsSync(realFile)).toBe(true)
  })
})

describe('platform-window', () => {
  it('builds platform-specific main window options', () => {
    expect(buildMainWindowPlatformOptions({ platform: 'darwin', windowIcon: '/icon.png' })).toEqual(
      {
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 16, y: 19 }
      }
    )
    expect(
      buildMainWindowPlatformOptions({ platform: 'win32', windowIcon: 'C:\\icon.ico' })
    ).toEqual({ frame: false, icon: 'C:\\icon.ico' })
    expect(buildMainWindowPlatformOptions({ platform: 'win32' })).toEqual({ frame: false })
    expect(buildMainWindowPlatformOptions({ platform: 'linux', windowIcon: '/icon.png' })).toEqual({
      frame: false,
      autoHideMenuBar: true,
      icon: '/icon.png'
    })
    expect(buildMainWindowPlatformOptions({ platform: 'linux' })).toEqual({
      frame: false,
      autoHideMenuBar: true
    })
  })

  it('decides close-to-tray and quit behavior per platform', () => {
    const base = {
      isQuitting: false,
      installingUpdate: false,
      closeToTray: true,
      trayAvailable: true
    }
    expect(shouldHideMainWindowOnClose({ platform: 'darwin', ...base })).toBe(true)
    expect(shouldHideMainWindowOnClose({ platform: 'win32', ...base })).toBe(true)
    expect(shouldHideMainWindowOnClose({ platform: 'linux', ...base })).toBe(true)
    expect(shouldHideMainWindowOnClose({ platform: 'linux', ...base, trayAvailable: false })).toBe(
      false
    )
    expect(shouldHideMainWindowOnClose({ platform: 'win32', ...base, closeToTray: false })).toBe(
      false
    )
    expect(shouldHideMainWindowOnClose({ platform: 'darwin', ...base, isQuitting: true })).toBe(
      false
    )
    expect(
      shouldHideMainWindowOnClose({ platform: 'win32', ...base, installingUpdate: true })
    ).toBe(false)

    expect(shouldQuitOnMainWindowClosed({ platform: 'darwin', isQuitting: false })).toBe(false)
    expect(shouldQuitOnMainWindowClosed({ platform: 'win32', isQuitting: false })).toBe(true)
    expect(shouldQuitOnMainWindowClosed({ platform: 'linux', isQuitting: false })).toBe(true)
    expect(shouldQuitOnMainWindowClosed({ platform: 'linux', isQuitting: true })).toBe(false)
  })

  it('resolves tray icons with a macOS template fallback', () => {
    const resourcePath = (name: string): string => `/resources/${name}`
    expect(
      resolveTrayIconConfig({
        platform: 'darwin',
        resourcePath,
        exists: (path) => path === '/resources/trayTemplate.png'
      })
    ).toEqual({ path: '/resources/trayTemplate.png', isTemplate: true })
    expect(
      resolveTrayIconConfig({ platform: 'darwin', resourcePath, exists: () => false })
    ).toEqual({ path: '/resources/tray.png', isTemplate: false })
    expect(
      resolveTrayIconConfig({
        platform: 'win32',
        resourcePath,
        exists: (path) => path === '/resources/trayTemplate.png'
      })
    ).toEqual({ path: '/resources/tray.png', isTemplate: false })
    expect(resolveTrayIconConfig({ platform: 'linux', resourcePath, exists: () => false })).toEqual(
      { path: '/resources/tray.png', isTemplate: false }
    )
  })

  it('builds headless notification options with a toast on Windows only', () => {
    const windows = buildHeadlessReminderNotificationOptions({
      platform: 'win32',
      title: '学习提醒',
      body: '任务即将截止',
      taskId: 'task-1',
      iconFilePath: '/app/icon.png',
      iconFileUrl: 'file:///app/icon.png'
    })
    expect(windows.toastXml).toContain('toast activationType="protocol"')
    expect(windows.toastXml).toContain('studynext://task/task-1')
    expect(windows.toastXml).toContain('file:///app/icon.png')
    expect(windows.title).toBeUndefined()
    expect(windows.icon).toBeUndefined()

    for (const platform of ['darwin', 'linux'] as const) {
      expect(
        buildHeadlessReminderNotificationOptions({
          platform,
          title: '学习提醒',
          body: '任务即将截止',
          taskId: 'task-1',
          iconFilePath: '/app/icon.png',
          iconFileUrl: 'file:///app/icon.png'
        })
      ).toEqual({ title: '学习提醒', body: '任务即将截止', icon: '/app/icon.png' })
    }
  })

  it('formats reminder runtime notes with exact platform wording', () => {
    const windowsInput = {
      platform: 'win32' as const,
      notificationsEnabled: true,
      systemActive: true,
      systemSupported: true,
      systemRegistered: true,
      needsReregister: false
    }
    expect(formatReminderRuntimeNote({ ...windowsInput, notificationsEnabled: false })).toBe(
      'DDL 提醒已关闭，当前不会发送通知或注册系统计划任务。'
    )
    expect(formatReminderRuntimeNote(windowsInput)).toBe(
      '应用运行时由进程内调度器提醒；完全退出后由 Windows 任务计划程序启动无界面检查。'
    )
    expect(
      formatReminderRuntimeNote({ ...windowsInput, systemActive: false, needsReregister: true })
    ).toBe(
      '应用运行时由进程内调度器提醒；Windows 计划任务需要重新注册，修复前退出应用后可能无法提醒。'
    )
    expect(
      formatReminderRuntimeNote({
        ...windowsInput,
        systemActive: false,
        systemRegistered: false
      })
    ).toBe(
      '应用运行时由进程内调度器提醒；Windows 计划任务尚未注册成功，当前退出应用后不会触发提醒。'
    )
    expect(
      formatReminderRuntimeNote({
        ...windowsInput,
        systemActive: false,
        systemSupported: false
      })
    ).toBe(
      '提醒仅在 StudyNext 运行期间调度；完全退出应用后定时器停止，不会在退出后发送通知。重新启动时会检查并补发最近 10 分钟内错过的提醒。'
    )

    for (const platform of ['darwin', 'linux'] as const) {
      expect(
        formatReminderRuntimeNote({ ...windowsInput, platform, notificationsEnabled: false })
      ).toBe('DDL 提醒已关闭，当前不会发送通知。')
      expect(formatReminderRuntimeNote({ ...windowsInput, platform })).toBe(
        '应用运行期间由本地调度器实时提醒；关闭窗口保持应用在后台运行可继续触发，重新打开时会自动补发最近 10 分钟内错过的提醒。'
      )
    }
  })

  it('formats test notification bodies per platform', () => {
    expect(formatTestNotificationBody({ platform: 'win32', systemSupported: true })).toBe(
      '通知可用。应用运行期间实时提醒，完全退出后由 Windows 任务计划程序继续检查到期任务。'
    )
    expect(formatTestNotificationBody({ platform: 'win32', systemSupported: false })).toBe(
      '通知可用。应用运行期间自动调度提醒，重新打开时会补发最近 10 分钟内错过的提醒。'
    )
    for (const platform of ['darwin', 'linux'] as const) {
      expect(formatTestNotificationBody({ platform, systemSupported: true })).toBe(
        '通知可用。应用运行期间自动调度提醒，重新打开时会补发最近 10 分钟内错过的提醒。'
      )
    }
  })
})

describe('connector secret storage status', () => {
  function fakeStorage(available: boolean, backend?: string): ConnectorSafeStorage {
    return {
      isEncryptionAvailable: () => available,
      encryptString: (plain) => Buffer.from(`stub:${plain}`, 'utf8'),
      decryptString: (buffer) => buffer.toString('utf8').replace(/^stub:/, ''),
      ...(backend !== undefined ? { getSelectedStorageBackend: () => backend } : {})
    }
  }

  it('reports native storage on Windows and macOS', () => {
    expect(getConnectorSecretStorageStatus(fakeStorage(true), 'win32')).toEqual({
      available: true,
      backend: 'os_native'
    })
    expect(getConnectorSecretStorageStatus(fakeStorage(false), 'darwin')).toEqual({
      available: false,
      backend: 'unavailable'
    })
  })

  it('detects Linux keyring backends and rejects basic_text', () => {
    expect(getConnectorSecretStorageStatus(fakeStorage(true, 'gnome_libsecret'), 'linux')).toEqual({
      available: true,
      backend: 'gnome_libsecret'
    })
    expect(getConnectorSecretStorageStatus(fakeStorage(true, 'kwallet6'), 'linux')).toEqual({
      available: true,
      backend: 'kwallet6'
    })
    expect(getConnectorSecretStorageStatus(fakeStorage(true), 'linux')).toEqual({
      available: true,
      backend: 'linux_keyring'
    })
    expect(getConnectorSecretStorageStatus(fakeStorage(false), 'linux')).toEqual({
      available: false,
      backend: 'unavailable'
    })
    expect(getConnectorSecretStorageStatus(fakeStorage(true, 'basic_text'), 'linux')).toEqual({
      available: false,
      backend: 'basic_text'
    })
    expect(getConnectorSecretStorageStatus(fakeStorage(false, 'basic_text'), 'linux')).toEqual({
      available: false,
      backend: 'basic_text'
    })
  })

  it('refuses plaintext encryption on Linux and keeps the legacy message elsewhere', () => {
    const basic = fakeStorage(true, 'basic_text')
    expect(() => encryptConnectorSecret('token', basic, 'linux')).toThrow(UserFacingError)
    try {
      encryptConnectorSecret('token', basic, 'linux')
      throw new Error('expected failure')
    } catch (error) {
      expect(error).toBeInstanceOf(UserFacingError)
      expect((error as UserFacingError).code).toBe('CONNECTOR_ENCRYPTION_UNAVAILABLE')
      expect((error as Error).message).toBe(
        '当前 Linux 桌面未检测到系统密钥环（GNOME Keyring / KWallet），为保障安全不会明文保存令牌；请安装并解锁密钥环，或改用官方网页登录。'
      )
    }
    expect(() => encryptConnectorSecret('token', fakeStorage(false), 'linux')).toThrow(
      /当前 Linux 桌面未检测到系统密钥环/
    )
    expect(() => encryptConnectorSecret('token', fakeStorage(false), 'win32')).toThrow(
      '当前系统加密服务不可用，无法安全保存令牌，请改用官方网页登录。'
    )
    expect(() => encryptConnectorSecret('token', fakeStorage(false), 'darwin')).toThrow(
      '当前系统加密服务不可用，无法安全保存令牌，请改用官方网页登录。'
    )

    const keyring = fakeStorage(true, 'gnome_libsecret')
    const cipher = encryptConnectorSecret('token', keyring, 'linux')
    expect(cipher.startsWith('enc:v1:')).toBe(true)
    expect(decryptConnectorSecret(cipher, keyring)).toBe('token')
  })
})
