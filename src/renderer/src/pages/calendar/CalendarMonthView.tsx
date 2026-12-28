import { useMemo, useState, type JSX } from 'react'
import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek
} from 'date-fns'
import type { Course, Task } from '@shared/types'
import {
  formatLocalDateKey,
  getSessionsForDate,
  sliceMonthCellEvents,
  type CourseDisplayIdentity,
  type DayAgenda,
  type DayExamItem
} from '@shared/today-schedule'
import { findAdjustmentForDate, type ScheduleAdjustment } from '@shared/schedule-rules'
import { isTaskActionable, isTaskClosedOrArchived } from '@shared/task-state'
import { createModuleCx } from '../../lib/css-modules'
import { formatTime } from '../../lib/format'
import { taskColor, WEEKDAY_NAMES } from './calendar-helpers'
import { CalendarMonthToolbar } from './CalendarToolbar'
import { CalendarMonthAgenda } from './CalendarMonthAgenda'
import monthStyles from './CalendarMonth.module.css'

const cx = createModuleCx(monthStyles)

export interface CalendarMonthViewProps {
  anchor: Date
  selectedDate: Date
  weekStartsOn: 0 | 1
  semesterCourses: readonly Course[]
  tasksByDay: ReadonlyMap<string, Task[]>
  examsByDay: ReadonlyMap<string, DayExamItem[]>
  scheduleAdjustments?: readonly ScheduleAdjustment[] | undefined
  courseById: ReadonlyMap<string, Course>
  courseDisplay: (course: Course) => CourseDisplayIdentity
  courseLabel: (course: Course) => string
  title: string
  selectedAgenda: DayAgenda
  now: Date
  onSelectDate: (date: Date) => void
  onMove: (direction: -1 | 1) => void
  onToday: () => void
  onOpenCourse: (course: Course) => void
  onOpenTask: (task: Task) => void
  onOpenExam: (item: DayExamItem) => void
  onOpenDayView: () => void
}

/** 月视图：课程色点图例、星期表头、月历网格、悬停预览卡与右侧日程面板。 */
export function CalendarMonthView({
  anchor,
  selectedDate,
  weekStartsOn,
  semesterCourses,
  tasksByDay,
  examsByDay,
  scheduleAdjustments,
  courseById,
  courseDisplay,
  courseLabel,
  title,
  selectedAgenda,
  now,
  onSelectDate,
  onMove,
  onToday,
  onOpenCourse,
  onOpenTask,
  onOpenExam,
  onOpenDayView
}: CalendarMonthViewProps): JSX.Element {
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null)

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(anchor), { weekStartsOn })
    const end = endOfWeek(endOfMonth(anchor), { weekStartsOn })
    return eachDayOfInterval({ start, end })
  }, [anchor, weekStartsOn])

  const monthLegendCourses = useMemo(() => {
    const scheduled = semesterCourses.filter((course) => course.schedule.length > 0)
    return {
      visible: scheduled.slice(0, 8),
      overflow: Math.max(0, scheduled.length - 8)
    }
  }, [semesterCourses])

  const weekdayHeaders = useMemo(() => {
    const start = startOfWeek(new Date(), { weekStartsOn })
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(start)
      day.setDate(start.getDate() + index)
      return WEEKDAY_NAMES[day.getDay()]
    })
  }, [weekStartsOn])

  return (
    <div className={cx('calendar-layout')}>
      <section className={`card ${cx('calendar-shell')}`}>
        <CalendarMonthToolbar
          title={title}
          onPrev={() => onMove(-1)}
          onToday={onToday}
          onNext={() => onMove(1)}
        />
        {monthLegendCourses.visible.length > 0 ? (
          <div className={cx('calendar-course-legend')} aria-label="课程色点图例">
            {monthLegendCourses.visible.map((course) => (
              <button
                type="button"
                key={course.id}
                className={cx('calendar-legend-item')}
                onClick={() => onOpenCourse(course)}
                title={`点击打开课程「${courseLabel(course)}」`}
              >
                <span
                  className={cx('calendar-legend-dot')}
                  style={{ background: course.color }}
                  aria-hidden="true"
                />
                <span className={cx('calendar-legend-name')}>{courseDisplay(course).title}</span>
              </button>
            ))}
            {monthLegendCourses.overflow > 0 ? (
              <span className={cx('calendar-legend-overflow')}>
                +{monthLegendCourses.overflow} 门
              </span>
            ) : null}
          </div>
        ) : null}
        <div className={cx('calendar-weekdays')}>
          {weekdayHeaders.map((label, index) => (
            <div className={cx('calendar-weekday')} key={`${label}-${index}`}>
              周{label}
            </div>
          ))}
        </div>
        <div className={cx('calendar-month-grid')} data-testid="calendar-month-grid">
          {monthDays.map((day, dayIndex) => {
            const key = formatLocalDateKey(day)
            const dayTasks = tasksByDay.get(key) ?? []
            const dayExams = examsByDay.get(key) ?? []
            const adjustment = findAdjustmentForDate(scheduleAdjustments, key)
            const sessions = getSessionsForDate(semesterCourses, day, scheduleAdjustments)
            const hasHoverContent =
              sessions.length > 0 ||
              dayTasks.length > 0 ||
              dayExams.length > 0 ||
              Boolean(adjustment)
            const showHoverCard = hasHoverContent && hoveredDayKey === key
            const isSelected = isSameDay(day, selectedDate)
            const alignRight = dayIndex % 7 >= 4
            const alignTop =
              Math.floor(dayIndex / 7) >= Math.max(2, Math.floor(monthDays.length / 7) - 2)
            const { visibleExams, visibleTasks, hiddenCount } = sliceMonthCellEvents(
              dayExams,
              dayTasks,
              3
            )
            return (
              <div
                key={key}
                data-date-key={key}
                data-testid="calendar-day"
                data-selected={isSelected ? 'true' : 'false'}
                className={cx(
                  'calendar-day',
                  !isSameMonth(day, anchor) && 'other-month',
                  isToday(day) && 'today',
                  isSelected && 'selected',
                  showHoverCard && 'is-hovered'
                )}
                onClick={() => onSelectDate(day)}
                onMouseEnter={() => {
                  if (hasHoverContent) setHoveredDayKey(key)
                }}
                onMouseLeave={() => {
                  setHoveredDayKey((current) => (current === key ? null : current))
                }}
                role="presentation"
              >
                <div className={cx('calendar-day-head')}>
                  <button
                    type="button"
                    className={cx('calendar-day-number')}
                    data-testid="calendar-day-number"
                    onFocus={() => {
                      if (hasHoverContent) setHoveredDayKey(key)
                    }}
                    onBlur={() => {
                      setHoveredDayKey((current) => (current === key ? null : current))
                    }}
                    onClick={(event) => {
                      event.stopPropagation()
                      onSelectDate(day)
                    }}
                  >
                    {day.getDate()}
                  </button>
                  {adjustment ? (
                    <span
                      className={cx(
                        'schedule-adj-badge',
                        adjustment.kind === 'holiday' ? 'is-holiday' : 'is-makeup'
                      )}
                      title={`来自本地调休规则：${adjustment.label}`}
                    >
                      {adjustment.kind === 'holiday' ? '停课' : '调休'}
                    </span>
                  ) : null}
                  <div className={cx('calendar-session-dots')}>
                    {sessions.slice(0, 4).map(({ course, session }) => (
                      <span
                        key={`${course.id}-${session.id}`}
                        className={cx('calendar-session-dot')}
                        style={{ ['--dot-color' as string]: course.color }}
                        title={`${courseLabel(course)} ${session.startTime}`}
                      />
                    ))}
                  </div>
                </div>
                {visibleExams.map((item) => (
                  <button
                    type="button"
                    key={item.exam.id}
                    className={cx('calendar-exam-event')}
                    data-testid="calendar-exam-event"
                    title={`考试：${item.exam.title}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      onOpenExam(item)
                    }}
                  >
                    考 · {item.exam.title}
                  </button>
                ))}
                {visibleTasks.map((task) => {
                  const closedOrArchived = isTaskClosedOrArchived(task)
                  const settled = !isTaskActionable(task) && !closedOrArchived
                  return (
                    <button
                      type="button"
                      key={task.id}
                      className={cx('calendar-event', closedOrArchived && 'is-archived')}
                      data-testid="calendar-event"
                      style={{ ['--event-color' as string]: taskColor(task, courseById) }}
                      title={closedOrArchived ? `${task.title}（已截止归档）` : task.title}
                      onClick={(event) => {
                        event.stopPropagation()
                        onOpenTask(task)
                      }}
                    >
                      {settled ? '✓ ' : ''}
                      {task.title}
                    </button>
                  )
                })}
                {hiddenCount > 0 ? (
                  <span className={cx('calendar-more')} data-testid="calendar-more">
                    还有 {hiddenCount} 项
                  </span>
                ) : null}
                {showHoverCard ? (
                  <div
                    className={cx(
                      'calendar-month-hover-card',
                      alignRight && 'is-align-right',
                      alignTop && 'is-align-top'
                    )}
                    role="tooltip"
                  >
                    <div className={cx('calendar-hover-head')}>
                      <strong>
                        {format(day, 'M月d日')} · 周{WEEKDAY_NAMES[day.getDay()]}
                      </strong>
                      {adjustment ? (
                        <span
                          className={cx(
                            'schedule-adj-badge',
                            adjustment.kind === 'holiday' ? 'is-holiday' : 'is-makeup'
                          )}
                        >
                          {adjustment.kind === 'holiday' ? '停课' : '调休'}
                        </span>
                      ) : null}
                    </div>
                    {adjustment ? (
                      <div className={cx('calendar-hover-adj-note')}>{adjustment.label}</div>
                    ) : null}
                    {sessions.length > 0 ? (
                      <div className={cx('calendar-hover-section')}>
                        <div className={cx('calendar-hover-label')}>课程（{sessions.length}）</div>
                        {sessions.slice(0, 3).map(({ course, session }) => (
                          <div
                            className={cx('calendar-hover-row')}
                            key={`${course.id}-${session.id}`}
                          >
                            <span
                              className={cx('calendar-legend-dot')}
                              style={{ background: course.color }}
                              aria-hidden="true"
                            />
                            <span className={cx('calendar-hover-time')}>{session.startTime}</span>
                            <span className={cx('calendar-hover-title')}>
                              {courseDisplay(course).title}
                            </span>
                          </div>
                        ))}
                        {sessions.length > 3 ? (
                          <div className={cx('calendar-hover-more')}>
                            另有 {sessions.length - 3} 节课
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {dayExams.length > 0 || dayTasks.length > 0 ? (
                      <div className={cx('calendar-hover-section')}>
                        <div className={cx('calendar-hover-label')}>
                          截止与考试（{dayExams.length + dayTasks.length}）
                        </div>
                        {dayExams.slice(0, 2).map((item) => (
                          <div className={cx('calendar-hover-row', 'is-exam')} key={item.exam.id}>
                            <span className={cx('calendar-hover-time')}>
                              {item.exam.startAt ? formatTime(item.exam.startAt) : '考试'}
                            </span>
                            <span className={cx('calendar-hover-title')}>
                              考 · {item.exam.title}
                            </span>
                          </div>
                        ))}
                        {dayTasks
                          .slice(0, Math.max(1, 3 - Math.min(2, dayExams.length)))
                          .map((t) => (
                            <div className={cx('calendar-hover-row')} key={t.id}>
                              <span
                                className={cx('calendar-legend-dot')}
                                style={{ background: taskColor(t, courseById) }}
                                aria-hidden="true"
                              />
                              <span className={cx('calendar-hover-time')}>
                                {formatTime(t.dueAt)}
                              </span>
                              <span className={cx('calendar-hover-title')}>{t.title}</span>
                            </div>
                          ))}
                        {dayExams.length + dayTasks.length > 3 ? (
                          <div className={cx('calendar-hover-more')}>
                            点击查看全部 {dayExams.length + dayTasks.length} 项
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </section>
      <CalendarMonthAgenda
        selectedDate={selectedDate}
        selectedAgenda={selectedAgenda}
        now={now}
        courseById={courseById}
        courseLabel={courseLabel}
        semesterCourses={semesterCourses}
        scheduleAdjustments={scheduleAdjustments}
        onOpenCourse={onOpenCourse}
        onOpenTask={onOpenTask}
        onOpenExam={onOpenExam}
        onOpenDayView={onOpenDayView}
      />
    </div>
  )
}
