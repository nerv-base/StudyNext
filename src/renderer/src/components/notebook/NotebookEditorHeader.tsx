import type { JSX } from 'react'
import { Check, CheckCircle2, Columns2, Download, Eye, Pencil, Pin, Trash2 } from 'lucide-react'
import type { StudyNote } from '@shared/types'
import { STUDY_NOTE_REVIEW_LABEL } from '@shared/notes'
import { isNoteContentTooLong, NOTE_CONFLICT_MESSAGE, type NoteDraft } from '../../lib/note-drafts'
import { createModuleCx } from '../../lib/css-modules'
import { AGENT_MANAGED_TOOLTIP, formatNotebookSaveStatus } from './notebook-helpers'
import type { EditorMode, NoteSaveState } from './notebook-types'
import cardStyles from './NotebookCards.module.css'
import editorStyles from './NotebookEditor.module.css'

const cx = createModuleCx(cardStyles, editorStyles)

interface NotebookEditorHeaderProps {
  activeNote: StudyNote
  draft: NoteDraft
  readOnly: boolean
  hasConflict: boolean
  saveState: NoteSaveState
  isFocused: boolean
  mode: EditorMode
  onTitleChange: (title: string) => void
  onTitleBlur: () => void
  onRetrySave: () => void
  onToggleFocus: () => void
  onModeChange: (mode: EditorMode) => void
  onCycleReviewState: () => void
  onTogglePinned: () => void
  onExportCurrent: () => void
  onRequestDelete: () => void
  onReloadLatest: () => void
  onForceOverwrite: () => void
}

export function NotebookEditorHeader({
  activeNote,
  draft,
  readOnly,
  hasConflict,
  saveState,
  isFocused,
  mode,
  onTitleChange,
  onTitleBlur,
  onRetrySave,
  onToggleFocus,
  onModeChange,
  onCycleReviewState,
  onTogglePinned,
  onExportCurrent,
  onRequestDelete,
  onReloadLatest,
  onForceOverwrite
}: NotebookEditorHeaderProps): JSX.Element {
  return (
    <>
      <header className={cx('nb-editor-head')}>
        <input
          className={cx('nb-title-input')}
          data-testid="nb-title-input"
          value={draft.title}
          readOnly={readOnly}
          maxLength={120}
          placeholder="输入笔记标题…"
          aria-label="笔记标题"
          onChange={(event) => onTitleChange(event.target.value)}
          onBlur={onTitleBlur}
        />
        <div className={cx('nb-head-actions')}>
          {activeNote.agentManaged ? (
            <span className={cx('nb-agent-badge')} title={AGENT_MANAGED_TOOLTIP}>
              MCP
            </span>
          ) : null}
          <span
            className={cx('nb-save-status', `is-${hasConflict ? 'conflict' : saveState}`)}
            data-testid="nb-save-status"
          >
            {formatNotebookSaveStatus(readOnly, hasConflict, saveState, activeNote.updatedAt)}
          </span>
          {saveState === 'error' &&
          !hasConflict &&
          !readOnly &&
          !isNoteContentTooLong(draft.content) ? (
            <button
              type="button"
              className={cx('nb-save-retry')}
              title="立即重新保存这篇笔记的未保存修改"
              onClick={onRetrySave}
            >
              保存失败 · 重试
            </button>
          ) : null}

          <button
            type="button"
            className="studio-action-pill"
            data-testid="nb-focus-toggle"
            aria-label={isFocused ? '退出专注写作' : '专注写作'}
            aria-pressed={isFocused}
            onClick={onToggleFocus}
          >
            {isFocused ? '退出专注' : '专注'}
          </button>

          <div
            className={cx('nb-mode-switch')}
            role="group"
            aria-label="编辑视图切换"
            data-testid="nb-mode-switch"
          >
            <button
              type="button"
              className={cx(mode === 'edit' && 'active')}
              aria-pressed={mode === 'edit'}
              title="纯编辑模式"
              onClick={() => onModeChange('edit')}
            >
              <Pencil size={12} /> 编辑
            </button>
            <button
              type="button"
              className={cx(mode === 'split' && 'active')}
              aria-pressed={mode === 'split'}
              title="双栏编辑与预览"
              onClick={() => onModeChange('split')}
            >
              <Columns2 size={12} /> 分栏
            </button>
            <button
              type="button"
              className={cx(mode === 'preview' && 'active')}
              aria-pressed={mode === 'preview'}
              title="纯阅读与清单勾选模式"
              onClick={() => onModeChange('preview')}
            >
              <Eye size={12} /> 阅读
            </button>
          </div>

          <button
            type="button"
            className={`studio-action-pill ${cx('nb-review-toggle', `is-${draft.reviewState}`)}`}
            data-testid="nb-review-toggle"
            disabled={readOnly}
            title="点击切换复习状态：普通 → 待复习 → 已掌握"
            onClick={onCycleReviewState}
          >
            {draft.reviewState === 'mastered' ? <CheckCircle2 size={12} /> : <Check size={12} />}
            {draft.reviewState === 'none' ? '标记复习' : STUDY_NOTE_REVIEW_LABEL[draft.reviewState]}
          </button>

          <button
            type="button"
            className={
              draft.pinned ? 'studio-action-pill primary icon-only' : 'studio-action-pill icon-only'
            }
            disabled={readOnly}
            aria-pressed={draft.pinned}
            aria-label={draft.pinned ? '取消置顶' : '置顶笔记'}
            title={draft.pinned ? '取消置顶' : '置顶笔记'}
            onClick={onTogglePinned}
          >
            <Pin size={12} />
          </button>

          <button
            type="button"
            className="studio-action-pill icon-only"
            aria-label="导出为 Markdown 文件"
            title="导出为 Markdown 文件 (.md)"
            onClick={onExportCurrent}
          >
            <Download size={12} />
          </button>

          <button
            type="button"
            className={`studio-action-pill icon-only ${cx('nb-delete-btn')}`}
            data-testid="nb-delete-btn"
            disabled={readOnly}
            aria-label="删除笔记"
            title={readOnly ? '只读模式不能删除' : '删除此笔记'}
            onClick={onRequestDelete}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </header>

      {hasConflict ? (
        <div className={cx('nb-conflict-banner')} role="alert" data-testid="nb-conflict-banner">
          <p className={cx('nb-conflict-text')}>{NOTE_CONFLICT_MESSAGE}</p>
          <div className={cx('nb-conflict-actions')}>
            <button type="button" className={cx('nb-conflict-btn')} onClick={onReloadLatest}>
              载入最新版本
            </button>
            <button
              type="button"
              className={cx('nb-conflict-btn', 'primary')}
              onClick={onForceOverwrite}
            >
              以我的编辑覆盖保存
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
