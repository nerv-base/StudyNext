import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type {
  OfficialEntry,
  PlatformId,
  PortalDownload,
  PortalSecurityState,
  PortalState,
  PortalUploadEvent
} from '@shared/types'
import { UNIPUS_BUILTIN_ENTRIES } from '@shared/constants'
import { detectPortalPlatform } from '@shared/portal-url'
import type { ToastKind } from '../../components/ToastStack'
import { hasOpenModal } from '../../components/modal-focus'
import type { PortalVerificationBanner as PortalVerificationBannerState } from '../../hooks/usePortalAndDownloads'
import { errorMessage } from '../../lib/format'
import { getStudyNextApi } from '@renderer/api/client'

export interface PortalStagedBannerState {
  taskTitle: string
  message: string
  cloudDraftSaved: boolean
  uploadedCount: number
  failedCount: number
  tone?: 'success' | 'warning' | undefined
  failedFiles?: Array<{ name: string; reason: string }> | undefined
  warnings?: string[] | undefined
}

export interface PortalProps {
  entries: OfficialEntry[]
  launchEntryId: string | null
  uiZoom?: number
  suspended?: boolean
  readOnly?: boolean
  onOpenAccountSettings?: () => void
  /** U校园 已接入（已绑定或会话有效）时，在工具栏展示学习通 / U校园 快速切换。 */
  unipusConnected?: boolean | undefined
  stagedBanner?: PortalStagedBannerState | null | undefined
  onDismissStagedBanner?: (() => void) | undefined
  /** 学习通安全验证引导条（出现/收起时都会重新同步 Portal 视口边界）。 */
  verificationBanner?: PortalVerificationBannerState | null | undefined
  onDismissVerificationBanner?: (() => void) | undefined
  onRetrySyncFromVerification?: (() => void) | undefined
  onLaunchHandled: (entryId: string) => void
  onSuspend?: () => void
  onClose: () => void
  onLogout: () => Promise<void>
  /** 受控的下载抽屉开关；省略时回退到组件内部状态。 */
  downloadsOpen?: boolean | undefined
  onDownloadsOpenChange?: ((open: boolean) => void) | undefined
  /** Portal 内下载记录发生增删后通知外部（顶栏角标依赖它保持最新）。 */
  onDownloadsChanged?: (() => void) | undefined
  notify: (kind: ToastKind, message: string) => void
}

const EMPTY_STATE: PortalState = {
  entryId: null,
  url: '',
  displayUrl: '',
  title: '',
  state: 'idle',
  canGoBack: false,
  canGoForward: false,
  loggedIn: null,
  loginState: 'unknown',
  navigationLog: [],
  error: null
}

export function usePortalController({
  entries,
  launchEntryId,
  uiZoom = 1,
  suspended = false,
  stagedBanner = null,
  verificationBanner = null,
  onLaunchHandled,
  onSuspend,
  onClose,
  onLogout,
  downloadsOpen,
  onDownloadsOpenChange,
  onDownloadsChanged,
  notify
}: PortalProps) {
  const [state, setState] = useState<PortalState>(EMPTY_STATE)
  const [security, setSecurity] = useState<PortalSecurityState | null>(null)
  const [boundsReady, setBoundsReady] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [busy, setBusy] = useState(false)
  const [downloads, setDownloads] = useState<PortalDownload[]>([])
  const [localShowDownloads, setLocalShowDownloads] = useState(false)
  const [showTools, setShowTools] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<PortalUploadEvent | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const api = getStudyNextApi()
  const showDownloads = downloadsOpen ?? localShowDownloads
  // 已知的下载 ID：仅对首次出现的新下载做「已接管」提示，历史记录永不打扰。
  const knownDownloadIdsRef = useRef<Set<string>>(new Set())
  const initialDownloadsLoadedRef = useRef(false)
  const onDownloadsOpenChangeRef = useRef(onDownloadsOpenChange)
  const onDownloadsChangedRef = useRef(onDownloadsChanged)
  const notifyRef = useRef(notify)
  onDownloadsOpenChangeRef.current = onDownloadsOpenChange
  onDownloadsChangedRef.current = onDownloadsChanged
  notifyRef.current = notify

  const applyDownloadsOpen = useCallback((open: boolean): void => {
    setLocalShowDownloads(open)
    onDownloadsOpenChangeRef.current?.(open)
  }, [])

  const refreshDownloads = (): void => {
    void api.portal
      .downloads()
      .then((items) => {
        for (const item of items) knownDownloadIdsRef.current.add(item.id)
        setDownloads(items)
        onDownloadsChangedRef.current?.()
      })
      .catch((error: unknown) => notifyRef.current('error', errorMessage(error)))
  }

  useEffect(() => {
    let alive = true
    void api.portal
      .state()
      .then((next) => {
        if (alive) setState(next)
      })
      .catch((error: unknown) => notifyRef.current('error', errorMessage(error)))
    void api.portal
      .securityState()
      .then((next) => {
        if (alive) setSecurity(next)
      })
      .catch(() => undefined)
    const unsubscribe = api.portal.onState((next) => setState(next))
    const unsubscribeDownload = api.portal.onDownload((item) => {
      setDownloads((current) => {
        const next = current.filter((entry) => entry.id !== item.id)
        return [item, ...next]
      })
      const isBrandNew = !knownDownloadIdsRef.current.has(item.id)
      knownDownloadIdsRef.current.add(item.id)
      // 首次加载完成前的事件不打扰用户；只有真正新接管的进行中下载才提示并自动展开。
      if (!isBrandNew || !initialDownloadsLoadedRef.current) return
      if (item.state !== 'progressing') return
      notifyRef.current('info', `已接管下载：${item.filename}`)
      setShowTools(false)
      applyDownloadsOpen(true)
    })
    const unsubscribeUpload = api.portal.onUpload((event) => setUploadStatus(event))
    void api.portal
      .downloads()
      .then((items) => {
        for (const item of items) knownDownloadIdsRef.current.add(item.id)
        if (alive) setDownloads(items)
      })
      .catch(() => undefined)
      .finally(() => {
        initialDownloadsLoadedRef.current = true
      })
    return () => {
      alive = false
      unsubscribe()
      unsubscribeDownload()
      unsubscribeUpload()
      void api.portal.hide()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (suspended) return
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (hasOpenModal()) return
      if (confirmClear) {
        event.preventDefault()
        event.stopPropagation()
        setConfirmClear(false)
        return
      }
      if (showDownloads) {
        event.preventDefault()
        event.stopPropagation()
        applyDownloadsOpen(false)
        return
      }
      if (showTools) {
        event.preventDefault()
        event.stopPropagation()
        setShowTools(false)
        return
      }
      event.preventDefault()
      event.stopPropagation()
      void api.portal.hide()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [api.portal, applyDownloadsOpen, confirmClear, onClose, showDownloads, showTools, suspended])

  useEffect(() => {
    if (!uploadStatus || uploadStatus.state === 'started') return
    const timer = window.setTimeout(() => setUploadStatus(null), 4000)
    return () => window.clearTimeout(timer)
  }, [uploadStatus])

  useLayoutEffect(() => {
    if (suspended) {
      onSuspend?.()
      void api.portal.hide().catch(() => undefined)
      return
    }
    const node = stageRef.current
    if (!node) {
      setBoundsReady(false)
      return
    }
    const syncBounds = (): void => {
      const rect = node.getBoundingClientRect()
      if (rect.width < 8 || rect.height < 8) return
      setBoundsReady(true)
      void api.portal
        .setBounds({
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        })
        .catch(() => undefined)
    }
    syncBounds()
    const frame = window.requestAnimationFrame(syncBounds)
    const retryTimer = window.setTimeout(syncBounds, 260)
    const observer = new ResizeObserver(syncBounds)
    observer.observe(node)
    window.addEventListener('resize', syncBounds)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(retryTimer)
      observer.disconnect()
      window.removeEventListener('resize', syncBounds)
    }
  }, [
    api.portal,
    state.url,
    showDownloads,
    showTools,
    uploadStatus,
    stagedBanner,
    verificationBanner,
    uiZoom,
    suspended,
    onSuspend
  ])

  useEffect(() => {
    if (!launchEntryId || !boundsReady || suspended) return
    onLaunchHandled(launchEntryId)
  }, [launchEntryId, boundsReady, suspended, onLaunchHandled])

  const active = state.url.length > 0 && state.state !== 'idle'
  // 实际平台始终以当前 URL 为准：*.unipus.cn 自动展示 U校园 内置入口，否则展示学习通入口。
  const activePlatform: PlatformId = state.url
    ? (detectPortalPlatform(state.url) ?? 'chaoxing')
    : 'chaoxing'
  const isUnipus = activePlatform === 'unipus'
  const visibleEntries: readonly OfficialEntry[] = isUnipus
    ? UNIPUS_BUILTIN_ENTRIES
    : entries.filter((entry) => detectPortalPlatform(entry.url) !== 'unipus')
  const activeEntry = visibleEntries.find((entry) => entry.id === state.entryId)
  const platformLabel = isUnipus ? 'U校园' : '学习通'
  const isLoading = state.state === 'loading'
  const activeDownloadCount = downloads.filter((item) => item.state === 'progressing').length

  const openEntry = async (entry: OfficialEntry): Promise<void> => {
    setBusy(true)
    setShowTools(false)
    try {
      await api.portal.open(entry.id)
    } catch (error) {
      notifyRef.current('error', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const runAction = async (action: () => Promise<void>): Promise<void> => {
    onSuspend?.()
    setBusy(true)
    try {
      await action()
    } catch (error) {
      notifyRef.current('error', errorMessage(error))
    } finally {
      setBusy(false)
      setConfirmClear(false)
    }
  }

  const handleClose = (): void => {
    void api.portal.hide()
    onClose()
  }

  const openEntryById = (entryId: string): void => {
    void runAction(() => api.portal.open(entryId))
  }

  const back = (): void => {
    void runAction(() => api.portal.back())
  }

  const forward = (): void => {
    void runAction(() => api.portal.forward())
  }

  const reload = (): void => {
    void runAction(() => api.portal.reload())
  }

  const openInitialInBrowser = (): void => {
    void runAction(() => api.portal.openInitialInBrowser())
  }

  const runLogout = (): void => {
    void runAction(onLogout)
  }

  const clearNavigationLog = (): void => {
    void api.portal
      .clearNavigationLog()
      .then(() => api.portal.state())
      .then(setState)
      .catch((error: unknown) => notifyRef.current('error', errorMessage(error)))
  }

  const toggleDownloads = (): void => {
    applyDownloadsOpen(!showDownloads)
    setShowTools(false)
  }

  const toggleTools = (): void => {
    setShowTools((open) => !open)
    applyDownloadsOpen(false)
  }

  const closeDownloads = (): void => {
    applyDownloadsOpen(false)
  }

  const closeTools = (): void => {
    setShowTools(false)
  }

  const loginLabel =
    state.loginState === 'logged_in' || state.loggedIn === true
      ? '已登录'
      : state.loginState === 'logged_out' || state.loggedIn === false
        ? '未登录'
        : null

  const cleanUrl = (state.displayUrl || '').replace(/^https?:\/\//i, '')

  return {
    state,
    security,
    stageRef,
    downloads,
    showDownloads,
    showTools,
    confirmClear,
    setConfirmClear,
    busy,
    uploadStatus,
    active,
    isUnipus,
    visibleEntries,
    activeEntry,
    platformLabel,
    isLoading,
    activeDownloadCount,
    loginLabel,
    cleanUrl,
    api,
    refreshDownloads,
    openEntry,
    handleClose,
    openEntryById,
    back,
    forward,
    reload,
    openInitialInBrowser,
    runLogout,
    clearNavigationLog,
    toggleDownloads,
    toggleTools,
    closeDownloads,
    closeTools
  }
}
