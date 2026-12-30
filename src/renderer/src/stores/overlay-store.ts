import type { Dispatch, SetStateAction } from 'react'
import { create } from 'zustand'
import type { NoticeTaskDraft } from '@shared/notes'
import type { AppUpdateState, StudyNote, Task } from '@shared/types'

export type ToastKind = 'success' | 'error' | 'info'

export interface ToastItem {
  id: number
  kind: ToastKind
  message: string
}

export interface PdfPreviewTarget {
  title: string
  pdfUrl?: string | null | undefined
  localMaterialId?: string | null | undefined
  pageCount?: number | null | undefined
  canDownload?: boolean | undefined
  onDownload?: (() => void) | undefined
  onOpenFallbackSection?: (() => void) | undefined
}

export interface TaskEditorState {
  task: Task | null
  defaultCourseId?: string | null
  initialDraft?: NoticeTaskDraft | null
}

export interface HomeworkSubmissionSelection {
  taskId: string
  initialImportNote?: StudyNote | null
}

export interface PortalStagedBanner {
  taskId: string
  taskTitle: string
  message: string
  cloudDraftSaved: boolean
  uploadedCount: number
  failedCount: number
  tone?: 'success' | 'warning' | undefined
  failedFiles?: Array<{ name: string; reason: string }> | undefined
  warnings?: string[] | undefined
}

function resolveStateAction<T>(current: T, action: SetStateAction<T>): T {
  return typeof action === 'function' ? (action as (previous: T) => T)(current) : action
}

let toastSeq = 0
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>()

export interface OverlayState {
  selectedTaskId: string | null
  submissionModal: HomeworkSubmissionSelection | null
  portalStagedBanner: PortalStagedBanner | null
  editor: TaskEditorState | null
  confirmTask: Task | null
  deleting: boolean
  toasts: ToastItem[]
  commandOpen: boolean
  quickStartOpen: boolean
  feedbackOpen: boolean
  shortcutsOpen: boolean
  pdfPreviewTarget: PdfPreviewTarget | null
  zoomMenuOpen: boolean
  materialDownloadsOpen: boolean
  globalDownloadsOpen: boolean
  portalDownloadsOpen: boolean
  maximized: boolean
  fullscreen: boolean
  updateState: AppUpdateState | null
  dismissedUpdateVersion: string | null
  setSelectedTaskId: Dispatch<SetStateAction<string | null>>
  setSubmissionModal: Dispatch<SetStateAction<HomeworkSubmissionSelection | null>>
  setPortalStagedBanner: Dispatch<SetStateAction<PortalStagedBanner | null>>
  setEditor: Dispatch<SetStateAction<TaskEditorState | null>>
  setConfirmTask: Dispatch<SetStateAction<Task | null>>
  setDeleting: Dispatch<SetStateAction<boolean>>
  setCommandOpen: Dispatch<SetStateAction<boolean>>
  setQuickStartOpen: Dispatch<SetStateAction<boolean>>
  setFeedbackOpen: Dispatch<SetStateAction<boolean>>
  setShortcutsOpen: Dispatch<SetStateAction<boolean>>
  setPdfPreviewTarget: Dispatch<SetStateAction<PdfPreviewTarget | null>>
  setZoomMenuOpen: Dispatch<SetStateAction<boolean>>
  setMaterialDownloadsOpen: Dispatch<SetStateAction<boolean>>
  setGlobalDownloadsOpen: Dispatch<SetStateAction<boolean>>
  setPortalDownloadsOpen: Dispatch<SetStateAction<boolean>>
  setMaximized: Dispatch<SetStateAction<boolean>>
  setFullscreen: Dispatch<SetStateAction<boolean>>
  setUpdateState: Dispatch<SetStateAction<AppUpdateState | null>>
  setDismissedUpdateVersion: Dispatch<SetStateAction<string | null>>
  notify: (kind: ToastKind, message: string) => void
  dismissToast: (id: number) => void
  clearToastTimers: () => void
}

export const useOverlayStore = create<OverlayState>()((set) => ({
  selectedTaskId: null,
  submissionModal: null,
  portalStagedBanner: null,
  editor: null,
  confirmTask: null,
  deleting: false,
  toasts: [],
  commandOpen: false,
  quickStartOpen: false,
  feedbackOpen: false,
  shortcutsOpen: false,
  pdfPreviewTarget: null,
  zoomMenuOpen: false,
  materialDownloadsOpen: false,
  globalDownloadsOpen: false,
  portalDownloadsOpen: false,
  maximized: false,
  fullscreen: false,
  updateState: null,
  dismissedUpdateVersion: null,
  setSelectedTaskId: (action) =>
    set((state) => ({ selectedTaskId: resolveStateAction(state.selectedTaskId, action) })),
  setSubmissionModal: (action) =>
    set((state) => ({ submissionModal: resolveStateAction(state.submissionModal, action) })),
  setPortalStagedBanner: (action) =>
    set((state) => ({ portalStagedBanner: resolveStateAction(state.portalStagedBanner, action) })),
  setEditor: (action) => set((state) => ({ editor: resolveStateAction(state.editor, action) })),
  setConfirmTask: (action) =>
    set((state) => ({ confirmTask: resolveStateAction(state.confirmTask, action) })),
  setDeleting: (action) =>
    set((state) => ({ deleting: resolveStateAction(state.deleting, action) })),
  setCommandOpen: (action) =>
    set((state) => ({ commandOpen: resolveStateAction(state.commandOpen, action) })),
  setQuickStartOpen: (action) =>
    set((state) => ({ quickStartOpen: resolveStateAction(state.quickStartOpen, action) })),
  setFeedbackOpen: (action) =>
    set((state) => ({ feedbackOpen: resolveStateAction(state.feedbackOpen, action) })),
  setShortcutsOpen: (action) =>
    set((state) => ({ shortcutsOpen: resolveStateAction(state.shortcutsOpen, action) })),
  setPdfPreviewTarget: (action) =>
    set((state) => ({ pdfPreviewTarget: resolveStateAction(state.pdfPreviewTarget, action) })),
  setZoomMenuOpen: (action) =>
    set((state) => ({ zoomMenuOpen: resolveStateAction(state.zoomMenuOpen, action) })),
  setMaterialDownloadsOpen: (action) =>
    set((state) => ({
      materialDownloadsOpen: resolveStateAction(state.materialDownloadsOpen, action)
    })),
  setGlobalDownloadsOpen: (action) =>
    set((state) => ({
      globalDownloadsOpen: resolveStateAction(state.globalDownloadsOpen, action)
    })),
  setPortalDownloadsOpen: (action) =>
    set((state) => ({
      portalDownloadsOpen: resolveStateAction(state.portalDownloadsOpen, action)
    })),
  setMaximized: (action) =>
    set((state) => ({ maximized: resolveStateAction(state.maximized, action) })),
  setFullscreen: (action) =>
    set((state) => ({ fullscreen: resolveStateAction(state.fullscreen, action) })),
  setUpdateState: (action) =>
    set((state) => ({ updateState: resolveStateAction(state.updateState, action) })),
  setDismissedUpdateVersion: (action) =>
    set((state) => ({
      dismissedUpdateVersion: resolveStateAction(state.dismissedUpdateVersion, action)
    })),
  notify: (kind, message) => {
    const id = ++toastSeq
    set((state) => ({ toasts: [...state.toasts.slice(-3), { id, kind, message }] }))
    const timer = setTimeout(() => {
      toastTimers.delete(id)
      set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }))
    }, 5000)
    toastTimers.set(id, timer)
  },
  dismissToast: (id) => {
    const timer = toastTimers.get(id)
    if (timer !== undefined) {
      clearTimeout(timer)
      toastTimers.delete(id)
    }
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }))
  },
  clearToastTimers: () => {
    for (const timer of toastTimers.values()) clearTimeout(timer)
    toastTimers.clear()
  }
}))
