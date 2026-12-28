import { useLayoutEffect, useMemo, useRef, useState, type JSX, type KeyboardEvent } from 'react'
import { Clock3, Download, FolderOpen, Plus, RefreshCw } from 'lucide-react'
import type { PortalDownload } from '@shared/types'
import { Button } from '../../ui/primitives'
import { createModuleCx } from '../../lib/css-modules'
import { formatDateTime, relativeTime } from '../../lib/format'
import type { TasksHubView } from '../Tasks'
import tasksStyles from './TasksPage.module.css'
import { measureActiveThumb, sameRect, type SliderRect } from './slider-utils'

/** 作业枢纽页签顺序：与仓内 tablist 按钮顺序严格一致，供方向键导航使用。 */
const HUB_TAB_VIEWS: readonly TasksHubView[] = ['list', 'records', 'exams', 'downloads']
const cx = createModuleCx(tasksStyles)

export interface TasksHubHeaderProps {
  hubView: TasksHubView
  onViewChange: (view: TasksHubView) => void
  examCount: number
  downloads: PortalDownload[]
  overdueCount: number
  overduePressed: boolean
  onToggleOverdue: () => void
  lastCompleteSyncAt: string | null
  syncFailed: boolean
  syncPartial: boolean
  syncExpired: boolean
  syncStale: boolean
  isSyncing: boolean
  authenticated: boolean
  onQuickSync?: (() => void) | undefined
  onCreate: () => void
  onOpenDownloadDirectory: () => void
}

/** 作业枢纽页头：视图页签（共享滑动指示器）、逾期直达、新鲜度胶囊与页级操作。 */
export function TasksHubHeader({
  hubView,
  onViewChange,
  examCount,
  downloads,
  overdueCount,
  overduePressed,
  onToggleOverdue,
  lastCompleteSyncAt,
  syncFailed,
  syncPartial,
  syncExpired,
  syncStale,
  isSyncing,
  authenticated,
  onQuickSync,
  onCreate,
  onOpenDownloadDirectory
}: TasksHubHeaderProps): JSX.Element {
  const hubTablistRef = useRef<HTMLDivElement>(null)
  const [hubSlider, setHubSlider] = useState<SliderRect | null>(null)
  const activeDownloadCount = useMemo(
    () => downloads.filter((item) => item.state === 'progressing').length,
    [downloads]
  )
  const failedDownloadCount = useMemo(
    () =>
      downloads.filter((item) => item.state === 'interrupted' || item.state === 'cancelled').length,
    [downloads]
  )

  // 视图分段器共享滑动指示器：useLayoutEffect + ResizeObserver 保证首帧与缩放都不越界。
  useLayoutEffect(() => {
    const root = hubTablistRef.current
    if (!root) return
    const measure = (): void => {
      const next = measureActiveThumb(root)
      setHubSlider((current) => (sameRect(current, next) ? current : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    for (const child of Array.from(root.children)) observer.observe(child)
    return () => observer.disconnect()
  }, [hubView, examCount, activeDownloadCount, failedDownloadCount, downloads.length])

  /**
   * WAI-ARIA Tabs 键盘模型：左右方向键循环切换，Home/End 跳首尾，焦点跟随选中项。
   * 不改变任何点击行为与测试选择器。
   */
  const handleHubTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const count = HUB_TAB_VIEWS.length
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % count
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + count) % count
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = count - 1
    }
    if (nextIndex === null) return
    event.preventDefault()
    const target = HUB_TAB_VIEWS[nextIndex]
    if (!target) return
    onViewChange(target)
    const buttons = hubTablistRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    buttons?.[nextIndex]?.focus()
  }

  return (
    <header className="studio-page-head">
      <div className={cx('studio-tasks-title-group')}>
        <h1 className="page-title">作业</h1>
        <div
          className={cx('tasks-hub-tabs', hubSlider && 'is-slider-ready')}
          role="tablist"
          aria-label="作业视图切换"
          ref={hubTablistRef}
        >
          <button
            type="button"
            role="tab"
            id="tasks-hub-tab-list"
            aria-controls="tasks-hub-panel"
            tabIndex={hubView === 'list' ? 0 : -1}
            aria-selected={hubView === 'list'}
            className={cx(hubView === 'list' && 'active')}
            onClick={() => onViewChange('list')}
            onKeyDown={(event) => handleHubTabKeyDown(event, 0)}
          >
            作业清单
          </button>
          <button
            type="button"
            role="tab"
            id="tasks-hub-tab-records"
            aria-controls="tasks-hub-panel"
            tabIndex={hubView === 'records' ? 0 : -1}
            aria-selected={hubView === 'records'}
            className={cx(hubView === 'records' && 'active')}
            onClick={() => onViewChange('records')}
            onKeyDown={(event) => handleHubTabKeyDown(event, 1)}
          >
            成绩与批语
          </button>
          <button
            type="button"
            role="tab"
            id="tasks-hub-tab-exams"
            aria-controls="tasks-hub-panel"
            tabIndex={hubView === 'exams' ? 0 : -1}
            aria-selected={hubView === 'exams'}
            className={cx(hubView === 'exams' && 'active')}
            onClick={() => onViewChange('exams')}
            onKeyDown={(event) => handleHubTabKeyDown(event, 2)}
          >
            考试安排{examCount > 0 ? ` (${examCount})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            id="tasks-hub-tab-downloads"
            aria-controls="tasks-hub-panel"
            tabIndex={hubView === 'downloads' ? 0 : -1}
            aria-selected={hubView === 'downloads'}
            className={cx(hubView === 'downloads' && 'active')}
            onClick={() => onViewChange('downloads')}
            onKeyDown={(event) => handleHubTabKeyDown(event, 3)}
          >
            <Download size={13} aria-hidden="true" />
            <span>下载管理</span>
            {activeDownloadCount > 0 ? (
              <span className={cx('tasks-downloads-tab-badge', 'is-active')}>
                {activeDownloadCount} 进行中
              </span>
            ) : failedDownloadCount > 0 ? (
              <>
                <span className={cx('tasks-downloads-tab-count')}>({downloads.length})</span>
                <span className={cx('tasks-downloads-tab-dot')} aria-hidden="true" />
              </>
            ) : downloads.length > 0 ? (
              <span className={cx('tasks-downloads-tab-count')}>({downloads.length})</span>
            ) : null}
          </button>
          {hubSlider ? (
            <span
              className={cx('tasks-hub-slider')}
              aria-hidden="true"
              style={{
                transform: `translate3d(${hubSlider.left}px, ${hubSlider.top}px, 0)`,
                width: `${hubSlider.width}px`,
                height: `${hubSlider.height}px`
              }}
            />
          ) : null}
        </div>
        {hubView === 'list' && overdueCount > 0 ? (
          <button
            type="button"
            className={cx('studio-overdue-hint')}
            data-testid="tasks-overdue-hint"
            aria-pressed={overduePressed}
            onClick={onToggleOverdue}
            title="点击直接筛选已逾期的未提交任务"
          >
            已逾期 {overdueCount}
          </button>
        ) : null}
        {hubView === 'list' && lastCompleteSyncAt && !syncFailed && !syncPartial && !syncExpired ? (
          <span
            className={cx('studio-freshness-pill', syncStale && 'warn')}
            title={`上次完整同步：${formatDateTime(lastCompleteSyncAt)}`}
          >
            <Clock3 size={11} aria-hidden="true" />
            {syncStale
              ? `已过 ${relativeTime(lastCompleteSyncAt).replace(/前$/, '')}未更新`
              : `更新于 ${relativeTime(lastCompleteSyncAt)}`}
          </span>
        ) : null}
      </div>
      {hubView === 'list' ? (
        <div className="header-actions">
          {onQuickSync && authenticated ? (
            <Button variant="secondary" size="sm" onClick={onQuickSync} disabled={isSyncing}>
              <RefreshCw size={13} className={isSyncing ? 'spin' : undefined} />
              {isSyncing ? '同步中…' : '刷新作业'}
            </Button>
          ) : null}
          {/* 只读工作区：保持可点击，由上层 openNewTaskEditor 给出诚实提示（不打开编辑器、不泄露 IPC 原文）。 */}
          <Button variant="primary" size="sm" onClick={onCreate}>
            <Plus size={14} /> 新建任务
          </Button>
        </div>
      ) : null}
      {hubView === 'downloads' ? (
        <div className="header-actions">
          <Button variant="secondary" size="sm" onClick={onOpenDownloadDirectory}>
            <FolderOpen size={13} /> 打开下载文件夹
          </Button>
        </div>
      ) : null}
    </header>
  )
}
