import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Bell,
  CalendarClock,
  Download,
  ExternalLink,
  ListChecks,
  MessageSquareText,
  Monitor,
  NotebookPen,
  Paperclip,
  RefreshCw,
  UploadCloud
} from 'lucide-react'
import type { HomeworkSubmissionDraft, StudyNote, Task } from '@shared/types'
import { countMarkdownCheckboxes } from '@shared/markdown'
import { STUDY_NOTE_KIND_LABEL, STUDY_NOTE_REVIEW_LABEL } from '@shared/notes'
import { dataSourceLabel } from '@shared/platform-connector'
import type { getTaskPortalAction, getTaskScoreView } from '@shared/task-state'
import {
  formatUnknownDueLabel,
  getTaskDetailReminderLine,
  isPlaceholderTaskDescription
} from '@shared/task-workflow'
import { formatMidnightBoundaryHint } from '@shared/today-schedule'
import { formatDateTime, formatDueAt } from '../../lib/format'
import { createModuleCx } from '../../lib/css-modules'
import { Badge, Button } from '../../ui/primitives'
import { scoreTone } from '../../ui/status'
import homeworkShellStyles from '../homework-submission/HomeworkShell.module.css'
import cardStyles from '../notebook/NotebookCards.module.css'
import styles from './TaskDetail.module.css'
import sectionStyles from './TaskDetailSections.module.css'

const cx = createModuleCx(styles, sectionStyles)
const cardCx = createModuleCx(cardStyles, homeworkShellStyles)

type PortalAction = ReturnType<typeof getTaskPortalAction>
type ScoreView = ReturnType<typeof getTaskScoreView>

function attachmentTypeLabel(name: string): string {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return '文件'
  const ext = name.slice(dot + 1).trim()
  if (!ext || ext.length > 5 || !/^[\da-z]+$/i.test(ext)) return '文件'
  return ext.toUpperCase()
}

function withLegacyClass(legacyName: string, moduleClass: string): string {
  return `${legacyName} ${moduleClass}`
}

interface TaskDetailSectionsProps {
  task: Task
  readOnly: boolean
  busy: boolean
  actionable: boolean
  closedOrArchived: boolean
  canArchiveOverdue: boolean
  canArchive: boolean
  dueBanner: { tone: string }
  scoreView: ScoreView
  platformTask: boolean
  chaoxingTask: boolean
  canRefreshDetail: boolean
  refreshingDetail: boolean
  attachmentBusyIndex: number | null
  attachmentNotice: { tone: 'success' | 'error'; text: string } | null
  portalAction: PortalAction
  openLabel: string
  showActionStage: boolean
  hasDraft: boolean
  draftFileCount: number
  submissionDraft: HomeworkSubmissionDraft | null
  linkedNotes: StudyNote[]
  onEdit: () => void
  onOpenInPortal: () => void
  onOpenExternal: () => void
  onDownloadAttachment: (index: number) => void
  onRefreshDetail: () => void
  onArchiveToggle: (archived: boolean) => void
  onOpenSubmissionWorkbench?: ((task: Task) => void) | undefined
  onCreateTaskNote?: ((task: Task) => void) | undefined
  onOpenNote?: ((note: StudyNote) => void) | undefined
}

export function TaskDetailSections({
  task,
  readOnly,
  busy,
  actionable,
  closedOrArchived,
  canArchiveOverdue,
  canArchive,
  dueBanner,
  scoreView,
  platformTask,
  chaoxingTask,
  canRefreshDetail,
  refreshingDetail,
  attachmentBusyIndex,
  attachmentNotice,
  portalAction,
  openLabel,
  showActionStage,
  hasDraft,
  draftFileCount,
  submissionDraft,
  linkedNotes,
  onEdit,
  onOpenInPortal,
  onOpenExternal,
  onDownloadAttachment,
  onRefreshDetail,
  onArchiveToggle,
  onOpenSubmissionWorkbench,
  onCreateTaskNote,
  onOpenNote
}: TaskDetailSectionsProps) {
  const dueLabel = formatDueAt(task.dueAt)
  const midnightHint = formatMidnightBoundaryHint(task.dueAt)
  const reminderLine = getTaskDetailReminderLine(task)
  const showScoreFact = platformTask || scoreView.state === 'graded' || Boolean(task.fullScore)
  const factColumns = 1 + (task.submittedAt ? 1 : 0) + (showScoreFact ? 1 : 0)
  const meaningfulDescription = isPlaceholderTaskDescription(task.description)
    ? ''
    : task.description.trim()
  const isGradedOrFeedback = Boolean(task.teacherFeedback || scoreView.state === 'graded')
  const degradedEntryNotice = !platformTask
    ? null
    : portalAction.kind === 'unavailable'
      ? {
          tone: 'warning' as const,
          title: '没有可用的官方入口',
          body: `${portalAction.title}；不会猜测或构造官方 URL。`
        }
      : portalAction.kind === 'course'
        ? {
            tone: 'info' as const,
            title: '作业原页不可用，已降级到课程页',
            body: '该入口指向所属课程，进入课程后请在平台内自行定位作业。'
          }
        : null

  return (
    <>
      {task.teacherFeedback ? (
        <section className={cx('b2-detail-section', 'b2-feedback-section')} aria-label="教师批语">
          <div className={cx('n7-detail-review-head')}>
            <h3>
              <MessageSquareText size={13} aria-hidden="true" /> 教师批语
            </h3>
          </div>
          <blockquote className={cx('b2-detail-feedback')} data-testid="task-detail-feedback">
            {task.teacherFeedback}
          </blockquote>
        </section>
      ) : null}

      {closedOrArchived ? (
        <section className={cx('b2-entry-notice', 'is-archived')} aria-label="已截止归档状态说明">
          <div className={cx('b2-entry-notice-icon')}>
            <Archive size={15} />
          </div>
          <div className={cx('b2-entry-notice-copy')}>
            <strong>
              {task.submissionClosed
                ? `${dataSourceLabel(task.source)}已关闭该作业作答入口`
                : '已归档移出待交清单'}
            </strong>
            <p>
              {task.submissionClosed
                ? '该逾期作业已自动移出「今天」与待交提醒，仍保留“未提交”原始记录、不计为已完成；若老师后续开放补交或延长截止，同步后将自动恢复。'
                : '该逾期作业已移出「今天」与待交提醒，仍保留“未提交”原始记录、不计为已完成；若老师延长截止时间，同步后将自动恢复。'}
            </p>
          </div>
          {canArchive && !readOnly ? (
            <div className={cx('b2-entry-notice-actions')}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onArchiveToggle(false)}
                disabled={busy}
              >
                <ArchiveRestore size={14} /> 恢复到待交
              </Button>
            </div>
          ) : null}
        </section>
      ) : canArchiveOverdue && canArchive && !readOnly ? (
        <section
          className={cx('b2-entry-notice', 'is-overdue-archive')}
          aria-label="逾期作业归档选项"
        >
          <div className={cx('b2-entry-notice-icon')}>
            <Archive size={15} />
          </div>
          <div className={cx('b2-entry-notice-copy')}>
            <strong>已截止无法作答？可移出待交清单</strong>
            <p>
              将不再挂在「今天」和顶部待交计数中，同时诚实保留平台“未提交”记录（不伪造完成）；若老师开放补交可随时恢复。
            </p>
          </div>
          <div className={cx('b2-entry-notice-actions')}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onArchiveToggle(true)}
              disabled={busy}
            >
              <Archive size={14} /> 已截止 · 移出待交
            </Button>
          </div>
        </section>
      ) : null}

      {showActionStage && onOpenSubmissionWorkbench ? (
        <section
          className={cardCx('hw-stage-entry-card')}
          aria-label="作业提交准备"
          data-testid="hw-stage-entry-card"
        >
          <div className={cardCx('hw-stage-entry-main')}>
            <span className={cardCx('hw-stage-entry-icon')} aria-hidden="true">
              <UploadCloud size={18} />
            </span>
            <div className={cardCx('hw-stage-entry-copy')}>
              <div className={cardCx('hw-stage-entry-badges')}>
                <strong>本地草稿与一键上传提交区</strong>
                {hasDraft ? (
                  <Badge tone="info">
                    已备稿{draftFileCount > 0 ? ` · ${draftFileCount} 个附件` : ''}
                  </Badge>
                ) : null}
                {submissionDraft?.lastStagedAt ? <Badge tone="success">已填入提交区</Badge> : null}
              </div>
              <span>
                {chaoxingTask
                  ? '本地编辑正文与附件，自动读题并填入学习通提交区，最后由你确认提交。'
                  : '可在本地保存作业正文草稿与待交文件清单，随时整理核对。'}
              </span>
            </div>
          </div>
          <div className={cardCx('hw-stage-entry-action')}>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onOpenSubmissionWorkbench(task)}
              disabled={readOnly && !hasDraft}
            >
              <UploadCloud size={14} />
              {hasDraft ? '继续编辑并上传' : '准备提交（草稿与附件）'}
            </Button>
            {chaoxingTask ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onOpenInPortal}
                  disabled={portalAction.disabled}
                  aria-disabled={portalAction.disabled}
                  title={portalAction.title}
                >
                  <Monitor size={14} /> {openLabel}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onOpenExternal}
                  disabled={!portalAction.target}
                  title={portalAction.target ? '在浏览器打开' : portalAction.title}
                >
                  <ExternalLink size={14} /> 在浏览器打开
                </Button>
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      {degradedEntryNotice ? (
        <section className={cx('b2-entry-notice', `is-${degradedEntryNotice.tone}`)}>
          <div className={cx('b2-entry-notice-icon')}>
            {portalAction.target ? <ExternalLink size={15} /> : <AlertTriangle size={15} />}
          </div>
          <div>
            <strong>{degradedEntryNotice.title}</strong>
            <p>{degradedEntryNotice.body}</p>
          </div>
        </section>
      ) : null}

      <section className={cx('b2-detail-facts', `cols-${factColumns}`)} aria-label="任务信息">
        <div className={withLegacyClass('b2-fact', cx('b2-fact'))} data-testid="task-detail-fact">
          <div className={cx('b2-fact-label')}>
            <CalendarClock size={12} aria-hidden="true" /> 截止时间
          </div>
          <div
            className={cx(
              'b2-fact-value',
              actionable && dueBanner.tone === 'overdue' && 'is-overdue'
            )}
          >
            {dueLabel || formatUnknownDueLabel(task)}
          </div>
          {midnightHint ? (
            <div className={cx('b2-fact-midnight')} title={midnightHint.fullHint}>
              {midnightHint.fullHint}
            </div>
          ) : null}
          {reminderLine ? (
            <div className={cx('b2-fact-reminder')}>
              <Bell size={11} aria-hidden="true" />
              <span>{reminderLine.label}</span>
              <button
                type="button"
                className={cx('b2-inline-link')}
                onClick={onEdit}
                disabled={readOnly}
              >
                {reminderLine.actionLabel}
              </button>
            </div>
          ) : null}
        </div>
        {task.submittedAt ? (
          <div className={withLegacyClass('b2-fact', cx('b2-fact'))} data-testid="task-detail-fact">
            <div className={cx('b2-fact-label')}>提交时间</div>
            <div className={cx('b2-fact-value')}>{formatDateTime(task.submittedAt)}</div>
          </div>
        ) : null}
        {showScoreFact ? (
          <div className={withLegacyClass('b2-fact', cx('b2-fact'))} data-testid="task-detail-fact">
            <div className={cx('b2-fact-label')}>成绩</div>
            <div className={cx('b2-fact-value')} data-score-state={scoreView.state}>
              <span className={cx('b2-score', scoreTone(scoreView.state))}>{scoreView.text}</span>
            </div>
          </div>
        ) : null}
      </section>

      {meaningfulDescription ? (
        <section className={cx('b2-detail-section')}>
          <h3>作业说明</h3>
          <p className={cx('b2-detail-description')}>{meaningfulDescription}</p>
        </section>
      ) : null}

      {task.attachments.length > 0 || canRefreshDetail ? (
        <section className={cx('b2-detail-section')}>
          <h3>
            <Paperclip size={13} aria-hidden="true" /> 题目附件（{task.attachments.length}）
          </h3>
          {canRefreshDetail ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={refreshingDetail || attachmentBusyIndex !== null}
              onClick={onRefreshDetail}
            >
              <RefreshCw size={12} aria-hidden="true" />
              {refreshingDetail ? '正在刷新…' : '刷新题目与附件'}
            </Button>
          ) : null}
          <ul className={cx('b2-detail-attachments')}>
            {task.attachments.map((attachment, index) => {
              const canDownload =
                chaoxingTask &&
                !readOnly &&
                !refreshingDetail &&
                Boolean(attachment.objectId) &&
                attachmentBusyIndex === null
              return (
                <li
                  key={`${attachment.objectId ?? attachment.name}-${attachment.name}`}
                  className={withLegacyClass('b2-attachment-row', cx('b2-attachment-row'))}
                  data-testid="task-attachment-row"
                >
                  <div className={cx('b2-attachment-info')}>
                    <Download size={13} aria-hidden="true" />
                    <span className={cx('b2-attachment-type')}>
                      {attachmentTypeLabel(attachment.name)}
                    </span>
                    <span className={cx('b2-attachment-name')}>{attachment.name}</span>
                    {attachment.size ? (
                      <span
                        className={withLegacyClass('b2-attachment-size', cx('b2-attachment-size'))}
                        data-testid="task-attachment-size"
                      >
                        {attachment.size}
                      </span>
                    ) : null}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className={cx('b2-attachment-download')}
                    disabled={!canDownload}
                    title={
                      !chaoxingTask
                        ? '该任务不支持从这里下载附件'
                        : !attachment.objectId
                          ? '平台没有返回附件标识'
                          : '通过学习通会话下载到本机'
                    }
                    onClick={() => onDownloadAttachment(index)}
                  >
                    <Download size={12} />
                    {attachmentBusyIndex === index ? '正在准备…' : '下载'}
                  </Button>
                </li>
              )
            })}
          </ul>
          {attachmentNotice ? (
            <p className={cx('b2-attachment-notice', `is-${attachmentNotice.tone}`)}>
              {attachmentNotice.text}
            </p>
          ) : null}
        </section>
      ) : null}

      {onCreateTaskNote || linkedNotes.length > 0 ? (
        <section className={cx('b2-detail-section')} data-testid="nb-task-notes-section">
          {linkedNotes.length === 0 ? (
            <div className={cx('b2-notes-bar')}>
              <div className={cx('b2-notes-bar-copy')}>
                <NotebookPen size={14} aria-hidden="true" />
                <strong>课程笔记</strong>
                <span>
                  {isGradedOrFeedback ? '一键沉淀本次成绩与教师批语' : '记录解题思路或考前复盘要点'}
                </span>
              </div>
              {onCreateTaskNote ? (
                <Button
                  variant={isGradedOrFeedback ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => onCreateTaskNote(task)}
                >
                  <NotebookPen size={12} />
                  {isGradedOrFeedback ? '整理批语到笔记' : '新建关联笔记'}
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className={cx('b2-history-head')}>
                <h3>
                  <NotebookPen size={13} aria-hidden="true" /> 课程笔记（{linkedNotes.length}）
                </h3>
                {onCreateTaskNote ? (
                  <Button variant="secondary" size="sm" onClick={() => onCreateTaskNote(task)}>
                    <NotebookPen size={12} />
                    {isGradedOrFeedback ? '整理批语到笔记' : '新建关联笔记'}
                  </Button>
                ) : null}
              </div>
              <div className={cardCx('nb-linked-note-list')}>
                {linkedNotes.map((note) => {
                  const checklist = countMarkdownCheckboxes(note.content)
                  return (
                    <button
                      key={note.id}
                      type="button"
                      className={cardCx('nb-linked-note-row')}
                      onClick={() => onOpenNote?.(note)}
                    >
                      <span className={cardCx('nb-linked-note-title')}>{note.title}</span>
                      <span className={cardCx('nb-linked-note-meta')}>
                        <span>{STUDY_NOTE_KIND_LABEL[note.kind]}</span>
                        {note.reviewState !== 'none' ? (
                          <span className={cardCx('nb-review-dot', `is-${note.reviewState}`)}>
                            {STUDY_NOTE_REVIEW_LABEL[note.reviewState]}
                          </span>
                        ) : null}
                        {checklist.total > 0 ? (
                          <span className={cardCx('nb-checklist-pill')}>
                            <ListChecks size={10} aria-hidden="true" />
                            {checklist.checked}/{checklist.total}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </section>
      ) : null}
    </>
  )
}
