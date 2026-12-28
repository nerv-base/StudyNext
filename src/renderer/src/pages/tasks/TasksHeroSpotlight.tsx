import type { CSSProperties, JSX } from 'react'
import { Clock3, ExternalLink } from 'lucide-react'
import type { Course, Task } from '@shared/types'
import { formatRemainingCompact } from '@shared/domain'
import { getTaskPortalAction, isPlatformTask } from '@shared/task-state'
import { formatUnknownDueLabel, isTaskActionableOverdue } from '@shared/task-workflow'
import { formatMidnightBoundaryHint } from '@shared/today-schedule'
import { createModuleCx } from '../../lib/css-modules'
import { ddlBurnDown, formatDueAt } from '../../lib/format'
import { Button, DdlBurnLine } from '../../ui/primitives'
import heroStyles from './TasksHero.module.css'

const cx = createModuleCx(heroStyles)

export interface TasksHeroSpotlightProps {
  task: Task
  course: Course | null
  courseLabel: (course: Course) => string
  sameDuePeers: number
  now: Date
  onOpen: (task: Task) => void
  onOpenInPortal?: ((task: Task) => void) | undefined
}

/** 「下一步优先」聚光灯：只在当前筛选范围内仍有可执行待交任务时渲染。 */
export function TasksHeroSpotlight({
  task,
  course,
  courseLabel,
  sameDuePeers,
  now,
  onOpen,
  onOpenInPortal
}: TasksHeroSpotlightProps): JSX.Element {
  const overdue = isTaskActionableOverdue(task, now)
  const dueLabel = formatDueAt(task.dueAt)
  const midnightHint = formatMidnightBoundaryHint(task.dueAt)
  const portal = getTaskPortalAction(task, course)
  return (
    <div
      className={cx('n7-ddl-next', overdue && 'is-overdue')}
      data-testid="tasks-next-spotlight"
      style={course?.color ? ({ '--focus-accent': course.color } as CSSProperties) : undefined}
    >
      <div className={cx('n7-ddl-next-main')}>
        <span className={cx('n7-ddl-next-icon')} aria-hidden="true">
          <Clock3 size={17} />
        </span>
        <div className={cx('n7-ddl-next-copy')}>
          <div className={cx('n7-ddl-next-kicker-row')}>
            <span className={cx('n7-ddl-next-tag')}>{overdue ? '优先补交' : '下一步优先'}</span>
            <span className={cx('n7-ddl-next-meta')}>
              {course ? (
                <span
                  className={cx('today-course-dot')}
                  style={{ background: course.color }}
                  aria-hidden="true"
                />
              ) : null}
              <span>{course ? courseLabel(course) : '未关联课程'}</span>
            </span>
          </div>
          <button
            type="button"
            className={cx('n7-ddl-next-title')}
            data-testid="tasks-next-title"
            onClick={() => onOpen(task)}
            title={task.title}
          >
            {task.title}
          </button>
        </div>
      </div>
      <div className={cx('n7-ddl-next-when')}>
        <span className={cx('n7-ddl-next-countdown')} title={dueLabel || undefined}>
          <DdlBurnLine burn={ddlBurnDown(task, now)} />
          {dueLabel ? formatRemainingCompact(task.dueAt, now) : '无截止时间'}
        </span>
        {dueLabel ? (
          <span className={cx('n7-ddl-next-due')}>
            {dueLabel}
            {midnightHint ? (
              <span className={cx('n7-ddl-next-midnight')} title={midnightHint.fullHint}>
                {midnightHint.shortHint}
              </span>
            ) : null}
          </span>
        ) : (
          <span className={cx('n7-ddl-next-due', 'is-unknown')}>{formatUnknownDueLabel(task)}</span>
        )}
        {sameDuePeers > 0 ? (
          <span className={cx('n7-ddl-next-peers')}>另有 {sameDuePeers} 项同期截止</span>
        ) : null}
      </div>
      <div className={cx('n7-ddl-next-actions')}>
        <Button variant="primary" size="sm" onClick={() => onOpen(task)}>
          详情
        </Button>
        {onOpenInPortal && (isPlatformTask(task) || portal.target) ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onOpenInPortal(task)}
            disabled={portal.disabled}
            aria-disabled={portal.disabled}
            title={portal.title}
          >
            {portal.label} <ExternalLink size={11} />
          </Button>
        ) : null}
      </div>
    </div>
  )
}
