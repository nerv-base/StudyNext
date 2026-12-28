import type { JSX } from 'react'
import {
  Archive,
  ArchiveRestore,
  Bell,
  Check,
  Clock3,
  ExternalLink,
  MessageSquareText,
  NotebookPen,
  Paperclip,
  Pencil,
  Trash2
} from 'lucide-react'
import type { Course, HomeworkDraftSummary, Task } from '@shared/types'
import { TASK_KIND_LABEL } from '@shared/constants'
import {
  canArchiveOverdueTask,
  formatDraftSummaryLabel,
  getTaskPortalAction,
  getTaskScoreView,
  getTaskStatusView,
  isPlatformTask,
  isTaskActionable,
  isTaskClosedOrArchived
} from '@shared/task-state'
import {
  formatTaskRowDueCaption,
  formatUnknownDueLabel,
  isTaskActionableOverdue,
  isTaskCompleted,
  parseNormalizedScore
} from '@shared/task-workflow'
import { formatMidnightBoundaryHint } from '@shared/today-schedule'
import { ddlBurnDown, formatDueAt, priorityLabel } from '../../lib/format'
import { Badge, DdlBurnLine, TaskCheckMark } from '../../ui/primitives'
import { platformStatusTone } from '../../ui/status'
import { SourcePill } from '../../components/SourceBadges'
import { READ_ONLY_WORKSPACE_HINT } from '../../lib/workspace-capabilities'
import { createModuleCx } from '../../lib/css-modules'
import styles from './TaskListRow.module.css'
import metaStyles from './TaskListRowMeta.module.css'

const cx = createModuleCx(styles, metaStyles)

export interface TaskListRowProps {
  task: Task
  course: Course | null
  courseLabel: (course: Course) => string
  homeworkDraftSummaries?: Readonly<Record<string, HomeworkDraftSummary>> | undefined
  now: Date
  readOnly: boolean
  justCompleted: boolean
  onOpen: (task: Task) => void
  onOpenInPortal?: ((task: Task) => void) | undefined
  onOpenSubmissionWorkbench?: ((task: Task) => void) | undefined
  onArchive?: ((task: Task, archived: boolean) => void) | undefined
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
  onToggle: (task: Task) => void
}

/** 作业清单行：本地完成勾选、平台语义状态槽、截止信息与行级操作。 */
export function TaskListRow({
  task,
  course,
  courseLabel,
  homeworkDraftSummaries,
  now,
  readOnly,
  justCompleted,
  onOpen,
  onOpenInPortal,
  onOpenSubmissionWorkbench,
  onArchive,
  onEdit,
  onDelete,
  onToggle
}: TaskListRowProps): JSX.Element {
  const statusView = getTaskStatusView(task, now)
  const { platformLabel, platformClass, localLabel, showLocalPill } = statusView
  const actionableOverdue = isTaskActionableOverdue(task, now)
  const closedOrArchived = isTaskClosedOrArchived(task)
  const canArchive = canArchiveOverdueTask(task, now)
  const dueLabel = formatDueAt(task.dueAt)
  const completed = isTaskCompleted(task)
  const dueCaption = formatTaskRowDueCaption(task, statusView, now)
  const pendingReview = task.platformStatusKind === 'pending_review'
  const showTaskCheck = statusView.canToggleLocal
  const platform = isPlatformTask(task)
  const actionable = isTaskActionable(task)
  const draftSummary = actionable ? homeworkDraftSummaries?.[task.id] : undefined
  const hasStatusBadges = Boolean(
    platformLabel || closedOrArchived || (showLocalPill && platform) || draftSummary
  )
  const scoreView = getTaskScoreView(task)
  const scoreMetric =
    scoreView.state === 'graded' ? parseNormalizedScore(task.score, task.fullScore) : null
  const scoreTier =
    scoreMetric === null
      ? 'neutral'
      : scoreMetric.percent >= 85
        ? 'emerald'
        : scoreMetric.percent >= 70
          ? 'cobalt'
          : 'amber'
  const feedbackPreview = task.teacherFeedback?.trim() ?? ''
  const burn = ddlBurnDown(task, now)
  /** 仅可执行待交任务的提醒才有意义：已提交/已批阅/已归档不再渲染提醒噪点。 */
  const enabledReminderCount = actionable ? task.reminders.filter((rule) => rule.enabled).length : 0
  const midnightHint = actionable ? formatMidnightBoundaryHint(task.dueAt) : null
  /** 平台任务状态槽语义化：彻底告别像「坏掉的复选框」的灰空心圆。 */
  const slotKind: 'archived' | 'review' | 'done' | 'submitted' | 'todo' = closedOrArchived
    ? 'archived'
    : pendingReview
      ? 'review'
      : task.platformStatusKind === 'submitted'
        ? 'submitted'
        : completed || task.platformStatusKind === 'reviewed' || task.platformStatusKind === 'done'
          ? 'done'
          : 'todo'
  return (
    <div
      className={cx(
        'task-row',
        'b2-task-row',
        completed && 'done',
        pendingReview && 'is-pending-review',
        actionableOverdue && 'is-overdue',
        closedOrArchived && 'is-archived',
        hasStatusBadges ? 'has-status' : 'no-status'
      )}
      data-testid="task-row"
    >
      {showTaskCheck ? (
        <button
          type="button"
          className={cx(
            'task-check',
            task.status === 'done' && 'checked',
            justCompleted && 'is-celebrating'
          )}
          aria-label={task.status === 'done' ? '标记为待完成' : '标记为完成'}
          aria-pressed={task.status === 'done'}
          onClick={() => onToggle(task)}
          disabled={readOnly}
          title={readOnly ? READ_ONLY_WORKSPACE_HINT : undefined}
          data-testid="task-check"
          data-checked={task.status === 'done' ? 'true' : 'false'}
        >
          <TaskCheckMark />
          {justCompleted ? <span className={cx('task-check-burst')} aria-hidden="true" /> : null}
        </button>
      ) : (
        <span
          className={cx('task-status-slot', `is-${slotKind}`, actionableOverdue && 'is-overdue')}
          aria-hidden="true"
        >
          {slotKind === 'todo' ? <span className={cx('task-status-dot', 'is-ring')} /> : null}
          {slotKind === 'review' ? <Clock3 size={13} /> : null}
          {slotKind === 'done' || slotKind === 'submitted' ? <Check size={13} /> : null}
          {slotKind === 'archived' ? <Archive size={13} /> : null}
        </span>
      )}
      <button
        type="button"
        className={cx('task-row-main', 'b2-task-main')}
        data-testid="task-row-main"
        onClick={() => onOpen(task)}
      >
        <span className={cx('task-row-title', 'b2-task-title')}>{task.title}</span>
        <span className={cx('task-row-meta', 'b2-task-meta')}>
          {task.priority !== 'medium' ? (
            <span className={cx('priority-badge', task.priority)}>
              {priorityLabel(task.priority)}
            </span>
          ) : null}
          {course ? (
            <span
              className={cx('course-chip')}
              style={{ ['--chip-color' as string]: course.color }}
              title={courseLabel(course)}
            >
              {courseLabel(course)}
            </span>
          ) : (
            <span>未关联课程</span>
          )}
          <span className={cx('dot-separator')} />
          <span>{TASK_KIND_LABEL[task.kind]}</span>
          <SourcePill source={task.source} />
          {scoreView.state === 'graded' ? (
            <span
              className={cx('n7-row-score', `is-${scoreTier}`)}
              data-testid="task-row-score"
              data-score-state={scoreView.state}
              data-score-tier={scoreTier}
              title={`平台成绩：${scoreView.text}`}
            >
              {scoreView.text}
            </span>
          ) : null}
          {feedbackPreview ? (
            <span
              className={cx('n7-row-feedback')}
              data-testid="task-row-feedback"
              title={feedbackPreview}
            >
              <MessageSquareText size={11} aria-hidden="true" />
              <span>{feedbackPreview}</span>
            </span>
          ) : null}
          {task.attachments.length > 0 ? (
            <span className={cx('b2-attachment-count')} title={`${task.attachments.length} 个附件`}>
              <Paperclip size={11} aria-hidden="true" /> {task.attachments.length}
            </span>
          ) : null}
          {enabledReminderCount > 0 ? (
            <span
              className={cx('reminder-count', 'is-tag')}
              aria-label={`已设置 ${enabledReminderCount} 条提醒`}
              title={`已设置 ${enabledReminderCount} 条截止提醒`}
            >
              <Bell aria-hidden="true" /> {enabledReminderCount} 条提醒
            </span>
          ) : null}
        </span>
      </button>
      <span className={cx('b2-task-due')}>
        {dueLabel ? (
          <>
            <span className={cx('b2-due-value', actionableOverdue && 'overdue')}>{dueLabel}</span>
            {dueCaption ? (
              <span className={cx('b2-due-caption')} data-testid="task-due-caption">
                <DdlBurnLine burn={burn} />
                {dueCaption}
              </span>
            ) : null}
            {midnightHint ? (
              <span className={cx('b2-due-midnight')} title={midnightHint.fullHint}>
                {midnightHint.shortHint}
              </span>
            ) : null}
          </>
        ) : (
          <span className={cx('b2-due-caption', 'is-unknown')} data-testid="task-due-caption">
            {formatUnknownDueLabel(task)}
          </span>
        )}
      </span>
      <span className={cx('b2-task-status')}>
        {draftSummary ? (
          onOpenSubmissionWorkbench ? (
            <button
              type="button"
              className={cx('draft-stage-pill', draftSummary.lastStagedAt && 'is-staged')}
              onClick={(event) => {
                event.stopPropagation()
                onOpenSubmissionWorkbench(task)
              }}
              title={
                draftSummary.lastStagedAt
                  ? '已填入提交区，点击打开作业准备区继续核对或提交'
                  : '本地已有未提交草稿，点击打开作业准备区继续编辑'
              }
            >
              <NotebookPen size={11} aria-hidden="true" />
              <span>{formatDraftSummaryLabel(draftSummary)}</span>
            </button>
          ) : (
            <span className={cx('draft-stage-pill', draftSummary.lastStagedAt && 'is-staged')}>
              <NotebookPen size={11} aria-hidden="true" />
              <span>{formatDraftSummaryLabel(draftSummary)}</span>
            </span>
          )
        ) : null}
        {platformLabel ? (
          <Badge
            tone={platformStatusTone(platformClass ?? 'unknown')}
            className={cx('platform-tag', platformClass ?? 'unknown')}
            data-testid="task-platform-badge"
          >
            {pendingReview ? <Clock3 size={11} /> : null}
            {platformLabel}
          </Badge>
        ) : null}
        {closedOrArchived && statusView.closedLabel ? (
          <Badge tone="neutral" className={cx('b2-archived-badge')}>
            {statusView.closedLabel}
          </Badge>
        ) : null}
        {showLocalPill && platform ? (
          <Badge
            tone={task.status === 'done' ? 'success' : 'danger'}
            className={cx('b2-local-badge')}
            data-testid="task-local-badge"
          >
            {localLabel}
          </Badge>
        ) : null}
      </span>
      <div className={cx('task-row-actions')}>
        {(() => {
          const portalAction = getTaskPortalAction(task, course)
          if (!onOpenInPortal || (!isPlatformTask(task) && !portalAction.target)) return null
          return (
            <button
              type="button"
              className={
                portalAction.kind === 'answer'
                  ? cx('today-go-btn')
                  : portalAction.disabled
                    ? cx('today-go-btn', 'subtle', 'is-disabled')
                    : cx('today-go-btn', 'subtle')
              }
              onClick={() => onOpenInPortal(task)}
              disabled={portalAction.disabled}
              aria-disabled={portalAction.disabled}
              title={portalAction.title}
            >
              {portalAction.label} <ExternalLink size={11} />
            </button>
          )
        })()}
        {!readOnly && onArchive && closedOrArchived ? (
          <button
            type="button"
            className={cx('task-row-action')}
            onClick={() => onArchive(task, false)}
            title="恢复到待交清单"
            aria-label="恢复到待交"
          >
            <ArchiveRestore />
          </button>
        ) : !readOnly && onArchive && canArchive ? (
          <button
            type="button"
            className={cx('task-row-action')}
            onClick={() => onArchive(task, true)}
            title="已截止无法作答？归档移出待交"
            aria-label="归档已截止作业"
          >
            <Archive />
          </button>
        ) : null}
        <button
          type="button"
          className={cx('task-row-action')}
          onClick={() => onEdit(task)}
          aria-label="编辑任务"
          disabled={readOnly}
        >
          <Pencil />
        </button>
        {/* 平台任务不可本地删除：不再渲染永久禁用的灰色垃圾桶，避免 40+ 处无效视觉噪音。 */}
        {platform ? null : (
          <button
            type="button"
            className={cx('task-row-action', 'danger')}
            data-testid="task-row-delete"
            onClick={() => onDelete(task)}
            disabled={readOnly}
            title="删除任务"
            aria-label="删除任务"
          >
            <Trash2 />
          </button>
        )}
      </div>
    </div>
  )
}
