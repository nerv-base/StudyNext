import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Monitor,
  Pencil,
  Trash2,
  UploadCloud
} from 'lucide-react'
import type { Course, HomeworkSubmissionDraft, StudyNote, Task, TaskChange } from '@shared/types'
import { formatRemainingCompact } from '@shared/domain'
import {
  canArchiveOverdueTask,
  getTaskPortalAction,
  getTaskScoreView,
  isTaskActionable,
  isTaskClosedOrArchived,
  isPlatformTask,
  platformStatusLabel
} from '@shared/task-state'
import { getTaskDetailDueBanner } from '@shared/task-workflow'
import { dataSourceLabel } from '@shared/platform-connector'
import { Modal } from './Modal'
import { errorMessage, formatDueAt } from '../lib/format'
import { createModuleCx } from '../lib/css-modules'
import { Button } from '../ui/primitives'
import { useMinuteClock } from '../hooks/useMinuteClock'
import { getStudyNextApi } from '@renderer/api/client'
import { READ_ONLY_WORKSPACE_HINT, type WorkspaceCapabilities } from '../lib/workspace-capabilities'
import { TaskDetailDrawer } from './task-detail/TaskDetailDrawer'
import { TaskDetailHero } from './task-detail/TaskDetailHero'
import { TaskDetailSections } from './task-detail/TaskDetailSections'
import styles from './task-detail/TaskDetail.module.css'

const cx = createModuleCx(styles)

interface TaskDetailProps {
  task: Task
  course: Course | null
  linkedNotes?: StudyNote[] | undefined
  readOnly?: boolean | undefined
  capabilities?: WorkspaceCapabilities
  onClose: () => void
  onEdit: () => void
  onOpenInPortal: () => void
  onTaskRefreshed?: (task: Task) => void
  onOpenSubmissionWorkbench?: ((task: Task) => void) | undefined
  onOpenCourse?: (() => void) | undefined
  onOpenNote?: ((note: StudyNote) => void) | undefined
  onCreateTaskNote?: ((task: Task) => void) | undefined
  onDelete: () => void
  onToggle: () => Promise<void>
  onArchive?: ((archived: boolean) => Promise<void>) | undefined
}

export function TaskDetail({
  task,
  course,
  linkedNotes = [],
  capabilities,
  readOnly = capabilities?.readOnly ?? false,
  onClose,
  onEdit,
  onOpenInPortal,
  onTaskRefreshed,
  onOpenSubmissionWorkbench,
  onOpenCourse,
  onOpenNote,
  onCreateTaskNote,
  onDelete,
  onToggle,
  onArchive
}: TaskDetailProps) {
  const [busy, setBusy] = useState(false)
  const [history, setHistory] = useState<TaskChange[]>([])
  const [historyState, setHistoryState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [historyNonce, setHistoryNonce] = useState(0)
  const [attachmentBusyIndex, setAttachmentBusyIndex] = useState<number | null>(null)
  const [refreshingDetail, setRefreshingDetail] = useState(false)
  const autoRefreshedTaskRef = useRef<string | null>(null)
  const [attachmentNotice, setAttachmentNotice] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)
  const [submissionDraft, setSubmissionDraft] = useState<HomeworkSubmissionDraft | null>(null)
  const now = useMinuteClock()

  const done = task.status === 'done'
  const actionable = isTaskActionable(task)
  const closedOrArchived = isTaskClosedOrArchived(task)
  const canArchiveOverdue = canArchiveOverdueTask(task)
  const dueBanner = getTaskDetailDueBanner(task, now)
  const remainingText = formatDueAt(task.dueAt) ? formatRemainingCompact(task.dueAt, now) : ''
  const showStandaloneCountdown =
    actionable && remainingText !== '' && !dueBanner.label.includes(remainingText)
  const platformTask = isPlatformTask(task)
  const chaoxingTask = task.source === 'chaoxing'
  const canRefreshDetail = chaoxingTask && !readOnly && Boolean(task.sourceUrl)
  const shouldAutoRefreshDetail =
    canRefreshDetail &&
    !closedOrArchived &&
    task.attachments.length === 0 &&
    (task.platformStatusKind === 'not_submitted' ||
      task.platformStatusKind === 'unknown' ||
      task.platformStatusKind === 'pending_review')
  const scoreView = getTaskScoreView(task)
  const portalAction = getTaskPortalAction(task, course)
  const primaryPortal = portalAction.kind === 'answer'
  const draftFileCount = submissionDraft?.answers.reduce((sum, a) => sum + a.files.length, 0) ?? 0
  const hasDraftText =
    submissionDraft?.answers.some((a) => a.contentMarkdown.trim().length > 0) ?? false
  const hasDraft = draftFileCount > 0 || hasDraftText
  const supportsWorkbench = Boolean(
    onOpenSubmissionWorkbench && (task.kind === 'homework' || chaoxingTask)
  )
  const showActionStage =
    supportsWorkbench && (actionable || hasDraft || (!platformTask && !closedOrArchived))
  const platformLabel = platformStatusLabel(task.platformStatusKind)
  const openLabel = portalAction.label

  useEffect(() => {
    let active = true
    setSubmissionDraft(null)
    const request = getStudyNextApi()?.homeworkSubmission?.getDraft?.(task.id)
    if (!request) return
    void request
      .then((draft) => {
        if (!active) return
        setSubmissionDraft(draft)
      })
      .catch(() => {
        if (!active) return
        setSubmissionDraft(null)
      })
    return () => {
      active = false
    }
  }, [task.id])

  useEffect(() => {
    let active = true
    setHistoryState('loading')
    void getStudyNextApi()
      .tasks.history(task.id)
      .then((rows) => {
        if (!active) return
        setHistory(rows)
        setHistoryState('ready')
      })
      .catch(() => {
        if (!active) return
        setHistory([])
        setHistoryState('error')
      })
    return () => {
      active = false
    }
  }, [task.id, task.updatedAt, historyNonce])

  const refreshDetail = useCallback(
    async (quiet: boolean): Promise<void> => {
      if (!getStudyNextApi().tasks.refreshDetail) return
      setRefreshingDetail(true)
      if (!quiet) setAttachmentNotice(null)
      try {
        const next = await getStudyNextApi().tasks.refreshDetail(task.id)
        onTaskRefreshed?.(next)
        if (!quiet) setAttachmentNotice({ tone: 'success', text: '已刷新学习通作业详情。' })
        setHistoryNonce((n) => n + 1)
      } catch (error) {
        if (!quiet) setAttachmentNotice({ tone: 'error', text: errorMessage(error) })
      } finally {
        setRefreshingDetail(false)
      }
    },
    [onTaskRefreshed, task.id]
  )

  useEffect(() => {
    if (!shouldAutoRefreshDetail || autoRefreshedTaskRef.current === task.id) return
    autoRefreshedTaskRef.current = task.id
    void refreshDetail(true)
  }, [refreshDetail, shouldAutoRefreshDetail, task.id])

  const toggle = async (): Promise<void> => {
    setBusy(true)
    try {
      await onToggle()
    } finally {
      setBusy(false)
    }
  }

  const handleArchiveToggle = async (archived: boolean): Promise<void> => {
    if (!onArchive) return
    setBusy(true)
    try {
      await onArchive(archived)
      setHistoryNonce((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }

  const downloadAttachment = async (index: number): Promise<void> => {
    setAttachmentBusyIndex(index)
    setAttachmentNotice(null)
    try {
      await getStudyNextApi().tasks.downloadAttachment(task.id, index)
      setAttachmentNotice({
        tone: 'success',
        text: `已开始下载：${task.attachments[index]?.name ?? '附件'}`
      })
    } catch (error) {
      setAttachmentNotice({ tone: 'error', text: errorMessage(error) })
    } finally {
      setAttachmentBusyIndex(null)
    }
  }

  const openExternal = (): void => {
    if (portalAction.target) {
      void getStudyNextApi().app.openExternal(portalAction.target.url)
    }
  }

  return (
    <Modal
      title="任务详情"
      {...(readOnly ? { subtitle: READ_ONLY_WORKSPACE_HINT } : {})}
      className={cx('detail-modal')}
      bodyClassName={cx('detail-modal-body')}
      footerClassName={cx('detail-modal-footer')}
      onClose={onClose}
      footer={
        <>
          {platformTask ? (
            <span className={cx('b2-footer-meta')}>
              {dataSourceLabel(task.source)}同步
              {task.manualFields.length > 0
                ? ` · 已保留 ${task.manualFields.length} 项本地修改`
                : ''}
            </span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className={cx('b2-detail-delete')}
              onClick={onDelete}
              disabled={readOnly}
              title="删除本地任务"
              aria-label="删除任务"
            >
              <Trash2 size={14} /> 删除
            </Button>
          )}
          <span className="spacer" />
          {platformTask ? (
            <>
              <Button variant="secondary" size="sm" onClick={onEdit} disabled={readOnly}>
                <Pencil size={14} /> 编辑提醒与备注
              </Button>
              {!showActionStage ? (
                <>
                  {supportsWorkbench &&
                  onOpenSubmissionWorkbench &&
                  (!closedOrArchived || hasDraft) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onOpenSubmissionWorkbench(task)}
                      disabled={readOnly && !hasDraft}
                    >
                      <UploadCloud size={14} /> 草稿与上传
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={openExternal}
                    disabled={!portalAction.target}
                    title={portalAction.target ? '在浏览器打开' : portalAction.title}
                  >
                    <ExternalLink size={14} /> 在浏览器打开
                  </Button>
                  <Button
                    variant={primaryPortal ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={onOpenInPortal}
                    disabled={portalAction.disabled}
                    aria-disabled={portalAction.disabled}
                    title={portalAction.title}
                  >
                    <Monitor size={14} /> {openLabel}
                  </Button>
                </>
              ) : null}
            </>
          ) : (
            <>
              <Button variant="secondary" size="sm" onClick={onEdit} disabled={readOnly}>
                <Pencil size={14} /> 编辑
              </Button>
              <Button
                variant={done ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => void toggle()}
                disabled={busy || readOnly}
              >
                {done ? <Circle size={14} /> : <CheckCircle2 size={14} />}
                {done ? '标记为待完成' : '标记为完成'}
              </Button>
            </>
          )}
        </>
      }
    >
      <div
        className={cx('b2-detail-body')}
        style={{ '--detail-accent': course?.color ?? 'var(--ds-accent)' } as CSSProperties}
      >
        <TaskDetailHero
          task={task}
          course={course}
          dueBanner={dueBanner}
          remainingText={remainingText}
          showStandaloneCountdown={showStandaloneCountdown}
          platformTask={platformTask}
          platformLabel={platformLabel}
          done={done}
          scoreView={scoreView}
          onOpenCourse={onOpenCourse}
          onCopyError={(message) => setAttachmentNotice({ tone: 'error', text: message })}
        />
        <TaskDetailSections
          task={task}
          readOnly={readOnly}
          busy={busy}
          actionable={actionable}
          closedOrArchived={closedOrArchived}
          canArchiveOverdue={canArchiveOverdue}
          canArchive={Boolean(onArchive)}
          dueBanner={dueBanner}
          scoreView={scoreView}
          platformTask={platformTask}
          chaoxingTask={chaoxingTask}
          canRefreshDetail={canRefreshDetail}
          refreshingDetail={refreshingDetail}
          attachmentBusyIndex={attachmentBusyIndex}
          attachmentNotice={attachmentNotice}
          portalAction={portalAction}
          openLabel={openLabel}
          showActionStage={showActionStage}
          hasDraft={hasDraft}
          draftFileCount={draftFileCount}
          submissionDraft={submissionDraft}
          linkedNotes={linkedNotes}
          onEdit={onEdit}
          onOpenInPortal={onOpenInPortal}
          onOpenExternal={openExternal}
          onDownloadAttachment={(index) => void downloadAttachment(index)}
          onRefreshDetail={() => void refreshDetail(false)}
          onArchiveToggle={(archived) => void handleArchiveToggle(archived)}
          onOpenSubmissionWorkbench={onOpenSubmissionWorkbench}
          onCreateTaskNote={onCreateTaskNote}
          onOpenNote={onOpenNote}
        />
        <TaskDetailDrawer
          task={task}
          done={done}
          platformLabel={platformLabel}
          history={history}
          historyState={historyState}
          onRetryHistory={() => setHistoryNonce((value) => value + 1)}
        />
      </div>
    </Modal>
  )
}
