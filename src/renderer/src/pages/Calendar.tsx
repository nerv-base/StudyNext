import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  format,
  isSameDay,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks
} from 'date-fns'
import type { Course, Exam, Task } from '@shared/types'
import { getSemesterWindow, listSemesterOptions } from '@shared/semesters'
import {
  buildCourseDisplayMap,
  buildDayAgenda,
  groupExamsByLocalDay,
  groupTasksByLocalDay,
  resolveEffectiveCalendarSemesterKey,
  selectCalendarSemesterCourses,
  type DayExamItem
} from '@shared/today-schedule'
import type { ScheduleAdjustment } from '@shared/schedule-rules'
import { useMinuteClock } from '../hooks/useMinuteClock'
import { createModuleCx } from '../lib/css-modules'
import {
  CALENDAR_VIEW_ORDER,
  WEEKDAY_NAMES,
  type CalendarView,
  type CalendarViewDir
} from './calendar/calendar-helpers'
import { CalendarControls } from './calendar/CalendarToolbar'
import { CalendarTimetableView } from './calendar/CalendarTimetableView'
import { CalendarDayView } from './calendar/CalendarDayView'
import { CalendarMonthView } from './calendar/CalendarMonthView'
import toolbarStyles from './calendar/CalendarToolbar.module.css'

const cx = createModuleCx(toolbarStyles)

interface CalendarProps {
  tasks: Task[]
  courses: Course[]
  exams?: Exam[]
  now?: Date
  weekStartsOn: 0 | 1
  scheduleAdjustments?: readonly ScheduleAdjustment[] | undefined
  embedded?: boolean
  headerBadge?: JSX.Element | null
  /**
   * 非破坏性外部视图请求：首页的简略版课表面板点击「展开完整周课表 / 月视图」时
   * 传入一个带 nonce 的请求，内嵌日历在 effect 中跟随切换到对应视图。
   */
  externalViewRequest?: { view: CalendarView; nonce: number } | undefined
  onOpenTask: (task: Task) => void
  onOpenTaskInPortal?: (task: Task) => void
  onOpenCourse: (course: Course) => void
  onNavigateExams?: ((exam: Exam) => void) | undefined
  onExportIcs?: ((semester: string | null) => void) | undefined
}

export function Calendar({
  tasks,
  courses,
  exams = [],
  now: externalNow,
  weekStartsOn,
  scheduleAdjustments,
  embedded = false,
  headerBadge = null,
  externalViewRequest,
  onOpenTask,
  onOpenTaskInPortal,
  onOpenCourse,
  onNavigateExams,
  onExportIcs
}: CalendarProps): JSX.Element {
  const [view, setView] = useState<CalendarView>('timetable')
  const [viewDir, setViewDir] = useState<CalendarViewDir>('none')
  const [hoveredCourseId, setHoveredCourseId] = useState<string | null>(null)
  const [focusedCourseId, setFocusedCourseId] = useState<string | null>(null)
  const spotlightCourseId = hoveredCourseId ?? focusedCourseId
  // null = auto-follow live `now` (including across midnight / semester transitions)
  const [manualDate, setManualDate] = useState<Date | null>(null)
  const fallbackNow = useMinuteClock(externalNow === undefined)
  // undefined = auto mode (follows active semester at `selectedDate`); null = user chose all; string = manual semester
  const [manualSemesterKey, setManualSemesterKey] = useState<string | null | undefined>(undefined)

  const now = externalNow ?? fallbackNow
  const selectedDate = manualDate ?? now
  const anchor = selectedDate

  const semesterOptions = useMemo(() => listSemesterOptions(courses), [courses])
  const semesterKey = useMemo(
    () => resolveEffectiveCalendarSemesterKey(courses, manualSemesterKey, selectedDate),
    [courses, manualSemesterKey, selectedDate]
  )

  const semesterCourses = useMemo(
    () => selectCalendarSemesterCourses(courses, semesterKey, manualSemesterKey === undefined),
    [courses, semesterKey, manualSemesterKey]
  )
  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses])
  const courseDisplayMap = useMemo(() => buildCourseDisplayMap(courses), [courses])
  const courseDisplay = (course: Course) =>
    courseDisplayMap.get(course.id) ?? {
      title: course.name,
      classTag: null,
      fullLabel: course.name
    }
  const courseLabel = (course: Course): string => courseDisplay(course).fullLabel

  const tasksByDay = useMemo(() => groupTasksByLocalDay(tasks), [tasks])
  const examsByDay = useMemo(() => groupExamsByLocalDay(exams, courses, now), [exams, courses, now])

  const openExamItem = (item: DayExamItem): void => {
    onNavigateExams?.(item.exam)
  }

  const resolveViewDir = (nextView: CalendarView): CalendarViewDir => {
    const from = CALENDAR_VIEW_ORDER.indexOf(view)
    const to = CALENDAR_VIEW_ORDER.indexOf(nextView)
    if (from === to) return 'none'
    return to > from ? 'next' : 'prev'
  }

  /** Unified date navigation helper keeping selectedDate & anchor synchronized across views. */
  const focusDate = (nextDate: Date, nextView?: CalendarView): void => {
    setManualDate(nextDate)
    if (nextView) {
      setViewDir(resolveViewDir(nextView))
      setView(nextView)
    }
  }

  const switchView = (nextView: CalendarView): void => {
    setViewDir(resolveViewDir(nextView))
    setView(nextView)
  }

  // 跟随首页简略版面板的展开请求；nonce 幂等保护保证同一次点击只生效一次。
  const externalNonceRef = useRef<number | null>(null)
  useEffect(() => {
    const request = externalViewRequest
    if (!request || externalNonceRef.current === request.nonce) return
    externalNonceRef.current = request.nonce
    const from = CALENDAR_VIEW_ORDER.indexOf(view)
    const to = CALENDAR_VIEW_ORDER.indexOf(request.view)
    setViewDir(from === to ? 'none' : to > from ? 'next' : 'prev')
    setView(request.view)
  }, [externalViewRequest, view])

  const openDayView = (date: Date): void => {
    focusDate(date, 'day')
  }

  const weekDays = useMemo(() => {
    const start = startOfWeek(anchor, { weekStartsOn })
    return eachDayOfInterval({ start, end: addWeeks(start, 1) }).slice(0, 7)
  }, [anchor, weekStartsOn])

  const selectedAgenda = useMemo(
    () =>
      buildDayAgenda(
        selectedDate,
        semesterCourses,
        tasksByDay,
        examsByDay,
        tasks,
        now,
        scheduleAdjustments
      ),
    [selectedDate, semesterCourses, tasksByDay, examsByDay, tasks, now, scheduleAdjustments]
  )

  const title =
    view === 'month'
      ? `${anchor.getFullYear()} 年 ${anchor.getMonth() + 1} 月`
      : view === 'day'
        ? `${format(selectedDate, 'M月d日')} · 周${WEEKDAY_NAMES[selectedDate.getDay()]}`
        : `${format(weekDays[0] ?? anchor, 'M月d日')} – ${format(weekDays[6] ?? anchor, 'M月d日')}`

  const anchorSemesterWindow = getSemesterWindow(semesterCourses, selectedDate)
  const activeWeekNumber =
    semesterKey === null && semesterOptions.length > 1 ? null : anchorSemesterWindow.currentWeek

  const todayWeekday = now.getDay() === 0 ? 7 : now.getDay()
  const isCurrentWeekAnchor = isSameDay(
    startOfWeek(anchor, { weekStartsOn }),
    startOfWeek(now, { weekStartsOn })
  )
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const canExportIcs = semesterCourses.some((course) => course.schedule.length > 0)

  const move = (direction: -1 | 1): void => {
    const base = selectedDate
    const next =
      view === 'month'
        ? direction < 0
          ? subMonths(base, 1)
          : addMonths(base, 1)
        : view === 'day'
          ? direction < 0
            ? subDays(base, 1)
            : addDays(base, 1)
          : direction < 0
            ? subWeeks(base, 1)
            : addWeeks(base, 1)
    focusDate(next)
  }

  const goToday = (): void => {
    setManualDate(null)
  }

  const controls = (
    <CalendarControls
      view={view}
      onSwitchView={switchView}
      semesterOptions={semesterOptions}
      semesterKey={semesterKey}
      onSelectSemester={setManualSemesterKey}
      canExportIcs={canExportIcs}
      onExportIcs={onExportIcs}
    />
  )

  const body =
    view === 'timetable' ? (
      <CalendarTimetableView
        weekDays={weekDays}
        weekStartsOn={weekStartsOn}
        semesterCourses={semesterCourses}
        tasks={tasks}
        tasksByDay={tasksByDay}
        examsByDay={examsByDay}
        scheduleAdjustments={scheduleAdjustments}
        now={now}
        nowMinutes={nowMinutes}
        todayWeekday={todayWeekday}
        isCurrentWeekAnchor={isCurrentWeekAnchor}
        activeWeekNumber={activeWeekNumber}
        title={title}
        courseById={courseById}
        courseDisplay={courseDisplay}
        spotlightCourseId={spotlightCourseId}
        onHoverCourse={setHoveredCourseId}
        onFocusCourse={setFocusedCourseId}
        onMove={move}
        onToday={goToday}
        onOpenCourse={onOpenCourse}
        onOpenTask={onOpenTask}
        onOpenExam={openExamItem}
        onOpenDayView={openDayView}
      />
    ) : view === 'day' ? (
      <CalendarDayView
        selectedDate={selectedDate}
        selectedAgenda={selectedAgenda}
        semesterCourses={semesterCourses}
        scheduleAdjustments={scheduleAdjustments}
        now={now}
        nowMinutes={nowMinutes}
        activeWeekNumber={activeWeekNumber}
        courseById={courseById}
        courseDisplay={courseDisplay}
        courseLabel={courseLabel}
        onMove={move}
        onToday={goToday}
        onOpenCourse={onOpenCourse}
        onOpenTask={onOpenTask}
        onOpenTaskInPortal={onOpenTaskInPortal}
        onOpenExam={openExamItem}
      />
    ) : (
      <CalendarMonthView
        anchor={anchor}
        selectedDate={selectedDate}
        weekStartsOn={weekStartsOn}
        semesterCourses={semesterCourses}
        tasksByDay={tasksByDay}
        examsByDay={examsByDay}
        scheduleAdjustments={scheduleAdjustments}
        courseById={courseById}
        courseDisplay={courseDisplay}
        courseLabel={courseLabel}
        title={title}
        selectedAgenda={selectedAgenda}
        now={now}
        onSelectDate={focusDate}
        onMove={move}
        onToday={goToday}
        onOpenCourse={onOpenCourse}
        onOpenTask={onOpenTask}
        onOpenExam={openExamItem}
        onOpenDayView={() => switchView('day')}
      />
    )

  /** 视图主体：key={view} 触发方向感衔接动效（data-view-dir 决定入场方向）。 */
  const stagedBody = (
    <div className={cx('calendar-view-stage')} key={view} data-view-dir={viewDir}>
      {body}
    </div>
  )

  if (embedded) {
    return (
      <section
        className={cx('today-timetable-section')}
        id="today-week-timetable"
        aria-label="本周课表"
      >
        <div className={cx('today-timetable-head')} data-testid="calendar-timetable-head">
          <div className={cx('today-timetable-title-group')}>
            <h2>{view === 'timetable' ? '本周课表' : view === 'day' ? '日视图' : '月视图'}</h2>
            {headerBadge}
          </div>
          {controls}
        </div>
        {stagedBody}
      </section>
    )
  }

  return (
    <div className={`studio-page ${cx('studio-calendar-page')}`}>
      <header className="studio-page-head">
        <div>
          <h1 className="page-title">课表与日历</h1>
        </div>
        {controls}
      </header>
      {stagedBody}
    </div>
  )
}
