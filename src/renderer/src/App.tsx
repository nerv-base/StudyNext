import { useCallback, useEffect, useRef, type JSX } from 'react'
import type { BootstrapData, CourseScoreOverviewDto } from '@shared/types'
import type { NoticeTaskDraft } from '@shared/notes'
import { SyncController } from '@shared/sync-controller'
import { getStudyNextApi } from '@renderer/api/client'
import { AppFatalScreen, AppLoadingScreen } from './app-shell/AppStatusScreens'
import { AppShell } from './app-shell/AppShell'
import {
  buildAppDerivedModel,
  buildAppPanels,
  buildAppSync,
  mergeCourseScore,
  resolvePortalSuspended
} from './app-shell/app-view-model'
import { useAccountMenu } from './hooks/useAccountMenu'
import { useActivitiesAndScores } from './hooks/useActivitiesAndScores'
import { useAppNavigation } from './hooks/useAppNavigation'
import { useAppRuntimeBridge } from './hooks/useAppRuntimeBridge'
import { useAppShortcutsAndZoom } from './hooks/useAppShortcutsAndZoom'
import { useExternalConnectors } from './hooks/useExternalConnectors'
import { useJwxt } from './hooks/useJwxt'
import { usePortalAndDownloads } from './hooks/usePortalAndDownloads'
import { useStudyNotesWorkflow } from './hooks/useStudyNotesWorkflow'
import { useTaskMutations } from './hooks/useTaskMutations'
import { useUnipus } from './hooks/useUnipus'
import { useOverlayStore, type PdfPreviewTarget } from './stores/overlay-store'
import { useSyncStore } from './stores/sync-store'
import { snapshotIdentity, useWorkspaceStore } from './stores/workspace-store'

export default function App(): JSX.Element {
  const api = getStudyNextApi()
  const data = useWorkspaceStore((state) => state.data)
  const loading = useWorkspaceStore((state) => state.loading)
  const fatal = useWorkspaceStore((state) => state.fatal)
  const resolvedTheme = useWorkspaceStore((state) => state.resolvedTheme)
  const setData = useWorkspaceStore((state) => state.setData)
  const refreshBootstrap = useWorkspaceStore((state) => state.refreshBootstrap)
  const refreshBootstrapIncremental = useWorkspaceStore(
    (state) => state.refreshBootstrapIncremental
  )
  const autoSyncError = useSyncStore((state) => state.autoSyncError)
  const setAutoSyncError = useSyncStore((state) => state.setAutoSyncError)
  const syncSnapshot = useSyncStore((state) => state.syncSnapshot)
  const overlay = useOverlayStore()
  const { notify, selectedTaskId, setSelectedTaskId, setPdfPreviewTarget, commandOpen } = overlay

  const dataRef = useRef<BootstrapData | null>(null)
  useEffect(() => {
    dataRef.current = data
  }, [data])
  const syncControllerRef = useRef<SyncController | null>(null)
  const syncSuspendUntilRef = useRef(0)
  const pendingMissingFocusRef = useRef<string | null>(null)
  const invalidateChapterResourceIntentRef = useRef<() => void>(() => {})

  const handleBeforePortalOpen = useCallback(async (): Promise<void> => {
    syncSuspendUntilRef.current = Date.now() + 60_000
    await syncControllerRef.current?.cancelForPortalOpen()
  }, [])

  // 打开或关闭 PDF 预览都会作废在途的章节附件请求，避免慢请求随后覆盖当前界面。
  const openPdfPreviewTarget = useCallback(
    (target: PdfPreviewTarget | null): void => {
      invalidateChapterResourceIntentRef.current()
      setPdfPreviewTarget(target)
    },
    [setPdfPreviewTarget]
  )

  const portal = usePortalAndDownloads({
    api,
    dataRef,
    notify,
    onBeforePortalOpen: handleBeforePortalOpen,
    onCloseTaskDetail: () => setSelectedTaskId(null),
    onOpenPdfPreview: openPdfPreviewTarget
  })
  useEffect(() => {
    invalidateChapterResourceIntentRef.current = portal.invalidateChapterResourceIntent
  }, [portal.invalidateChapterResourceIntent])
  const {
    setPortalLaunch,
    portalOverlayOpen,
    portalOverlayOpenRef,
    lastOpenedTaskRef,
    closePortal,
    openPortal
  } = portal

  const mutations = useTaskMutations({ api, dataRef, notify, refreshBootstrap, portal })
  const { openNewTaskEditor, handleSettingsUpdate } = mutations

  const handleInitialSyncRequested = useCallback((): void => {
    void syncControllerRef.current?.runManualSync(false, { silent: false }).catch(() => undefined)
  }, [])

  const account = useAccountMenu({
    api,
    data,
    setData,
    commandOpen,
    setAutoSyncError,
    refreshBootstrap,
    openPortal,
    notify,
    onInitialSyncRequested: handleInitialSyncRequested
  })
  const { setAccountMenuOpen, accountBusyRef, loginDialogOpenRef } = account

  const nav = useAppNavigation({
    api,
    closePortal,
    portalOverlayOpenRef,
    setPortalLaunch,
    setAccountMenuOpen,
    dataRef,
    notify,
    onFocusTask: (taskId) => {
      setSelectedTaskId(taskId)
      pendingMissingFocusRef.current = taskId
    },
    onRouteChange: () => invalidateChapterResourceIntentRef.current()
  })
  const { navigate } = nav

  const applyCourseScore = useCallback(
    (courseId: string, overview: CourseScoreOverviewDto): void => {
      setData((current) => mergeCourseScore(current, courseId, overview))
    },
    [setData]
  )
  const activities = useActivitiesAndScores({
    api,
    notify,
    onCourseScoreUpdated: applyCourseScore,
    initialScoreOverviews: data?.scoreOverviews
  })

  const unipus = useUnipus({
    api,
    data,
    dataRef,
    setData,
    refreshBootstrap,
    refreshBootstrapIncremental,
    getSnapshotIdentity: snapshotIdentity,
    notify,
    setAccountMenuOpen,
    openPortal,
    navigate
  })
  const { recoverPendingSession } = unipus

  const shortcuts = useAppShortcutsAndZoom({
    api,
    dataRef,
    notify,
    navigate,
    openNewTaskEditor,
    handleSettingsUpdate
  })

  const runtime = useAppRuntimeBridge({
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
  })
  const {
    handleChaoxingSync,
    handleSyncRun,
    handleChaoxingCheck,
    handleCancelSync,
    applyJwxtSnapshot,
    applyJwxtStatus
  } = runtime

  const notes = useStudyNotesWorkflow({
    api,
    dataRef,
    setData,
    studyCourseId: nav.studyCourseId,
    notify,
    onFocusNote: (targetCourseId, noteId) => {
      if (targetCourseId) {
        nav.setStudyCourseId(targetCourseId)
        nav.setCourseFocusId(targetCourseId)
      }
      nav.setCourseFocusTab('notes')
      nav.setCourseFocusNoteId(noteId)
      setSelectedTaskId(null)
      navigate('courses')
    },
    onOpenNoticeTaskEditor: (draft: NoticeTaskDraft) => {
      openNewTaskEditor({ defaultCourseId: draft.courseId, initialDraft: draft })
    }
  })

  const jwxt = useJwxt({
    api,
    refreshBootstrap,
    updateSettings: handleSettingsUpdate,
    notify,
    onJwxtSnapshot: applyJwxtSnapshot,
    onJwxtStatus: applyJwxtStatus
  })
  const externalConnectors = useExternalConnectors({ api, refreshBootstrap, notify })

  if (fatal) return <AppFatalScreen fatal={fatal} />
  if (loading || !data) return <AppLoadingScreen />

  const derived = buildAppDerivedModel({
    data,
    selectedTaskId,
    autoSyncError,
    syncSnapshot,
    unipus,
    jwxt,
    externalConnectors,
    downloads: portal.downloads
  })
  const { selectedTask, chaoxingConnected, jwxtSyncEligible } = derived
  const portalSuspended = resolvePortalSuspended(
    overlay,
    account.accountMenuOpen,
    account.loginDialogOpen,
    unipus,
    jwxt,
    selectedTask
  )

  const handleTopSync = (): void => {
    if (chaoxingConnected) {
      void handleChaoxingSync(false, { mode: 'smart' }).catch(() => undefined)
    } else {
      void account.handleStartLogin()
    }
    // 低噪：U校园 未登录/已过期时顶栏刷新只同步学习通，不触发 U校园 同步，也不弹任何 U校园 错误提示。
    if (unipus.syncEligible) void unipus.handleSync(true)
    if (jwxtSyncEligible) void jwxt.handleSync()
    externalConnectors.syncEligible()
  }
  const handleChaoxingDeepSync = (): void => {
    if (chaoxingConnected) {
      void handleChaoxingSync(true, { mode: 'deep' }).catch(() => undefined)
    }
  }
  const handleTopCancelSync = (): void => {
    if (syncSnapshot.isSyncing) void handleCancelSync()
    if (unipus.syncing) unipus.handleCancel()
    if (jwxt.syncing) void jwxt.handleCancel()
    externalConnectors.cancelAll()
  }
  const sync = buildAppSync(derived, autoSyncError, syncSnapshot, {
    handleTopSync,
    handleChaoxingDeepSync,
    handleSyncRun,
    handleChaoxingCheck,
    handleChaoxingSync,
    handleCancelSync,
    handleTopCancelSync
  })
  const panels = buildAppPanels(overlay, openPdfPreviewTarget)

  return (
    <AppShell
      api={api}
      resolvedTheme={resolvedTheme}
      account={account}
      nav={nav}
      portal={portal}
      activities={activities}
      notes={notes}
      unipus={unipus}
      jwxt={jwxt}
      externalConnectors={externalConnectors}
      derived={derived}
      sync={sync}
      panels={panels}
      mutations={mutations}
      runtime={runtime}
      shortcuts={shortcuts}
      overlay={overlay}
      portalSuspended={portalSuspended}
      refreshBootstrap={refreshBootstrap}
    />
  )
}
