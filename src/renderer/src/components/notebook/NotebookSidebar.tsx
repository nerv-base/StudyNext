import type { JSX } from 'react'
import { Download, ListChecks, Pin, Plus, Search, X } from 'lucide-react'
import type { Chapter, StudyNote, StudyNoteKind, Task } from '@shared/types'
import {
  STUDY_NOTE_KIND_LABEL,
  STUDY_NOTE_REVIEW_LABEL,
  type StudyNoteFilterKind,
  type StudyNoteReviewFilter
} from '@shared/notes'
import { relativeTime } from '../../lib/format'
import { createModuleCx } from '../../lib/css-modules'
import { Button } from '../../ui/primitives'
import { AGENT_MANAGED_TOOLTIP, SHORT_KIND_LABEL } from './notebook-helpers'
import type { NoteListMeta, QuickNotePreset } from './notebook-types'
import cardStyles from './NotebookCards.module.css'
import layoutStyles from './NotebookLayout.module.css'

const cx = createModuleCx(layoutStyles, cardStyles)

interface NotebookSidebarProps {
  courseNotes: StudyNote[]
  filteredNotes: StudyNote[]
  noteListMeta: ReadonlyMap<string, NoteListMeta>
  activeNoteId: string | null
  chapterById: ReadonlyMap<string, Chapter>
  taskById: ReadonlyMap<string, Task>
  query: string
  kindFilter: StudyNoteFilterKind
  reviewFilter: StudyNoteReviewFilter
  toReviewCount: number
  creating: boolean
  readOnly: boolean
  onQueryChange: (value: string) => void
  onToggleKindFilter: (kind: StudyNoteKind) => void
  onToggleReviewFilter: () => void
  onSelectAllFilters: () => void
  onResetFilters: () => void
  onSelectNote: (noteId: string) => void
  onCreateQuickNote: (preset: QuickNotePreset) => void
  onExportCourseCompilation: () => void
}

export function NotebookSidebar({
  courseNotes,
  filteredNotes,
  noteListMeta,
  activeNoteId,
  chapterById,
  taskById,
  query,
  kindFilter,
  reviewFilter,
  toReviewCount,
  creating,
  readOnly,
  onQueryChange,
  onToggleKindFilter,
  onToggleReviewFilter,
  onSelectAllFilters,
  onResetFilters,
  onSelectNote,
  onCreateQuickNote,
  onExportCourseCompilation
}: NotebookSidebarProps): JSX.Element {
  return (
    <aside className={cx('nb-list-pane')} aria-label="本课学习笔记列表">
      <div className={cx('nb-list-head')}>
        <Button
          variant="primary"
          size="sm"
          className={cx('nb-new-btn')}
          data-testid="nb-new-btn"
          disabled={creating || readOnly}
          title={readOnly ? '只读历史工作区不能新建笔记' : '新建学习笔记'}
          onClick={() => onCreateQuickNote('lecture')}
        >
          <Plus size={13} /> 新建笔记
        </Button>
        <button
          type="button"
          className="studio-action-pill icon-only"
          title="导出本课全部笔记为 Markdown 汇总"
          aria-label="导出本课全部笔记"
          onClick={onExportCourseCompilation}
        >
          <Download size={12} />
        </button>
      </div>

      <label className={`mini-search ${cx('nb-search')}`}>
        <Search size={12} />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索笔记标题、正文或标签…"
          aria-label="搜索课程笔记"
        />
        {query ? (
          <button
            type="button"
            className="course-rail-clear"
            aria-label="清除笔记搜索"
            onClick={() => onQueryChange('')}
          >
            <X size={11} />
          </button>
        ) : null}
      </label>

      <div className={cx('nb-filter-row')} role="group" aria-label="筛选笔记类型">
        <button
          type="button"
          className={
            kindFilter === 'all' && reviewFilter === 'all' ? 'rail-pill active' : 'rail-pill'
          }
          aria-pressed={kindFilter === 'all' && reviewFilter === 'all'}
          onClick={onSelectAllFilters}
        >
          全部 {courseNotes.length}
        </button>
        <button
          type="button"
          className={reviewFilter === 'to_review' ? 'rail-pill active' : 'rail-pill'}
          aria-pressed={reviewFilter === 'to_review'}
          onClick={onToggleReviewFilter}
        >
          待复习 {toReviewCount}
        </button>
        {(['lecture', 'review', 'draft', 'mistake'] as StudyNoteKind[]).map((kind) => (
          <button
            key={kind}
            type="button"
            className={kindFilter === kind ? 'rail-pill active' : 'rail-pill'}
            aria-pressed={kindFilter === kind}
            onClick={() => onToggleKindFilter(kind)}
          >
            {SHORT_KIND_LABEL[kind]}
          </button>
        ))}
      </div>

      <div
        className={cx('nb-note-list')}
        role="listbox"
        aria-label="笔记列表"
        data-testid="nb-note-list"
      >
        {filteredNotes.length === 0 ? (
          <div className={cx('nb-list-empty')}>
            <p>没有匹配的笔记</p>
            <button type="button" className="text-link" onClick={onResetFilters}>
              重置筛选
            </button>
          </div>
        ) : (
          filteredNotes.map((note) => {
            const isSelected = activeNoteId === note.id
            const meta = noteListMeta.get(note.id)
            const checklist = meta?.checklist ?? { checked: 0, total: 0 }
            const chapter = note.chapterId ? chapterById.get(note.chapterId) : null
            const task = note.taskId ? taskById.get(note.taskId) : null
            const preview = meta?.preview ?? ''
            return (
              <button
                key={note.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-note-id={note.id}
                data-testid="nb-note-item"
                className={cx('nb-note-item', isSelected && 'active')}
                onClick={() => onSelectNote(note.id)}
              >
                <span className={cx('nb-note-item-top')}>
                  <span className={cx('nb-note-item-title')}>
                    {note.pinned ? (
                      <Pin size={10} className={cx('nb-pin-mark')} aria-label="已置顶" />
                    ) : null}
                    <span>{note.title}</span>
                  </span>
                  {note.reviewState !== 'none' ? (
                    <span className={cx('nb-review-dot', `is-${note.reviewState}`)}>
                      {STUDY_NOTE_REVIEW_LABEL[note.reviewState]}
                    </span>
                  ) : null}
                </span>
                {preview ? <span className={cx('nb-note-item-excerpt')}>{preview}</span> : null}
                <span className={cx('nb-note-item-meta')}>
                  <span className={cx('nb-kind-tag', `kind-${note.kind}`)}>
                    {STUDY_NOTE_KIND_LABEL[note.kind]}
                  </span>
                  {note.agentManaged ? (
                    <span className={cx('nb-agent-badge')} title={AGENT_MANAGED_TOOLTIP}>
                      MCP
                    </span>
                  ) : null}
                  {checklist.total > 0 ? (
                    <span className={cx('nb-checklist-pill')}>
                      <ListChecks size={10} aria-hidden="true" />
                      {checklist.checked}/{checklist.total}
                    </span>
                  ) : null}
                  {chapter ? (
                    <span className={cx('nb-link-hint')} title={chapter.title}>
                      {chapter.title}
                    </span>
                  ) : task ? (
                    <span className={cx('nb-link-hint')} title={task.title}>
                      {task.title}
                    </span>
                  ) : null}
                  <span className={cx('nb-note-item-time')}>{relativeTime(note.updatedAt)}</span>
                </span>
              </button>
            )
          })
        )}
      </div>
    </aside>
  )
}
