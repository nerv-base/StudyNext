import { useMemo, type JSX } from 'react'
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Circle,
  Clock3,
  ExternalLink,
  FileText,
  NotebookPen,
  Plus
} from 'lucide-react'
import { TASK_KIND_LABEL } from '@shared/constants'
import { dueBucket, formatRemainingCompact } from '@shared/domain'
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
import { useMinuteClock } from '../../hooks/useMinuteClock'
import { createModuleCx } from '../../lib/css-modules'
import { ddlBurnDown } from '../../lib/format'
import workStyles from './CourseWorkTabs.module.css'
import { Badge, Button, DdlBurnLine, EmptyState, TaskCheckMark } from '../../ui/primitives'
import { platformStatusTone } from '../../ui/status'
import { SourcePill } from '../../components/SourceBadges'
import type { CourseTasksTabProps } from './types'

const cx = createModuleCx(workStyles)

export function CourseTasksTab({
  course,
  tasks,
  homeworkDraftSummaries,
  capabilities,
  readOnly = capabilities?.readOnly ?? false,
  taskFilter,
  onTaskFilterChange,
  onCreateTaskForCourse,
  onOpenTask,
  onOpenTaskInPortal,
  onOpenSubmissionWorkbench,
  onToggleTask,
  onArchiveTask
}: CourseTasksTabProps): JSX.Element {
  const now = useMinuteClock()
  const openCourseTaskCount = useMemo(
    () => tasks.filter((task) => isTaskActionable(task)).length,
    [tasks]
  )
  const archivedCourseTaskCount = useMemo(
    () => tasks.filter((task) => isTaskClosedOrArchived(task)).length,
    [tasks]
  )
  const doneCourseTaskCount = tasks.length - openCourseTaskCount - archivedCourseTaskCount

  const visibleCourseTasks = useMemo(() => {
    if (taskFilter === 'open') return tasks.filter((task) => isTaskActionable(task))
    if (taskFilter === 'done') {
      return tasks.filter((task) => !isTaskActionable(task) && !isTaskClosedOrArchived(task))
    }
    if (taskFilter === 'archived') return tasks.filter((task) => isTaskClosedOrArchived(task))
    return tasks
  }, [taskFilter, tasks])

  return (
    <div className={cx('course-tasks-pane')}>
      <div className={cx('course-pane-bar')}>
        <div className={cx('course-filter-pills')} role="group" aria-label="筛选本课作业">
          <button
            type="button"
            className={cx('rail-pill', taskFilter === 'all' && 'active')}
            aria-pressed={taskFilter === 'all'}
            onClick={() => onTaskFilterChange('all')}
          >
            全部 {tasks.length}
          </button>
          <button
            type="button"
            className={cx('rail-pill', taskFilter === 'open' && 'active')}
            aria-pressed={taskFilter === 'open'}
            onClick={() => onTaskFilterChange('open')}
          >
            待交 {openCourseTaskCount}
          </button>
          <button
            type="button"
            className={cx('rail-pill', taskFilter === 'done' && 'active')}
            aria-pressed={taskFilter === 'done'}
            onClick={() => onTaskFilterChange('done')}
          >
            已交与批阅 {doneCourseTaskCount}
          </button>
          {archivedCourseTaskCount > 0 || taskFilter === 'archived' ? (
            <button
              type="button"
              className={cx('rail-pill', taskFilter === 'archived' && 'active')}
              aria-pressed={taskFilter === 'archived'}
              onClick={() => onTaskFilterChange('archived')}
            >
              已截止归档 {archivedCourseTaskCount}
            </button>
          ) : null}
        </div>
        {onCreateTaskForCourse ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onCreateTaskForCourse(course.id)}
            disabled={readOnly}
          >
            <Plus size={13} /> 新建本课任务
          </Button>
        ) : null}
      </div>
      {tasks.length === 0 ? (
        <EmptyState
          compact
          icon={<FileText size={18} />}
          title="该课程目前没有作业"
          description="同步到的学习通作业和本地创建的任务都会按紧迫度排列在这里。"
          action={
            onCreateTaskForCourse ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onCreateTaskForCourse(course.id)}
                disabled={readOnly}
              >
                <Plus size={13} /> 新建本课任务
              </Button>
            ) : undefined
          }
        />
      ) : visibleCourseTasks.length === 0 ? (
        <EmptyState
          compact
          icon={<FileText size={18} />}
          title={
            taskFilter === 'open'
              ? '本课暂无待交作业'
              : taskFilter === 'archived'
                ? '本课暂无已截止归档作业'
                : '本课暂无已交或批阅记录'
          }
          description="切换到「全部」可查看该课程所有作业记录。"
          action={
            <Button variant="secondary" size="sm" onClick={() => onTaskFilterChange('all')}>
              查看全部作业
            </Button>
          }
        />
      ) : (
        <div className={cx('studio-flat-list')}>
          {visibleCourseTasks.map((task) => {
            const statusView = getTaskStatusView(task, now)
            const scoreView = getTaskScoreView(task)
            const portalAction = getTaskPortalAction(task, course)
            const showPortalAction = isPlatformTask(task) || portalAction.target !== null
            const bucket = dueBucket(task, now)
            const actionable = isTaskActionable(task)
            const draftSummary = actionable ? homeworkDraftSummaries?.[task.id] : undefined
            const closedOrArchived = isTaskClosedOrArchived(task)
            const canArchive = canArchiveOverdueTask(task, now)
            const platformCompleted =
              task.platformStatusKind === 'done' ||
              task.platformStatusKind === 'reviewed' ||
              task.status === 'done'
            const platformPending =
              !platformCompleted &&
              (task.platformStatusKind === 'pending_review' ||
                task.platformStatusKind === 'submitted')
            return (
              <div
                key={task.id}
                className={cx('studio-work-row', closedOrArchived && 'is-archived')}
              >
                {statusView.canToggleLocal ? (
                  <button
                    type="button"
                    className={cx('task-check', task.status === 'done' && 'checked')}
                    aria-label={task.status === 'done' ? '标记为待完成' : '标记为完成'}
                    aria-pressed={task.status === 'done'}
                    onClick={() => onToggleTask(task)}
                    disabled={readOnly}
                  >
                    <TaskCheckMark />
                  </button>
                ) : platformCompleted ? (
                  <span
                    className={cx('task-check', 'is-static', 'checked')}
                    title="学习通状态：已完成"
                  >
                    <CheckCircle2 />
                  </span>
                ) : platformPending ? (
                  <span
                    className={cx('task-check', 'is-static', 'is-pending')}
                    title="已提交，等待审核"
                  >
                    <Clock3 />
                  </span>
                ) : closedOrArchived ? (
                  <span
                    className={cx('task-check', 'is-static', 'is-archived')}
                    title={task.submissionClosed ? '学习通已关闭作答' : '已归档移出待交'}
                  >
                    <Archive size={13} />
                  </span>
                ) : (
                  <span className={cx('task-check', 'is-static')} title="学习通任务状态由平台同步">
                    <Circle />
                  </span>
                )}
                <button
                  type="button"
                  className={cx('studio-work-main')}
                  onClick={() => onOpenTask(task)}
                >
                  <span className={cx('studio-work-title')}>
                    {task.title}
                    <SourcePill source={task.source} />
                  </span>
                  <span className={cx('studio-work-sub')}>
                    {TASK_KIND_LABEL[task.kind]}
                    {task.attachments.length > 0 ? ` · ${task.attachments.length} 个附件` : ''}
                    {task.teacherFeedback ? ` · 批语：${task.teacherFeedback}` : ''}
                  </span>
                </button>
                <div className={cx('studio-work-tail')}>
                  {scoreView.state === 'graded' ? (
                    <span className={cx('studio-score-pill')}>{scoreView.text}</span>
                  ) : null}
                  {statusView.platformLabel ? (
                    <Badge
                      tone={platformStatusTone(statusView.platformClass ?? 'unknown')}
                      className={cx('platform-tag', statusView.platformClass ?? 'unknown')}
                    >
                      {statusView.platformLabel}
                    </Badge>
                  ) : null}
                  {closedOrArchived && statusView.closedLabel ? (
                    <Badge tone="neutral" className={cx('b2-archived-badge')}>
                      {statusView.closedLabel}
                    </Badge>
                  ) : null}
                  {actionable && draftSummary ? (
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
                      <span
                        className={cx('draft-stage-pill', draftSummary.lastStagedAt && 'is-staged')}
                      >
                        <NotebookPen size={11} aria-hidden="true" />
                        <span>{formatDraftSummaryLabel(draftSummary)}</span>
                      </span>
                    )
                  ) : null}
                  {actionable ? (
                    <span className={cx('studio-due-pill', bucket)}>
                      <DdlBurnLine burn={ddlBurnDown(task, now)} />
                      {formatRemainingCompact(task.dueAt, now)}
                    </span>
                  ) : null}
                  {!readOnly && onArchiveTask && closedOrArchived ? (
                    <button
                      type="button"
                      className={cx('studio-action-pill')}
                      onClick={() => onArchiveTask(task, false)}
                      title="恢复到待交清单"
                    >
                      <ArchiveRestore size={11} /> 恢复待交
                    </button>
                  ) : !readOnly && onArchiveTask && canArchive ? (
                    <button
                      type="button"
                      className={cx('studio-action-pill')}
                      onClick={() => onArchiveTask(task, true)}
                      title="已截止无法作答？归档移出待交"
                    >
                      <Archive size={11} /> 归档
                    </button>
                  ) : null}
                  {showPortalAction ? (
                    <button
                      type="button"
                      className={cx(
                        'studio-action-pill',
                        portalAction.kind === 'answer'
                          ? 'primary'
                          : portalAction.disabled && 'is-disabled'
                      )}
                      onClick={() => onOpenTaskInPortal(task)}
                      disabled={portalAction.disabled}
                      aria-disabled={portalAction.disabled}
                      title={portalAction.title}
                    >
                      {portalAction.label} <ExternalLink size={11} />
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
