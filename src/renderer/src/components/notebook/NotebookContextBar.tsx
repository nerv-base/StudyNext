import type { JSX } from 'react'
import { BookMarked, FileText, Folder, Plus, Tag, UploadCloud, X } from 'lucide-react'
import type { Chapter, Exam, Material, StudyNote, StudyNoteKind, Task } from '@shared/types'
import { STUDY_NOTE_KIND_LABEL } from '@shared/notes'
import { mergeDraftIntoNote, type NoteDraft } from '../../lib/note-drafts'
import { createModuleCx } from '../../lib/css-modules'
import editorStyles from './NotebookEditor.module.css'
import layoutStyles from './NotebookLayout.module.css'

const cx = createModuleCx(layoutStyles, editorStyles)

interface NotebookContextBarProps {
  activeNote: StudyNote
  draft: NoteDraft
  readOnly: boolean
  chapters: Chapter[]
  tasks: Task[]
  materials: Material[]
  linkedChapter: Chapter | null
  linkedTask: Task | null
  linkedExam: Exam | null
  linkedMaterial: Material | null
  tagInput: string
  tagInputOpen: boolean
  onPatchDraft: (patch: Partial<NoteDraft>, immediate?: boolean) => void
  onJumpChapter: (chapterId: string) => void
  onJumpTask: (task: Task) => void
  onJumpMaterial: (material: Material) => void
  onSendNoteToHomeworkSubmission?: ((task: Task, note: StudyNote) => void) | undefined
  onFlushPendingSave: () => void
  onTagInputChange: (value: string) => void
  onTagInputOpenChange: (open: boolean) => void
  onAddTag: () => void
  onRemoveTag: (tag: string) => void
}

export function NotebookContextBar({
  activeNote,
  draft,
  readOnly,
  chapters,
  tasks,
  materials,
  linkedChapter,
  linkedTask,
  linkedExam,
  linkedMaterial,
  tagInput,
  tagInputOpen,
  onPatchDraft,
  onJumpChapter,
  onJumpTask,
  onJumpMaterial,
  onSendNoteToHomeworkSubmission,
  onFlushPendingSave,
  onTagInputChange,
  onTagInputOpenChange,
  onAddTag,
  onRemoveTag
}: NotebookContextBarProps): JSX.Element {
  return (
    <div
      className={cx('nb-context-bar')}
      aria-label="笔记分类与课程关联"
      data-testid="nb-context-bar"
    >
      <select
        className={cx('nb-meta-select')}
        aria-label="笔记分类"
        value={draft.kind}
        disabled={readOnly}
        onChange={(event) => onPatchDraft({ kind: event.target.value as StudyNoteKind }, true)}
      >
        {(Object.entries(STUDY_NOTE_KIND_LABEL) as Array<[StudyNoteKind, string]>).map(
          ([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          )
        )}
      </select>

      <div className={cx('nb-link-group')}>
        <BookMarked size={12} aria-hidden="true" />
        <select
          className={cx('nb-meta-select')}
          aria-label="关联章节"
          value={draft.chapterId ?? ''}
          disabled={readOnly}
          onChange={(event) => onPatchDraft({ chapterId: event.target.value || null }, true)}
        >
          <option value="">不关联章节</option>
          {chapters.map((chapter) => (
            <option key={chapter.id} value={chapter.id}>
              {chapter.title}
            </option>
          ))}
        </select>
        {linkedChapter ? (
          <button
            type="button"
            className={cx('nb-jump-chip')}
            data-testid="nb-jump-chip"
            title={`定位到章节：${linkedChapter.title}`}
            onClick={() => onJumpChapter(linkedChapter.id)}
          >
            跳转
          </button>
        ) : null}
      </div>

      {tasks.length > 0 || linkedTask ? (
        <div className={cx('nb-link-group')}>
          <FileText size={12} aria-hidden="true" />
          <select
            className={cx('nb-meta-select')}
            aria-label="关联作业"
            value={draft.taskId ?? ''}
            disabled={readOnly}
            onChange={(event) => onPatchDraft({ taskId: event.target.value || null }, true)}
          >
            <option value="">不关联作业</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
          </select>
          {linkedTask ? (
            <button
              type="button"
              className={cx('nb-jump-chip')}
              data-testid="nb-jump-chip"
              title={`打开作业详情：${linkedTask.title}`}
              onClick={() => onJumpTask(linkedTask)}
            >
              查看
            </button>
          ) : null}
          {linkedTask && activeNote && draft && onSendNoteToHomeworkSubmission ? (
            <button
              type="button"
              className={cx('nb-send-hw-btn')}
              data-testid="nb-send-hw-btn"
              title="将当前笔记正文带入该作业的本地提交准备区"
              onClick={() => {
                onFlushPendingSave()
                onSendNoteToHomeworkSubmission(linkedTask, mergeDraftIntoNote(activeNote, draft))
              }}
            >
              <UploadCloud size={12} /> 发送到作业提交区
            </button>
          ) : null}
        </div>
      ) : null}

      {materials.length > 0 || linkedMaterial ? (
        <div className={cx('nb-link-group')}>
          <Folder size={12} aria-hidden="true" />
          <select
            className={cx('nb-meta-select')}
            aria-label="关联课件"
            value={draft.materialId ?? ''}
            disabled={readOnly}
            onChange={(event) => onPatchDraft({ materialId: event.target.value || null }, true)}
          >
            <option value="">不关联课件</option>
            {materials.map((material) => (
              <option key={material.id} value={material.id}>
                {material.name}
              </option>
            ))}
          </select>
          {linkedMaterial ? (
            <button
              type="button"
              className={cx('nb-jump-chip')}
              data-testid="nb-jump-chip"
              title={`打开关联课件：${linkedMaterial.name}`}
              onClick={() => onJumpMaterial(linkedMaterial)}
            >
              打开
            </button>
          ) : null}
        </div>
      ) : null}

      {linkedExam ? (
        <span className={cx('nb-linked-exam-pill')} title={linkedExam.title}>
          关联考试：{linkedExam.title}
        </span>
      ) : null}

      <div className={cx('nb-tags-wrap')}>
        {draft.tags.map((tag) => (
          <span key={tag} className={cx('nb-tag-pill')} data-testid="nb-tag-pill">
            <Tag size={10} aria-hidden="true" />
            <span>{tag}</span>
            {!readOnly ? (
              <button
                type="button"
                className={cx('nb-tag-remove')}
                aria-label={`移除标签 ${tag}`}
                onClick={() => onRemoveTag(tag)}
              >
                <X size={10} />
              </button>
            ) : null}
          </span>
        ))}
        {!readOnly && draft.tags.length < 12 ? (
          tagInputOpen ? (
            <input
              className={cx('nb-tag-input')}
              data-testid="nb-tag-input"
              value={tagInput}
              maxLength={24}
              placeholder="输入标签回车"
              aria-label="添加笔记标签"
              autoFocus
              onChange={(event) => onTagInputChange(event.target.value)}
              onBlur={onAddTag}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  onAddTag()
                } else if (event.key === 'Escape') {
                  onTagInputChange('')
                  onTagInputOpenChange(false)
                }
              }}
            />
          ) : (
            <button
              type="button"
              className={cx('nb-add-tag-btn')}
              data-testid="nb-add-tag-btn"
              onClick={() => onTagInputOpenChange(true)}
            >
              <Plus size={10} /> 标签
            </button>
          )
        ) : null}
      </div>
    </div>
  )
}
