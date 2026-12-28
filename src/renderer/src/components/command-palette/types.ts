import type {
  AppNotice,
  Chapter,
  Course,
  CourseActivityDto,
  Exam,
  HomeworkDraftSummary,
  Material,
  NavigateTarget,
  StudyNote,
  StudyPoint,
  Task
} from '@shared/types'
import type { ScheduleAdjustment } from '@shared/schedule-rules'

export interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  courses: Course[]
  tasks: Task[]
  exams?: Exam[]
  materials: Material[]
  notes?: StudyNote[]
  notices: AppNotice[]
  activities?: CourseActivityDto[] | undefined
  chapters: Chapter[]
  studyPoints?: StudyPoint[] | undefined
  homeworkDraftSummaries?: Record<string, HomeworkDraftSummary> | undefined
  workspaceId?: string | undefined
  onNavigate: (target: NavigateTarget) => void
  onOpenTask: (task: Task) => void
  onOpenCourse: (course: Course) => void
  onOpenChapter: (courseId: string, chapterId: string) => void
  onOpenMaterial: (material: Material) => void
  onOpenNote?: (note: StudyNote) => void
  onOpenNotice: (notice: AppNotice) => void
  onOpenExam?: (exam: Exam) => void
  onOpenActivity?: ((activity: CourseActivityDto) => void) | undefined
  scheduleAdjustments?: readonly ScheduleAdjustment[] | undefined
  onOpenTaskInPortal?: (task: Task) => void
  onOpenSubmissionWorkbench?: ((task: Task) => void) | undefined
  onToggleTask?: ((task: Task) => void) | undefined
  onOpenOfficialUrl?: (url: string, message: string) => void
  onCreateTask: () => void
  onCreateNote?: () => void
  onOpenDownloads: () => void
  onRefresh: () => void
  onExportIcs?: (() => void) | undefined
  onRefreshActivities?: (() => void) | undefined
  onOpenQuickStart?: (() => void) | undefined
  onOpenFeedback?: (() => void) | undefined
  onOpenShortcuts?: (() => void) | undefined
  onToggleTheme: () => void
  onZoomIn?: () => void
  onZoomOut?: () => void
  onZoomReset?: () => void
}
