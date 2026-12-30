import type { JSX } from 'react'
import { Laptop, Minus, Moon, Plus, RotateCcw, Sun } from 'lucide-react'
import type { AppSettings, ThemeMode } from '@shared/types'
import { UI_ZOOM_MAX, UI_ZOOM_MIN, UI_ZOOM_PRESETS, UI_ZOOM_STEP } from '@shared/constants'
import { createModuleCx } from '../../lib/css-modules'
import { formatShortcutLabel } from '../../lib/platform'
import { useWorkspaceStore } from '../../stores/workspace-store'
import controlStyles from './SettingsControls.module.css'
import controlDisplayStyles from './SettingsControlsDisplay.module.css'
import layoutStyles from './SettingsLayout.module.css'
import extrasStyles from './SettingsExtras.module.css'
import type { SettingsUpdater } from './helpers'

const layoutCx = createModuleCx(layoutStyles)
const controlsCx = createModuleCx(controlStyles, controlDisplayStyles)
const extrasCx = createModuleCx(extrasStyles)

export interface AppearanceSectionProps {
  settings: AppSettings
  update: SettingsUpdater
}

/** 纯 CSS 迷你桌面窗口：三个微圆点标题栏 + 侧边栏 + 两张堆叠卡片。 */
function ThemeMiniWindow({ variant }: { variant: 'light' | 'dark' }): JSX.Element {
  return (
    <span className={extrasCx('theme-mini-window', `is-${variant}`)}>
      <span className={extrasCx('theme-mini-bar')}>
        <i />
        <i />
        <i />
      </span>
      <span className={extrasCx('theme-mini-body')}>
        <span className={extrasCx('theme-mini-side')} />
        <span className={extrasCx('theme-mini-cards')}>
          <i />
          <i />
        </span>
      </span>
    </span>
  )
}

/** 主题预览：浅色 / 深色各一个窗口；跟随系统为左浅右深的均分预览。 */
function ThemeMiniPreview({ mode }: { mode: ThemeMode }): JSX.Element {
  if (mode === 'system') {
    return (
      <span className={extrasCx('theme-mini-preview', 'is-system')} aria-hidden="true">
        <span className={extrasCx('theme-mini-layer')}>
          <ThemeMiniWindow variant="light" />
        </span>
        <span className={extrasCx('theme-mini-layer')}>
          <ThemeMiniWindow variant="dark" />
        </span>
      </span>
    )
  }
  return (
    <span className={extrasCx('theme-mini-preview', `is-${mode}`)} aria-hidden="true">
      <ThemeMiniWindow variant={mode === 'dark' ? 'dark' : 'light'} />
    </span>
  )
}

/** 「外观」分区：主题模式与界面缩放。 */
export function AppearanceSection({ settings, update }: AppearanceSectionProps): JSX.Element {
  const platform = useWorkspaceStore((state) => state.data?.appInfo.platform)
  const isWindows = platform === undefined || platform === 'win32'
  const zoomShortcut = formatShortcutLabel('Ctrl +/-/0', platform)
  return (
    <section
      className={`settings-section ${layoutCx('settings-section')}`}
      id="settings-appearance"
      aria-labelledby="settings-appearance-title"
      data-testid="settings-section"
    >
      <div className={`settings-section-head ${layoutCx('settings-section-head')}`}>
        <h2 id="settings-appearance-title">外观</h2>
        <p>
          {isWindows
            ? '主题会立即应用；跟随系统会随 Windows 深浅色设置切换。'
            : '主题会立即应用；跟随系统会随系统深浅色设置切换。'}
        </p>
      </div>
      <div className={`settings-rows ${layoutCx('settings-rows')}`}>
        <div className={`setting-row ${layoutCx('setting-row')}`} data-testid="setting-row">
          <div className={`setting-copy ${layoutCx('setting-copy')}`}>
            <div className={`setting-label ${layoutCx('setting-label')}`}>主题模式</div>
            <div className={`setting-desc ${layoutCx('setting-desc')}`}>
              界面配色与原生窗口背景同步更新。
            </div>
          </div>
          <div
            className={`theme-options ${controlsCx('theme-options')} ${layoutCx('row-control')}`}
          >
            {(
              [
                ['system', '跟随系统', Laptop],
                ['light', '浅色', Sun],
                ['dark', '深色', Moon]
              ] as Array<[ThemeMode, string, typeof Sun]>
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                className={
                  settings.theme === value
                    ? `theme-option ${value} active ${controlsCx('theme-option')} ${controlsCx('active')}`
                    : `theme-option ${value} ${controlsCx('theme-option')}`
                }
                data-testid={`theme-option-${value}`}
                onClick={() => void update({ theme: value })}
              >
                <ThemeMiniPreview mode={value} />
                <span className={extrasCx('theme-option-label')}>
                  <Icon size={13} aria-hidden="true" />
                  <span>{label}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div
          className={`setting-row setting-row-zoom ${layoutCx('setting-row')} ${controlsCx('setting-row-zoom')}`}
          data-testid="setting-row"
        >
          <div className={`setting-copy ${layoutCx('setting-copy')}`}>
            <div className={`setting-label ${layoutCx('setting-label')}`}>界面缩放比例</div>
            <div className={`setting-desc ${layoutCx('setting-desc')}`}>
              {`自由调节全局界面大小，高分屏推荐 85%–95%；支持快捷键 ${zoomShortcut} 缩放。`}
            </div>
          </div>
          <div className={`zoom-setting-controls ${controlsCx('zoom-setting-controls')}`}>
            <div
              className={`zoom-stepper ${controlsCx('zoom-stepper')}`}
              role="group"
              aria-label="微调界面缩放"
            >
              <button
                type="button"
                className={`zoom-step-btn ${controlsCx('zoom-step-btn')}`}
                aria-label="缩小界面"
                disabled={settings.uiZoom <= UI_ZOOM_MIN + 0.001}
                onClick={() => {
                  const next = Math.max(
                    UI_ZOOM_MIN,
                    Math.round((settings.uiZoom - UI_ZOOM_STEP) * 100) / 100
                  )
                  void update({ uiZoom: next })
                }}
              >
                <Minus size={12} />
              </button>
              <span className={`zoom-readout ${controlsCx('zoom-readout')}`}>
                {Math.round(settings.uiZoom * 100)}%
              </span>
              <button
                type="button"
                className={`zoom-step-btn ${controlsCx('zoom-step-btn')}`}
                aria-label="放大界面"
                disabled={settings.uiZoom >= UI_ZOOM_MAX - 0.001}
                onClick={() => {
                  const next = Math.min(
                    UI_ZOOM_MAX,
                    Math.round((settings.uiZoom + UI_ZOOM_STEP) * 100) / 100
                  )
                  void update({ uiZoom: next })
                }}
              >
                <Plus size={12} />
              </button>
              <button
                type="button"
                className={`zoom-reset-btn ${controlsCx('zoom-reset-btn')}`}
                aria-label="重置缩放为 100%"
                title="重置为 100%"
                disabled={Math.abs(settings.uiZoom - 1) < 0.005}
                onClick={() => void update({ uiZoom: 1 })}
              >
                <RotateCcw size={11} />
                重置
              </button>
            </div>
            <div
              className={`zoom-presets ${controlsCx('zoom-presets')}`}
              role="group"
              aria-label="选择界面缩放预设"
            >
              {UI_ZOOM_PRESETS.map((preset) => {
                const active = Math.abs(settings.uiZoom - preset) < 0.005
                return (
                  <button
                    key={preset}
                    type="button"
                    className={
                      active
                        ? `zoom-preset-btn active ${controlsCx('zoom-preset-btn')} ${controlsCx('active')}`
                        : `zoom-preset-btn ${controlsCx('zoom-preset-btn')}`
                    }
                    aria-pressed={active}
                    onClick={() => void update({ uiZoom: preset })}
                  >
                    {Math.round(preset * 100)}%
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
