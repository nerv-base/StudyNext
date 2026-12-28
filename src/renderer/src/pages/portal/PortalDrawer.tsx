import type { JSX, RefObject } from 'react'
import { Globe2, Trash2, X } from 'lucide-react'
import type {
  OfficialEntry,
  PortalDownload,
  PortalSecurityState,
  PortalState,
  StudyNextApi
} from '@shared/types'
import { UNIPUS_PORTAL_PARTITION } from '@shared/constants'
import type { ToastKind } from '../../components/ToastStack'
import { createModuleCx } from '../../lib/css-modules'
import { openPortalDownloadDirectory } from '../../lib/download-directory'
import { errorMessage, formatBytes } from '../../lib/format'
import portalStyles from '../Portal.module.css'
import drawerStyles from './PortalDrawer.module.css'
import { PortalQuickEntries } from './PortalToolbar'

const portalCx = createModuleCx(portalStyles)
const drawerCx = createModuleCx(drawerStyles)

const NAV_ACTION_LABEL: Record<string, string> = {
  open: '打开',
  navigate: '跳转',
  blocked: '拦截',
  popup: '弹窗'
}

export interface PortalDownloadsDrawerProps {
  api: StudyNextApi
  downloads: PortalDownload[]
  activeDownloadCount: number
  readOnly: boolean
  notify: (kind: ToastKind, message: string) => void
  refreshDownloads: () => void
  onClose: () => void
}

export function PortalDownloadsDrawer({
  api,
  downloads,
  activeDownloadCount,
  readOnly,
  notify,
  refreshDownloads,
  onClose
}: PortalDownloadsDrawerProps): JSX.Element {
  return (
    <section className={drawerCx('studio-portal-drawer')} data-testid="portal-drawer">
      <div className={drawerCx('studio-portal-drawer-head')}>
        <div>
          <strong>下载管理</strong>
          <span>文件保存在系统下载目录 / StudyNext，携带当前隔离会话登录态。</span>
        </div>
        <div className={drawerCx('studio-portal-drawer-actions')}>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              void openPortalDownloadDirectory(api.portal, downloads)
                .then(() => notify('success', '已打开下载文件夹'))
                .catch((error: unknown) => notify('error', errorMessage(error)))
            }}
            title="在系统文件管理器中打开下载保存目录"
          >
            打开目录
          </button>
          <button
            type="button"
            className="text-link"
            disabled={readOnly || downloads.every((item) => item.state === 'progressing')}
            title="不删除本地文件"
            onClick={() => {
              void api.portal
                .clearDownloads()
                .then(refreshDownloads)
                .catch((error: unknown) => notify('error', errorMessage(error)))
            }}
          >
            清除全部已结束记录（{downloads.length - activeDownloadCount}）
          </button>
          <button
            type="button"
            className={portalCx('studio-portal-icon')}
            aria-label="关闭下载面板"
            onClick={onClose}
          >
            <X size={14} />
          </button>
        </div>
      </div>
      {downloads.length === 0 ? (
        <div className={drawerCx('studio-portal-drawer-empty')}>暂无下载任务。</div>
      ) : (
        <div className={drawerCx('portal-download-list')}>
          {downloads.map((item) => {
            const percent =
              item.totalBytes > 0
                ? Math.min(100, Math.round((item.receivedBytes / item.totalBytes) * 100))
                : null
            return (
              <div className={drawerCx('portal-download-row')} key={item.id}>
                <div className={drawerCx('portal-download-name')} title={item.filename}>
                  {item.filename}
                </div>
                <div className={drawerCx('portal-download-state')}>
                  {item.state === 'progressing'
                    ? percent === null
                      ? formatBytes(item.receivedBytes)
                      : `${percent}% · ${formatBytes(item.receivedBytes)} / ${formatBytes(item.totalBytes)}`
                    : item.state === 'completed'
                      ? `已完成 · ${formatBytes(item.receivedBytes)}`
                      : item.state === 'cancelled'
                        ? '已取消'
                        : '中断'}
                  {item.state !== 'progressing' &&
                  item.state !== 'completed' &&
                  item.failureReason ? (
                    <span className={drawerCx('portal-download-reason')} title={item.failureReason}>
                      {item.failureReason}
                    </span>
                  ) : null}
                </div>
                <div className={drawerCx('portal-download-actions')}>
                  {item.state === 'completed' ? (
                    <>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() =>
                          void api.portal
                            .openDownload(item.id)
                            .catch((error: unknown) => notify('error', errorMessage(error)))
                        }
                      >
                        打开
                      </button>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() =>
                          void api.portal
                            .revealDownload(item.id)
                            .catch((error: unknown) => notify('error', errorMessage(error)))
                        }
                      >
                        文件夹
                      </button>
                    </>
                  ) : item.state === 'progressing' ? (
                    <button
                      type="button"
                      className="text-link"
                      disabled={readOnly}
                      onClick={() =>
                        void api.portal
                          .cancelDownload(item.id)
                          .catch((error: unknown) => notify('error', errorMessage(error)))
                      }
                    >
                      取消
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="text-link"
                      disabled={readOnly}
                      onClick={() => {
                        void api.portal
                          .retryDownload(item.id)
                          .then(refreshDownloads)
                          .catch((error: unknown) => notify('error', errorMessage(error)))
                      }}
                    >
                      重试
                    </button>
                  )}
                  {item.state !== 'progressing' ? (
                    <button
                      type="button"
                      className={`text-link ${drawerCx('danger-link')}`}
                      disabled={readOnly}
                      onClick={() => {
                        void api.portal
                          .deleteDownload(item.id)
                          .then(refreshDownloads)
                          .catch((error: unknown) => notify('error', errorMessage(error)))
                      }}
                    >
                      删除
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

export interface PortalToolsDrawerProps {
  isUnipus: boolean
  security: PortalSecurityState | null
  platformLabel: string
  readOnly: boolean
  busy: boolean
  confirmClear: boolean
  setConfirmClear: (value: boolean) => void
  onLogout: () => void
  onClose: () => void
  visibleEntries: readonly OfficialEntry[]
  activeEntryId: string | null
  onOpenEntry: (entry: OfficialEntry) => Promise<void>
  navigationLog: PortalState['navigationLog']
  onClearNavigationLog: () => void
}

export function PortalToolsDrawer({
  isUnipus,
  security,
  platformLabel,
  readOnly,
  busy,
  confirmClear,
  setConfirmClear,
  onLogout,
  onClose,
  visibleEntries,
  activeEntryId,
  onOpenEntry,
  navigationLog,
  onClearNavigationLog
}: PortalToolsDrawerProps): JSX.Element {
  return (
    <section className={drawerCx('studio-portal-drawer')} data-testid="portal-drawer">
      <div className={drawerCx('studio-portal-drawer-head')}>
        <div>
          <strong>快捷入口与会话安全</strong>
          <span>
            隔离分区：
            {isUnipus
              ? UNIPUS_PORTAL_PARTITION
              : (security?.partition ?? 'persist:studynext-portal')}{' '}
            · 仅允许{platformLabel}官方及可信校园域名
          </span>
        </div>
        <div className={drawerCx('studio-portal-drawer-actions')}>
          {isUnipus ? (
            <span className={drawerCx('studio-portal-drawer-note')}>
              U校园 会话请在「设置 → U校园 AI 版」中退出或清理。
            </span>
          ) : confirmClear ? (
            <>
              <button
                type="button"
                className={`btn ${portalCx('small', 'danger')}`}
                onClick={onLogout}
                disabled={busy}
              >
                确认退出登录
              </button>
              <button
                type="button"
                className={`btn ${portalCx('small')}`}
                onClick={() => setConfirmClear(false)}
              >
                取消
              </button>
            </>
          ) : (
            <button
              type="button"
              className={`btn ${portalCx('small')}`}
              disabled={readOnly}
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={12} /> 退出登录 / 切换账号
            </button>
          )}
          <button
            type="button"
            className={portalCx('studio-portal-icon')}
            aria-label="关闭工具面板"
            onClick={onClose}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <PortalQuickEntries
        entries={visibleEntries}
        activeEntryId={activeEntryId}
        busy={busy}
        onOpenEntry={onOpenEntry}
      />

      {navigationLog.length > 0 ? (
        <div className={drawerCx('studio-portal-log')}>
          <div className={drawerCx('studio-portal-log-head')}>
            <span>最近跳转（{navigationLog.length}）</span>
            <button type="button" className="text-link" onClick={onClearNavigationLog}>
              清空记录
            </button>
          </div>
          {navigationLog.slice(0, 6).map((item) => (
            <div className={drawerCx('portal-audit-row', !item.allowed && 'blocked')} key={item.id}>
              <span className={drawerCx('portal-audit-action')}>
                {NAV_ACTION_LABEL[item.action] ?? item.action}
              </span>
              <span className={drawerCx('portal-audit-url')} title={item.displayUrl}>
                {item.displayUrl}
              </span>
              <span className={drawerCx('portal-audit-state')}>
                {item.allowed ? '允许' : `拦截：${item.reason ?? '未授权'}`}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  )
}

export interface PortalPlaceholderProps {
  stageRef: RefObject<HTMLDivElement | null>
  activeEntryLabel: string | undefined
  title: string
  platformLabel: string
  isLoading: boolean
}

export function PortalPlaceholder({
  stageRef,
  activeEntryLabel,
  title,
  platformLabel,
  isLoading
}: PortalPlaceholderProps): JSX.Element {
  return (
    <div className={portalCx('studio-portal-stage')} ref={stageRef}>
      <div className={portalCx('portal-placeholder')}>
        <Globe2 size={24} />
        <div className={portalCx('portal-placeholder-title')}>
          {activeEntryLabel ?? title ?? `${platformLabel}官方页面`}
        </div>
        <div className={portalCx('portal-placeholder-sub')}>
          {isLoading ? `正在加载${platformLabel}官方页面…` : '页面视图准备就绪'}
        </div>
      </div>
    </div>
  )
}
