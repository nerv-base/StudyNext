import type { JSX } from 'react'
import type {
  Course,
  Exam,
  JwxtSnapshot,
  Material,
  MaterialLocalFile,
  PortalDownload,
  Task
} from '@shared/types'
import { Records } from '../Records'
import { Exams } from '../Exams'
import { DownloadQueue } from '../../components/DownloadQueue'
import { createModuleCx } from '../../lib/css-modules'
import type { TasksHubView } from '../Tasks'
import tasksStyles from './TasksPage.module.css'

const cx = createModuleCx(tasksStyles)

export interface TasksHubPanelsProps {
  hubView: Exclude<TasksHubView, 'list'>
  hubDirection: 'next' | 'prev' | 'none'
  tasks: Task[]
  courses: Course[]
  exams: Exam[]
  authenticated: boolean
  readOnly: boolean
  lastCompleteSyncAt: string | null
  jwxt?: JwxtSnapshot | undefined
  hideGrades: boolean
  onToggleHideGrades?: ((hidden: boolean) => void) | undefined
  onOpen: (task: Task) => void
  onOpenInPortal?: ((task: Task) => void) | undefined
  noteCountByExamId?: ReadonlyMap<string, number> | undefined
  focusedExamId?: string | null | undefined
  onConsumeFocusedExam?: (() => void) | undefined
  onConnectChaoxing?: (() => void) | undefined
  onOpenCourse?: ((course: Course) => void) | undefined
  onOpenExamReviewNote?: ((exam: Exam, course: Course | null) => void) | undefined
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
}

/** 作业枢纽的非清单页签：成绩与批语 / 考试安排 / 下载管理。 */
export function TasksHubPanels({
  hubView,
  hubDirection,
  tasks,
  courses,
  exams,
  authenticated,
  readOnly,
  lastCompleteSyncAt,
  jwxt,
  hideGrades,
  onToggleHideGrades,
  onOpen,
  onOpenInPortal,
  noteCountByExamId,
  focusedExamId,
  onConsumeFocusedExam,
  onConnectChaoxing,
  onOpenCourse,
  onOpenExamReviewNote,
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
  onClearDownloads
}: TasksHubPanelsProps): JSX.Element {
  if (hubView === 'records') {
    return (
      <div
        className={cx('tasks-hub-panel')}
        id="tasks-hub-panel"
        role="tabpanel"
        key={hubView}
        data-hub-dir={hubDirection}
        aria-labelledby="tasks-hub-tab-records"
      >
        <Records
          tasks={tasks}
          courses={courses}
          dataUpdatedAt={lastCompleteSyncAt}
          jwxt={jwxt}
          hideGrades={hideGrades}
          onToggleHideGrades={onToggleHideGrades}
          onOpenTask={onOpen}
          onOpenInPortal={onOpenInPortal ?? onOpen}
          embedded
        />
      </div>
    )
  }
  if (hubView === 'exams') {
    return (
      <div
        className={cx('tasks-hub-panel')}
        id="tasks-hub-panel"
        role="tabpanel"
        key={hubView}
        data-hub-dir={hubDirection}
        aria-labelledby="tasks-hub-tab-exams"
      >
        <Exams
          exams={exams}
          courses={courses}
          authenticated={authenticated}
          noteCountByExamId={noteCountByExamId}
          focusedExamId={focusedExamId}
          onConsumeFocusedExam={onConsumeFocusedExam}
          {...(onConnectChaoxing ? { onConnectChaoxing } : {})}
          embedded
          onOpenCourse={(course) => onOpenCourse?.(course)}
          onOpenExamReviewNote={onOpenExamReviewNote}
        />
      </div>
    )
  }
  return (
    <div
      className={cx('tasks-hub-panel')}
      id="tasks-hub-panel"
      role="tabpanel"
      key={hubView}
      data-hub-dir={hubDirection}
      aria-labelledby="tasks-hub-tab-downloads"
    >
      <div className={cx('studio-downloads-page-card')}>
        <DownloadQueue
          readOnly={readOnly}
          downloads={downloads}
          localFiles={materialLocalFiles}
          courses={courses}
          materials={materials}
          downloadDirectory={downloadDirectory}
          onLocateMaterial={onLocateMaterial}
          onRetryAllFailed={onRetryAllFailedDownloads}
          onOpen={onOpenDownload}
          onReveal={onRevealDownload}
          onCancel={onCancelDownload}
          onRetry={onRetryDownload}
          onDelete={onDeleteDownload}
          onClear={onClearDownloads}
        />
      </div>
    </div>
  )
}
