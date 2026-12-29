import { useEffect, useRef, useState, type JSX } from 'react'
import { CalendarDays } from 'lucide-react'
import type {
  ChaoxingSessionStatus,
  Course,
  Exam,
  HomeworkDraftSummary,
  JwxtSnapshot,
  Material,
  MaterialLocalFile,
  PortalDownload,
  SyncStatus,
  Task
} from '@shared/types'
import { isPlatformTask } from '@shared/task-state'
import { Button, EmptyState } from '../ui/primitives'
import { createModuleCx } from '../lib/css-modules'
import type { WorkspaceCapabilities } from '../lib/workspace-capabilities'
import { TaskListRow } from './tasks/TaskListRow'
import { TasksFilterDock } from './tasks/TasksFilterDock'
import { TasksHeroSpotlight } from './tasks/TasksHeroSpotlight'
import { TasksHubHeader } from './tasks/TasksHubHeader'
import { TasksHubPanels } from './tasks/TasksHubPanels'
import tasksStyles from './tasks/TasksPage.module.css'
import { resolveTasksSyncState, TasksSyncBanner } from './tasks/TasksSyncBanner'
import { useTasksFilters } from './tasks/use-tasks-filters'

export type TasksHubView = 'list' | 'records' | 'exams' | 'downloads'

/** 作业枢纽页签顺序：与页头 tablist 按钮顺序严格一致，用于判断切换方向。 */
const HUB_TAB_VIEWS: readonly TasksHubView[] = ['list', 'records', 'exams', 'downloads']
const cx = createModuleCx(tasksStyles)

interface TasksProps {
  workspaceId: string
  openOverdue?: boolean
  onOverdueHandled?: () => void
  tasks: Task[]
  homeworkDraftSummaries?: Readonly<Record<string, HomeworkDraftSummary>> | undefined
  courses: Course[]
  exams?: Exam[]
  authenticated?: boolean
  readOnly?: boolean
  capabilities?: WorkspaceCapabilities
  dataUpdatedAt?: string | null
  syncStatus?: SyncStatus | null
  chaoxing?: ChaoxingSessionStatus | null
  autoSyncError?: string | null
  autoRefreshMinutes?: number
  focusCourseId?: string | null
  focusedExamId?: string | null | undefined
  onConsumeFocusedExam?: (() => void) | undefined
  initialView?: TasksHubView
  onViewChange?: (view: TasksHubView) => void
  onFocusHandled?: () => void
  /** 教务系统快照（只读）；无成绩时「作业记录」页不渲染任何额外元素。 */
  jwxt?: JwxtSnapshot | undefined
  hideGrades?: boolean
  onToggleHideGrades?: ((hidden: boolean) => void) | undefined
  onCreate: () => void
  onOpen: (task: Task) => void
  onOpenInPortal?: (task: Task) => void
  onOpenSubmissionWorkbench?: ((task: Task) => void) | undefined
  onOpenCourse?: (course: Course) => void
  onOpenExamReviewNote?: ((exam: Exam, course: Course | null) => void) | undefined
  noteCountByExamId?: ReadonlyMap<string, number> | undefined
  onConnectChaoxing?: () => void
  onQuickSync?: () => void
  onOpenChaoxingHome?: () => void
  /** 打开学习通验证页面并在 Portal 内展示安全验证引导条。 */
  onOpenChaoxingVerification?: (() => void) | undefined
  onEdit: (task: Task) => void
  onToggle: (task: Task) => void
  onArchive?: ((task: Task, archived: boolean) => void) | undefined
  onDelete: (task: Task) => void
  /** 统一下载管理：作业页内置的整页下载队列。 */
  downloads: PortalDownload[]
  materialLocalFiles: readonly MaterialLocalFile[]
  materials: readonly Material[]
  downloadDirectory: string | null
  onLocateMaterial: (courseId: string, materialId: string) => void
  onRetryAllFailedDownloads: (courseId: string | null, failedDownloads: PortalDownload[]) => void
  onOpenDownload: (download: PortalDownload) => void
  onRevealDownload: (download: PortalDownload) => void
  onCancelDownload: (download: PortalDownload) => void
  onRetryDownload: (download: PortalDownload) => void
  onDeleteDownload: (download: PortalDownload) => void
  onClearDownloads: () => void
  onOpenDownloadDirectory: () => void
}

export function Tasks({
  workspaceId,
  openOverdue = false,
  onOverdueHandled,
  tasks,
  homeworkDraftSummaries,
  courses,
  exams = [],
  authenticated = false,
  capabilities,
  readOnly = capabilities?.readOnly ?? false,
  dataUpdatedAt,
  syncStatus = null,
  chaoxing = null,
  autoSyncError = null,
  autoRefreshMinutes = 5,
  focusCourseId,
  focusedExamId,
  onConsumeFocusedExam,
  initialView = 'list',
  onViewChange,
  onFocusHandled,
  jwxt,
  hideGrades = false,
  onToggleHideGrades,
  onCreate,
  onOpen,
  onOpenInPortal,
  onOpenSubmissionWorkbench,
  onOpenCourse,
  onOpenExamReviewNote,
  noteCountByExamId,
  onConnectChaoxing,
  onQuickSync,
  onOpenChaoxingHome,
  onOpenChaoxingVerification,
  onEdit,
  onToggle,
  onArchive,
  onDelete,
  downloads,
  materialLocalFiles,
  materials,
  downloadDirectory,
  onLocateMaterial,
  onRetryAllFailedDownloads,
  onOpenDownload,
  onRevealDownload,
  onCancelDownload,
  onRetryDownload,
  onDeleteDownload,
  onClearDownloads,
  onOpenDownloadDirectory
}: TasksProps) {
  const [hubView, setHubView] = useState<TasksHubView>(initialView)
  const hubViewIndex = HUB_TAB_VIEWS.indexOf(hubView)
  const prevHubIndexRef = useRef(hubViewIndex)
  const [hubDirection, setHubDirection] = useState<'next' | 'prev' | 'none'>('none')
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null)
  const celebrateTimerRef = useRef<number | null>(null)

  const filters = useTasksFilters({
    workspaceId,
    openOverdue,
    focusCourseId,
    onFocusHandled,
    tasks,
    courses
  })
  const { now, nextTask, nextCourse, resetFiltersToOverdue, filtered, groups } = filters
  const sync = resolveTasksSyncState({
    syncStatus,
    chaoxing,
    dataUpdatedAt,
    autoSyncError,
    autoRefreshMinutes,
    authenticated
  })

  useEffect(() => {
    setHubView(initialView)
  }, [initialView])
  useEffect(() => {
    onViewChange?.(hubView)
  }, [hubView, onViewChange])

  useEffect(() => {
    const previous = prevHubIndexRef.current
    prevHubIndexRef.current = hubViewIndex
    if (hubViewIndex === previous) return
    setHubDirection(hubViewIndex > previous ? 'next' : 'prev')
  }, [hubViewIndex])

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!focusedExamId) return
    setHubView('exams')
  }, [focusedExamId])

  useEffect(() => {
    if (!openOverdue) return
    setHubView('list')
    resetFiltersToOverdue()
    onOverdueHandled?.()
  }, [openOverdue, onOverdueHandled, resetFiltersToOverdue])

  /**
   * 手动完成本地任务时的克制微庆祝：仅附加 `is-celebrating` 类，由纯 CSS 触发涟漪与微光点；
   * 平台任务永远不参与，避免任何「本地完成」误标。
   */
  const handleToggleTask = (task: Task): void => {
    if (!isPlatformTask(task) && task.status !== 'done') {
      setJustCompletedId(task.id)
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current)
      celebrateTimerRef.current = window.setTimeout(() => {
        setJustCompletedId(null)
        celebrateTimerRef.current = null
      }, 450)
    }
    onToggle(task)
  }

  const renderRow = (task: Task): JSX.Element => (
    <TaskListRow
      key={task.id}
      task={task}
      course={task.courseId ? (filters.courseById.get(task.courseId) ?? null) : null}
      courseLabel={filters.courseDisplayLabel}
      homeworkDraftSummaries={homeworkDraftSummaries}
      now={now}
      readOnly={readOnly}
      justCompleted={task.id === justCompletedId}
      onOpen={onOpen}
      onOpenInPortal={onOpenInPortal}
      onOpenSubmissionWorkbench={onOpenSubmissionWorkbench}
      onArchive={onArchive}
      onEdit={onEdit}
      onDelete={onDelete}
      onToggle={handleToggleTask}
    />
  )

  return (
    <div
      className={
        hubView === 'records' || hubView === 'exams' || hubView === 'downloads'
          ? `studio-page ${cx('studio-records-wrap')}`
          : `studio-page ${cx('tasks-page', 'b2-tasks-page')}`
      }
    >
      <TasksHubHeader
        hubView={hubView}
        onViewChange={setHubView}
        examCount={exams.length}
        downloads={downloads}
        overdueCount={filters.overdueCount}
        overduePressed={filters.deadlineFilter === 'overdue'}
        onToggleOverdue={() => filters.toggleDeadlineFilter('overdue')}
        lastCompleteSyncAt={sync.lastCompleteSyncAt}
        syncFailed={sync.syncFailed}
        syncPartial={sync.syncPartial}
        syncExpired={sync.syncExpired}
        syncStale={sync.syncStale}
        isSyncing={sync.isSyncing}
        authenticated={authenticated}
        onQuickSync={onQuickSync}
        onCreate={onCreate}
        onOpenDownloadDirectory={onOpenDownloadDirectory}
      />

      {hubView === 'list' ? (
        <TasksSyncBanner
          {...sync}
          onConnectChaoxing={onConnectChaoxing}
          onQuickSync={onQuickSync}
          onOpenChaoxingHome={onOpenChaoxingHome}
          onOpenChaoxingVerification={onOpenChaoxingVerification}
        />
      ) : null}

      {hubView === 'list' ? (
        <div
          className={cx('tasks-hub-panel')}
          id="tasks-hub-panel"
          role="tabpanel"
          key={hubView}
          data-hub-dir={hubDirection}
          aria-labelledby="tasks-hub-tab-list"
        >
          {nextTask ? (
            <TasksHeroSpotlight
              task={nextTask}
              course={nextCourse}
              courseLabel={filters.courseDisplayLabel}
              sameDuePeers={filters.sameDuePeers}
              now={now}
              onOpen={onOpen}
              onOpenInPortal={onOpenInPortal}
            />
          ) : null}

          <TasksFilterDock
            tasks={tasks}
            courses={courses}
            courseLabel={filters.courseDisplayLabel}
            tabs={filters.tabs}
            deadlinePills={filters.deadlinePills}
            status={filters.status}
            deadlineFilter={filters.deadlineFilter}
            query={filters.query}
            courseId={filters.courseId}
            priority={filters.priority}
            sortMode={filters.sortMode}
            sourceFilter={filters.sourceFilter}
            showSourceFilter={filters.showSourceFilter}
            hasActiveFilters={filters.hasActiveFilters}
            onStatusChange={filters.selectStatusFilter}
            onDeadlineChange={filters.toggleDeadlineFilter}
            onQueryChange={filters.setQuery}
            onCourseChange={filters.setCourseId}
            onPriorityChange={filters.setPriority}
            onSortModeChange={filters.setSortMode}
            onSourceFilterChange={filters.setSourceFilter}
            onReset={filters.resetAllFilters}
          />

          <div
            className={`card ${cx('task-page-list', 'b2-task-list')}`}
            data-testid="task-page-list"
          >
            {filtered.length === 0 ? (
              <EmptyState
                className={cx('list-empty-state')}
                icon={<CalendarDays size={18} />}
                title="没有符合条件的任务"
                description="试试清除搜索或筛选条件，也可以新建一个任务来开始。"
                action={
                  <Button variant="secondary" size="sm" onClick={filters.resetAllFilters}>
                    清除筛选
                  </Button>
                }
              />
            ) : groups ? (
              groups.map((group) => (
                <div
                  key={group.bucket}
                  className={cx(
                    'task-group',
                    'b2-task-group',
                    group.bucket === 'review' && 'review-group',
                    group.bucket === 'overdue' && 'overdue-group',
                    group.bucket === 'done' && 'done-group',
                    group.bucket === 'archived' && 'archived-group',
                    ['today', 'soon', 'upcoming'].includes(group.bucket) && 'open-group'
                  )}
                  data-testid="task-group"
                  data-group-bucket={group.bucket}
                >
                  <div
                    className={cx('group-title', 'b2-group-title')}
                    data-testid="task-group-title"
                  >
                    <span>{group.label}</span>
                    <span className={cx('b2-group-count')}>{group.items.length}</span>
                  </div>
                  {group.items.map(renderRow)}
                </div>
              ))
            ) : (
              filtered.map(renderRow)
            )}
          </div>
        </div>
      ) : (
        <TasksHubPanels
          hubView={hubView}
          hubDirection={hubDirection}
          tasks={tasks}
          courses={courses}
          exams={exams}
          authenticated={authenticated}
          readOnly={readOnly}
          lastCompleteSyncAt={sync.lastCompleteSyncAt}
          jwxt={jwxt}
          hideGrades={hideGrades}
          onToggleHideGrades={onToggleHideGrades}
          onOpen={onOpen}
          onOpenInPortal={onOpenInPortal}
          noteCountByExamId={noteCountByExamId}
          focusedExamId={focusedExamId}
          onConsumeFocusedExam={onConsumeFocusedExam}
          onConnectChaoxing={onConnectChaoxing}
          onOpenCourse={onOpenCourse}
          onOpenExamReviewNote={onOpenExamReviewNote}
          downloads={downloads}
          materialLocalFiles={materialLocalFiles}
          materials={materials}
          downloadDirectory={downloadDirectory}
          onLocateMaterial={onLocateMaterial}
          onRetryAllFailedDownloads={onRetryAllFailedDownloads}
          onOpenDownload={onOpenDownload}
          onRevealDownload={onRevealDownload}
          onCancelDownload={onCancelDownload}
          onRetryDownload={onRetryDownload}
          onDeleteDownload={onDeleteDownload}
          onClearDownloads={onClearDownloads}
        />
      )}
    </div>
  )
}
