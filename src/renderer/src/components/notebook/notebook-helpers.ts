import type {
  Chapter,
  Course,
  Exam,
  Material,
  StudyNote,
  StudyNoteKind,
  StudyNoteReviewState,
  StudyNoteUpsertInput,
  Task
} from '@shared/types'
import { countMarkdownCheckboxes, extractMarkdownPlainText } from '@shared/markdown'
import {
  buildCourseReviewOutlineTemplate,
  formatCourseNotesExportMarkdown,
  formatNoteExportMarkdown
} from '@shared/notes'
import { relativeTime } from '../../lib/format'
import {
  draftEqualsNote,
  mergeDraftIntoNote,
  overlayDirtyDrafts,
  type NoteDraft,
  type NoteDraftStore
} from '../../lib/note-drafts'
import type { NoteListMeta, NoteSaveState, QuickNotePreset } from './notebook-types'

export const SHORT_KIND_LABEL: Record<StudyNoteKind, string> = {
  lecture: '课堂',
  review: '复习',
  draft: '草稿',
  mistake: '批语'
}

export const AGENT_MANAGED_TOOLTIP =
  '由本机 MCP 接口写入；你手动编辑后将转为个人笔记，外部 Agent 不再覆盖'

export function isDraftClean(draft: NoteDraft, note: StudyNote | null): boolean {
  return note !== null && draftEqualsNote(draft, note)
}

export function buildQuickNoteInput(
  preset: QuickNotePreset,
  course: Course,
  chapters: Chapter[],
  tasks: Task[]
): StudyNoteUpsertInput {
  if (preset === 'review') {
    return buildCourseReviewOutlineTemplate(course, chapters, tasks)
  }
  if (preset === 'draft') {
    return {
      courseId: course.id,
      title: `${course.name} · 作业草稿`,
      content: [
        `# ${course.name} · 作业草稿`,
        '',
        '## 思路整理',
        '',
        '- ',
        '',
        '## 提交前自查',
        '',
        '- [ ] 核对题目要求与格式',
        '- [ ] 检查附件完整并在学习通提交'
      ].join('\n'),
      kind: 'draft',
      tags: ['作业草稿'],
      pinned: false,
      reviewState: 'none'
    }
  }
  const nowLabel = new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric'
  }).format(new Date())
  return {
    courseId: course.id,
    title: `${nowLabel} 课堂笔记`,
    content: [
      `# ${course.name} · ${nowLabel} 课堂笔记`,
      '',
      '## 核心要点',
      '',
      '- ',
      '',
      '## 待复习问题',
      '',
      '- [ ] '
    ].join('\n'),
    kind: 'lecture',
    tags: ['课堂笔记'],
    pinned: false,
    reviewState: 'none'
  }
}

export function buildCourseContextBlock(
  draft: NoteDraft,
  course: Course,
  chapters: Chapter[],
  chapterById: ReadonlyMap<string, Chapter>,
  taskById: ReadonlyMap<string, Task>
): string | null {
  const linkedChapter = draft.chapterId ? (chapterById.get(draft.chapterId) ?? null) : null
  const linkedTask = draft.taskId ? (taskById.get(draft.taskId) ?? null) : null
  const snippetLines: string[] = []
  if (linkedChapter) {
    snippetLines.push(`## ${linkedChapter.title}`)
    if (linkedChapter.sections.length > 0) {
      for (const section of linkedChapter.sections) {
        const label = `${section.number ? `${section.number} ` : ''}${section.title}`.trim()
        snippetLines.push(`- [${section.completed ? 'x' : ' '}] ${label}`)
      }
    } else {
      snippetLines.push('- [ ] 整理本章关键概念')
    }
  } else if (linkedTask) {
    snippetLines.push(`## 关联作业：${linkedTask.title}`)
    if (linkedTask.description.trim()) snippetLines.push(`> ${linkedTask.description.trim()}`)
    if (linkedTask.teacherFeedback?.trim()) {
      snippetLines.push(`> 教师批语：${linkedTask.teacherFeedback.trim()}`)
    }
  } else if (chapters.length > 0) {
    snippetLines.push(`## ${course.name} 章节目录`)
    for (const chapter of chapters) {
      snippetLines.push(`- [ ] ${chapter.title}`)
    }
  } else {
    return null
  }
  return `\n${snippetLines.join('\n')}\n`
}

export function buildNoteListMeta(notes: StudyNote[]): Map<string, NoteListMeta> {
  const meta = new Map<string, NoteListMeta>()
  for (const note of notes) {
    meta.set(note.id, {
      checklist: countMarkdownCheckboxes(note.content),
      preview: extractMarkdownPlainText(note.content, 68)
    })
  }
  return meta
}

export function buildCurrentNoteExport(
  activeNote: StudyNote,
  draft: NoteDraft,
  course: Course,
  chapters: Chapter[],
  tasks: Task[],
  exams: Exam[],
  materials: Material[]
): { suggestedName: string; markdown: string } {
  const merged = mergeDraftIntoNote(activeNote, draft)
  return {
    suggestedName: `${course.name}-${merged.title}`,
    markdown: formatNoteExportMarkdown(merged, {
      courses: [course],
      chapters,
      tasks,
      exams,
      materials
    })
  }
}

export function buildCourseNotesExport(
  courseNotes: StudyNote[],
  dirtyDrafts: NoteDraftStore,
  activeNote: StudyNote | null,
  draft: NoteDraft | null,
  course: Course,
  chapters: Chapter[],
  tasks: Task[],
  exams: Exam[],
  materials: Material[]
): { suggestedName: string; markdown: string } {
  const snapshot = overlayDirtyDrafts(
    courseNotes,
    dirtyDrafts.entries(),
    activeNote && draft ? { noteId: activeNote.id, draft } : null
  )
  return {
    suggestedName: `${course.name}-学习笔记汇总`,
    markdown: formatCourseNotesExportMarkdown(course, snapshot, {
      courses: [course],
      chapters,
      tasks,
      exams,
      materials
    })
  }
}

export function getNextReviewState(state: StudyNoteReviewState): StudyNoteReviewState {
  return state === 'none' ? 'to_review' : state === 'to_review' ? 'mastered' : 'none'
}

export function formatNotebookSaveStatus(
  readOnly: boolean,
  hasConflict: boolean,
  saveState: NoteSaveState,
  updatedAt: string
): string {
  if (readOnly) return '只读'
  if (hasConflict) return '存在版本冲突'
  if (saveState === 'saving') return '保存中…'
  if (saveState === 'dirty') return '待保存'
  if (saveState === 'saved') return '已保存'
  if (saveState === 'error') return '保存失败'
  return relativeTime(updatedAt)
}
