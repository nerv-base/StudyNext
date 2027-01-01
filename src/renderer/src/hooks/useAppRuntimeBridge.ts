import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type {
  BootstrapData,
  ChaoxingSessionStatus,
  ChaoxingRetryCourseOptions,
  ChaoxingSyncMode,
  Course,
  JwxtSnapshot,
  JwxtStatus,
  StudyNextApi
} from '@shared/types'
import { SyncController, type ManualSyncResult, type SyncRunResult } from '@shared/sync-controller'
import { isChaoxingSecurityBlocked, type RecentOpenedTaskContext } from '@shared/sync-feedback'
import type { AppUpdateActions } from '../app-shell/AppTopbar'
import { errorMessage, reminderOffsetLabel } from '../lib/format'
import { useOverlayStore } from '../stores/overlay-store'
import { useSyncStore } from '../stores/sync-store'
import { useWorkspaceStore } from '../stores/workspace-store'
import { useSyncScheduler } from './useSyncScheduler'

export interface UseAppRuntimeBridgeOptions {
  api: StudyNextApi
  dataRef: RefObject<BootstrapData | null>
  syncControllerRef: RefObject<SyncController | null>
  syncSuspendUntilRef: RefObject<number>
  accountBusyRef: RefObject<boolean>
  loginDialogOpenRef: RefObject<boolean>
  portalOverlayOpen: boolean
  portalOverlayOpenRef: RefObject<boolean>
  lastOpenedTaskRef: RefObject<RecentOpenedTaskContext | null>
  pendingMissingFocusRef: RefObject<string | null>
  recoverPendingSession: (next: BootstrapData, isAlive: () => boolean) => void
}

export interface UseAppRuntimeBridgeResult {
  handleChaoxingSync: (
    force?: boolean,
    options?: { silent?: boolean; mode?: ChaoxingSyncMode }
  ) => Promise<ManualSyncResult>
  handleEnsureCourseFresh: (courseId: string) => void
  handleSyncRun: (options?: { silent?: boolean }) => Promise<SyncRunResult>
  handleChaoxingCheck: () => Promise<ChaoxingSessionStatus>
  handleCancelSync: () => Promise<boolean>
  handleChaoxingRetryCourse: (course: Course) => Promise<void>
  updateActions: AppUpdateActions
  handleCheckUpdate: () => void
  applyJwxtSnapshot: (snapshot: JwxtSnapshot) => void
  applyJwxtStatus: (status: JwxtStatus) => void
}

export function useAppRuntimeBridge({
  api,
  dataRef,
  syncControllerRef,
  syncSuspendUntilRef,
  accountBusyRef,
  loginDialogOpenRef,
  portalOverlayOpen,
  portalOverlayOpenRef,
  lastOpenedTaskRef,
  pendingMissingFocusRef,
  recoverPendingSession
}: UseAppRuntimeBridgeOptions): UseAppRuntimeBridgeResult {
  const data = useWorkspaceStore((state) => state.data)
  const setData = useWorkspaceStore((state) => state.setData)
  const setDataSilent = useWorkspaceStore((state) => state.setDataSilent)
  const setLoading = useWorkspaceStore((state) => state.setLoading)
  const setFatal = useWorkspaceStore((state) => state.setFatal)
  const setResolvedTheme = useWorkspaceStore((state) => state.setResolvedTheme)
  const refreshBootstrap = useWorkspaceStore((state) => state.refreshBootstrap)
  const refreshBootstrapIncremental = useWorkspaceStore(
    (state) => state.refreshBootstrapIncremental
  )
  const setAutoSyncError = useSyncStore((state) => state.setAutoSyncError)
  const setSyncSnapshot = useSyncStore((state) => state.setSyncSnapshot)
  const notify = useOverlayStore((state) => state.notify)
  const selectedTaskId = useOverlayStore((state) => state.selectedTaskId)
  const setSelectedTaskId = useOverlayStore((state) => state.setSelectedTaskId)
  const setPortalStagedBanner = useOverlayStore((state) => state.setPortalStagedBanner)
  const setGlobalDownloadsOpen = useOverlayStore((state) => state.setGlobalDownloadsOpen)
  const setPortalDownloadsOpen = useOverlayStore((state) => state.setPortalDownloadsOpen)
  const setMaximized = useOverlayStore((state) => state.setMaximized)
  const setFullscreen = useOverlayStore((state) => state.setFullscreen)
  const setUpdateState = useOverlayStore((state) => state.setUpdateState)
  const setDismissedUpdateVersion = useOverlayStore((state) => state.setDismissedUpdateVersion)
  const clearToastTimers = useOverlayStore((state) => state.clearToastTimers)
  const updateState = useOverlayStore((state) => state.updateState)
  const verificationTimers = useRef<number[]>([])
  const incrementalRefreshInFlightRef = useRef(false)
  const incrementalRefreshQueuedRef = useRef(false)

  if (!syncControllerRef.current) {
    syncControllerRef.current = new SyncController({
      api: {
        check: (operationId?: string) => api.chaoxing.check(operationId),
        sync: (force?: boolean, operationId?: string, mode?: ChaoxingSyncMode) =>
          api.chaoxing.sync(force, operationId, mode),
        retryCourse: (
          courseId: string,
          operationId?: string,
          options?: ChaoxingRetryCourseOptions
        ) => api.chaoxing.retryCourse(courseId, operationId, options),
        cancel: (operationId?: string) => api.chaoxing.cancel(operationId)
      },
      getData: () => dataRef.current,
      setChaoxingStatus: (status) => {
        setData((previous) => (previous ? { ...previous, chaoxing: status } : previous))
      },
      refreshBootstrap,
      setAutoSyncError,
      notify,
      errorMessage,
      canRunAutoSync: () => {
        const snapshot = dataRef.current
        return (
          Boolean(snapshot) &&
          !accountBusyRef.current &&
          !snapshot?.chaoxing.userDisconnected &&
          !isChaoxingSecurityBlocked(snapshot?.chaoxing) &&
          snapshot?.chaoxing.authState === 'authenticated' &&
          !portalOverlayOpenRef.current &&
          !loginDialogOpenRef.current &&
          document.visibilityState === 'visible' &&
          Date.now() >= syncSuspendUntilRef.current
        )
      },
      getRecentOpenedTask: () => lastOpenedTaskRef.current,
      delay: (ms: number) =>
        new Promise((resolve) => {
          const timer = window.setTimeout(resolve, ms)
          verificationTimers.current.push(timer)
        }),
      onStateChange: setSyncSnapshot
    })
  }

  useEffect(() => {
    clearToastTimers()
    const timers = verificationTimers.current
    return () => {
      clearToastTimers()
      for (const timer of timers) window.clearTimeout(timer)
    }
  }, [clearToastTimers])

  useEffect(() => {
    return api.chaoxing.onSyncProgress((event) => {
      syncControllerRef.current?.handleProgressEvent(event)
    })
  }, [api, syncControllerRef])

  // 同步中途的切片落库信号：静默刷新 bootstrap（不动 loading，界面不闪骨架屏）。
  // 单飞 + 尾随合并：任何时刻最多一个 bootstrap() 在途，期间的信号合并成一次补刷；
  // 中间刷新的瞬时错误静默忽略，最终同步完成仍会走原有的正式刷新。
  useEffect(() => {
    let mounted = true
    const runCoalescedRefresh = (): void => {
      if (incrementalRefreshInFlightRef.current) {
        incrementalRefreshQueuedRef.current = true
        return
      }
      incrementalRefreshInFlightRef.current = true
      void refreshBootstrapIncremental()
        .catch(() => undefined)
        .finally(() => {
          incrementalRefreshInFlightRef.current = false
          if (!mounted || !incrementalRefreshQueuedRef.current) return
          incrementalRefreshQueuedRef.current = false
          runCoalescedRefresh()
        })
    }
    // 旧版 preload 或最小测试 mock 可能没有该订阅：可选链保证不会崩。
    const unsubscribe = api.chaoxing.onSyncDataUpdated?.(() => {
      runCoalescedRefresh()
    })
    return () => {
      mounted = false
      unsubscribe?.()
    }
  }, [api, refreshBootstrapIncremental])

  useEffect(() => {
    return api.chaoxing.onAvatarUpdated((event) => {
      setData((previous) => {
        if (!previous || previous.chaoxing.studentId !== event.uid) return previous
        return {
          ...previous,
          chaoxing: { ...previous.chaoxing, avatarUrl: event.avatarUrl }
        }
      })
    })
  }, [api, setData])

  const runAutoSync = useCallback(
    (reason: 'startup' | 'interval' | 'resume'): Promise<boolean> =>
      syncControllerRef.current!.runAutoSync(reason),
    [syncControllerRef]
  )

  useSyncScheduler({
    enabled: Boolean(data) && (data?.settings.autoRefreshMinutes ?? 0) > 0,
    intervalMinutes: data?.settings.autoRefreshMinutes ?? 0,
    getLastSyncAt: () => dataRef.current?.chaoxing.lastSyncAt ?? null,
    canRun: () => {
      const snapshot = dataRef.current
      return (
        Boolean(snapshot) &&
        !accountBusyRef.current &&
        !snapshot?.chaoxing.userDisconnected &&
        !isChaoxingSecurityBlocked(snapshot?.chaoxing) &&
        snapshot?.chaoxing.authState === 'authenticated' &&
        !portalOverlayOpen &&
        !loginDialogOpenRef.current &&
        document.visibilityState === 'visible' &&
        !(syncControllerRef.current?.isBusy() ?? false) &&
        Date.now() >= syncSuspendUntilRef.current
      )
    },
    run: runAutoSync
  })

  useEffect(() => {
    let alive = true
    void api
      .bootstrap()
      .then((next) => {
        if (!alive) return
        setData(next)
        setLoading(false)
        // 启动竞态：主进程在窗口就绪后异步恢复 U校园 持久会话（unipus.checkAuth()），
        // bootstrap() 可能先返回待检查状态。复用主进程的会话检查，
        // 以便顶栏、设置页和自动同步调度及时收到验证结果。
        recoverPendingSession(next, () => alive)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setFatal(errorMessage(error))
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [api, recoverPendingSession, setData, setFatal, setLoading])

  useEffect(() => {
    let useInitialState = true
    const unsubscribe = api.app.update.onState((next) => {
      useInitialState = false
      setUpdateState(next)
    })
    void api.app.update
      .state()
      .then((initial) => {
        if (useInitialState) setUpdateState(initial)
      })
      .catch(() => undefined)
    return () => {
      useInitialState = false
      unsubscribe()
    }
  }, [api, setUpdateState])

  useEffect(() => {
    const unsubReminder = api.app.onReminder((event) => {
      notify('info', `DDL 提醒：${event.taskTitle}（${reminderOffsetLabel(event.offsetMinutes)}）`)
    })
    const unsubMaximized = api.window.onMaximized((event) => setMaximized(event.maximized))
    // 全屏状态：可选链兼容不含该方法的最小测试 mock。
    const offFullscreen = api.window.onFullscreen?.(({ fullscreen }) => setFullscreen(fullscreen))
    void api.window
      .isMaximized()
      .then(setMaximized)
      .catch(() => undefined)
    const initialFullscreen = api.window.isFullscreen?.()
    if (initialFullscreen) {
      void initialFullscreen.then(setFullscreen).catch(() => undefined)
    }
    // Tell main the listeners are live. A notification can arrive before
    // React has mounted its subscriptions; main keeps the task ID pending
    // until this handshake instead of sending it into the void.
    api.app.rendererReady()
    return () => {
      unsubReminder()
      unsubMaximized()
      offFullscreen?.()
    }
  }, [api, notify, setFullscreen, setMaximized])

  useEffect(() => {
    const taskId = pendingMissingFocusRef.current
    if (!taskId || !data) return
    if (data.tasks.some((task) => task.id === taskId)) {
      pendingMissingFocusRef.current = null
      return
    }
    pendingMissingFocusRef.current = null
    setSelectedTaskId(null)
    notify('info', '这条提醒对应的任务已删除或不存在')
  }, [data, selectedTaskId, notify, pendingMissingFocusRef, setSelectedTaskId])

  useEffect(() => {
    return api.portal.onSubmitDetected((event) => {
      setPortalStagedBanner(null)
      void syncControllerRef.current?.handleSubmitDetected(event)
    })
  }, [api, setPortalStagedBanner, syncControllerRef])

  useEffect(() => {
    if (portalOverlayOpen) {
      // 内嵌官方页面使用原生 WebContentsView，DOM 弹窗会被遮挡：统一切到 Portal 内置抽屉。
      setGlobalDownloadsOpen(false)
      return
    }
    setPortalStagedBanner(null)
    setPortalDownloadsOpen(false)
  }, [portalOverlayOpen, setGlobalDownloadsOpen, setPortalStagedBanner, setPortalDownloadsOpen])

  const theme = data?.settings.theme
  useEffect(() => {
    if (!theme) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = (): void => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.theme = resolved
      setResolvedTheme(resolved)
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme, setResolvedTheme])

  useEffect(() => {
    if (!selectedTaskId || !data) return
    if (!data.tasks.some((task) => task.id === selectedTaskId)) setSelectedTaskId(null)
  }, [data, selectedTaskId, setSelectedTaskId])

  const handleCheckUpdate = (): void => {
    void api.app.update.check().catch((error: unknown) => notify('error', errorMessage(error)))
  }
  const handleDownloadUpdate = (): void => {
    setDismissedUpdateVersion(null)
    void api.app.update
      .download()
      .then((next) => {
        if (next.stage === 'error') notify('error', next.message)
      })
      .catch((error: unknown) => notify('error', errorMessage(error)))
  }
  const handleCancelUpdateDownload = (): void => {
    void api.app.update.cancel().catch((error: unknown) => notify('error', errorMessage(error)))
  }
  const handleInstallUpdate = (): void => {
    void api.app.update
      .installAndRestart()
      .then((result) => {
        if (!result.ok) notify('error', result.message)
      })
      .catch((error: unknown) => notify('error', errorMessage(error)))
  }
  const handleOpenUpdateRelease = (): void => {
    if (!updateState?.releaseUrl) return
    void api.app
      .openExternal(updateState.releaseUrl)
      .catch((error: unknown) => notify('error', errorMessage(error)))
  }
  const updateActions: AppUpdateActions = {
    handleDownloadUpdate,
    handleCancelUpdateDownload,
    handleInstallUpdate,
    handleOpenUpdateRelease
  }

  const handleChaoxingSync = useCallback(
    (
      force = true,
      options?: { silent?: boolean; mode?: ChaoxingSyncMode }
    ): Promise<ManualSyncResult> => syncControllerRef.current!.runManualSync(force, options),
    [syncControllerRef]
  )
  const handleEnsureCourseFresh = useCallback(
    (courseId: string) => {
      void syncControllerRef.current?.refreshCourseIfStale(courseId).catch(() => undefined)
    },
    [syncControllerRef]
  )
  const handleSyncRun = async (options?: { silent?: boolean }): Promise<SyncRunResult> => {
    return syncControllerRef.current!.runSyncRun(
      (operationId) => api.sync.run(operationId),
      options
    )
  }
  const handleChaoxingCheck = async (): Promise<ChaoxingSessionStatus> => {
    const next = await api.chaoxing.check()
    setData((current) => (current ? { ...current, chaoxing: next } : current))
    return next
  }
  const handleCancelSync = useCallback(async (): Promise<boolean> => {
    return (await syncControllerRef.current?.requestCancel()) ?? false
  }, [syncControllerRef])
  const handleChaoxingRetryCourse = async (course: Course): Promise<void> => {
    await syncControllerRef.current!.runCourseRetry(course)
  }
  const applyJwxtSnapshot = useCallback(
    (snapshot: JwxtSnapshot): void => {
      setData((current) => (current ? { ...current, jwxt: snapshot } : current))
    },
    [setData]
  )
  const applyJwxtStatus = useCallback(
    (status: JwxtStatus): void => {
      // 这是主进程异步推送的进度回调，不能走会自增 dataRevision 的 setData，
      // 否则会打断进行中的 refreshBootstrap 并丢弃最新的完整 BootstrapData。
      setDataSilent((current) =>
        current && current.jwxt ? { ...current, jwxt: { ...current.jwxt, status } } : current
      )
    },
    [setDataSilent]
  )

  return {
    handleChaoxingSync,
    handleEnsureCourseFresh,
    handleSyncRun,
    handleChaoxingCheck,
    handleCancelSync,
    handleChaoxingRetryCourse,
    updateActions,
    handleCheckUpdate,
    applyJwxtSnapshot,
    applyJwxtStatus
  }
}
