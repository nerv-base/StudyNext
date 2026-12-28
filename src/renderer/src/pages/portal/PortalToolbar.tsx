import type { JSX } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Globe2,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal
} from 'lucide-react'
import type { OfficialEntry, PortalSecurityState, PortalState } from '@shared/types'
import { UNIPUS_PORTAL_PARTITION } from '@shared/constants'
import { createModuleCx } from '../../lib/css-modules'
import portalStyles from '../Portal.module.css'

const portalCx = createModuleCx(portalStyles)

type PillTone = 'loading' | 'danger' | 'ok' | 'idle' | 'platform'

const pillProps = (tone: PillTone) => ({
  className: portalCx('omnibox-pill', tone),
  'data-testid': 'omnibox-pill',
  'data-tone': tone
})

export interface PortalToolbarProps {
  state: PortalState
  security: PortalSecurityState | null
  isUnipus: boolean
  isLoading: boolean
  active: boolean
  busy: boolean
  loginLabel: string | null
  cleanUrl: string
  platformLabel: string
  showDownloads: boolean
  showTools: boolean
  activeDownloadCount: number
  unipusConnected: boolean
  onOpenAccountSettings?: (() => void) | undefined
  onClose: () => void
  onBack: () => void
  onForward: () => void
  onReload: () => void
  onOpenPlatform: (entryId: string) => void
  onToggleDownloads: () => void
  onToggleTools: () => void
  onOpenInBrowser: () => void
}

export interface PortalQuickEntriesProps {
  entries: readonly OfficialEntry[]
  activeEntryId: string | null
  busy: boolean
  onOpenEntry: (entry: OfficialEntry) => Promise<void>
}

export function PortalQuickEntries({
  entries,
  activeEntryId,
  busy,
  onOpenEntry
}: PortalQuickEntriesProps): JSX.Element {
  return (
    <div className={portalCx('studio-portal-quick-entries')}>
      {entries
        .filter((entry) => entry.enabled)
        .map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={portalCx('studio-action-pill', activeEntryId === entry.id && 'primary')}
            onClick={() => void onOpenEntry(entry)}
            disabled={busy}
          >
            <Globe2 size={12} /> {entry.label}
          </button>
        ))}
    </div>
  )
}

export function PortalToolbar({
  state,
  security,
  isUnipus,
  isLoading,
  active,
  busy,
  loginLabel,
  cleanUrl,
  platformLabel,
  showDownloads,
  showTools,
  activeDownloadCount,
  unipusConnected,
  onOpenAccountSettings,
  onClose,
  onBack,
  onForward,
  onReload,
  onOpenPlatform,
  onToggleDownloads,
  onToggleTools,
  onOpenInBrowser
}: PortalToolbarProps): JSX.Element {
  return (
    <div className={portalCx('studio-portal-bar')}>
      <button
        type="button"
        className={portalCx('portal-return-btn')}
        data-testid="portal-return-btn"
        onClick={onClose}
        title="返回 StudyNext（Esc）"
      >
        <ArrowLeft size={14} />
        <span>返回应用</span>
      </button>

      <span className={portalCx('studio-portal-sep')} aria-hidden="true" />

      <div className={portalCx('studio-portal-nav-group')} role="group" aria-label="页面导航">
        <button
          type="button"
          className={portalCx('studio-portal-icon')}
          onClick={onBack}
          disabled={!active || !state.canGoBack || busy}
          title="后退"
          aria-label="后退"
        >
          <ChevronLeft size={15} />
        </button>
        <button
          type="button"
          className={portalCx('studio-portal-icon')}
          onClick={onForward}
          disabled={!active || !state.canGoForward || busy}
          title="前进"
          aria-label="前进"
        >
          <ChevronRight size={15} />
        </button>
        <button
          type="button"
          className={portalCx('studio-portal-icon')}
          onClick={onReload}
          disabled={!active || busy}
          title="刷新页面"
          aria-label="刷新"
        >
          <RefreshCw size={13} className={isLoading ? 'spin' : undefined} />
        </button>
      </div>

      {unipusConnected ? (
        <div
          className={portalCx('studio-portal-platform-switch')}
          role="group"
          aria-label="平台快速切换"
        >
          <button
            type="button"
            className={portalCx('studio-portal-platform-item', !isUnipus && 'active')}
            onClick={() => onOpenPlatform('entry-home')}
            disabled={busy}
            title="切换到学习通官方页面"
          >
            学习通
          </button>
          <button
            type="button"
            className={portalCx('studio-portal-platform-item', isUnipus && 'active')}
            onClick={() => onOpenPlatform('entry-unipus-home')}
            disabled={busy}
            title="切换到 U校园官方页面"
          >
            U校园
          </button>
        </div>
      ) : null}

      {onOpenAccountSettings ? (
        <button type="button" className="text-link" onClick={onOpenAccountSettings}>
          账号与同步
        </button>
      ) : null}

      <div
        className={portalCx('studio-portal-omnibox')}
        title={state.url || `${platformLabel}隔离会话`}
      >
        <ShieldCheck
          size={13}
          className={portalCx(
            'omnibox-lock',
            (state.state === 'error' || state.state === 'blocked') && 'error'
          )}
        />
        {state.title ? <span className={portalCx('omnibox-title')}>{state.title}</span> : null}
        {state.title && cleanUrl ? <span className={portalCx('omnibox-sep')}>·</span> : null}
        <span className={portalCx('omnibox-url')}>
          {cleanUrl || `正在准备${platformLabel}官方页面…`}
        </span>
        {isLoading ? (
          <span {...pillProps('loading')}>加载中</span>
        ) : state.state === 'blocked' ? (
          <span {...pillProps('danger')}>已拦截</span>
        ) : state.state === 'error' ? (
          <span {...pillProps('danger')}>加载失败</span>
        ) : loginLabel ? (
          <span {...pillProps(loginLabel === '已登录' ? 'ok' : 'idle')}>{loginLabel}</span>
        ) : null}
        <span {...pillProps('platform')} title="当前内嵌视图运行的隔离分区">
          {isUnipus ? UNIPUS_PORTAL_PARTITION : (security?.partition ?? '隔离会话')}
        </span>
      </div>

      <div className={portalCx('studio-portal-actions')}>
        <button
          type="button"
          className={portalCx('studio-portal-btn', showDownloads && 'active')}
          onClick={onToggleDownloads}
          aria-expanded={showDownloads}
          title="下载管理器"
        >
          <Download size={13} />
          <span>下载</span>
          {activeDownloadCount > 0 ? (
            <span className={portalCx('studio-pill-badge')}>{activeDownloadCount}</span>
          ) : null}
        </button>

        <button
          type="button"
          className={portalCx('studio-portal-btn')}
          onClick={onOpenInBrowser}
          disabled={!active || busy}
          title="在系统默认浏览器中打开当前页面"
        >
          <ExternalLink size={13} />
          <span>浏览器打开</span>
        </button>

        <button
          type="button"
          className={portalCx('studio-portal-icon', showTools && 'active')}
          onClick={onToggleTools}
          aria-expanded={showTools}
          aria-label="页面入口与会话诊断"
          title="快捷入口与会话诊断"
        >
          <SlidersHorizontal size={14} />
        </button>
      </div>

      {isLoading ? (
        <span className={portalCx('studio-portal-progress')} aria-hidden="true" />
      ) : null}
    </div>
  )
}
