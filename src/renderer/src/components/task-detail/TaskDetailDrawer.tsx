import { ChevronRight, History } from 'lucide-react'
import type { Task, TaskChange } from '@shared/types'
import { dataSourceLabel } from '@shared/platform-connector'
import { formatDateTime } from '../../lib/format'
import { createModuleCx } from '../../lib/css-modules'
import { Badge, Button } from '../../ui/primitives'
import { platformStatusTone } from '../../ui/status'
import sectionStyles from './TaskDetailSections.module.css'
import styles from './TaskDetail.module.css'

const cx = createModuleCx(styles, sectionStyles)

function withLegacyClass(legacyName: string, moduleClass: string): string {
  return `${legacyName} ${moduleClass}`
}

interface TaskDetailDrawerProps {
  task: Task
  done: boolean
  platformLabel: string
  history: TaskChange[]
  historyState: 'loading' | 'ready' | 'error'
  onRetryHistory: () => void
}

export function TaskDetailDrawer({
  task,
  done,
  platformLabel,
  history,
  historyState,
  onRetryHistory
}: TaskDetailDrawerProps) {
  const sourceLabel =
    task.source === 'demo'
      ? '演示数据'
      : task.source === 'manual'
        ? '手动创建'
        : task.source === 'import'
          ? '本地学习快照'
          : task.source === 'unipus'
            ? 'U校园 Web Session'
            : task.source === 'chaoxing'
              ? '学习通 Web Session'
              : `${dataSourceLabel(task.source)} 只读同步`

  return (
    <details className={cx('b2-more-drawer')}>
      <summary
        className={withLegacyClass('b2-more-summary', cx('b2-more-summary'))}
        data-testid="task-detail-more-summary"
      >
        <ChevronRight size={13} className={cx('b2-more-chevron')} aria-hidden="true" />
        <span>
          更多信息与变更记录
          {historyState === 'ready' && history.length > 0 ? `（${history.length} 条）` : ''}
        </span>
      </summary>

      <div className={cx('b2-more-body')}>
        <div className={cx('b2-detail-state-grid')} aria-label="任务状态详情">
          <div
            className={withLegacyClass('b2-state-panel', cx('b2-state-panel'))}
            data-testid="task-detail-state-panel"
          >
            <span className={cx('b2-state-label')}>平台状态</span>
            <div className={cx('b2-state-value')}>
              <Badge tone={platformStatusTone(task.platformStatusKind)}>{platformLabel}</Badge>
              {task.platformStatus && task.platformStatus !== platformLabel ? (
                <span className={cx('b2-state-raw')}>原文：{task.platformStatus}</span>
              ) : null}
            </div>
          </div>
          <div
            className={withLegacyClass('b2-state-panel', cx('b2-state-panel'))}
            data-testid="task-detail-state-panel"
          >
            <span className={cx('b2-state-label')}>本地状态</span>
            <div className={cx('b2-state-value')}>
              <Badge tone={done ? 'success' : 'neutral'}>{done ? '已完成' : '未完成'}</Badge>
              <span className={cx('b2-state-raw')}>
                {task.completionSource === 'platform'
                  ? '平台同步'
                  : task.completionSource === 'local'
                    ? '本地标记'
                    : '未标记'}
              </span>
            </div>
          </div>
        </div>

        <div className={cx('b2-more-meta')}>
          <span>数据来源：{sourceLabel}</span>
          <span>创建于 {formatDateTime(task.createdAt)}</span>
          {task.externalId ? (
            <span className={cx('b2-more-id')}>
              外部标识：<code>{task.externalId}</code>
            </span>
          ) : null}
        </div>

        <div className={cx('b2-history-block')}>
          <div className={cx('b2-history-head')}>
            <span className={cx('b2-history-label')}>
              <History size={12} aria-hidden="true" /> 最近变更
            </span>
            {historyState === 'error' ? (
              <Button variant="secondary" size="sm" onClick={onRetryHistory}>
                重试
              </Button>
            ) : null}
          </div>
          {historyState === 'loading' ? (
            <p className={cx('b2-history-state')}>正在读取变更历史…</p>
          ) : historyState === 'error' ? (
            <p className={cx('b2-history-state', 'is-error')}>变更历史读取失败。</p>
          ) : history.length === 0 ? (
            <p className={cx('b2-history-state')}>暂无变更记录。</p>
          ) : (
            <div className={cx('b2-history-list')}>
              {history.slice(0, 6).map((change) => (
                <div className={cx('b2-history-row')} key={change.id}>
                  <span>{formatDateTime(change.changedAt)}</span>
                  <span>{change.summary}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </details>
  )
}
