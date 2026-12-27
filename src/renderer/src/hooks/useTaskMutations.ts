import { useCallback, type RefObject } from 'react'
import type {
  AppSettings,
  BootstrapData,
  HomeworkDraftSummary,
  HomeworkStageResult,
  StudyPoint,
  StudyNextApi,
  Task,
  TaskUpsertInput
} from '@shared/types'
import { addLocalDays, startOfLocalDay } from '@shared/domain'
import type { NoticeTaskDraft } from '@shared/notes'
import { isPlatformTask, isTaskActionable } from '@shared/task-state'
import { formatTaskCompletionWhisper, isDueBefore } from '@shared/today-delight'
import type { ToastKind } from '../components/ToastStack'
import type { UsePortalAndDownloadsResult } from './usePortalAndDownloads'
import { errorMessage } from '../lib/format'
import { READ_ONLY_WORKSPACE_HINT, workspaceCapabilities } from '../lib/workspace-capabilities'
import { useOverlayStore } from '../stores/overlay-store'
import { useWorkspaceStore } from '../stores/workspace-store'

export interface UseTaskMutationsOptions {
  api: StudyNextApi
  dataRef: RefObject<BootstrapData | null>
  notify: (kind: ToastKind, message: string) => void
  refreshBootstrap: () => Promise<BootstrapData>
  portal: Pick<UsePortalAndDownloadsResult, 'setPortalLaunch' | 'setPortalOverlayOpen'>
}

export interface UseTaskMutationsResult {
  openNewTaskEditor: (options?: {
    defaultCourseId?: string | null
    initialDraft?: NoticeTaskDraft | null
  }) => void
  handleToggleTask: (task: Task) => Promise<void>
  handleArchiveTask: (task: Task, archived: boolean) => Promise<void>
  handleSaveTask: (input: TaskUpsertInput) => Promise<void>
  handleDraftSummaryChange: (taskId: string, summary: HomeworkDraftSummary | null) => void
  handleSubmissionStaged: (result: HomeworkStageResult, task: Task) => void
  requestDelete: (task: Task) => void
  confirmDelete: () => Promise<void>
  handleToggleFavorite: (courseId: string, current: boolean) => Promise<void>
  handleTogglePoint: (point: StudyPoint, completed: boolean) => Promise<void>
  handleSettingsUpdate: (patch: Partial<AppSettings>) => Promise<void>
  handleMarkNoticeRead: (id: string) => Promise<void>
  handleMarkAllNoticesRead: (ids?: string[]) => Promise<void>
  handleTaskRefreshed: (task: Task) => void
}

export function useTaskMutations({
  api,
  dataRef,
  notify,
  refreshBootstrap,
  portal
}: UseTaskMutationsOptions): UseTaskMutationsResult {
  const { setPortalLaunch, setPortalOverlayOpen } = portal
  const setData = useWorkspaceStore((state) => state.setData)
  const editor = useOverlayStore((state) => state.editor)
  const confirmTask = useOverlayStore((state) => state.confirmTask)
  const setEditor = useOverlayStore((state) => state.setEditor)
  const setSelectedTaskId = useOverlayStore((state) => state.setSelectedTaskId)
  const setSubmissionModal = useOverlayStore((state) => state.setSubmissionModal)
  const setPortalStagedBanner = useOverlayStore((state) => state.setPortalStagedBanner)
  const setConfirmTask = useOverlayStore((state) => state.setConfirmTask)
  const setDeleting = useOverlayStore((state) => state.setDeleting)

  const openNewTaskEditor = useCallback(
    (options?: {
      defaultCourseId?: string | null
      initialDraft?: NoticeTaskDraft | null
    }): void => {
      if (dataRef.current?.appInfo.workspace.mode === 'readonly') {
        notify('info', '当前为只读历史工作区，请先登录学习通进入独立工作区后再新建任务。')
        return
      }
      setEditor({
        task: null,
        ...(options?.defaultCourseId !== undefined
          ? { defaultCourseId: options.defaultCourseId }
          : {}),
        ...(options?.initialDraft !== undefined ? { initialDraft: options.initialDraft } : {})
      })
    },
    [dataRef, notify, setEditor]
  )

  const handleToggleTask = async (task: Task): Promise<void> => {
    if (!workspaceCapabilities(dataRef.current?.appInfo.workspace.mode).canEditTask) return
    if (isPlatformTask(task)) {
      notify('info', '平台任务的完成状态由官方同步，本地不能直接勾选。')
      return
    }
    try {
      const updated = await api.tasks.setCompleted(task.id, task.status !== 'done')
      setData((current) =>
        current
          ? {
              ...current,
              tasks: current.tasks.map((item) => (item.id === updated.id ? updated : item))
            }
          : current
      )
      const now = new Date()
      const tomorrowStartMs = startOfLocalDay(addLocalDays(now, 1)).getTime()
      const remainingTodayCount = (dataRef.current?.tasks ?? []).filter((item) => {
        const candidate = item.id === updated.id ? updated : item
        return isTaskActionable(candidate) && isDueBefore(candidate.dueAt, tomorrowStartMs)
      }).length
      notify(
        'success',
        updated.status === 'done'
          ? formatTaskCompletionWhisper(updated, remainingTodayCount, now)
          : '任务已恢复为待完成'
      )
      void refreshBootstrap().catch(() => undefined)
    } catch (error) {
      notify('error', errorMessage(error))
    }
  }

  const handleArchiveTask = async (task: Task, archived: boolean): Promise<void> => {
    if (!workspaceCapabilities(dataRef.current?.appInfo.workspace.mode).canEditTask) return
    try {
      const updated = await api.tasks.setArchived(task.id, archived)
      setData((current) =>
        current
          ? {
              ...current,
              tasks: current.tasks.map((item) => (item.id === updated.id ? updated : item))
            }
          : current
      )
      notify(
        archived ? 'info' : 'success',
        archived
          ? '已移出待交并归档（保留“未提交”记录，可在「作业 → 已截止归档」随时恢复）'
          : '已恢复到待交清单'
      )
      void refreshBootstrap().catch(() => undefined)
    } catch (error) {
      notify('error', errorMessage(error))
    }
  }

  const handleSaveTask = async (input: TaskUpsertInput): Promise<void> => {
    if (!editor || !workspaceCapabilities(dataRef.current?.appInfo.workspace.mode).canEditTask)
      return
    try {
      const saved = editor.task
        ? await api.tasks.update(editor.task.id, input)
        : await api.tasks.create(input)
      setData((current) =>
        current
          ? {
              ...current,
              tasks: editor.task
                ? current.tasks.map((task) => (task.id === saved.id ? saved : task))
                : [...current.tasks, saved]
            }
          : current
      )
      setEditor(null)
      notify('success', editor.task ? '任务修改已保存，提醒已重新调度' : '任务已创建')
      void refreshBootstrap().catch(() => undefined)
    } catch (error) {
      notify('error', errorMessage(error))
      throw error
    }
  }

  const handleDraftSummaryChange = useCallback(
    (taskId: string, summary: HomeworkDraftSummary | null): void => {
      setData((current) => {
        if (!current) return current
        const nextSummaries = { ...(current.homeworkDraftSummaries ?? {}) }
        if (summary) {
          nextSummaries[taskId] = summary
        } else {
          delete nextSummaries[taskId]
        }
        return { ...current, homeworkDraftSummaries: nextSummaries }
      })
    },
    [setData]
  )

  const handleSubmissionStaged = (result: HomeworkStageResult, task: Task): void => {
    setSubmissionModal(null)
    setSelectedTaskId(null)
    setPortalLaunch(null)
    void refreshBootstrap().catch(() => undefined)
    const failedFiles = result.failedFiles.map((file) => ({
      name: file.name,
      reason: file.reason
    }))
    const hasFailedFiles = failedFiles.length > 0
    const warnings = [...result.warnings]
    const hasIssues = result.status === 'partial' || hasFailedFiles || warnings.length > 0
    setPortalStagedBanner({
      taskId: task.id,
      taskTitle: task.title,
      message: result.message,
      cloudDraftSaved: result.cloudDraftSaved,
      uploadedCount: result.uploadedFiles.length,
      failedCount: failedFiles.length,
      tone: hasIssues ? 'warning' : 'success',
      ...(hasFailedFiles ? { failedFiles } : {}),
      ...(warnings.length > 0 ? { warnings } : {})
    })
    setPortalOverlayOpen(true)
    // Never claim success when attachments failed or the body fill / cloud
    // save reported warnings: surface the exact details instead.
    if (hasIssues) {
      if (hasFailedFiles) {
        const preview = failedFiles
          .slice(0, 3)
          .map((file) => `${file.name}（${file.reason}）`)
          .join('、')
        const warningSuffix = warnings.length > 0 ? `；另有提示：${warnings.join('；')}` : ''
        notify(
          'error',
          `已填入 ${result.uploadedFiles.length} 个附件，${failedFiles.length} 个附件上传失败：${preview}${
            failedFiles.length > 3 ? ` 等 ${failedFiles.length} 个文件` : ''
          }${warningSuffix}`
        )
      } else {
        const detail =
          warnings.length > 0
            ? warnings.join('；')
            : result.message || '本次上传仅部分完成，请前往学习通核对'
        notify('info', `提交区仅部分填入，请核对：${detail}`)
      }
    } else {
      notify('success', result.message)
    }
  }

  const requestDelete = (task: Task): void => {
    if (!workspaceCapabilities(dataRef.current?.appInfo.workspace.mode).canEditTask) return
    if (isPlatformTask(task)) {
      notify('info', '平台任务不能本地删除；请在平台处理，或保留记录等待平台更新。')
      return
    }
    setSelectedTaskId(null)
    setConfirmTask(task)
  }

  const confirmDelete = async (): Promise<void> => {
    if (!confirmTask) return
    if (isPlatformTask(confirmTask)) {
      setConfirmTask(null)
      notify('info', '平台任务不能本地删除。')
      return
    }
    setDeleting(true)
    try {
      await api.tasks.remove(confirmTask.id)
      setData((current) =>
        current
          ? { ...current, tasks: current.tasks.filter((task) => task.id !== confirmTask.id) }
          : current
      )
      notify('success', '任务已删除')
      setConfirmTask(null)
      void refreshBootstrap().catch(() => undefined)
    } catch (error) {
      notify('error', errorMessage(error))
    } finally {
      setDeleting(false)
    }
  }

  const handleToggleFavorite = async (courseId: string, current: boolean): Promise<void> => {
    try {
      const updated = await api.courses.setFavorite(courseId, !current)
      setData((state) =>
        state
          ? {
              ...state,
              courses: state.courses.map((course) => (course.id === updated.id ? updated : course))
            }
          : state
      )
      notify('success', updated.favorite ? '已收藏课程' : '已取消收藏')
    } catch (error) {
      notify('error', errorMessage(error))
    }
  }

  const handleTogglePoint = async (point: StudyPoint, completed: boolean): Promise<void> => {
    const result = await api.study.setPointCompleted(point.id, completed)
    setData((current) =>
      current
        ? {
            ...current,
            studyPoints: current.studyPoints.map((item) =>
              item.id === result.point.id ? result.point : item
            ),
            chapters: current.chapters.map((chapter) =>
              chapter.id === result.chapter.id ? result.chapter : chapter
            )
          }
        : current
    )
  }

  const handleSettingsUpdate = async (patch: Partial<AppSettings>): Promise<void> => {
    if (!workspaceCapabilities(dataRef.current?.appInfo.workspace.mode).canWriteSettings)
      throw new Error(READ_ONLY_WORKSPACE_HINT)
    const next = await api.settings.update(patch)
    setData((current) => (current ? { ...current, settings: next } : current))
  }

  // 通知已读状态由主进程持久化（同步后仍保持已读）；这里只负责即时回写本地快照，
  // 让顶栏未读角标、「今天」内联通知与通知中心同一帧内一起更新。
  const handleMarkNoticeRead = async (id: string): Promise<void> => {
    try {
      const next = await api.notices?.markRead(id)
      if (!next) throw new Error('当前版本不支持通知已读状态')
      setData((current) => (current ? { ...current, notices: next } : current))
    } catch (error) {
      notify('error', errorMessage(error))
    }
  }

  const handleMarkAllNoticesRead = async (ids?: string[]): Promise<void> => {
    try {
      const next = await api.notices?.markAllRead(ids)
      if (!next) throw new Error('当前版本不支持通知已读状态')
      setData((current) => (current ? { ...current, notices: next } : current))
      notify(
        'success',
        ids && ids.length > 0 ? '已将当前筛选的未读通知标为已读' : '已将全部未读通知标为已读'
      )
    } catch (error) {
      notify('error', errorMessage(error))
    }
  }

  const handleTaskRefreshed = useCallback(
    (task: Task): void => {
      setData((current) =>
        current
          ? { ...current, tasks: current.tasks.map((item) => (item.id === task.id ? task : item)) }
          : current
      )
    },
    [setData]
  )

  return {
    openNewTaskEditor,
    handleToggleTask,
    handleArchiveTask,
    handleSaveTask,
    handleDraftSummaryChange,
    handleSubmissionStaged,
    requestDelete,
    confirmDelete,
    handleToggleFavorite,
    handleTogglePoint,
    handleSettingsUpdate,
    handleMarkNoticeRead,
    handleMarkAllNoticesRead,
    handleTaskRefreshed
  }
}
