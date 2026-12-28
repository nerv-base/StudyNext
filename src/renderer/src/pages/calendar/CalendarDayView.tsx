import { useMemo, type CSSProperties, type JSX } from 'react'
import { format } from 'date-fns'
import { AlertTriangle, CalendarClock, Clock3, ExternalLink, MapPin } from 'lucide-react'
import type { Course, Task } from '@shared/types'
import {
  findTaskClassConflict,
  formatMidnightBoundaryHint,
  isCalendarTaskOverdue,
  type CourseDisplayIdentity,
  type DayAgenda,
  type DayExamItem
} from '@shared/today-schedule'
import { formatWeekParityBadge, type ScheduleAdjustment } from '@shared/schedule-rules'
import {
  getTaskPortalAction,
  getTaskStatusView,
  isPlatformTask,
  isTaskActionable
} from '@shared/task-state'
import { createModuleCx } from '../../lib/css-modules'
import { formatTime } from '../../lib/format'
import { Badge, SessionStatePill } from '../../ui/primitives'
import { platformStatusTone } from '../../ui/status'
import { EXAM_BUCKET_LABEL, WEEKDAY_NAMES } from './calendar-helpers'
import { CalendarStepper } from './CalendarToolbar'
import dayStyles from './CalendarDay.module.css'
import toolbarStyles from './CalendarToolbar.module.css'

const cx = createModuleCx(dayStyles, toolbarStyles)

export interface CalendarDayViewProps {
  selectedDate: Date
  selectedAgenda: DayAgenda
  semesterCourses: readonly Course[]
  scheduleAdjustments?: readonly ScheduleAdjustment[] | undefined
  now: Date
  nowMinutes: number
  activeWeekNumber: number | null
  courseById: ReadonlyMap<string, Course>
  courseDisplay: (course: Course) => CourseDisplayIdentity
  courseLabel: (course: Course) => string
  onMove: (direction: -1 | 1) => void
  onToday: () => void
  onOpenCourse: (course: Course) => void
  onOpenTask: (task: Task) => void
  onOpenTaskInPortal?: ((task: Task) => void) | undefined
  onOpenExam: (item: DayExamItem) => void
}

/** 日视图：当日课程时间列与考试/截止任务列。 */
export function CalendarDayView({
  selectedDate,
  selectedAgenda,
  semesterCourses,
  scheduleAdjustments,
  now,
  nowMinutes,
  activeWeekNumber,
  courseById,
  courseDisplay,
  courseLabel,
  onMove,
  onToday,
  onOpenCourse,
  onOpenTask,
  onOpenTaskInPortal,
  onOpenExam
}: CalendarDayViewProps): JSX.Element {
  // 日视图计数口径：待交（可执行）与含历史总数分开统计，两者不同时才展示差异。
  const dayActionableCount = useMemo(
    () => selectedAgenda.tasks.filter(isTaskActionable).length,
    [selectedAgenda]
  )

  return (
    <section
      className={cx('studio-day-wrap')}
      aria-label="当日学习日程"
      data-testid="calendar-day-wrap"
    >
      <div className={cx('studio-timetable-bar')} data-testid="calendar-timetable-bar">
        <div className={cx('studio-timetable-nav')}>
          <CalendarStepper
            prevLabel="上一天"
            todayLabel="今天"
            nextLabel="下一天"
            onPrev={() => onMove(-1)}
            onToday={onToday}
            onNext={() => onMove(1)}
          />
          <span className={cx('studio-timetable-range')} data-testid="calendar-timetable-range">
            {format(selectedDate, 'yyyy年M月d日')} · 周{WEEKDAY_NAMES[selectedDate.getDay()]}
          </span>
          {activeWeekNumber ? (
            <span className={cx('today-week-pill')} data-testid="calendar-week-pill">
              第 {activeWeekNumber} 周
            </span>
          ) : null}
          {selectedAgenda.adjustment ? (
            <span
              className={cx(
                'day-adjustment-pill',
                selectedAgenda.adjustment.kind === 'holiday' ? 'is-holiday' : 'is-makeup'
              )}
              title={selectedAgenda.adjustment.label}
            >
              {selectedAgenda.adjustment.kind === 'holiday' ? '放假停课' : '调休补课'} ·{' '}
              {selectedAgenda.adjustment.label}
            </span>
          ) : null}
        </div>
        <span className={cx('studio-timetable-hint')}>
          {selectedAgenda.sessions.length} 节课 ·{' '}
          {dayActionableCount === selectedAgenda.tasks.length
            ? `${selectedAgenda.tasks.length} 项截止`
            : `待交 ${dayActionableCount} 项截止（含历史共 ${selectedAgenda.tasks.length} 项）`}
          {selectedAgenda.exams.length > 0 ? ` · ${selectedAgenda.exams.length} 场考试` : ''}
        </span>
      </div>

      <div className={cx('studio-day-grid')}>
        <div className={cx('studio-day-col')}>
          <div className={cx('studio-day-section-head')}>
            <h3>课程安排（{selectedAgenda.sessions.length}）</h3>
          </div>
          {selectedAgenda.sessions.length === 0 ? (
            <div className={cx('studio-day-empty')}>
              {selectedAgenda.adjustment?.kind === 'holiday'
                ? `当天已设为放假停课（${selectedAgenda.adjustment.label}）。`
                : '当天没有排课，可用来推进待交作业或复习章节。'}
            </div>
          ) : (
            <div className={cx('studio-day-list')}>
              {selectedAgenda.sessions.map(
                ({ course, session, state, timeHint, pendingTaskCount }) => {
                  const identity = courseDisplay(course)
                  const parityBadge = formatWeekParityBadge(session.weeks)
                  return (
                    <button
                      type="button"
                      key={`${course.id}-${session.id}`}
                      className={cx('studio-day-session', `is-${state}`)}
                      data-testid="calendar-day-session"
                      style={{ '--course-color': course.color } as CSSProperties}
                      onClick={() => onOpenCourse(course)}
                    >
                      <span className={cx('studio-day-time')}>
                        <strong>{session.startTime}</strong>
                        <span>{session.endTime}</span>
                      </span>
                      <span className={cx('studio-day-session-main')}>
                        <span className={cx('studio-day-session-title-row')}>
                          <span className={cx('week-session-dot')} aria-hidden="true" />
                          <span className={cx('studio-day-session-title')}>{identity.title}</span>
                        </span>
                        {identity.classTag ? (
                          <span className={cx('today-class-tag')}>{identity.classTag}</span>
                        ) : null}
                        <span className={cx('studio-day-session-sub')}>
                          <MapPin size={11} aria-hidden="true" />
                          <span>{session.location || '地点待确认'}</span>
                          {parityBadge ? (
                            <span className={cx('week-parity-badge')}>{parityBadge}</span>
                          ) : null}
                          <SessionStatePill
                            session={session}
                            state={state}
                            timeHint={timeHint}
                            nowMinutes={nowMinutes}
                          />
                          {pendingTaskCount > 0 ? (
                            <span className={cx('today-ribbon-pending')}>
                              {pendingTaskCount} 项待交
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </button>
                  )
                }
              )}
            </div>
          )}
        </div>

        <div className={cx('studio-day-col')}>
          {selectedAgenda.exams.length > 0 ? (
            <>
              <div className={cx('studio-day-section-head')}>
                <h3>考试安排（{selectedAgenda.exams.length}）</h3>
              </div>
              <div className={cx('studio-day-list')}>
                {selectedAgenda.exams.map((item) => (
                  <button
                    type="button"
                    key={item.exam.id}
                    className={cx('studio-day-task-row')}
                    onClick={() => onOpenExam(item)}
                  >
                    <span className={cx('studio-day-time')}>
                      <strong>{item.exam.startAt ? formatTime(item.exam.startAt) : '--:--'}</strong>
                      <span>{item.exam.endAt ? formatTime(item.exam.endAt) : '考试'}</span>
                    </span>
                    <span className={cx('studio-day-task-main')}>
                      <span className={cx('studio-day-task-title')}>{item.exam.title}</span>
                      <span className={cx('studio-day-task-meta')}>
                        <CalendarClock size={11} aria-hidden="true" />
                        <span>{item.exam.courseName || '课程未标注'}</span>
                      </span>
                    </span>
                    <span
                      className={cx('today-exam-pill', item.bucket === 'ongoing' && 'is-ongoing')}
                    >
                      {EXAM_BUCKET_LABEL[item.bucket]}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : null}

          <div className={cx('studio-day-section-head')}>
            <h3>
              {dayActionableCount === selectedAgenda.tasks.length
                ? `当日截止任务（${selectedAgenda.tasks.length}）`
                : `当日截止任务（待交 ${dayActionableCount} · 共 ${selectedAgenda.tasks.length}）`}
            </h3>
          </div>
          {selectedAgenda.tasks.length === 0 ? (
            <div className={cx('studio-day-empty')}>当天没有任务截止。</div>
          ) : (
            <div className={cx('studio-day-list')}>
              {selectedAgenda.tasks.map((task) => {
                const course = task.courseId ? courseById.get(task.courseId) : null
                const statusView = getTaskStatusView(task, now)
                const overdue = isCalendarTaskOverdue(task, now)
                const portalAction = getTaskPortalAction(task, course)
                const classConflict = findTaskClassConflict(
                  task,
                  semesterCourses,
                  scheduleAdjustments
                )
                const showPortalAction =
                  Boolean(onOpenTaskInPortal) &&
                  (isPlatformTask(task) || portalAction.target !== null)
                const midnightHint = formatMidnightBoundaryHint(task.dueAt)
                return (
                  <div
                    key={task.id}
                    className={cx('studio-day-task-row', overdue && 'is-overdue')}
                    data-testid="calendar-day-task-row"
                  >
                    <button
                      type="button"
                      className={cx('studio-day-task-main')}
                      onClick={() => onOpenTask(task)}
                    >
                      <span className={cx('studio-day-task-title')}>{task.title}</span>
                      <span className={cx('studio-day-task-meta')}>
                        <Clock3 size={11} aria-hidden="true" />
                        <span>{formatTime(task.dueAt)} 截止</span>
                        {midnightHint ? (
                          <span
                            className={cx('studio-day-midnight-hint')}
                            title={midnightHint.fullHint}
                          >
                            {midnightHint.shortHint}
                          </span>
                        ) : null}
                        <span>· {course ? courseLabel(course) : '本地任务'}</span>
                      </span>
                    </button>
                    <div className={cx('studio-day-task-actions')}>
                      {classConflict ? (
                        <span
                          className={cx('ddl-class-conflict-pill')}
                          title={
                            classConflict.kind === 'during_class'
                              ? `截止时间与「${classConflict.courseName}」（${classConflict.startTime}–${classConflict.endTime}）上课重合，建议提前提交`
                              : `下课后 15 分钟内截止（${classConflict.courseName} ${classConflict.startTime}–${classConflict.endTime}），建议提前准备`
                          }
                        >
                          <AlertTriangle size={11} aria-hidden="true" />
                          <span>
                            {classConflict.kind === 'during_class' ? '上课时截止' : '下课即截止'}
                          </span>
                        </span>
                      ) : null}
                      {statusView.platformLabel ? (
                        <Badge
                          tone={platformStatusTone(statusView.platformClass ?? 'unknown')}
                          className={cx('platform-tag', statusView.platformClass ?? 'unknown')}
                        >
                          {statusView.platformLabel}
                        </Badge>
                      ) : null}
                      {showPortalAction && onOpenTaskInPortal ? (
                        <button
                          type="button"
                          className={
                            portalAction.kind === 'answer'
                              ? cx('today-go-btn')
                              : portalAction.disabled
                                ? cx('today-go-btn', 'subtle', 'is-disabled')
                                : cx('today-go-btn', 'subtle')
                          }
                          data-testid="calendar-day-go-btn"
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
      </div>
    </section>
  )
}
