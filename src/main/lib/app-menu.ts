import * as electron from 'electron'
import type { MenuItemConstructorOptions } from 'electron'
import { APP_NAME } from '@shared/constants'

export interface AppMenuOptions {
  platform?: NodeJS.Platform
  onShowWindow: () => void
  onNavigateSettings: () => void
  onQuit: () => void
}

/**
 * Builds the platform application menu. macOS gets the standard app/edit/view/
 * window menus (required for clipboard shortcuts); Windows and Linux keep the
 * frameless in-app chrome and receive no native menu bar.
 */
export function buildAppMenuTemplate(options: AppMenuOptions): MenuItemConstructorOptions[] | null {
  const platform = options.platform ?? process.platform
  if (platform !== 'darwin') return null
  const { onShowWindow, onNavigateSettings, onQuit } = options
  return [
    {
      label: APP_NAME,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        {
          label: '设置…',
          accelerator: 'CmdOrCtrl+,',
          click: () => {
            onShowWindow()
            onNavigateSettings()
          }
        },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        {
          label: '退出 StudyNext',
          accelerator: 'Command+Q',
          click: () => onQuit()
        }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'pasteAndMatchStyle' },
        { role: 'selectAll' }
      ]
    },
    {
      label: '视图',
      submenu: [{ role: 'togglefullscreen' }]
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { role: 'close', accelerator: 'Cmd+W' },
        { type: 'separator' },
        { role: 'front' }
      ]
    }
  ]
}

export function installAppMenu(options: AppMenuOptions): void {
  const template = buildAppMenuTemplate(options)
  const menu = template ? electron.Menu.buildFromTemplate(template) : null
  electron.Menu.setApplicationMenu(menu)
}
