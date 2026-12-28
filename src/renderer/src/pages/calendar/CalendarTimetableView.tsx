import { Fragment, useMemo, type CSSProperties, type JSX } from 'react'
import { format } from 'date-fns'
import type { Course, Task } from '@shared/types'
import {
  countActionableTasksByCourse,
  findTaskClassConflict,
  formatLocalDateKey,
  getSessionsForDate,
  isCalendarTaskOverdue,
  parseTimeToMinutes,
  sliceMonthCellEvents,
  type CourseDisplayIdentity,
  type DayExamItem
} from '@shared/today-schedule'
import { buildWeekPeriods, sessionMatchesPeriod, weekPeriodKey } from '@shared/week-timetable'
import {
  findAdjustmentForDate,
  formatWeekParityBadge,
  type ScheduleAdjustment
} from '@shared/schedule-rules'
import { isTaskActionable, isTaskClosedOrArchived } from '@shared/task-state'
import { createModuleCx } from '../../lib/css-modules'
import { formatTime, sessionClockState } from '../../lib/format'
import { taskColor, WeekSessionMotif } from './calendar-helpers'
import { CalendarStepper } from './CalendarToolbar'
import timetableStyles from './CalendarTimetable.module.css'
import weekSessionStyles from './CalendarWeekSession.module.css'
import toolbarStyles from './CalendarToolbar.module.css'

const timetableCx = createModuleCx(timetableStyles, toolbarStyles)
const sessionCx = createModuleCx(weekSessionStyles, toolbarStyles)

export interface CalendarTimetableViewProps {
  weekDays: readonly Date[]
  weekStartsOn: 0 | 1
  semesterCourses: readonly Course[]
  tasks: readonly Task[]
  tasksByDay: ReadonlyMap<string, Task[]>
  examsByDay: ReadonlyMap<string, DayExamItem[]>
  scheduleAdjustments?: readonly ScheduleAdjustment[] | undefined
  now: Date
  nowMinutes: number
  todayWeekday: number
  isCurrentWeekAnchor: boolean
  activeWeekNumber: number | null
  title: string
  courseById: ReadonlyMap<string, Course>
  courseDisplay: (course: Course) => CourseDisplayIdentity
  spotlightCourseId: string | null
  onHoverCourse: (courseId: string | null) => void
  onFocusCourse: (courseId: string | null) => void
  onMove: (direction: -1 | 1) => void
  onToday: () => void
  onOpenCourse: (course: Course) => void
  onOpenTask: (task: Task) => void
  onOpenExam: (item: DayExamItem) => void
  onOpenDayView: (date: Date) => void
}

/** 周课表视图：星期表头、截止/考试行、节次行与课程磁贴。 */
export function CalendarTimetableView({
  weekDays,
  weekStartsOn,
  semesterCourses,
  tasks,
  tasksByDay,
  examsByDay,
  scheduleAdjustments,
  now,
  nowMinutes,
  todayWeekday,
  isCurrentWeekAnchor,
  activeWeekNumber,
  title,
  courseById,
  courseDisplay,
  spotlightCourseId,
  onHoverCourse,
  onFocusCourse,
  onMove,
  onToday,
  onOpenCourse,
  onOpenTask,
  onOpenExam,
  onOpenDayView
}: CalendarTimetableViewProps): JSX.Element {
  const pendingByCourse = useMemo(() => countActionableTasksByCourse(tasks), [tasks])

  const timetableDays = useMemo(() => {
    return weekDays.map((date) => {
      const dayWeekday = date.getDay() || 7
      const key = formatLocalDateKey(date)
      return {
        weekday: dayWeekday,
        date,
        dateKey: key,
        adjustment: findAdjustmentForDate(scheduleAdjustments, key),
        sessions: getSessionsForDate(semesterCourses, date, scheduleAdjustments),
        tasks: tasksByDay.get(key) ?? [],
        exams: examsByDay.get(key) ?? []
      }
    })
  }, [weekDays, semesterCourses, tasksByDay, examsByDay, scheduleAdjustments])

  const hasTimetableAgenda = useMemo(
    () => timetableDays.some((day) => day.tasks.length > 0 || day.exams.length > 0),
    [timetableDays]
  )

  const timetablePeriods = useMemo(
    () =>
      buildWeekPeriods(timetableDays.flatMap((day) => day.sessions.map((item) => item.session))),
    [timetableDays]
  )

  /** 当前时间落入的节次行；不在任何节次内（课间/晚间）时无当前时段指示。 */
  const activePeriod = useMemo(() => {
    if (!isCurrentWeekAnchor) return null
    const liveSession = timetableDays
      .find((day) => day.weekday === todayWeekday)
      ?.sessions.find(({ session }) => sessionClockState(session, nowMinutes) === 'ongoing')
    const livePeriodKey = liveSession ? weekPeriodKey(liveSession.session) : null
    const period = livePeriodKey
      ? timetablePeriods.find(({ key }) => key === livePeriodKey)
      : timetablePeriods.find(
          ({ start, end }) =>
            nowMinutes >= parseTimeToMinutes(start) && nowMinutes < parseTimeToMinutes(end)
        )
    if (!period) return null
    const start = parseTimeToMinutes(period.start)
    const end = parseTimeToMinutes(period.end)
    return { key: period.key, ratio: (nowMinutes - start) / (end - start) }
  }, [isCurrentWeekAnchor, nowMinutes, timetableDays, timetablePeriods, todayWeekday])

  const spotlightHandlers = (courseId: string | null | undefined) => ({
    onMouseEnter: () => onHoverCourse(courseId ?? null),
    onMouseLeave: () => onHoverCourse(null),
    onFocus: () => {
      onHoverCourse(null)
      onFocusCourse(courseId ?? null)
    },
    onBlur: () => onFocusCourse(null)
  })

  const isSpotlightMatch = (courseId: string | null | undefined): boolean =>
    spotlightCourseId !== null && spotlightCourseId === courseId
  const isEmptyWeekday = (weekday: number): boolean => {
    const day = timetableDays.find((entry) => entry.weekday === weekday)
    return !day || day.sessions.length + day.tasks.length + day.exams.length === 0
  }
  const satEmpty = isEmptyWeekday(6)
  const sunEmpty = isEmptyWeekday(7)
  /** 仅以周一为周首时周末列才参与收窄（周日起始时周末在首尾，保持完整列宽）。 */
  const narrowWeekend = weekStartsOn === 1
  /**
   * 语义类：没有任何课程/截止/考试的周末表头。
   * 与列位置无关，因此 weekStartsOn === 1 与 0 两种场景都由 CSS 统一纵向排布，不会溢出。
   */
  const isEmptyWeekendDay = (weekday: number): boolean =>
    (weekday === 6 || weekday === 7) && isEmptyWeekday(weekday)

  return (
    <section className={timetableCx('studio-timetable-wrap')}>
      <div className={timetableCx('studio-timetable-bar')} data-testid="calendar-timetable-bar">
        <div className={timetableCx('studio-timetable-nav')}>
          <CalendarStepper
            prevLabel="上一周"
            todayLabel="本周"
            nextLabel="下一周"
            onPrev={() => onMove(-1)}
            onToday={onToday}
            onNext={() => onMove(1)}
          />
          <span
            className={timetableCx('studio-timetable-range')}
            data-testid="calendar-timetable-range"
          >
            {timetableDays[0] && timetableDays[6]
              ? `${format(timetableDays[0].date, 'M月d日')} – ${format(timetableDays[6].date, 'M月d日')}`
              : title}
          </span>
          {activeWeekNumber ? (
            <span className={timetableCx('today-week-pill')} data-testid="calendar-week-pill">
              第 {activeWeekNumber} 周
            </span>
          ) : null}
        </div>
        <span className={timetableCx('studio-timetable-hint')}>
          点击日期看当日日程，点击课程进入课程空间
        </span>
      </div>

      <div
        className={timetableCx(
          'week-table',
          'studio-full-week-table',
          spotlightCourseId && 'has-spotlight'
        )}
        data-testid="calendar-week-table"
        data-sat-empty={narrowWeekend && satEmpty ? 'true' : 'false'}
        data-sun-empty={narrowWeekend && sunEmpty ? 'true' : 'false'}
      >
        <div className={timetableCx('week-table-corner')} />
        {timetableDays.map((day) => {
          const dayLabel = ['一', '二', '三', '四', '五', '六', '日'][day.weekday - 1]
          const isDayToday = isCurrentWeekAnchor && day.weekday === todayWeekday
          const actionableTaskCount = day.tasks.filter(isTaskActionable).length
          const isEmptyWeekend = isEmptyWeekendDay(day.weekday)
          return (
            <button
              type="button"
              className={timetableCx(
                'week-table-day',
                isDayToday && 'today',
                isEmptyWeekend && 'is-empty-weekend'
              )}
              data-testid="calendar-week-day"
              key={day.weekday}
              onClick={() => onOpenDayView(day.date)}
              title={`查看周${dayLabel}（${day.date.getMonth() + 1}/${day.date.getDate()}）完整日程${day.adjustment ? ` · ${day.adjustment.label}` : ''}`}
            >
              <span className={timetableCx('week-table-day-top')}>
                <strong>周{dayLabel}</strong>
                <span>
                  {day.date.getMonth() + 1}/{day.date.getDate()}
                </span>
              </span>
              {day.exams.length > 0 || actionableTaskCount > 0 || day.adjustment ? (
                <span className={timetableCx('week-table-day-badges')}>
                  {day.adjustment ? (
                    <span
                      className={timetableCx(
                        'week-table-day-badge',
                        'schedule-adj-badge',
                        day.adjustment.kind === 'holiday' ? 'holiday' : 'swap',
                        day.adjustment.kind === 'holiday' ? 'is-holiday' : 'is-makeup'
                      )}
                      title={`来自本地调休规则：${day.adjustment.label}`}
                    >
                      {day.adjustment.kind === 'holiday' ? '停课' : '调休'}
                    </span>
                  ) : null}
                  {day.exams.length > 0 ? (
                    <span className={timetableCx('week-table-day-badge', 'exam')}>
                      考 {day.exams.length}
                    </span>
                  ) : null}
                  {actionableTaskCount > 0 ? (
                    <span
                      className={timetableCx('week-table-day-badge', 'task')}
                      title={
                        actionableTaskCount === day.tasks.length
                          ? `${actionableTaskCount} 项待交截止`
                          : `${actionableTaskCount} 项待交截止（含历史共 ${day.tasks.length} 项）`
                      }
                    >
                      截 {actionableTaskCount}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </button>
          )
        })}

        {hasTimetableAgenda ? (
          <>
            <div className={timetableCx('week-table-agenda-label')}>
              <span>截止</span>
              <span>与考试</span>
            </div>
            {timetableDays.map((day) => {
              const isDayToday = isCurrentWeekAnchor && day.weekday === todayWeekday
              const {
                visibleExams: shownExams,
                visibleTasks: shownTasks,
                hiddenCount
              } = sliceMonthCellEvents(day.exams, day.tasks, 2)
              const matchesSpotlight =
                shownExams.some((item) => isSpotlightMatch(item.course?.id)) ||
                shownTasks.some((task) => isSpotlightMatch(task.courseId))
              return (
                <div
                  className={timetableCx(
                    'week-table-agenda-cell',
                    isDayToday && 'today',
                    matchesSpotlight && 'is-spotlight-match'
                  )}
                  data-testid="week-agenda-cell"
                  key={`agenda-${day.dateKey}`}
                >
                  {shownExams.map((item) => (
                    <button
                      type="button"
                      key={item.exam.id}
                      data-testid="week-agenda-chip"
                      className={timetableCx(
                        'week-agenda-chip',
                        'is-exam',
                        isSpotlightMatch(item.course?.id) && 'is-spotlight-match'
                      )}
                      onClick={() => onOpenExam(item)}
                      title={`考试：${item.exam.title}${item.exam.startAt ? ` · ${formatTime(item.exam.startAt)}` : ''}`}
                      {...spotlightHandlers(item.course?.id)}
                    >
                      考 · {item.exam.title}
                    </button>
                  ))}
                  {shownTasks.map((task) => {
                    const overdue = isCalendarTaskOverdue(task, now)
                    const closedOrArchived = isTaskClosedOrArchived(task)
                    const settled = !isTaskActionable(task) && !closedOrArchived
                    const classConflict = findTaskClassConflict(
                      task,
                      semesterCourses,
                      scheduleAdjustments
                    )
                    return (
                      <button
                        type="button"
                        key={task.id}
                        data-testid="week-agenda-chip"
                        className={timetableCx(
                          'week-agenda-chip',
                          overdue && 'is-overdue',
                          settled && 'is-done',
                          closedOrArchived && 'is-archived',
                          classConflict && 'has-class-conflict',
                          isSpotlightMatch(task.courseId) && 'is-spotlight-match'
                        )}
                        style={{ ['--chip-color' as string]: taskColor(task, courseById) }}
                        onClick={() => onOpenTask(task)}
                        title={
                          classConflict
                            ? `${task.title} · ${formatTime(task.dueAt)} 截止（${
                                classConflict.kind === 'during_class'
                                  ? `与「${classConflict.courseName}」${classConflict.startTime}–${classConflict.endTime} 上课重合`
                                  : `「${classConflict.courseName}」下课后 15 分钟内截止`
                              }）`
                            : `${task.title} · ${formatTime(task.dueAt)} 截止`
                        }
                        {...spotlightHandlers(task.courseId)}
                      >
                        {formatTime(task.dueAt)} {task.title}
                        {classConflict ? (
                          <span className={sessionCx('ddl-class-conflict-pill', 'is-compact')}>
                            {classConflict.kind === 'during_class' ? '上课时截止' : '下课即截止'}
                          </span>
                        ) : null}
                      </button>
                    )
                  })}
                  {hiddenCount > 0 ? (
                    <button
                      type="button"
                      className={timetableCx('week-agenda-more')}
                      data-testid="week-agenda-more"
                      onClick={() => onOpenDayView(day.date)}
                    >
                      +{hiddenCount} 项日程
                    </button>
                  ) : null}
                </div>
              )
            })}
          </>
        ) : null}

        {timetablePeriods.map((period) => {
          const isCurrentPeriod = activePeriod?.key === period.key
          return (
            <Fragment key={period.key}>
              <div
                className={timetableCx('week-table-time', isCurrentPeriod && 'is-current-period')}
              >
                {period.fixed ? (
                  <>
                    <strong>{period.label}</strong>
                    <span>
                      {period.start}–{period.end}
                    </span>
                  </>
                ) : (
                  <>
                    <strong>{period.start}</strong>
                    <span>{period.end}</span>
                  </>
                )}
                {isCurrentPeriod ? (
                  <span
                    className={timetableCx('week-period-now-pill')}
                    aria-label={`当前时间 ${format(now, 'HH:mm')}`}
                  >
                    <span className={timetableCx('week-period-now-dot')} aria-hidden="true" />
                    {format(now, 'HH:mm')}
                  </span>
                ) : null}
              </div>
              {timetableDays.map((day) => {
                const isDayToday = isCurrentWeekAnchor && day.weekday === todayWeekday
                const entries = day.sessions.filter((item) =>
                  sessionMatchesPeriod(item.session, period)
                )
                const matchesSpotlight = entries.some(({ course }) => isSpotlightMatch(course.id))
                return (
                  <div
                    className={timetableCx(
                      'week-table-cell',
                      isDayToday && 'today',
                      matchesSpotlight && 'is-spotlight-match'
                    )}
                    key={day.dateKey}
                  >
                    {entries.map((entry) => {
                      const pendingCount = pendingByCourse.get(entry.course.id) ?? 0
                      const identity = courseDisplay(entry.course)
                      const parityBadge = formatWeekParityBadge(entry.session.weeks)
                      const clock = isDayToday ? sessionClockState(entry.session, nowMinutes) : null
                      // 进度基于课程自身的真实起止时间（可能跨非标准节次），绝不用 period 代替。
                      const startMin = parseTimeToMinutes(entry.session.startTime)
                      const endMin = parseTimeToMinutes(entry.session.endTime)
                      const ratio =
                        endMin > startMin
                          ? Math.min(1, Math.max(0, (nowMinutes - startMin) / (endMin - startMin)))
                          : 0
                      return (
                        <button
                          type="button"
                          className={sessionCx(
                            'week-session',
                            isSpotlightMatch(entry.course.id) && 'is-spotlight-match',
                            clock === 'ongoing' && 'is-ongoing'
                          )}
                          data-testid="calendar-week-session"
                          key={entry.session.id}
                          onClick={() => onOpenCourse(entry.course)}
                          style={
                            {
                              '--course-color': entry.course.color,
                              ...(clock === 'ongoing'
                                ? { '--ongoing-progress': `${Math.round(ratio * 100)}%` }
                                : {})
                            } as CSSProperties
                          }
                          title={`${identity.fullLabel} · ${entry.session.startTime}-${entry.session.endTime}${entry.session.location ? ` · ${entry.session.location}` : ''}${pendingCount > 0 ? ` · ${pendingCount} 项待交作业` : ''}`}
                          {...spotlightHandlers(entry.course.id)}
                        >
                          <WeekSessionMotif course={entry.course} />
                          <span className={sessionCx('week-session-head')}>
                            <span className={sessionCx('week-session-title-wrap')}>
                              <span className={sessionCx('week-session-dot')} aria-hidden="true" />
                              <span
                                className={sessionCx('week-session-name')}
                                data-testid="week-session-name"
                              >
                                {identity.title}
                              </span>
                            </span>
                            <span className={sessionCx('week-session-tags')}>
                              {clock === 'ongoing' ? (
                                <span className={sessionCx('week-session-live')}>
                                  <span
                                    className={sessionCx('week-session-live-dot')}
                                    aria-hidden="true"
                                  />
                                  上课中
                                </span>
                              ) : null}
                              {parityBadge ? (
                                <span className={sessionCx('week-parity-badge')}>
                                  {parityBadge}
                                </span>
                              ) : null}
                              {pendingCount > 0 ? (
                                <span className={sessionCx('week-session-pending')}>
                                  {pendingCount} 待交
                                </span>
                              ) : null}
                            </span>
                          </span>
                          {identity.classTag ? (
                            <span className={sessionCx('week-session-class')}>
                              {identity.classTag}
                            </span>
                          ) : null}
                          <span className={sessionCx('week-session-meta')}>
                            <span className={sessionCx('week-session-place')}>
                              {entry.session.location || '地点待确认'}
                            </span>
                            {entry.session.startTime !== period.start ||
                            entry.session.endTime !== period.end ? (
                              <span className={sessionCx('week-session-time')}>
                                {entry.session.startTime}–{entry.session.endTime}
                              </span>
                            ) : null}
                          </span>
                          {clock === 'ongoing' ? (
                            <span className={sessionCx('week-session-progress')} aria-hidden="true">
                              <span className={sessionCx('week-session-progress-fill')} />
                            </span>
                          ) : null}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </Fragment>
          )
        })}
      </div>
    </section>
  )
}
