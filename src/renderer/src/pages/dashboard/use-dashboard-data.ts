import { useMemo } from 'react'
import { differenceInCalendarDays } from 'date-fns'
import type {
  AppNotice,
  ChaoxingSessionStatus,
  Course,
  Exam,
  StudyNote,
  SyncStatus,
  Task
} from '@shared/types'
import { addLocalDays, isDueAtUnknown, startOfLocalDay } from '@shared/domain'
import { getSemesterWindow } from '@shared/semesters'
import {
  dashboardOpenCandidates,
  dashboardOverdueCount,
  dashboardPreviewTasks
} from '@shared/dashboard-tasks'
import { getDashboardEmptyCopy, type DashboardEmptyCopy } from '@shared/dashboard-empty'
import {
  isChaoxingSecurityBlocked,
  isDataFreshnessStale,
  isSecurityBlockedMessage,
  resolveLastCompleteSyncAt,
  summarizeSyncIssueDetail
} from '@shared/sync-feedback'
import {
  buildDaySessions,
  classifyExamBucket,
  findNextUpcomingClass,
  getSessionsForDate,
  formatLocalDateKey,
  getUpcomingDashboardExams,
  selectCoursesActiveAt
} from '@shared/today-schedule'
import { findAdjustmentForDate, type ScheduleAdjustment } from '@shared/schedule-rules'
import {
  buildClearDayMessages,
  buildDeskGreetingWhisper,
  buildWeeklyRhythm
} from '@shared/today-delight'
import { formatDateTime, relativeTime } from '../../lib/format'
import { useCourseDisplayTools } from './course-display'

const WEEKDAY_SHORT = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
const DEFAULT_TOTAL_WEEKS = 16

export interface UseDashboardDataParams {
  now: Date
  courses: Course[]
  tasks: Task[]
  exams: Exam[]
  studyNotes: StudyNote[]
  notices: AppNotice[]
  syncStatus: SyncStatus
  chaoxing: ChaoxingSessionStatus
  autoSyncError: string | null
  autoRefreshMinutes: number
  unipusConnected: boolean
  readOnly: boolean
  scheduleAdjustments: readonly ScheduleAdjustment[] | undefined
  clearQuoteIndex: number
}

export function useDashboardData({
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
}: UseDashboardDataParams) {
  const { courseDisplay, courseLabel } = useCourseDisplayTools(courses)

  const todayActiveCourses = useMemo(() => selectCoursesActiveAt(courses, now), [courses, now])

  const todayWeekday = now.getDay() === 0 ? 7 : now.getDay()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const semesterWindow = useMemo(
    () => getSemesterWindow(todayActiveCourses, now),
    [todayActiveCourses, now]
  )
  const currentWeek = semesterWindow.currentWeek
  const totalWeeks = Math.max(
    Math.round(semesterWindow.maxWeek) || DEFAULT_TOTAL_WEEKS,
    currentWeek ?? 1
  )

  const examWeekInfo = useMemo(() => {
    let nextExamDays: number | null = null
    for (const exam of exams) {
      if (!exam.startAt) continue
      const start = new Date(exam.startAt)
      if (!Number.isFinite(start.getTime()) || start < now) continue
      const days = differenceInCalendarDays(start, now)
      if (nextExamDays === null || days < nextExamDays) nextExamDays = days
    }
    return { nextExamDays }
  }, [exams, now])

  const todaySessions = useMemo(
    () => buildDaySessions(todayActiveCourses, tasks, now, now, scheduleAdjustments),
    [todayActiveCourses, tasks, now, scheduleAdjustments]
  )

  const nextClass = useMemo(
    () => findNextUpcomingClass(courses, now, 7, scheduleAdjustments),
    [courses, now, scheduleAdjustments]
  )

  const todayAdjustment = useMemo(
    () => findAdjustmentForDate(scheduleAdjustments, formatLocalDateKey(now)),
    [scheduleAdjustments, now]
  )

  const upcomingExams = useMemo(
    () => getUpcomingDashboardExams(exams, courses, now, { windowDays: 14, limit: 6 }),
    [exams, courses, now]
  )

  const openCandidates = useMemo(() => dashboardOpenCandidates(tasks, now), [tasks, now])
  const openTasks = useMemo(() => dashboardPreviewTasks(tasks, now, 6), [tasks, now])
  const openCount = openCandidates.length
  const overdueCount = useMemo(() => dashboardOverdueCount(tasks, now), [tasks, now])

  const dateHeading = `${now.getMonth() + 1}月${now.getDate()}日 · ${WEEKDAY_SHORT[todayWeekday]}`
  const isSyncing = syncStatus.state === 'syncing'
  const authenticated = chaoxing.authState === 'authenticated'
  const isCleanLoginOnboarding =
    !authenticated &&
    !readOnly &&
    !isSyncing &&
    courses.length === 0 &&
    tasks.length === 0 &&
    exams.length === 0 &&
    studyNotes.length === 0 &&
    notices.length === 0

  const emptyContext = useMemo(
    () => ({ syncStatus, chaoxing, autoSyncError }),
    [syncStatus, chaoxing, autoSyncError]
  )
  const todoEmpty: DashboardEmptyCopy = useMemo(
    () => getDashboardEmptyCopy('todo', emptyContext),
    [emptyContext]
  )
  const reviewEmpty: DashboardEmptyCopy = useMemo(
    () => getDashboardEmptyCopy('review', emptyContext),
    [emptyContext]
  )
  const noticesEmpty: DashboardEmptyCopy = useMemo(
    () => getDashboardEmptyCopy('notices', emptyContext),
    [emptyContext]
  )
  const dataCondition = todoEmpty.condition
  const lastCompleteSyncAt = resolveLastCompleteSyncAt(syncStatus, chaoxing)
  const syncIssueDetail = summarizeSyncIssueDetail(
    syncStatus.detail ?? chaoxing.lastOutcomeDetail ?? chaoxing.detail,
    110
  )
  const securityBlocked =
    isChaoxingSecurityBlocked(chaoxing) ||
    isSecurityBlockedMessage(
      autoSyncError ?? syncStatus.message ?? chaoxing.message,
      syncIssueDetail
    )
  const isStaleSuccess =
    dataCondition === 'success' &&
    isDataFreshnessStale(lastCompleteSyncAt, autoRefreshMinutes, now.getTime())

  const showSyncStatusStrip =
    dataCondition === 'failure' ||
    dataCondition === 'partial' ||
    dataCondition === 'expired' ||
    dataCondition === 'not_connected' ||
    dataCondition === 'import' ||
    dataCondition === 'not_synced' ||
    dataCondition === 'unknown' ||
    isStaleSuccess

  const syncStripDetail = (() => {
    if (dataCondition === 'failure') {
      const reason = autoSyncError || syncIssueDetail || syncStatus.message
      const staleHint = lastCompleteSyncAt
        ? `保留上次完整同步数据（${formatDateTime(lastCompleteSyncAt)}），但可能不是最新`
        : '当前没有可确认的完整平台同步结果'
      return reason ? `${reason} · ${staleHint}` : staleHint
    }
    if (dataCondition === 'partial') {
      const baseHint = lastCompleteSyncAt
        ? `部分平台数据未更新（上次完整同步：${formatDateTime(lastCompleteSyncAt)}），旧数据仍可查看`
        : '部分平台数据未更新（尚未完成过完整同步），请以学习通为准'
      return syncIssueDetail ? `${syncIssueDetail} · ${baseHint}` : baseHint
    }
    if (dataCondition === 'expired') {
      return '学习通会话已失效；本地已有课程与任务仍可用，重新登录后恢复同步'
    }
    if (dataCondition === 'not_connected') {
      return '当前仅展示本地数据；登录学习通后可自动同步课程、作业、考试与通知'
    }
    if (dataCondition === 'import') {
      return '当前数据来自本地快照导入，不含实时平台状态'
    }
    if (dataCondition === 'not_synced') {
      return '学习通已连接，点击「立即同步」拉取最新课程、作业与通知'
    }
    if (isStaleSuccess && lastCompleteSyncAt) {
      return `上次完整同步于 ${formatDateTime(lastCompleteSyncAt)}（${relativeTime(lastCompleteSyncAt)}），可能已有新作业或截止变更`
    }
    return '当前仅展示本地已有记录，无法确认平台是否有新任务或状态变更'
  })()

  const tomorrow = startOfLocalDay(addLocalDays(now, 1))
  const hasDeadlineThroughToday = openCandidates.some(
    (task) => !isDueAtUnknown(task.dueAt) && Date.parse(task.dueAt) < tomorrow.getTime()
  )
  const weeklyRhythm = useMemo(
    () => buildWeeklyRhythm(tasks, studyNotes, now),
    [tasks, studyNotes, now]
  )

  const unfinishedTodayExamCount = exams.filter((exam) => {
    const start = exam.startAt ? Date.parse(exam.startAt) : Number.NaN
    const bucket = classifyExamBucket(exam, now.getTime())
    return (
      (bucket === 'ongoing' && (!exam.endAt || Date.parse(exam.endAt) > now.getTime())) ||
      (start >= startOfLocalDay(now).getTime() &&
        start < tomorrow.getTime() &&
        bucket !== 'past' &&
        (!exam.endAt || Date.parse(exam.endAt) > now.getTime()))
    )
  }).length
  const deskGreetingWhisper = buildDeskGreetingWhisper({
    now,
    todaySessionCount: todaySessions.length,
    openCount,
    overdueCount,
    hasDeadlineToday: hasDeadlineThroughToday,
    isHoliday: todayAdjustment?.kind === 'holiday',
    syncState:
      syncStatus.source === 'import' && syncStatus.state === 'success'
        ? 'not_configured'
        : syncStatus.state,
    chaoxingConnected: chaoxing.authState === 'authenticated',
    unipusConnected,
    unfinishedTodayExamCount
  })
  const completedTodayCount = weeklyRhythm.days[weeklyRhythm.days.length - 1]?.taskCount ?? 0
  const clearDayMessages = useMemo(
    () =>
      buildClearDayMessages({
        now,
        completedTodayCount,
        isWeekend: now.getDay() === 0 || now.getDay() === 6
      }),
    [now, completedTodayCount]
  )
  const activeClearMessage =
    clearDayMessages[clearQuoteIndex % clearDayMessages.length] ?? clearDayMessages[0] ?? ''

  const sereneClearHint = ((): string | null => {
    if (
      dataCondition !== 'success' ||
      hasDeadlineThroughToday ||
      unfinishedTodayExamCount > 0 ||
      openCount > 0
    )
      return null
    const nextDdl = openTasks.find((task) => !isDueAtUnknown(task.dueAt))
    if (nextDdl) return `下一项截止：${nextDdl.title} · ${formatDateTime(nextDdl.dueAt)}`
    const firstClassTomorrow = getSessionsForDate(courses, tomorrow, scheduleAdjustments)[0]
    if (firstClassTomorrow) {
      const { course, session } = firstClassTomorrow
      return `明天第一节：${session.startTime} · ${courseLabel(course)}${session.location ? ` · ${session.location}` : ''}`
    }
    const nextExam = upcomingExams.items.find((item) => item.bucket === 'upcoming')
    return nextExam
      ? `下一场考试：${nextExam.exam.title} · ${nextExam.countdownLabel}`
      : '本地记录中暂无近期截止'
  })()

  return {
    courseDisplay,
    courseLabel,
    todayActiveCourses,
    nowMinutes,
    semesterWindow,
    currentWeek,
    totalWeeks,
    examWeekInfo,
    todaySessions,
    nextClass,
    todayAdjustment,
    upcomingExams,
    openTasks,
    openCount,
    overdueCount,
    dateHeading,
    isSyncing,
    authenticated,
    isCleanLoginOnboarding,
    todoEmpty,
    reviewEmpty,
    noticesEmpty,
    dataCondition,
    lastCompleteSyncAt,
    securityBlocked,
    isStaleSuccess,
    showSyncStatusStrip,
    syncStripDetail,
    weeklyRhythm,
    deskGreetingWhisper,
    activeClearMessage,
    sereneClearHint
  }
}

export type DashboardData = ReturnType<typeof useDashboardData>
