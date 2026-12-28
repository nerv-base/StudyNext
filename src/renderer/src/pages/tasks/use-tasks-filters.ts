import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Course, Task, TaskPriority } from '@shared/types'
import { isDueAtUnknown } from '@shared/domain'
import { getCourseClassLabel } from '@shared/course-identity'
import { isTaskActionable } from '@shared/task-state'
import {
  buildTaskDeadlineGroups,
  filterAndSortWorkflowTasks,
  matchesTaskDeadlineFilter,
  pickNextUrgentTask,
  summarizeTaskWorkflow,
  type TaskDeadlineFilter,
  type TaskDeadlineGroup,
  type TaskSortMode,
  type TaskStatusFilter
} from '@shared/task-workflow'
import { useMinuteClock } from '../../hooks/useMinuteClock'
import {
  DEFAULT_SOURCE_FILTER,
  filterBySource,
  shouldShowSourceFilter,
  type SourceFilter
} from '../../lib/platform-filter'
import {
  overdueTaskFilterSession,
  readTaskFilterSession,
  saveTaskFilterSession
} from '../../lib/task-filter-session'
import type { TasksDeadlinePill, TasksStatusTab } from './TasksFilterDock'

export interface UseTasksFiltersOptions {
  workspaceId: string
  openOverdue: boolean
  focusCourseId?: string | null | undefined
  onFocusHandled?: (() => void) | undefined
  tasks: Task[]
  courses: Course[]
}

export interface TasksFiltersController {
  now: Date
  courseById: ReadonlyMap<string, Course>
  courseDisplayLabel: (course: Course) => string
  query: string
  status: TaskStatusFilter
  deadlineFilter: TaskDeadlineFilter
  courseId: string
  priority: TaskPriority | 'all'
  sortMode: TaskSortMode
  sourceFilter: SourceFilter
  showSourceFilter: boolean
  overdueCount: number
  nextTask: Task | null
  nextCourse: Course | null
  sameDuePeers: number
  tabs: TasksStatusTab[]
  deadlinePills: TasksDeadlinePill[]
  hasActiveFilters: boolean
  filtered: Task[]
  groups: TaskDeadlineGroup[] | null
  setQuery: (value: string) => void
  setCourseId: (value: string) => void
  setPriority: (value: TaskPriority | 'all') => void
  setSortMode: (value: TaskSortMode) => void
  setSourceFilter: (value: SourceFilter) => void
  selectStatusFilter: (next: TaskStatusFilter) => void
  toggleDeadlineFilter: (next: TaskDeadlineFilter) => void
  resetAllFilters: () => void
  resetFiltersToOverdue: () => void
}

/**
 * 作业枢纽的筛选状态与派生工作流数据：会话持久化、课程/来源收窄、
 * 状态计数、截止分组、Hero 推荐与当前列表结果保持一致。
 */
export function useTasksFilters({
  workspaceId,
  openOverdue,
  focusCourseId,
  onFocusHandled,
  tasks,
  courses
}: UseTasksFiltersOptions): TasksFiltersController {
  const [query, setQuery] = useState('')
  const [initialFilters] = useState(() =>
    openOverdue ? overdueTaskFilterSession() : readTaskFilterSession(workspaceId)
  )
  const [status, setStatus] = useState(initialFilters.status)
  const [deadlineFilter, setDeadlineFilter] = useState(initialFilters.deadline)
  const [courseId, setCourseId] = useState(initialFilters.courseId)
  const [priority, setPriority] = useState(initialFilters.priority)
  const [sortMode, setSortMode] = useState<TaskSortMode>(initialFilters.sortMode)
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(initialFilters.source)

  useEffect(() => {
    saveTaskFilterSession(workspaceId, {
      status,
      deadline: deadlineFilter,
      courseId,
      priority,
      sortMode,
      source: sourceFilter
    })
  }, [workspaceId, status, deadlineFilter, courseId, priority, sortMode, sourceFilter])
  const now = useMinuteClock()

  useEffect(() => {
    if (!focusCourseId) return
    setCourseId(focusCourseId)
    setQuery('')
    setStatus('all')
    setDeadlineFilter('all')
    onFocusHandled?.()
  }, [focusCourseId, onFocusHandled])

  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses])
  const duplicateCourseNames = useMemo(() => {
    const seen = new Map<string, number>()
    for (const course of courses) {
      seen.set(course.name, (seen.get(course.name) ?? 0) + 1)
    }
    return new Set([...seen.entries()].filter(([, count]) => count > 1).map(([name]) => name))
  }, [courses])
  const courseDisplayLabel = (course: Course): string =>
    duplicateCourseNames.has(course.name)
      ? `${course.name}（${course.className?.trim() || getCourseClassLabel(course)}）`
      : course.name

  const showSourceFilter = useMemo(
    () => shouldShowSourceFilter(tasks, sourceFilter),
    [tasks, sourceFilter]
  )
  const sourceScopedTasks = useMemo(
    () => filterBySource(tasks, sourceFilter),
    [tasks, sourceFilter]
  )
  /**
   * 统计范围与列表范围完全对齐（M04 / M05）：先按来源 + 课程收窄，再统计状态计数、
   * 截止胶囊与 Hero 推荐，筛选某课程或某平台时三者永远指向同一个集合。
   */
  const scopedSummaryTasks = useMemo(
    () =>
      courseId === 'all'
        ? sourceScopedTasks
        : sourceScopedTasks.filter((task) => task.courseId === courseId),
    [sourceScopedTasks, courseId]
  )
  const workflowSummary = useMemo(
    () => summarizeTaskWorkflow(scopedSummaryTasks, now),
    [scopedSummaryTasks, now]
  )
  const counts = useMemo(
    () => ({
      all: workflowSummary.total,
      todo: workflowSummary.actionableTotal,
      done: workflowSummary.completed,
      review: workflowSummary.pendingReview,
      submitted: workflowSummary.submitted,
      reviewed: workflowSummary.reviewed,
      archived: workflowSummary.archivedCount
    }),
    [workflowSummary]
  )
  const overdueCount = workflowSummary.overdueActionable
  /** 历史终态页签下不再推荐任何任务，让视野直达目标列表。 */
  const isHistoricalStatus = status === 'done' || status === 'reviewed' || status === 'archived'
  /** 截止快筛激活时，Hero 只在匹配该截止桶的任务中挑选，绝不指向列表之外的任务。 */
  const heroPool = useMemo(
    () =>
      deadlineFilter === 'all'
        ? scopedSummaryTasks
        : scopedSummaryTasks.filter((task) => matchesTaskDeadlineFilter(task, deadlineFilter, now)),
    [scopedSummaryTasks, deadlineFilter, now]
  )
  const nextTask = useMemo(
    () => (isHistoricalStatus ? null : pickNextUrgentTask(heroPool, now)),
    [heroPool, isHistoricalStatus, now]
  )
  const nextCourse = nextTask?.courseId ? (courseById.get(nextTask.courseId) ?? null) : null
  /** 同截止时刻的并行紧迫任务数：在 Hero 右侧轻声标注，避免「只看到一项」的误判。 */
  const sameDuePeers = useMemo(() => {
    if (!nextTask || isDueAtUnknown(nextTask.dueAt)) return 0
    const dueAt = nextTask.dueAt
    return heroPool.filter(
      (task) =>
        task.id !== nextTask.id &&
        isTaskActionable(task) &&
        !isDueAtUnknown(task.dueAt) &&
        task.dueAt === dueAt
    ).length
  }, [heroPool, nextTask])

  const selectStatusFilter = (next: TaskStatusFilter): void => {
    setStatus(next)
    setDeadlineFilter('all')
  }

  const toggleDeadlineFilter = (next: TaskDeadlineFilter): void => {
    if (deadlineFilter === next) {
      setDeadlineFilter('all')
      return
    }
    if (status !== 'all' && status !== 'todo') {
      setStatus('todo')
    }
    setDeadlineFilter(next)
  }

  const hasActiveFilters =
    query.trim() !== '' ||
    status !== 'all' ||
    deadlineFilter !== 'all' ||
    courseId !== 'all' ||
    priority !== 'all' ||
    sourceFilter !== 'all'

  const resetAllFilters = (): void => {
    setQuery('')
    setStatus('all')
    setDeadlineFilter('all')
    setCourseId('all')
    setPriority('all')
    setSourceFilter(DEFAULT_SOURCE_FILTER)
  }

  const resetFiltersToOverdue = useCallback((): void => {
    const filters = overdueTaskFilterSession()
    setQuery('')
    setStatus(filters.status)
    setDeadlineFilter(filters.deadline)
    setCourseId(filters.courseId)
    setPriority(filters.priority)
    setSortMode(filters.sortMode)
    setSourceFilter(filters.source)
  }, [])

  const filtered = useMemo(
    () =>
      filterAndSortWorkflowTasks(
        sourceScopedTasks,
        {
          query,
          status,
          deadline: deadlineFilter,
          courseId,
          priority,
          sortMode
        },
        now
      ),
    [sourceScopedTasks, query, status, deadlineFilter, courseId, priority, sortMode, now]
  )

  const groups = useMemo(() => {
    if (sortMode !== 'due') return null
    return buildTaskDeadlineGroups(filtered, now, {
      prioritizeOverdue: status === 'todo' || deadlineFilter === 'overdue'
    })
  }, [filtered, sortMode, now, status, deadlineFilter])

  const tabs: TasksStatusTab[] = [
    { value: 'all', label: '全部', count: counts.all },
    { value: 'todo', label: '待完成', count: counts.todo },
    { value: 'review', label: '待审核', count: counts.review },
    { value: 'submitted', label: '已提交', count: counts.submitted },
    { value: 'reviewed', label: '已批阅', count: counts.reviewed },
    { value: 'done', label: '已完成', count: counts.done },
    ...(counts.archived > 0 || status === 'archived'
      ? [{ value: 'archived' as const, label: '已截止归档', count: counts.archived }]
      : [])
  ]

  /** 紧凑内联截止快筛：计数与当前统计范围（来源 + 课程）完全对齐，0 计数胶囊低调弱化。 */
  const deadlinePills: TasksDeadlinePill[] = [
    {
      value: 'overdue',
      label: '已逾期',
      count: workflowSummary.overdueActionable,
      tone: 'tone-danger'
    },
    {
      value: 'today',
      label: '今天截止',
      count: workflowSummary.dueTodayActionable,
      tone: 'tone-warning'
    },
    {
      value: 'three_days',
      label: '3 天内',
      count: workflowSummary.dueThreeDaysActionable,
      tone: 'tone-accent'
    },
    { value: 'week', label: '7 天内', count: workflowSummary.dueWeekActionable },
    ...(workflowSummary.noDueActionable > 0 || deadlineFilter === 'no_due'
      ? [{ value: 'no_due' as const, label: '无截止', count: workflowSummary.noDueActionable }]
      : [])
  ]

  return {
    now,
    courseById,
    courseDisplayLabel,
    query,
    status,
    deadlineFilter,
    courseId,
    priority,
    sortMode,
    sourceFilter,
    showSourceFilter,
    overdueCount,
    nextTask,
    nextCourse,
    sameDuePeers,
    tabs,
    deadlinePills,
    hasActiveFilters,
    filtered,
    groups,
    setQuery,
    setCourseId,
    setPriority,
    setSortMode,
    setSourceFilter,
    selectStatusFilter,
    toggleDeadlineFilter,
    resetAllFilters,
    resetFiltersToOverdue
  }
}
