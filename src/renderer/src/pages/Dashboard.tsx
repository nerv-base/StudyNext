import { useState, type JSX } from 'react'
import type {
  AppNotice,
  ChaoxingSessionStatus,
  Course,
  CourseActivitiesSnapshot,
  Exam,
  HomeworkDraftSummary,
  NavigateTarget,
  StudyNote,
  SyncStatus,
  Task,
  ThemeMode
} from '@shared/types'
import type { ScheduleAdjustment } from '@shared/schedule-rules'
import { useMinuteClock } from '../hooks/useMinuteClock'
import { createModuleCx } from '../lib/css-modules'
import type { WorkspaceCapabilities } from '../lib/workspace-capabilities'
import { Calendar } from './Calendar'
import { UnipusExpiredBanner, type UnipusExpiredBannerProps } from '../components/SourceBadges'
import { type CourseActivityItem } from '../components/TodayActivitiesCard'
import { TodayBottomShelf } from './dashboard/TodayBottomShelf'
import { TodayHeroHeader } from './dashboard/TodayHeroHeader'
import { TodaySchedulePanel } from './dashboard/TodaySchedulePanel'
import { TodayWorkColumn } from './dashboard/TodayWorkColumn'
import { useDashboardData } from './dashboard/use-dashboard-data'
import todayHeroStyles from './dashboard/TodayHero.module.css'

const cx = createModuleCx(todayHeroStyles)

/** 透传给内嵌完整日历的非破坏性视图请求。 */
type CalendarViewRequest = { view: 'timetable' | 'day' | 'month'; nonce: number }

interface DashboardProps {
  workspaceId?: string | undefined
  courses: Course[]
  tasks: Task[]
  exams?: Exam[]
  studyNotes?: StudyNote[]
  notices: AppNotice[]
  activitiesSnapshot?: CourseActivitiesSnapshot | null | undefined
  activitiesLoading?: boolean | undefined
  readOnly?: boolean | undefined
  capabilities?: WorkspaceCapabilities
  syncStatus: SyncStatus
  unipusConnected?: boolean
  chaoxing: ChaoxingSessionStatus
  autoSyncError: string | null
  autoRefreshMinutes?: number
  weekStartsOn: 0 | 1
  theme?: ThemeMode | undefined
  scheduleAdjustments?: readonly ScheduleAdjustment[] | undefined
  homeworkDraftSummaries?: Readonly<Record<string, HomeworkDraftSummary>> | undefined
  unipusExpiredBanner?: UnipusExpiredBannerProps | null | undefined
  onOpenExam?: ((exam: Exam) => void) | undefined
  onOpenTask: (task: Task) => void
  onOpenTaskInPortal: (task: Task) => void
  onOpenSubmissionWorkbench?: ((task: Task) => void) | undefined
  onOpenCourse: (course: Course) => void
  onOpenCourseByKey?: ((courseKey: string) => void) | undefined
  onOpenActivity?: ((activity: CourseActivityItem) => void) | undefined
  onOpenNote?: ((note: StudyNote) => void) | undefined
  onToggleTask: (task: Task) => void
  onArchiveTask?: ((task: Task, archived: boolean) => void) | undefined
  onCreateTask: () => void
  onQuickSync: () => void
  onRefreshActivities?: (() => void) | undefined
  onOpenActivityOfficial?: ((url: string) => void) | undefined
  onExportScheduleIcs?: ((semester: string | null) => void) | undefined
  onOpenOverdueTasks: () => void
  onConnectChaoxing?: () => void
  onOpenCommandPalette?: (() => void) | undefined
  onToggleTheme?: (() => void) | undefined
  onOpenChaoxingHome: () => void
  /** 打开学习通验证页面并在 Portal 内展示安全验证引导条。 */
  onOpenChaoxingVerification?: (() => void) | undefined
  onNavigate: (target: NavigateTarget) => void
  /** 单条通知标记已读（主进程持久化，同步后仍保持已读）。 */
  onMarkNoticeRead?: ((id: string) => Promise<void>) | undefined
}

export function Dashboard({
  workspaceId = 'default',
  courses,
  tasks,
  exams = [],
  studyNotes = [],
  notices,
  activitiesSnapshot = null,
  activitiesLoading = false,
  capabilities,
  readOnly = capabilities?.readOnly ?? false,
  syncStatus,
  chaoxing,
  unipusConnected = false,
  autoSyncError,
  autoRefreshMinutes = 5,
  weekStartsOn,
  theme = 'light',
  scheduleAdjustments,
  homeworkDraftSummaries,
  unipusExpiredBanner = null,
  onOpenExam,
  onOpenTask,
  onOpenTaskInPortal,
  onOpenSubmissionWorkbench,
  onOpenCourse,
  onOpenCourseByKey,
  onOpenActivity,
  onOpenNote,
  onToggleTask,
  onArchiveTask,
  onCreateTask,
  onQuickSync,
  onRefreshActivities,
  onOpenActivityOfficial,
  onExportScheduleIcs,
  onOpenOverdueTasks,
  onConnectChaoxing,
  onOpenCommandPalette,
  onToggleTheme,
  onOpenChaoxingHome,
  onOpenChaoxingVerification,
  onNavigate,
  onMarkNoticeRead
}: DashboardProps): JSX.Element {
  const now = useMinuteClock()
  const [clearQuoteIndex, setClearQuoteIndex] = useState(0)
  const [calendarViewRequest, setCalendarViewRequest] = useState<CalendarViewRequest | undefined>(
    undefined
  )

  const data = useDashboardData({
    now,
    courses,
    tasks,
    exams,
    studyNotes,
    notices,
    syncStatus,
    chaoxing,
    autoSyncError,
    autoRefreshMinutes,
    unipusConnected,
    readOnly,
    scheduleAdjustments,
    clearQuoteIndex
  })

  const {
    courseLabel,
    currentWeek,
    dataCondition,
    isCleanLoginOnboarding,
    isSyncing,
    nextClass,
    upcomingExams,
    todayActiveCourses,
    todaySessions,
    nowMinutes,
    openCount,
    openTasks,
    overdueCount,
    reviewEmpty,
    noticesEmpty,
    sereneClearHint,
    todoEmpty,
    weeklyRhythm,
    activeClearMessage
  } = data

  const liveClassBadge = nextClass ? (
    <button
      type="button"
      className={cx(
        'today-next-class-pill',
        nextClass.kind === 'live' && 'live',
        nextClass.kind === 'upcoming_day' && 'upcoming'
      )}
      onClick={() => onOpenCourse(nextClass.course)}
    >
      <span className={cx('today-next-class-dot')} />
      {nextClass.kind === 'live'
        ? `上课中 ${nextClass.session.startTime}`
        : nextClass.kind === 'next_today'
          ? `下一节 ${nextClass.session.startTime}`
          : `下节 · ${nextClass.timeHint}`}{' '}
      · {courseLabel(nextClass.course)}
      {nextClass.session.location ? ` · ${nextClass.session.location}` : ''}
      {nextClass.kind !== 'upcoming_day' ? ` · ${nextClass.timeHint}` : ''}
    </button>
  ) : null

  /** 展开本周课表：尊重 prefers-reduced-motion，目标节点缺失时静默失败。 */
  const scrollToWeekTimetable = (): void => {
    const target = document.getElementById('today-week-timetable')
    if (!target) return
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }

  /** 平滑滚动到内嵌完整日历，并请求它切换到指定视图（非破坏性 prop）。 */
  const requestCalendarView = (view: 'timetable' | 'month'): void => {
    setCalendarViewRequest((current) => ({ view, nonce: (current?.nonce ?? 0) + 1 }))
    scrollToWeekTimetable()
  }

  return (
    <div
      className={`studio-page ${cx('studio-today')}${isCleanLoginOnboarding ? ' is-onboarding' : ''}`}
      data-testid="today-page"
    >
      {unipusExpiredBanner ? <UnipusExpiredBanner {...unipusExpiredBanner} /> : null}

      <TodayHeroHeader
        data={data}
        theme={theme}
        readOnly={readOnly}
        courseCount={courses.length}
        taskCount={tasks.length}
        noteCount={studyNotes.length}
        onQuickSync={onQuickSync}
        onCreateTask={onCreateTask}
        onOpenChaoxingHome={onOpenChaoxingHome}
        onOpenChaoxingVerification={onOpenChaoxingVerification}
        onConnectChaoxing={onConnectChaoxing}
        onOpenCommandPalette={onOpenCommandPalette}
        onToggleTheme={onToggleTheme}
        onOpenCourse={onOpenCourse}
        onNavigate={onNavigate}
        scrollToWeekTimetable={scrollToWeekTimetable}
      />

      {!isCleanLoginOnboarding ? (
        <>
          <div className={cx('opal-mid-grid')}>
            <TodaySchedulePanel
              courses={courses}
              tasks={tasks}
              exams={exams}
              now={now}
              weekStartsOn={weekStartsOn}
              scheduleAdjustments={scheduleAdjustments}
              todayActiveCourses={todayActiveCourses}
              todaySessions={todaySessions}
              nowMinutes={nowMinutes}
              currentWeek={currentWeek}
              onOpenCourse={onOpenCourse}
              onOpenTask={onOpenTask}
              onNavigate={onNavigate}
              requestCalendarView={requestCalendarView}
            />

            <TodayWorkColumn
              workspaceId={workspaceId}
              courses={courses}
              tasks={tasks}
              exams={exams}
              now={now}
              readOnly={readOnly}
              scheduleAdjustments={scheduleAdjustments}
              homeworkDraftSummaries={homeworkDraftSummaries}
              dataCondition={dataCondition}
              todoEmpty={todoEmpty}
              openCount={openCount}
              overdueCount={overdueCount}
              openTasks={openTasks}
              sereneClearHint={sereneClearHint}
              activeClearMessage={activeClearMessage}
              setClearQuoteIndex={setClearQuoteIndex}
              isSyncing={isSyncing}
              onOpenExam={onOpenExam}
              onOpenTask={onOpenTask}
              onOpenTaskInPortal={onOpenTaskInPortal}
              onOpenSubmissionWorkbench={onOpenSubmissionWorkbench}
              onToggleTask={onToggleTask}
              onArchiveTask={onArchiveTask}
              onOpenOverdueTasks={onOpenOverdueTasks}
              onQuickSync={onQuickSync}
              onConnectChaoxing={onConnectChaoxing}
              onNavigate={onNavigate}
            />
          </div>

          <TodayBottomShelf
            courses={courses}
            todayActiveCourses={todayActiveCourses}
            tasks={tasks}
            studyNotes={studyNotes}
            notices={notices}
            now={now}
            readOnly={readOnly}
            dataCondition={dataCondition}
            reviewEmpty={reviewEmpty}
            noticesEmpty={noticesEmpty}
            weeklyRhythm={weeklyRhythm}
            upcomingExams={upcomingExams}
            activitiesSnapshot={activitiesSnapshot}
            activitiesLoading={activitiesLoading}
            onOpenCourse={onOpenCourse}
            onOpenTask={onOpenTask}
            onOpenNote={onOpenNote}
            onNavigate={onNavigate}
            onMarkNoticeRead={onMarkNoticeRead}
            onOpenCourseByKey={onOpenCourseByKey}
            onOpenActivity={onOpenActivity}
            onRefreshActivities={onRefreshActivities}
            onOpenActivityOfficial={onOpenActivityOfficial}
          >
            <Calendar
              embedded
              tasks={tasks}
              courses={courses}
              exams={exams}
              now={now}
              weekStartsOn={weekStartsOn}
              scheduleAdjustments={scheduleAdjustments}
              externalViewRequest={calendarViewRequest}
              headerBadge={liveClassBadge}
              onOpenTask={onOpenTask}
              onOpenTaskInPortal={onOpenTaskInPortal}
              onOpenCourse={onOpenCourse}
              onNavigateExams={(exam) => (onOpenExam ? onOpenExam(exam) : onNavigate('exams'))}
              onExportIcs={onExportScheduleIcs}
            />
          </TodayBottomShelf>
        </>
      ) : null}
    </div>
  )
}
