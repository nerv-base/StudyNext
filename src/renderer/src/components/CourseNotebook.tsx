import { useEffect, useMemo, useRef, useState, type JSX, type KeyboardEvent } from 'react'
import type { StudyNote, StudyNoteKind } from '@shared/types'
import { countMarkdownCheckboxes, toggleMarkdownCheckbox } from '@shared/markdown'
import {
  filterAndSortStudyNotes,
  normalizeStudyNoteTags,
  type StudyNoteFilterKind,
  type StudyNoteReviewFilter
} from '@shared/notes'
import { errorMessage } from '../lib/format'
import { isNoteContentTooLong } from '../lib/note-drafts'
import { createModuleCx } from '../lib/css-modules'
import { ConfirmDialog } from './ConfirmDialog'
import { isUnclaimedEscape } from './modal-focus'
import { NotebookContextBar } from './notebook/NotebookContextBar'
import { NotebookEditorHeader } from './notebook/NotebookEditorHeader'
import { NotebookEmptyState } from './notebook/NotebookEmptyState'
import { NotebookSidebar } from './notebook/NotebookSidebar'
import { NotebookToolbar } from './notebook/NotebookToolbar'
import { NotebookWorkspace } from './notebook/NotebookWorkspace'
import {
  buildCourseContextBlock,
  buildCourseNotesExport,
  buildCurrentNoteExport,
  buildNoteListMeta,
  buildQuickNoteInput,
  getNextReviewState
} from './notebook/notebook-helpers'
import type { CourseNotebookProps, EditorMode, QuickNotePreset } from './notebook/notebook-types'
import { useNotebookDraftPersistence } from './notebook/useNotebookDraftPersistence'
import editorStyles from './notebook/NotebookEditor.module.css'
import layoutStyles from './notebook/NotebookLayout.module.css'

export type { CourseNotebookProps } from './notebook/notebook-types'

const layoutCx = createModuleCx(layoutStyles)
const editorCx = createModuleCx(editorStyles)

export function CourseNotebook({
  course,
  chapters,
  tasks,
  exams,
  materials,
  notes,
  dirtyDrafts,
  readOnly = false,
  focusNoteId = null,
  onFocusNoteHandled,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onExportMarkdown,
  onJumpChapter,
  onJumpTask,
  onJumpMaterial,
  onSendNoteToHomeworkSubmission,
  notify
}: CourseNotebookProps): JSX.Element {
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<StudyNoteFilterKind>('all')
  const [reviewFilter, setReviewFilter] = useState<StudyNoteReviewFilter>('all')
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    () =>
      dirtyDrafts
        .entries()
        .reverse()
        .find(([, entry]) => entry.courseId === course.id)?.[0] ?? null
  )
  const [mode, setMode] = useState<EditorMode>('split')
  const [isFocused, setIsFocused] = useState(false)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDeleteNote, setConfirmDeleteNote] = useState<StudyNote | null>(null)
  const [tagInput, setTagInput] = useState('')
  const [tagInputOpen, setTagInputOpen] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const courseNotes = useMemo(
    () => filterAndSortStudyNotes(notes, { courseId: course.id }),
    [course.id, notes]
  )

  const filteredNotes = useMemo(
    () =>
      filterAndSortStudyNotes(courseNotes, {
        kind: kindFilter,
        review: reviewFilter,
        query
      }),
    [courseNotes, kindFilter, query, reviewFilter]
  )

  const toReviewCount = useMemo(
    () => courseNotes.filter((note) => note.reviewState === 'to_review').length,
    [courseNotes]
  )

  const chapterById = useMemo(
    () => new Map(chapters.map((chapter) => [chapter.id, chapter])),
    [chapters]
  )
  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks])
  const examById = useMemo(() => new Map(exams.map((exam) => [exam.id, exam])), [exams])
  const materialById = useMemo(
    () => new Map(materials.map((material) => [material.id, material])),
    [materials]
  )

  const activeNote = useMemo(() => {
    if (selectedNoteId) {
      const exact = courseNotes.find((note) => note.id === selectedNoteId)
      if (exact) return exact
    }
    return filteredNotes[0] ?? courseNotes[0] ?? null
  }, [courseNotes, filteredNotes, selectedNoteId])

  const activeNoteId = activeNote?.id ?? null
  const {
    draft,
    saveState,
    hasConflict,
    flushPendingSave,
    patchDraft,
    saveNow,
    handleRetrySave,
    handleReloadLatest,
    handleForceOverwrite,
    discardNoteState,
    clearDraft
  } = useNotebookDraftPersistence({
    course,
    activeNote,
    activeNoteId,
    dirtyDrafts,
    readOnly,
    onUpdateNote,
    notify
  })

  const flushPendingSaveRef = useRef(flushPendingSave)
  useEffect(() => {
    flushPendingSaveRef.current = flushPendingSave
  }, [flushPendingSave])

  useEffect(() => {
    if (!isFocused) return
    const onEscape = (event: globalThis.KeyboardEvent): void => {
      if (isUnclaimedEscape(event)) setIsFocused(false)
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [isFocused])

  // Reset filters when switching courses
  useEffect(() => {
    flushPendingSaveRef.current()
    setQuery('')
    setKindFilter('all')
    setReviewFilter('all')
    setTagInput('')
    setTagInputOpen(false)
  }, [course.id])

  // Focus a specific note when requested via workflow jump or CommandPalette
  useEffect(() => {
    if (!focusNoteId) return
    flushPendingSaveRef.current()
    setQuery('')
    setKindFilter('all')
    setReviewFilter('all')
    setSelectedNoteId(focusNoteId)
    onFocusNoteHandled?.()
  }, [focusNoteId, onFocusNoteHandled])

  useEffect(() => {
    if (activeNoteId === null) return
    setTagInput('')
    setTagInputOpen(false)
  }, [activeNoteId])

  const selectNote = (noteId: string): void => {
    if (noteId === activeNote?.id) return
    flushPendingSave()
    setSelectedNoteId(noteId)
  }

  const handleCreateQuickNote = async (preset: QuickNotePreset): Promise<void> => {
    if (creating || readOnly) return
    flushPendingSave()
    setCreating(true)
    try {
      const input = buildQuickNoteInput(preset, course, chapters, tasks)
      if (isNoteContentTooLong(input.content)) {
        notify('error', '生成的笔记正文超过 100,000 字。请新建空白笔记，分篇整理课程内容。')
        return
      }
      const created = await onCreateNote(input)
      setKindFilter('all')
      setReviewFilter('all')
      setQuery('')
      setSelectedNoteId(created.id)
      setMode('split')
      window.setTimeout(() => textareaRef.current?.focus(), 40)
    } catch (error) {
      notify('error', errorMessage(error))
    } finally {
      setCreating(false)
    }
  }

  const handleConfirmDelete = async (): Promise<void> => {
    if (!confirmDeleteNote || deleting) return
    setDeleting(true)
    try {
      discardNoteState(confirmDeleteNote.id)
      await onDeleteNote(confirmDeleteNote.id)
      setConfirmDeleteNote(null)
      setSelectedNoteId(null)
      clearDraft()
    } catch (error) {
      notify('error', errorMessage(error))
    } finally {
      setDeleting(false)
    }
  }

  const handleToggleCheckbox = (lineIndex: number): void => {
    if (!activeNote || !draft || readOnly) return
    const updated = toggleMarkdownCheckbox(draft.content, lineIndex)
    if (updated === draft.content) return
    patchDraft({ content: updated }, true)
  }

  const insertSnippet = (prefix: string, suffix = '', placeholder = ''): void => {
    if (!draft || readOnly) return
    const el = textareaRef.current
    if (!el) {
      patchDraft({
        content: `${draft.content}${draft.content ? '\n' : ''}${prefix}${placeholder}${suffix}`
      })
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = draft.content.slice(start, end) || placeholder
    const nextContent =
      draft.content.slice(0, start) + prefix + selected + suffix + draft.content.slice(end)
    patchDraft({ content: nextContent })
    window.requestAnimationFrame(() => {
      el.focus()
      const cursorStart = start + prefix.length
      el.setSelectionRange(cursorStart, cursorStart + selected.length)
    })
  }

  const handleInsertCourseContext = (): void => {
    if (!draft || readOnly) return
    const block = buildCourseContextBlock(draft, course, chapters, chapterById, taskById)
    if (!block) {
      notify('info', '当前课程暂无可插入的章节或作业上下文')
      return
    }
    insertSnippet(block)
  }

  const handleEditorKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      saveNow()
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault()
      insertSnippet('**', '**', '重点内容')
      return
    }
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault()
      insertSnippet('  ')
    }
  }

  const handleAddTag = (): void => {
    if (!draft || readOnly) return
    const cleaned = tagInput.trim()
    if (!cleaned) {
      setTagInputOpen(false)
      return
    }
    const nextTags = normalizeStudyNoteTags([...draft.tags, cleaned])
    setTagInput('')
    setTagInputOpen(false)
    patchDraft({ tags: nextTags }, true)
  }

  const handleRemoveTag = (target: string): void => {
    if (!draft || readOnly) return
    patchDraft({ tags: draft.tags.filter((tag) => tag !== target) }, true)
  }

  const cycleReviewState = (): void => {
    if (!draft || readOnly) return
    patchDraft({ reviewState: getNextReviewState(draft.reviewState) }, true)
  }

  const handleExportCurrent = async (): Promise<void> => {
    if (!activeNote || !draft) return
    const { suggestedName, markdown } = buildCurrentNoteExport(
      activeNote,
      draft,
      course,
      chapters,
      tasks,
      exams,
      materials
    )
    await onExportMarkdown(suggestedName, markdown)
  }

  const handleExportCourseCompilation = async (): Promise<void> => {
    const { suggestedName, markdown } = buildCourseNotesExport(
      courseNotes,
      dirtyDrafts,
      activeNote,
      draft,
      course,
      chapters,
      tasks,
      exams,
      materials
    )
    await onExportMarkdown(suggestedName, markdown)
  }

  const noteListMeta = useMemo(() => buildNoteListMeta(filteredNotes), [filteredNotes])

  const activeChecklist = useMemo(
    () => (draft ? countMarkdownCheckboxes(draft.content) : { checked: 0, total: 0 }),
    [draft]
  )

  const linkedChapter = draft?.chapterId ? (chapterById.get(draft.chapterId) ?? null) : null
  const linkedTask = draft?.taskId ? (taskById.get(draft.taskId) ?? null) : null
  const linkedExam = draft?.examId ? (examById.get(draft.examId) ?? null) : null
  const linkedMaterial = draft?.materialId ? (materialById.get(draft.materialId) ?? null) : null

  const handleSelectAllFilters = (): void => {
    setKindFilter('all')
    setReviewFilter('all')
  }

  const handleToggleReviewFilter = (): void => {
    setReviewFilter((prev) => (prev === 'to_review' ? 'all' : 'to_review'))
  }

  const handleToggleKindFilter = (kind: StudyNoteKind): void => {
    setKindFilter((prev) => (prev === kind ? 'all' : kind))
  }

  const handleResetFilters = (): void => {
    setQuery('')
    setKindFilter('all')
    setReviewFilter('all')
  }

  return (
    <div className={layoutCx('course-notes-pane')}>
      {courseNotes.length === 0 ? (
        <NotebookEmptyState
          courseName={course.name}
          creating={creating}
          readOnly={readOnly}
          onCreateQuickNote={(preset) => void handleCreateQuickNote(preset)}
        />
      ) : (
        <div className={layoutCx('nb-shell', isFocused && 'is-focused')} data-testid="nb-shell">
          <NotebookSidebar
            courseNotes={courseNotes}
            filteredNotes={filteredNotes}
            noteListMeta={noteListMeta}
            activeNoteId={activeNoteId}
            chapterById={chapterById}
            taskById={taskById}
            query={query}
            kindFilter={kindFilter}
            reviewFilter={reviewFilter}
            toReviewCount={toReviewCount}
            creating={creating}
            readOnly={readOnly}
            onQueryChange={setQuery}
            onToggleKindFilter={handleToggleKindFilter}
            onToggleReviewFilter={handleToggleReviewFilter}
            onSelectAllFilters={handleSelectAllFilters}
            onResetFilters={handleResetFilters}
            onSelectNote={selectNote}
            onCreateQuickNote={(preset) => void handleCreateQuickNote(preset)}
            onExportCourseCompilation={() => void handleExportCourseCompilation()}
          />

          <section
            className={editorCx('nb-editor-pane')}
            aria-label="学习笔记编辑区"
            data-testid="nb-editor-pane"
            data-focused={isFocused ? 'true' : undefined}
          >
            {!activeNote || !draft ? (
              <div className={editorCx('nb-editor-empty')}>请选择左侧笔记或新建一篇学习笔记</div>
            ) : (
              <>
                <NotebookEditorHeader
                  activeNote={activeNote}
                  draft={draft}
                  readOnly={readOnly}
                  hasConflict={hasConflict}
                  saveState={saveState}
                  isFocused={isFocused}
                  mode={mode}
                  onTitleChange={(title) => patchDraft({ title })}
                  onTitleBlur={flushPendingSave}
                  onRetrySave={handleRetrySave}
                  onToggleFocus={() => setIsFocused((focused) => !focused)}
                  onModeChange={setMode}
                  onCycleReviewState={cycleReviewState}
                  onTogglePinned={() => patchDraft({ pinned: !draft.pinned }, true)}
                  onExportCurrent={() => void handleExportCurrent()}
                  onRequestDelete={() => setConfirmDeleteNote(activeNote)}
                  onReloadLatest={handleReloadLatest}
                  onForceOverwrite={() => void handleForceOverwrite()}
                />
                <NotebookContextBar
                  activeNote={activeNote}
                  draft={draft}
                  readOnly={readOnly}
                  chapters={chapters}
                  tasks={tasks}
                  materials={materials}
                  linkedChapter={linkedChapter}
                  linkedTask={linkedTask}
                  linkedExam={linkedExam}
                  linkedMaterial={linkedMaterial}
                  tagInput={tagInput}
                  tagInputOpen={tagInputOpen}
                  onPatchDraft={patchDraft}
                  onJumpChapter={onJumpChapter}
                  onJumpTask={onJumpTask}
                  onJumpMaterial={onJumpMaterial}
                  onSendNoteToHomeworkSubmission={onSendNoteToHomeworkSubmission}
                  onFlushPendingSave={flushPendingSave}
                  onTagInputChange={setTagInput}
                  onTagInputOpenChange={setTagInputOpen}
                  onAddTag={handleAddTag}
                  onRemoveTag={handleRemoveTag}
                />
                {mode !== 'preview' && !readOnly ? (
                  <NotebookToolbar
                    draft={draft}
                    activeChecklist={activeChecklist}
                    onInsertSnippet={insertSnippet}
                    onInsertCourseContext={handleInsertCourseContext}
                  />
                ) : null}
                <NotebookWorkspace
                  draft={draft}
                  mode={mode}
                  readOnly={readOnly}
                  isFocused={isFocused}
                  textareaRef={textareaRef}
                  notify={notify}
                  onPatchDraft={patchDraft}
                  onEditorKeyDown={handleEditorKeyDown}
                  onToggleCheckbox={handleToggleCheckbox}
                />
              </>
            )}
          </section>
        </div>
      )}

      {confirmDeleteNote ? (
        <ConfirmDialog
          title="删除学习笔记？"
          message={`“${confirmDeleteNote.title}”将被永久删除，此操作无法撤销。`}
          confirmLabel="删除笔记"
          danger
          busy={deleting}
          onCancel={() => setConfirmDeleteNote(null)}
          onConfirm={() => void handleConfirmDelete()}
        />
      ) : null}
    </div>
  )
}
