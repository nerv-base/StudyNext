import type {
  Chapter,
  Course,
  Exam,
  Material,
  StudyNote,
  StudyNoteUpsertInput,
  Task
} from '@shared/types'
import type { NoteDraft, NoteDraftStore } from '../../lib/note-drafts'
import type { ToastKind } from '../ToastStack'

export type EditorMode = 'edit' | 'split' | 'preview'
export type QuickNotePreset = 'lecture' | 'review' | 'draft'
export type NoteSaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

export interface CourseNotebookProps {
  course: Course
  chapters: Chapter[]
  tasks: Task[]
  exams: Exam[]
  materials: Material[]
  notes: StudyNote[]
  dirtyDrafts: NoteDraftStore
  readOnly?: boolean | undefined
  focusNoteId?: string | null | undefined
  onFocusNoteHandled?: (() => void) | undefined
  onCreateNote: (input: StudyNoteUpsertInput) => Promise<StudyNote>
  onUpdateNote: (id: string, input: StudyNoteUpsertInput) => Promise<StudyNote>
  onDeleteNote: (id: string) => Promise<void>
  onExportMarkdown: (suggestedName: string, content: string) => Promise<void>
  onJumpChapter: (chapterId: string) => void
  onJumpTask: (task: Task) => void
  onJumpMaterial: (material: Material) => void
  onSendNoteToHomeworkSubmission?: ((task: Task, note: StudyNote) => void) | undefined
  notify: (kind: ToastKind, message: string) => void
}

export interface PendingNoteSave {
  noteId: string
  courseId: string
  draft: NoteDraft
  note: StudyNote
  revision: number
}

export interface NoteListMeta {
  checklist: { checked: number; total: number }
  preview: string
}
