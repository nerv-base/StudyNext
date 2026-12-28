import type { JSX } from 'react'
import { AlertTriangle, Clock3 } from 'lucide-react'
import type { ChaoxingSessionStatus, SyncStatus } from '@shared/types'
import {
  isChaoxingSecurityBlocked,
  isDataFreshnessStale,
  isSecurityBlockedMessage,
  resolveLastCompleteSyncAt,
  summarizeSyncIssueDetail
} from '@shared/sync-feedback'
import { createModuleCx } from '../../lib/css-modules'
import { formatDateTime } from '../../lib/format'
import tasksStyles from './TasksPage.module.css'

const cx = createModuleCx(tasksStyles)

export interface TasksSyncState {
  syncFailed: boolean
  syncPartial: boolean
  syncExpired: boolean
  syncStale: boolean
  syncIssueDetail: string | null
  lastCompleteSyncAt: string | null
  securityBlocked: boolean
  isSyncing: boolean
}

export interface TasksSyncStateInput {
  syncStatus: SyncStatus | null
  chaoxing: ChaoxingSessionStatus | null
  dataUpdatedAt: string | null | undefined
  autoSyncError: string | null
  autoRefreshMinutes: number
  authenticated: boolean
}

/** 汇总作业页同步反馈：横幅与页头新鲜度胶囊共享同一份派生状态。 */
export function resolveTasksSyncState({
  syncStatus,
  chaoxing,
  dataUpdatedAt,
  autoSyncError,
  autoRefreshMinutes,
  authenticated
}: TasksSyncStateInput): TasksSyncState {
  const lastCompleteSyncAt =
    syncStatus && chaoxing
      ? resolveLastCompleteSyncAt(syncStatus, chaoxing)
      : (dataUpdatedAt ?? null)
  const syncIssueDetail = summarizeSyncIssueDetail(
    autoSyncError ?? syncStatus?.detail ?? chaoxing?.lastOutcomeDetail ?? chaoxing?.detail,
    100
  )
  const syncState = syncStatus?.state ?? null
  const isSyncing = syncState === 'syncing'
  const syncFailed = !isSyncing && (syncState === 'failure' || Boolean(autoSyncError))
  const syncPartial = !isSyncing && !syncFailed && syncState === 'partial'
  const syncExpired = !isSyncing && !syncFailed && chaoxing?.authState === 'expired'
  const syncStale =
    !isSyncing &&
    !syncFailed &&
    !syncPartial &&
    !syncExpired &&
    authenticated &&
    isDataFreshnessStale(lastCompleteSyncAt, autoRefreshMinutes)
  const securityBlocked =
    isChaoxingSecurityBlocked(chaoxing) ||
    isSecurityBlockedMessage(
      autoSyncError ?? syncStatus?.message ?? chaoxing?.message,
      syncIssueDetail
    )
  return {
    lastCompleteSyncAt,
    syncIssueDetail,
    isSyncing,
    syncFailed,
    syncPartial,
    syncExpired,
    syncStale,
    securityBlocked
  }
}

export interface TasksSyncBannerProps extends TasksSyncState {
  onConnectChaoxing?: (() => void) | undefined
  onQuickSync?: (() => void) | undefined
  onOpenChaoxingHome?: (() => void) | undefined
  onOpenChaoxingVerification?: (() => void) | undefined
}

/** 作业列表的同步状态提示条：失败 / 部分成功 / 登录过期 / 数据陈旧。 */
export function TasksSyncBanner({
  syncFailed,
  syncPartial,
  syncExpired,
  syncStale,
  syncIssueDetail,
  lastCompleteSyncAt,
  securityBlocked,
  isSyncing,
  onConnectChaoxing,
  onQuickSync,
  onOpenChaoxingHome,
  onOpenChaoxingVerification
}: TasksSyncBannerProps): JSX.Element | null {
  if (!syncFailed && !syncPartial && !syncExpired && !syncStale) return null
  return (
    <div
      className={cx('today-sync-strip', syncFailed ? 'tone-danger' : 'tone-warning')}
      role={syncFailed ? 'alert' : 'status'}
    >
      <div className={cx('today-sync-strip-main')}>
        <span className={cx('today-sync-strip-icon')} aria-hidden="true">
          {syncStale ? <Clock3 size={14} /> : <AlertTriangle size={14} />}
        </span>
        <strong className={cx('today-sync-strip-label')}>
          {syncFailed
            ? '最近同步失败，作业列表可能不是最新'
            : syncPartial
              ? '部分平台数据未更新'
              : syncExpired
                ? '学习通登录已过期'
                : '作业列表已较久未同步'}
        </strong>
        <span className={cx('today-sync-strip-detail')}>
          {syncFailed
            ? `${syncIssueDetail ? `${syncIssueDetail} · ` : ''}${lastCompleteSyncAt ? `保留上次完整同步（${formatDateTime(lastCompleteSyncAt)}）` : '尚未完成过完整同步'}`
            : syncPartial
              ? `${syncIssueDetail ? `${syncIssueDetail} · ` : ''}${lastCompleteSyncAt ? `上次完整同步：${formatDateTime(lastCompleteSyncAt)}` : '请以学习通官方页面为准'}`
              : syncExpired
                ? '本地已有作业仍可查看，重新登录后可恢复实时同步'
                : lastCompleteSyncAt
                  ? `上次完整同步于 ${formatDateTime(lastCompleteSyncAt)}，可能已有新作业或截止调整`
                  : ''}
        </span>
      </div>
      <div className={cx('today-sync-strip-actions')}>
        {securityBlocked && (onOpenChaoxingVerification || onOpenChaoxingHome) ? (
          <>
            <button
              type="button"
              className={cx('studio-strip-cta')}
              onClick={() => (onOpenChaoxingVerification ?? onOpenChaoxingHome)?.()}
            >
              去学习通处理验证
            </button>
            {onQuickSync ? (
              <button
                type="button"
                className="text-link"
                onClick={onQuickSync}
                disabled={isSyncing}
              >
                重试同步
              </button>
            ) : null}
          </>
        ) : syncExpired && onConnectChaoxing ? (
          <button type="button" className={cx('studio-strip-cta')} onClick={onConnectChaoxing}>
            重新登录
          </button>
        ) : onQuickSync ? (
          <button type="button" className="text-link" onClick={onQuickSync} disabled={isSyncing}>
            {syncFailed ? '重试同步' : '立即同步'}
          </button>
        ) : null}
      </div>
    </div>
  )
}
