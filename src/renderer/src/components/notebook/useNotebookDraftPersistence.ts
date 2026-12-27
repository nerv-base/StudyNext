import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Course, StudyNote, StudyNoteUpsertInput } from '@shared/types'
import { normalizeStudyNoteTags } from '@shared/notes'
import { errorMessage } from '../../lib/format'
import {
  anchorNoteBaseRevision,
  draftEqualsNote,
  draftFromNote,
  forgetNoteBaseRevision,
  isNoteConflictError,
  noteRevisionPayload,
  readNoteBaseRevision,
  resolveConflictDraft,
  shouldReanchorNoteBaseRevision,
  type NoteBaseRevisions,
  type NoteDraft,
  type NoteDraftStore
} from '../../lib/note-drafts'
import type { ToastKind } from '../ToastStack'
import { isDraftClean } from './notebook-helpers'
import type { NoteSaveState, PendingNoteSave } from './notebook-types'

interface UseNotebookDraftPersistenceOptions {
  course: Course
  activeNote: StudyNote | null
  activeNoteId: string | null
  dirtyDrafts: NoteDraftStore
  readOnly: boolean
  onUpdateNote: (id: string, input: StudyNoteUpsertInput) => Promise<StudyNote>
  notify: (kind: ToastKind, message: string) => void
}

export interface NotebookDraftPersistence {
  draft: NoteDraft | null
  saveState: NoteSaveState
  hasConflict: boolean
  flushPendingSave: () => void
  patchDraft: (patch: Partial<NoteDraft>, immediate?: boolean) => void
  saveNow: () => void
  cancelPendingSave: (noteId: string) => void
  handleRetrySave: () => void
  handleReloadLatest: () => void
  handleForceOverwrite: () => Promise<void>
  discardNoteState: (noteId: string) => void
  clearDraft: () => void
}

export function useNotebookDraftPersistence({
  course,
  activeNote,
  activeNoteId,
  dirtyDrafts,
  readOnly,
  onUpdateNote,
  notify
}: UseNotebookDraftPersistenceOptions): NotebookDraftPersistence {
  const [draft, setDraft] = useState<NoteDraft | null>(null)
  const [savedDraft, setSavedDraft] = useState<NoteDraft | null>(null)
  const [conflictNoteIds, setConflictNoteIds] = useState<readonly string[]>([])
  const conflictIdsRef = useRef<ReadonlySet<string>>(new Set<string>())
  const autoSaveTimerRef = useRef<number | null>(null)
  const selectedIdRef = useRef<string | null>(null)
  const pendingSaveRef = useRef<PendingNoteSave | null>(null)
  const baseRevisionsRef = useRef<NoteBaseRevisions>(new Map())
  const isMountedRef = useRef(true)

  const markConflict = useCallback((noteId: string): void => {
    if (conflictIdsRef.current.has(noteId)) return
    const next = new Set(conflictIdsRef.current)
    next.add(noteId)
    conflictIdsRef.current = next
    setConflictNoteIds([...next])
  }, [])

  const clearConflict = useCallback((noteId: string): void => {
    if (!conflictIdsRef.current.has(noteId)) return
    const next = new Set(conflictIdsRef.current)
    next.delete(noteId)
    conflictIdsRef.current = next
    setConflictNoteIds([...next])
  }, [])

  const anchorBaseRevision = useCallback((note: StudyNote | null): void => {
    if (!note) return
    anchorNoteBaseRevision(baseRevisionsRef.current, note)
  }, [])

  const entry = useSyncExternalStore(dirtyDrafts.subscribe, () =>
    activeNoteId === null ? undefined : dirtyDrafts.get(activeNoteId)
  )
  const saveState: NoteSaveState = entry?.failed
    ? 'error'
    : entry?.saving
      ? 'saving'
      : entry
        ? 'dirty'
        : draft && draft === savedDraft
          ? 'saved'
          : 'idle'
  const hasConflict = activeNoteId !== null && conflictNoteIds.includes(activeNoteId)

  useEffect(() => {
    selectedIdRef.current = activeNoteId
  }, [activeNoteId])

  const persistNote = useCallback(
    async (
      noteId: string,
      courseId: string,
      nextDraft: NoteDraft,
      revision: number,
      options?: { forceOverwrite?: boolean }
    ): Promise<boolean> => {
      if (readOnly) return false
      const title = nextDraft.title.trim() || '未命名笔记'
      const forceOverwrite = options?.forceOverwrite === true
      const revisionPayload = noteRevisionPayload(
        readNoteBaseRevision(baseRevisionsRef.current, noteId),
        forceOverwrite
      )
      const written: { note: StudyNote | null } = { note: null }
      try {
        const saved = await dirtyDrafts.save(noteId, revision, async () => {
          written.note = await onUpdateNote(noteId, {
            courseId,
            chapterId: nextDraft.chapterId,
            taskId: nextDraft.taskId,
            examId: nextDraft.examId,
            materialId: nextDraft.materialId,
            title,
            content: nextDraft.content,
            kind: nextDraft.kind,
            tags: normalizeStudyNoteTags(nextDraft.tags),
            pinned: nextDraft.pinned,
            reviewState: nextDraft.reviewState,
            ...revisionPayload
          })
          return written.note
        })
        const updated = written.note
        if (updated) {
          // 保存成功：只以主进程返回的版本重新锚定本篇笔记的基准，并解除冲突态。
          anchorBaseRevision(updated)
          if (lastSyncedNoteRef.current?.id === noteId && updated.revision !== undefined) {
            lastSyncedNoteRef.current = { ...lastSyncedNoteRef.current, revision: updated.revision }
          }
          clearConflict(noteId)
        }
        if (saved && isMountedRef.current && selectedIdRef.current === noteId) {
          setSavedDraft(nextDraft)
        }
        return saved
      } catch (error) {
        if (isNoteConflictError(error)) {
          // 冲突：脏草稿已保留在 dirtyDrafts 中（failed），绝不丢弃用户正在输入的内容。
          markConflict(noteId)
          if (forceOverwrite) {
            notify('error', '这篇笔记仍在被外部更新，暂时无法覆盖保存；请稍后重试或载入最新版本。')
          }
          return false
        }
        notify('error', errorMessage(error))
        return false
      }
    },
    [anchorBaseRevision, clearConflict, dirtyDrafts, markConflict, notify, onUpdateNote, readOnly]
  )

  const flushPendingSave = useCallback((): void => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }
    const pending = pendingSaveRef.current
    pendingSaveRef.current = null
    if (!pending || readOnly) return
    if (!dirtyDrafts.hasInFlight(pending.noteId) && draftEqualsNote(pending.draft, pending.note)) {
      dirtyDrafts.acknowledgeSaved(pending.noteId, pending.revision)
      return
    }
    void persistNote(pending.noteId, pending.courseId, pending.draft, pending.revision)
  }, [dirtyDrafts, persistNote, readOnly])

  const flushPendingSaveRef = useRef(flushPendingSave)
  useEffect(() => {
    flushPendingSaveRef.current = flushPendingSave
  }, [flushPendingSave])

  // Sync draft only when activeNote identity changes (never overwrite live edits on autosave)
  const activeNoteRef = useRef(activeNote)
  activeNoteRef.current = activeNote
  const lastSyncedNoteRef = useRef<StudyNote | null>(null)
  useEffect(() => {
    const current = activeNoteRef.current
    if (pendingSaveRef.current && pendingSaveRef.current.noteId !== activeNoteId) {
      flushPendingSaveRef.current()
    }
    lastSyncedNoteRef.current = current
    // 冲突未解决或仍有未确认草稿时保留原基准版本：绝不重锚到最新远端 revision，
    // 否则下一次自动保存会带着最新 revision 静默覆盖外部修改。
    if (
      current &&
      shouldReanchorNoteBaseRevision({
        inConflict: conflictIdsRef.current.has(current.id),
        hasUnconfirmedDraft: dirtyDrafts.has(current.id)
      })
    ) {
      anchorBaseRevision(current)
    }
    if (!current) {
      setDraft(null)
      return
    }
    // 未确认写入的草稿优先于数据库快照，切回时恢复编辑。
    setDraft(dirtyDrafts.get(current.id)?.draft ?? draftFromNote(current))
  }, [activeNoteId, anchorBaseRevision, dirtyDrafts])

  // Adopt newer snapshots of the open note (e.g. writes coming from the local MCP interface)
  // while never clobbering local typing or an in-flight save.
  useEffect(() => {
    const current = activeNote
    const synced = lastSyncedNoteRef.current
    if (!current || !synced || synced.id !== current.id) return
    if (synced.updatedAt === current.updatedAt) return
    if (pendingSaveRef.current) return
    // 冲突未解决前不重新锚定基准版本，否则会把外部更新当成自己的基准而静默覆盖。
    if (conflictIdsRef.current.has(current.id)) return
    // 存在未确认写入的草稿时，绝不能用外部快照覆盖用户编辑。
    if (dirtyDrafts.has(current.id)) return
    if (saveState === 'dirty' || saveState === 'saving') return
    if (draft && draftEqualsNote(draft, current)) {
      // Draft already matches the newest snapshot (e.g. right after our own save): only re-anchor.
      lastSyncedNoteRef.current = current
      anchorBaseRevision(current)
      return
    }
    if (draft && !isDraftClean(draft, synced)) return
    lastSyncedNoteRef.current = current
    anchorBaseRevision(current)
    setDraft(draftFromNote(current))
  }, [activeNote, anchorBaseRevision, dirtyDrafts, draft, saveState])

  // Flush pending autosave on window close and component unmount
  useEffect(() => {
    isMountedRef.current = true
    const flushLatest = (): void => {
      flushPendingSaveRef.current()
    }
    window.addEventListener('beforeunload', flushLatest)
    return () => {
      isMountedRef.current = false
      window.removeEventListener('beforeunload', flushLatest)
      flushLatest()
    }
  }, [])

  const scheduleAutoSave = useCallback(
    (note: StudyNote, nextDraft: NoteDraft, revision: number) => {
      if (readOnly) return
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current)
      }
      const targetCourseId = note.courseId ?? course.id
      pendingSaveRef.current = {
        noteId: note.id,
        courseId: targetCourseId,
        draft: nextDraft,
        note,
        revision
      }
      autoSaveTimerRef.current = window.setTimeout(() => {
        autoSaveTimerRef.current = null
        const pending = pendingSaveRef.current
        if (!pending || pending.noteId !== note.id) return
        pendingSaveRef.current = null
        // 脏草稿保留在 dirtyDrafts 中，直到对应 revision 的保存成功。
        void persistNote(pending.noteId, pending.courseId, pending.draft, pending.revision)
      }, 650)
    },
    [course.id, persistNote, readOnly]
  )

  const patchDraft = useCallback(
    (patch: Partial<NoteDraft>, immediate = false): void => {
      if (!activeNote || !draft || readOnly) return
      const next: NoteDraft = { ...draft, ...patch }
      setDraft(next)
      const targetCourseId = activeNote.courseId ?? course.id
      const revision = dirtyDrafts.record(activeNote.id, targetCourseId, next)
      if (conflictIdsRef.current.has(activeNote.id)) {
        // 冲突未解决：保留用户输入并取消排队保存，不在后台重复碰 NOTE_CONFLICT；
        // 等待用户显式选择「以我的编辑覆盖保存」或「载入最新版本」。
        if (autoSaveTimerRef.current !== null) {
          window.clearTimeout(autoSaveTimerRef.current)
          autoSaveTimerRef.current = null
        }
        if (pendingSaveRef.current?.noteId === activeNote.id) pendingSaveRef.current = null
        return
      }
      if (immediate) {
        if (autoSaveTimerRef.current !== null) {
          window.clearTimeout(autoSaveTimerRef.current)
          autoSaveTimerRef.current = null
        }
        pendingSaveRef.current = null
        void persistNote(activeNote.id, targetCourseId, next, revision)
      } else {
        scheduleAutoSave(activeNote, next, revision)
      }
    },
    [activeNote, course.id, dirtyDrafts, draft, persistNote, readOnly, scheduleAutoSave]
  )

  const saveNow = useCallback((): void => {
    if (!activeNote || !draft || readOnly) return
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }
    pendingSaveRef.current = null
    const targetCourseId = activeNote.courseId ?? course.id
    const revision = dirtyDrafts.record(activeNote.id, targetCourseId, draft)
    void persistNote(activeNote.id, targetCourseId, draft, revision)
  }, [activeNote, course.id, dirtyDrafts, draft, persistNote, readOnly])

  const cancelPendingSave = useCallback((noteId: string): void => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }
    if (pendingSaveRef.current?.noteId === noteId) {
      pendingSaveRef.current = null
    }
  }, [])

  const handleRetrySave = (): void => {
    if (readOnly || !activeNote) return
    const preserved = dirtyDrafts.get(activeNote.id)
    const nextDraft = preserved?.draft ?? draft
    if (!nextDraft) return
    const targetCourseId = activeNote.courseId ?? course.id
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }
    pendingSaveRef.current = null
    const revision = dirtyDrafts.record(activeNote.id, targetCourseId, nextDraft)
    void persistNote(activeNote.id, targetCourseId, nextDraft, revision)
  }

  /** 「载入最新版本」：丢弃本篇未保存草稿与冲突态，把最新快照重新载入编辑器。 */
  const handleReloadLatest = useCallback((): void => {
    const noteId = activeNoteId
    const latest = activeNoteRef.current
    if (readOnly || !noteId || !latest || latest.id !== noteId) return
    cancelPendingSave(noteId)
    dirtyDrafts.delete(noteId)
    clearConflict(noteId)
    const next = draftFromNote(latest)
    lastSyncedNoteRef.current = latest
    anchorBaseRevision(latest)
    setDraft(next)
    setSavedDraft(next)
    notify('info', '已载入最新版本，这篇笔记的未保存编辑已丢弃。')
  }, [
    activeNoteId,
    anchorBaseRevision,
    cancelPendingSave,
    clearConflict,
    dirtyDrafts,
    notify,
    readOnly
  ])

  /** 「以我的编辑覆盖保存」：用户明确拍板，不携带 expectedRevision 强制写入当前草稿。 */
  const handleForceOverwrite = useCallback(async (): Promise<void> => {
    if (readOnly || !activeNote) return
    const noteId = activeNote.id
    const nextDraft = resolveConflictDraft(dirtyDrafts.get(noteId), draft)
    if (!nextDraft) return
    const targetCourseId = activeNote.courseId ?? course.id
    cancelPendingSave(noteId)
    const revision = dirtyDrafts.record(noteId, targetCourseId, nextDraft)
    const saved = await persistNote(noteId, targetCourseId, nextDraft, revision, {
      forceOverwrite: true
    })
    if (saved) {
      clearConflict(noteId)
      notify('success', '已保存你的编辑')
    }
  }, [
    activeNote,
    cancelPendingSave,
    clearConflict,
    course.id,
    dirtyDrafts,
    draft,
    notify,
    persistNote,
    readOnly
  ])

  const discardNoteState = useCallback(
    (noteId: string): void => {
      cancelPendingSave(noteId)
      dirtyDrafts.delete(noteId)
      forgetNoteBaseRevision(baseRevisionsRef.current, noteId)
      clearConflict(noteId)
    },
    [cancelPendingSave, clearConflict, dirtyDrafts]
  )

  const clearDraft = useCallback((): void => {
    setDraft(null)
  }, [])

  return {
    draft,
    saveState,
    hasConflict,
    flushPendingSave,
    patchDraft,
    saveNow,
    cancelPendingSave,
    handleRetrySave,
    handleReloadLatest,
    handleForceOverwrite,
    discardNoteState,
    clearDraft
  }
}
