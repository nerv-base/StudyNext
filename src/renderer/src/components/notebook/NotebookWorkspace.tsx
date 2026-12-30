import type { JSX, KeyboardEvent, RefObject } from 'react'
import {
  isNoteContentTooLong,
  NOTE_CONTENT_MAX_LENGTH,
  type NoteDraft
} from '../../lib/note-drafts'
import { createModuleCx } from '../../lib/css-modules'
import { formatShortcutLabel } from '../../lib/platform'
import { useWorkspaceStore } from '../../stores/workspace-store'
import { MarkdownView } from '../MarkdownView'
import type { ToastKind } from '../ToastStack'
import type { EditorMode } from './notebook-types'
import editorStyles from './NotebookEditor.module.css'

const cx = createModuleCx(editorStyles)

interface NotebookWorkspaceProps {
  draft: NoteDraft
  mode: EditorMode
  readOnly: boolean
  isFocused: boolean
  textareaRef: RefObject<HTMLTextAreaElement | null>
  notify: (kind: ToastKind, message: string) => void
  onPatchDraft: (patch: Partial<NoteDraft>, immediate?: boolean) => void
  onEditorKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onToggleCheckbox: (lineIndex: number) => void
}

export function NotebookWorkspace({
  draft,
  mode,
  readOnly,
  isFocused,
  textareaRef,
  notify,
  onPatchDraft,
  onEditorKeyDown,
  onToggleCheckbox
}: NotebookWorkspaceProps): JSX.Element {
  const platform = useWorkspaceStore((state) => state.data?.appInfo.platform)
  return (
    <>
      {isNoteContentTooLong(draft.content) ? (
        <p className="field-hint" role="alert" id="nb-content-limit">
          正文最多 {NOTE_CONTENT_MAX_LENGTH.toLocaleString('zh-CN')}{' '}
          字。请删减超出的内容，删减后会自动保存。
        </p>
      ) : null}
      <div
        className={cx('nb-workspace', `is-${mode}`)}
        data-focused={isFocused ? 'true' : undefined}
        data-testid="nb-workspace"
      >
        {mode !== 'preview' ? (
          <textarea
            ref={textareaRef}
            className={cx('nb-textarea')}
            data-testid="nb-textarea"
            value={draft.content}
            readOnly={readOnly}
            spellCheck={false}
            placeholder={`用 Markdown 记录课堂要点、公式推导、作业草稿或复习清单…\n\n支持 - [ ] 交互式待办清单、代码块、表格与 ${formatShortcutLabel('Ctrl+S', platform)} 立即保存。`}
            aria-label="笔记正文编辑器"
            aria-describedby={isNoteContentTooLong(draft.content) ? 'nb-content-limit' : undefined}
            onChange={(event) => onPatchDraft({ content: event.target.value })}
            onKeyDown={onEditorKeyDown}
          />
        ) : null}
        {mode !== 'edit' ? (
          <div
            className={cx('nb-preview-pane')}
            aria-label="笔记渲染预览"
            data-testid="nb-preview-pane"
          >
            <MarkdownView
              content={draft.content}
              readOnly={readOnly}
              onToggleCheckbox={onToggleCheckbox}
              onExternalLinkError={(message) => notify('error', message)}
            />
          </div>
        ) : null}
      </div>
    </>
  )
}
