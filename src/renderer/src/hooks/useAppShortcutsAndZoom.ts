import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type { AppSettings, BootstrapData, NavigateTarget, StudyNextApi } from '@shared/types'
import { UI_ZOOM_MAX, UI_ZOOM_MIN, UI_ZOOM_STEP } from '@shared/constants'
import type { ToastKind } from '../components/ToastStack'
import { handleCommandPaletteShortcut, hasOpenModal } from '../components/modal-focus'
import { errorMessage } from '../lib/format'
import { workspaceCapabilities } from '../lib/workspace-capabilities'
import { useOverlayStore } from '../stores/overlay-store'
import { useWorkspaceStore } from '../stores/workspace-store'

export interface UseAppShortcutsAndZoomOptions {
  api: StudyNextApi
  dataRef: RefObject<BootstrapData | null>
  notify: (kind: ToastKind, message: string) => void
  navigate: (target: NavigateTarget) => void
  openNewTaskEditor: () => void
  handleSettingsUpdate: (patch: Partial<AppSettings>) => Promise<void>
}

export interface UseAppShortcutsAndZoomResult {
  applyUiZoom: (update: (current: number) => number) => void
  handleSetUiZoom: (nextZoom: number) => void
  handlePaletteTheme: () => void
  handleQuickToggleTheme: () => void
  zoomMenuRef: RefObject<HTMLDivElement | null>
}

export function useAppShortcutsAndZoom({
  api,
  dataRef,
  notify,
  navigate,
  openNewTaskEditor,
  handleSettingsUpdate
}: UseAppShortcutsAndZoomOptions): UseAppShortcutsAndZoomResult {
  const resolvedTheme = useWorkspaceStore((state) => state.resolvedTheme)
  const setData = useWorkspaceStore((state) => state.setData)
  const commandOpen = useOverlayStore((state) => state.commandOpen)
  const zoomMenuOpen = useOverlayStore((state) => state.zoomMenuOpen)
  const setCommandOpen = useOverlayStore((state) => state.setCommandOpen)
  const setShortcutsOpen = useOverlayStore((state) => state.setShortcutsOpen)
  const setZoomMenuOpen = useOverlayStore((state) => state.setZoomMenuOpen)
  const zoomMenuRef = useRef<HTMLDivElement | null>(null)
  const zoomTargetRef = useRef<number | null>(null)
  const zoomWriteRef = useRef(Promise.resolve())

  const applyUiZoom = useCallback(
    (update: (current: number) => number): void => {
      if (!workspaceCapabilities(dataRef.current?.appInfo.workspace.mode).canWriteSettings) return
      const current = zoomTargetRef.current ?? dataRef.current?.settings.uiZoom ?? 1
      const next = Math.min(
        UI_ZOOM_MAX,
        Math.max(UI_ZOOM_MIN, Math.round(update(current) * 100) / 100)
      )
      if (next === current) return
      zoomTargetRef.current = next
      const write = zoomWriteRef.current
        .then(async () => {
          if (zoomTargetRef.current !== next) return
          const updated = await api.settings.update({ uiZoom: next })
          setData((snapshot) =>
            snapshot
              ? { ...snapshot, settings: { ...snapshot.settings, uiZoom: updated.uiZoom } }
              : snapshot
          )
        })
        .catch((error: unknown) => notify('error', errorMessage(error)))
        .finally(() => {
          if (zoomWriteRef.current === write) zoomTargetRef.current = null
        })
      zoomWriteRef.current = write
    },
    [api.settings, dataRef, notify, setData]
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (handleCommandPaletteShortcut(event, () => setCommandOpen((open) => !open))) return
      const target = event.target as HTMLElement | null
      const inEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable)
      if (
        (event.key === '?' || (event.key === '/' && event.shiftKey)) &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !inEditable &&
        !hasOpenModal() &&
        !useOverlayStore.getState().commandOpen
      ) {
        event.preventDefault()
        setShortcutsOpen(true)
        return
      }
      // macOS 标准偏好设置快捷键 Cmd+,（其他平台不受影响）。
      if (
        event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey &&
        event.key === ',' &&
        !inEditable &&
        !hasOpenModal()
      ) {
        event.preventDefault()
        navigate('settings')
        return
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        if (!event.shiftKey && !inEditable && !hasOpenModal()) {
          if (event.key === '1') {
            event.preventDefault()
            navigate('dashboard')
            return
          }
          if (event.key === '2') {
            event.preventDefault()
            navigate('courses')
            return
          }
          if (event.key === '3') {
            event.preventDefault()
            navigate('tasks')
            return
          }
          if (event.key.toLowerCase() === 'n') {
            event.preventDefault()
            openNewTaskEditor()
            return
          }
        }
        if (event.key === '=' || event.key === '+' || event.code === 'NumpadAdd') {
          event.preventDefault()
          applyUiZoom((current) => current + UI_ZOOM_STEP)
        } else if (event.key === '-' || event.code === 'NumpadSubtract') {
          event.preventDefault()
          applyUiZoom((current) => current - UI_ZOOM_STEP)
        } else if (!event.shiftKey && event.key === '0') {
          event.preventDefault()
          applyUiZoom(() => 1)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [applyUiZoom, navigate, openNewTaskEditor, setCommandOpen, setShortcutsOpen])

  useEffect(() => {
    if (!zoomMenuOpen) return
    const onPointerDown = (event: MouseEvent): void => {
      if (zoomMenuRef.current && !zoomMenuRef.current.contains(event.target as Node)) {
        setZoomMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || hasOpenModal() || commandOpen) return
      event.preventDefault()
      event.stopPropagation()
      setZoomMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [zoomMenuOpen, commandOpen, setZoomMenuOpen])

  const handlePaletteTheme = (): void => {
    const current = dataRef.current?.settings.theme ?? 'system'
    const next = current === 'system' ? 'light' : current === 'light' ? 'dark' : 'system'
    void handleSettingsUpdate({ theme: next })
  }

  /** 顶栏一键翻转：始终基于当前实际生效主题翻到相反的明确主题（不经过 system）。 */
  const handleQuickToggleTheme = (): void => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark'
    void handleSettingsUpdate({ theme: next }).catch((error: unknown) => {
      notify('error', errorMessage(error))
    })
  }

  const handleSetUiZoom = (nextZoom: number): void => {
    applyUiZoom(() => nextZoom)
  }

  return { applyUiZoom, handleSetUiZoom, handlePaletteTheme, handleQuickToggleTheme, zoomMenuRef }
}
