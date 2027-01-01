import { useEffect, useState, type JSX } from 'react'
import {
  Compass,
  Download,
  ExternalLink,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings as SettingsIcon,
  Sun,
  ZoomIn
} from 'lucide-react'
import type { ThemeMode } from '@shared/types'
import { UI_ZOOM_MAX, UI_ZOOM_MIN, UI_ZOOM_PRESETS, UI_ZOOM_STEP } from '@shared/constants'
import { createModuleCx } from '../lib/css-modules'
import { formatShortcutLabel } from '../lib/platform'
import menuStyles from './TopbarMenus.module.css'
import popoverStyles from './TopbarPopovers.module.css'

const menuCx = createModuleCx(menuStyles, popoverStyles)

export function SidebarAccountAvatar({
  src,
  name
}: {
  src: string | null | undefined
  name: string | null | undefined
}): JSX.Element {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  if (src && !failed) {
    return (
      <img
        className={menuCx('sidebar-avatar')}
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <span className={menuCx('sidebar-avatar', 'fallback')}>{name?.trim().slice(0, 1) || '学'}</span>
  )
}

export interface TopbarZoomMenuProps {
  uiZoom: number
  open: boolean
  menuRef: React.MutableRefObject<HTMLDivElement | null>
  onToggleOpen: () => void
  onSetUiZoom: (nextZoom: number) => void
  /** 当前运行平台；缺省按 win32 处理。 */
  platform?: string
}

export function TopbarZoomMenu({
  uiZoom,
  open,
  menuRef,
  onToggleOpen,
  onSetUiZoom,
  platform
}: TopbarZoomMenuProps): JSX.Element {
  const zoomTitle = `调整界面缩放比例（${formatShortcutLabel('Ctrl + / Ctrl - / Ctrl 0', platform)}）`
  const zoomHint = `快捷键 ${formatShortcutLabel('Ctrl - / Ctrl + / Ctrl 0', platform)}`
  return (
    <div className={menuCx('titlebar-zoom-wrap')} ref={menuRef}>
      <button
        type="button"
        data-testid="zoom-trigger"
        className={
          open || Math.abs(uiZoom - 1) > 0.005
            ? menuCx('titlebar-zoom-trigger', 'active')
            : menuCx('titlebar-zoom-trigger')
        }
        onClick={onToggleOpen}
        aria-label={`界面缩放比例 ${Math.round(uiZoom * 100)}%`}
        aria-expanded={open}
        title={zoomTitle}
      >
        <ZoomIn size={11} />
        <span>{Math.round(uiZoom * 100)}%</span>
      </button>
      {open ? (
        <div
          className={menuCx('titlebar-zoom-popover')}
          data-testid="zoom-popover"
          role="dialog"
          aria-label="调整界面缩放比例"
        >
          <div className={menuCx('titlebar-zoom-head')}>
            <span>界面缩放</span>
            <button
              type="button"
              className={menuCx('titlebar-zoom-reset')}
              disabled={Math.abs(uiZoom - 1) < 0.005}
              onClick={() => onSetUiZoom(1)}
            >
              <RotateCcw size={11} /> 100%
            </button>
          </div>
          <div className={menuCx('titlebar-zoom-stepper')}>
            <button
              type="button"
              className={menuCx('zoom-step-btn')}
              aria-label="缩小界面"
              disabled={uiZoom <= UI_ZOOM_MIN + 0.001}
              onClick={() => onSetUiZoom(uiZoom - UI_ZOOM_STEP)}
            >
              <Minus size={12} />
            </button>
            <strong className={menuCx('titlebar-zoom-value')}>{Math.round(uiZoom * 100)}%</strong>
            <button
              type="button"
              className={menuCx('zoom-step-btn')}
              aria-label="放大界面"
              disabled={uiZoom >= UI_ZOOM_MAX - 0.001}
              onClick={() => onSetUiZoom(uiZoom + UI_ZOOM_STEP)}
            >
              <Plus size={12} />
            </button>
          </div>
          <div className={menuCx('titlebar-zoom-presets')}>
            {UI_ZOOM_PRESETS.map((preset) => {
              const active = Math.abs(uiZoom - preset) < 0.005
              return (
                <button
                  key={preset}
                  type="button"
                  data-testid="zoom-preset-btn"
                  className={menuCx('zoom-preset-btn', active && 'active')}
                  aria-pressed={active}
                  onClick={() => onSetUiZoom(preset)}
                >
                  {Math.round(preset * 100)}%
                </button>
              )
            })}
          </div>
          <div className={menuCx('titlebar-zoom-hint')}>{zoomHint}</div>
        </div>
      ) : null}
    </div>
  )
}

export interface TopbarSecondaryAccount {
  label: string
  /** 连接态：`idle` 表示已配置但尚未登录（区别于会话过期的 `expired`）。 */
  status: 'connected' | 'expired' | 'idle'
  detail: string | null
  onOpenPortal: () => void
  onRelogin: () => void
  onOpenSettings: () => void
  /** 状态胶囊文案（默认「已连接」/「已过期」/「未登录」）。 */
  statusLabel?: string | undefined
  /** 已连接时的入口文案（默认「打开 U校园」）。 */
  openLabel?: string | undefined
  /** 未连接时的入口文案（默认「重新登录」）。 */
  reloginLabel?: string | undefined
  /** 设置入口文案（默认「平台设置」）。 */
  settingsLabel?: string | undefined
}

export interface TopbarAccountMenuProps {
  open: boolean
  menuRef: React.MutableRefObject<HTMLDivElement | null>
  authenticated: boolean
  avatarUrl: string | null | undefined
  displayName: string | null | undefined
  accountName: string
  accountSchool: string
  accountId: string | null
  theme: ThemeMode
  accountBusy: boolean
  onToggleOpen: () => void
  onStartLogin: () => void
  onLogout: () => void
  onOpenDownloads: () => void
  onOpenQuickStart?: (() => void) | undefined
  /** 打开「问题反馈与提 Issue」弹窗。 */
  onOpenFeedback?: (() => void) | undefined
  onToggleTheme: () => void
  onOpenExternalHome: () => void
  onDeepSyncChaoxing?: (() => void) | undefined
  syncingChaoxing?: boolean | undefined
  /** 已接入的第三方平台（仅在已接入时传入），渲染在账号菜单底部。 */
  secondary?: TopbarSecondaryAccount | undefined
  /** 多个已接入的第三方平台（如 U校园 + 教务系统）；与 `secondary` 同时存在时依次渲染。 */
  secondaryAccounts?: readonly TopbarSecondaryAccount[] | undefined
}

const SECONDARY_STATUS_LABEL: Record<TopbarSecondaryAccount['status'], string> = {
  connected: '已连接',
  expired: '已过期',
  idle: '未登录'
}

const SECONDARY_STATUS_TONE: Record<TopbarSecondaryAccount['status'], string> = {
  connected: 'ok',
  expired: 'warn',
  idle: 'idle'
}

function SecondaryAccountBlock({ account }: { account: TopbarSecondaryAccount }): JSX.Element {
  const connected = account.status === 'connected'
  return (
    <div className={menuCx('studio-popover-secondary')}>
      <div className={menuCx('studio-popover-divider')} />
      <div className={menuCx('studio-popover-secondary-head')}>
        <span className={menuCx('studio-popover-secondary-name')}>{account.label}</span>
        <span className={menuCx('studio-popover-status', SECONDARY_STATUS_TONE[account.status])}>
          {account.statusLabel ?? SECONDARY_STATUS_LABEL[account.status]}
        </span>
      </div>
      {account.detail ? (
        <div className={menuCx('studio-popover-secondary-detail')}>{account.detail}</div>
      ) : null}
      <div className={menuCx('studio-popover-secondary-actions')}>
        {connected ? (
          <button
            type="button"
            className={menuCx('studio-popover-item')}
            data-testid="popover-item"
            onClick={account.onOpenPortal}
          >
            <ExternalLink size={13} />
            <span>{account.openLabel ?? '打开 U校园'}</span>
          </button>
        ) : (
          <button
            type="button"
            className={menuCx('studio-popover-item')}
            data-testid="popover-item"
            onClick={account.onRelogin}
          >
            <LogIn size={13} />
            <span>{account.reloginLabel ?? '重新登录'}</span>
          </button>
        )}
        <button
          type="button"
          className={menuCx('studio-popover-item')}
          data-testid="popover-item"
          onClick={account.onOpenSettings}
        >
          <SettingsIcon size={13} />
          <span>{account.settingsLabel ?? '平台设置'}</span>
        </button>
      </div>
    </div>
  )
}

export function TopbarAccountMenu({
  open,
  menuRef,
  authenticated,
  avatarUrl,
  displayName,
  accountName,
  accountSchool,
  accountId,
  theme,
  accountBusy,
  onToggleOpen,
  onStartLogin,
  onLogout,
  onOpenDownloads,
  onOpenQuickStart,
  onOpenFeedback,
  onToggleTheme,
  onOpenExternalHome,
  onDeepSyncChaoxing,
  syncingChaoxing,
  secondary,
  secondaryAccounts
}: TopbarAccountMenuProps): JSX.Element {
  return (
    <div className={menuCx('studio-account-wrap')} ref={menuRef}>
      <button
        type="button"
        className={menuCx('studio-account-btn')}
        data-testid="account-menu-btn"
        onClick={onToggleOpen}
        aria-label={authenticated ? `学习通账号 ${accountName}` : '学习通账号菜单'}
        aria-expanded={open}
      >
        <SidebarAccountAvatar
          src={authenticated ? avatarUrl : null}
          name={authenticated ? displayName : null}
        />
        <span className={menuCx('studio-account-label')}>
          {authenticated ? accountName : '未登录'}
        </span>
      </button>

      {open ? (
        <div className={menuCx('studio-account-popover')} data-testid="account-popover">
          <div className={menuCx('studio-account-profile')}>
            <SidebarAccountAvatar
              src={authenticated ? avatarUrl : null}
              name={authenticated ? displayName : null}
            />
            <div className={menuCx('studio-account-profile-copy')}>
              <strong>{authenticated ? accountName : '未登录学习通'}</strong>
              <span>
                {authenticated
                  ? [accountSchool, accountId].filter(Boolean).join(' · ')
                  : '登录后自动同步课程、作业与课件'}
              </span>
            </div>
          </div>

          <div className={menuCx('studio-popover-actions')}>
            <button
              type="button"
              className={menuCx('studio-popover-item')}
              data-testid="popover-item"
              onClick={authenticated ? onLogout : onStartLogin}
              disabled={accountBusy}
            >
              {authenticated ? <LogOut size={13} /> : <LogIn size={13} />}
              <span>{authenticated ? '退出登录 / 切换账号' : '登录学习通'}</span>
            </button>
            {authenticated && onDeepSyncChaoxing ? (
              <button
                type="button"
                className={menuCx('studio-popover-item')}
                data-testid="topbar-deep-sync"
                disabled={accountBusy || syncingChaoxing}
                title="忽略缓存，完整重拉课表、全部课程章节、资料与历史作业"
                onClick={() => {
                  onToggleOpen()
                  onDeepSyncChaoxing()
                }}
              >
                <RefreshCw size={13} />
                <span>深度全量刷新学习通</span>
              </button>
            ) : null}
            <div className={menuCx('studio-popover-divider')} />
            <button
              type="button"
              className={menuCx('studio-popover-item')}
              data-testid="popover-item"
              onClick={onOpenDownloads}
            >
              <Download size={13} />
              <span>下载管理</span>
            </button>
            {onOpenQuickStart ? (
              <button
                type="button"
                className={menuCx('studio-popover-item')}
                data-testid="popover-item"
                onClick={onOpenQuickStart}
              >
                <Compass size={13} />
                <span>快速开始指南</span>
              </button>
            ) : null}
            {onOpenFeedback ? (
              <button
                type="button"
                className={menuCx('studio-popover-item')}
                data-testid="popover-item"
                onClick={onOpenFeedback}
              >
                <MessageSquarePlus size={13} />
                <span>反馈问题 / 提 Issue</span>
              </button>
            ) : null}
            <button
              type="button"
              className={menuCx('studio-popover-item')}
              data-testid="popover-item"
              onClick={onToggleTheme}
            >
              {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
              <span>
                切换主题（当前：
                {theme === 'system' ? '跟随系统' : theme === 'dark' ? '深色' : '浅色'}）
              </span>
            </button>
            <button
              type="button"
              className={menuCx('studio-popover-item')}
              data-testid="popover-item"
              onClick={onOpenExternalHome}
            >
              <ExternalLink size={13} />
              <span>在浏览器打开学习通</span>
            </button>
          </div>

          {secondary ? <SecondaryAccountBlock account={secondary} /> : null}
          {secondaryAccounts?.map((account) => (
            <SecondaryAccountBlock key={account.label} account={account} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
