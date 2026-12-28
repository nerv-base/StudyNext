import { useLayoutEffect, useRef, useState, type JSX } from 'react'
import { RotateCcw, Search } from 'lucide-react'
import type { Course, Task, TaskPriority } from '@shared/types'
import type { TaskDeadlineFilter, TaskSortMode, TaskStatusFilter } from '@shared/task-workflow'
import { SourceFilterPills } from '../../components/SourceBadges'
import { createModuleCx } from '../../lib/css-modules'
import type { SourceFilter } from '../../lib/platform-filter'
import { measureActiveThumb, sameRect, type SliderRect } from './slider-utils'
import styles from './TasksFilterDock.module.css'

const cx = createModuleCx(styles)

export interface TasksStatusTab {
  value: TaskStatusFilter
  label: string
  count: number
}

export interface TasksDeadlinePill {
  value: TaskDeadlineFilter
  label: string
  count: number
  tone?: 'tone-danger' | 'tone-warning' | 'tone-accent' | undefined
}

export interface TasksFilterDockProps {
  tasks: readonly Task[]
  courses: readonly Course[]
  courseLabel: (course: Course) => string
  tabs: readonly TasksStatusTab[]
  deadlinePills: readonly TasksDeadlinePill[]
  status: TaskStatusFilter
  deadlineFilter: TaskDeadlineFilter
  query: string
  courseId: string
  priority: TaskPriority | 'all'
  sortMode: TaskSortMode
  sourceFilter: SourceFilter
  showSourceFilter: boolean
  hasActiveFilters: boolean
  onStatusChange: (next: TaskStatusFilter) => void
  onDeadlineChange: (next: TaskDeadlineFilter) => void
  onQueryChange: (next: string) => void
  onCourseChange: (next: string) => void
  onPriorityChange: (next: TaskPriority | 'all') => void
  onSortModeChange: (next: TaskSortMode) => void
  onSourceFilterChange: (next: SourceFilter) => void
  onReset: () => void
}

/** 作业筛选坞：状态分段器（共享滑动指示器）+ 截止快筛 + 搜索 / 课程 / 优先级 / 排序 / 来源。 */
export function TasksFilterDock({
  tasks,
  courses,
  courseLabel,
  tabs,
  deadlinePills,
  status,
  deadlineFilter,
  query,
  courseId,
  priority,
  sortMode,
  sourceFilter,
  showSourceFilter,
  hasActiveFilters,
  onStatusChange,
  onDeadlineChange,
  onQueryChange,
  onCourseChange,
  onPriorityChange,
  onSortModeChange,
  onSourceFilterChange,
  onReset
}: TasksFilterDockProps): JSX.Element {
  const statusTabsRef = useRef<HTMLDivElement>(null)
  const [statusSlider, setStatusSlider] = useState<SliderRect | null>(null)

  // 状态筛选分段条共享滑动指示器：换行/缩放时自动重测，且不越界。
  useLayoutEffect(() => {
    const root = statusTabsRef.current
    if (!root) return
    const measure = (): void => {
      const next = measureActiveThumb(root)
      setStatusSlider((current) => (sameRect(current, next) ? current : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    for (const child of Array.from(root.children)) observer.observe(child)
    return () => observer.disconnect()
  }, [status, tabs.length])

  return (
    <div className={cx('task-filter-dock', 'tasks-control-dock')}>
      {/* 上层主带：状态分段器 + 紧凑内联截止快筛，两层筛选坞瘦身为一条无缝控件带。 */}
      <div className={cx('tasks-dock-primary')}>
        <div
          className={cx('b2-status-tabs', statusSlider ? 'is-slider-ready' : '')}
          role="group"
          aria-label="按状态筛选"
          ref={statusTabsRef}
        >
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={cx(
                status === tab.value && 'active',
                tab.count === 0 && status !== tab.value && 'is-zero'
              )}
              aria-pressed={status === tab.value}
              onClick={() => onStatusChange(tab.value)}
            >
              <span>{tab.label}</span>
              <span className={cx('b2-tab-count')} data-testid="tasks-tab-count">
                {tab.count}
              </span>
            </button>
          ))}
          {statusSlider ? (
            <span
              className={cx('tasks-status-slider')}
              aria-hidden="true"
              style={{
                transform: `translate3d(${statusSlider.left}px, ${statusSlider.top}px, 0)`,
                width: `${statusSlider.width}px`,
                height: `${statusSlider.height}px`
              }}
            />
          ) : null}
        </div>
        {tasks.length > 0 ? (
          <div className={cx('n7-ddl-pills')} role="group" aria-label="按截止时间筛选">
            {deadlinePills.map((pill) => (
              <button
                key={pill.value}
                type="button"
                className={cx(
                  'n7-ddl-pill',
                  pill.tone,
                  deadlineFilter === pill.value && 'active',
                  pill.count === 0 && deadlineFilter !== pill.value && 'is-zero'
                )}
                aria-pressed={deadlineFilter === pill.value}
                onClick={() => onDeadlineChange(pill.value)}
              >
                <span>{pill.label}</span>
                <strong>{pill.count}</strong>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* 下层轻搜索带：透明浅融合栏位，不再套白卡片。 */}
      <section className={cx('b2-task-toolbar', 'tasks-dock-secondary')} aria-label="任务筛选">
        <div className={cx('b2-task-filters')}>
          <label className={`search-box ${cx('dock-search-box')}`}>
            <Search />
            <input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="搜索任务标题或备注"
              aria-label="搜索任务"
            />
          </label>
          <select
            className={`select ${cx('dock-select')}`}
            value={courseId}
            onChange={(event) => onCourseChange(event.target.value)}
            aria-label="按课程筛选"
          >
            <option value="all">全部课程</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {courseLabel(course)}
              </option>
            ))}
          </select>
          <select
            className={`select ${cx('dock-select')}`}
            value={priority}
            onChange={(event) => onPriorityChange(event.target.value as TaskPriority | 'all')}
            aria-label="按优先级筛选"
          >
            <option value="all">全部优先级</option>
            <option value="high">高优先级</option>
            <option value="medium">普通</option>
            <option value="low">低优先级</option>
          </select>
          <select
            className={`select ${cx('dock-select')}`}
            value={sortMode}
            onChange={(event) => onSortModeChange(event.target.value as TaskSortMode)}
            aria-label="排序方式"
          >
            <option value="due">按 DDL 排序</option>
            <option value="priority">按优先级排序</option>
            <option value="created">按创建时间排序</option>
          </select>
          {showSourceFilter ? (
            <SourceFilterPills items={tasks} value={sourceFilter} onChange={onSourceFilterChange} />
          ) : null}
          {hasActiveFilters ? (
            <button type="button" className={cx('n7-reset-filters')} onClick={onReset}>
              <RotateCcw size={12} /> 清除全部筛选
            </button>
          ) : null}
        </div>
      </section>
    </div>
  )
}
