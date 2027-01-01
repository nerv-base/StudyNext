import type {
  BootstrapData,
  CourseScoreOverviewDto,
  JwxtAuthState,
  JwxtOpenLoginOptions,
  JwxtProfile,
  JwxtStatus,
  NavigateTarget,
  PortalDownload,
  SyncStatus,
  Task
} from '@shared/types'
import type { SyncCoordinatorSnapshot } from '@shared/sync-controller'
import { isJwxtAutoSyncAdapterKind } from '@shared/jwxt-contract'
import {
  isJwxtEligibleForTopbarSync,
  resolveTopbarSyncButtonMeta,
  resolveUnifiedSyncOverlay
} from '@shared/platform-sync'
import { resolveLastCompleteSyncAt, resolveTopbarSyncIndicator } from '@shared/sync-feedback'
import type { JwxtModalsProps } from '../components/JwxtModals'
import type { TopbarSecondaryAccount } from '../components/TopbarMenus'
import type { UseExternalConnectorsResult } from '../hooks/useExternalConnectors'
import type { UseJwxtResult } from '../hooks/useJwxt'
import type { UseUnipusResult } from '../hooks/useUnipus'
import { relativeTime } from '../lib/format'
import { workspaceCapabilities, type WorkspaceCapabilities } from '../lib/workspace-capabilities'
import type { JwxtConnectorActions } from '../pages/settings/JwxtConnectorCard'
import type { OverlayState, PdfPreviewTarget } from '../stores/overlay-store'
import type { UnipusTopbarState } from './AppTopbar'
import type { AppPanels, AppTaskActions } from './AppModals'
import type { AppSync } from './AppMainView'

/** 教务会话态 → 账号菜单胶囊：已配置但从未登录时是平静的「未登录」，而不是「已过期」。 */
function jwxtSecondaryStatus(authState: JwxtAuthState): 'connected' | 'expired' | 'idle' {
  if (authState === 'authenticated') return 'connected'
  if (authState === 'expired') return 'expired'
  return 'idle'
}

export interface AppDerivedModel {
  viewData: BootstrapData
  selectedTask: Task | null
  accountAuthenticated: boolean
  chaoxingConnected: boolean
  jwxtStatus: JwxtStatus | undefined
  syncProgress: SyncCoordinatorSnapshot['progress']
  isSyncingNow: boolean
  effectiveSyncStatus: SyncStatus
  lastCompleteSyncAt: string | null
  topbarSyncIndicator: ReturnType<typeof resolveTopbarSyncIndicator>
  jwxtSyncEligible: boolean
  syncOverlay: ReturnType<typeof resolveUnifiedSyncOverlay>
  topbarSyncMeta: ReturnType<typeof resolveTopbarSyncButtonMeta>
  downloadCounts: {
    activeDownloadCount: number
    failedDownloadCount: number
    totalDownloadCount: number
  }
  capabilities: WorkspaceCapabilities
  isWorkspaceReadOnly: boolean
  unipusTopbar: UnipusTopbarState
}

export interface BuildAppDerivedModelOptions {
  data: BootstrapData
  selectedTaskId: string | null
  autoSyncError: string | null
  syncSnapshot: SyncCoordinatorSnapshot
  unipus: UseUnipusResult
  jwxt: UseJwxtResult
  externalConnectors: UseExternalConnectorsResult
  downloads: PortalDownload[]
}

export function buildAppDerivedModel({
  data,
  selectedTaskId,
  autoSyncError,
  syncSnapshot,
  unipus,
  jwxt,
  externalConnectors,
  downloads
}: BuildAppDerivedModelOptions): AppDerivedModel {
  const viewData: BootstrapData = data
  const selectedTask = selectedTaskId
    ? (viewData.tasks.find((task) => task.id === selectedTaskId) ?? null)
    : null
  const accountAuthenticated = data.chaoxing.authState === 'authenticated'
  const chaoxingConnected = accountAuthenticated
  const jwxtStatus = data.jwxt?.status
  const syncProgress = syncSnapshot.progress
  const isSyncingNow = syncSnapshot.isSyncing || data.syncStatus.state === 'syncing'
  const effectiveSyncStatus: SyncStatus = isSyncingNow
    ? {
        ...data.syncStatus,
        state: 'syncing',
        message: syncProgress?.message ?? '正在同步学习通数据…'
      }
    : data.syncStatus
  const lastCompleteSyncAt = resolveLastCompleteSyncAt(effectiveSyncStatus, data.chaoxing)
  const topbarSyncIndicator = resolveTopbarSyncIndicator({
    syncStatus: effectiveSyncStatus,
    chaoxing: data.chaoxing,
    autoSyncError,
    isSyncing: isSyncingNow,
    syncProgress,
    lastCompleteLabel: lastCompleteSyncAt ? relativeTime(lastCompleteSyncAt) : null
  })
  const jwxtSyncEligible = isJwxtEligibleForTopbarSync(jwxtStatus, jwxt.busy, jwxt.syncing)
  const syncOverlay = resolveUnifiedSyncOverlay({
    chaoxing: {
      syncing: isSyncingNow,
      cancelling: syncSnapshot.cancelling,
      progress: syncProgress
    },
    unipus: {
      syncing: unipus.syncing,
      cancelling: unipus.cancelling,
      progress: unipus.progress
    },
    jwxt: {
      syncing: jwxt.syncing,
      cancelling: jwxt.cancelling,
      liveModuleStates: jwxt.liveModuleStates,
      status: jwxtStatus ?? null
    },
    external: externalConnectors.syncChannels
  })
  const topbarSyncMeta = resolveTopbarSyncButtonMeta({
    baseIndicator: topbarSyncIndicator,
    overlay: syncOverlay,
    unipusAuthenticated: unipus.authenticated,
    unipusConnected: unipus.connected,
    jwxtAuthenticated: jwxtStatus?.authState === 'authenticated',
    jwxtAutoSyncSupported: isJwxtAutoSyncAdapterKind(jwxtStatus?.adapterKind),
    extraSyncedLabels: externalConnectors.eligibleLabels
  })
  const downloadCounts = {
    activeDownloadCount: downloads.filter((item) => item.state === 'progressing').length,
    failedDownloadCount: downloads.filter(
      (item) => item.state === 'interrupted' || item.state === 'cancelled'
    ).length,
    totalDownloadCount: downloads.length
  }
  const capabilities = workspaceCapabilities(data.appInfo.workspace.mode)
  return {
    viewData,
    selectedTask,
    accountAuthenticated,
    chaoxingConnected,
    jwxtStatus,
    syncProgress,
    isSyncingNow,
    effectiveSyncStatus,
    lastCompleteSyncAt,
    topbarSyncIndicator,
    jwxtSyncEligible,
    syncOverlay,
    topbarSyncMeta,
    downloadCounts,
    capabilities,
    isWorkspaceReadOnly: capabilities.readOnly,
    unipusTopbar: unipus.buildTopbar(data.unipus)
  }
}

export function buildJwxtSecondary({
  jwxtStatus,
  jwxtProfile,
  setAccountMenuOpen,
  handleOpenLogin,
  navigate,
  setFocusJwxtSettings
}: {
  jwxtStatus: JwxtStatus | undefined
  jwxtProfile: JwxtProfile | null
  setAccountMenuOpen: (open: boolean) => void
  handleOpenLogin: (options?: JwxtOpenLoginOptions) => Promise<void>
  navigate: (target: NavigateTarget) => void
  setFocusJwxtSettings: (focus: boolean) => void
}): TopbarSecondaryAccount | undefined {
  if (!jwxtStatus?.configured) return undefined
  const detail = jwxtProfile
    ? [jwxtProfile.college, jwxtProfile.major, jwxtProfile.studentIdMasked]
        .filter(Boolean)
        .join(' · ') || null
    : null
  return {
    label: '教务系统',
    status: jwxtSecondaryStatus(jwxtStatus.authState),
    detail,
    onOpenPortal: () => {
      setAccountMenuOpen(false)
      void handleOpenLogin()
    },
    onRelogin: () => {
      setAccountMenuOpen(false)
      void handleOpenLogin({ forceLogin: true })
    },
    onOpenSettings: () => {
      setAccountMenuOpen(false)
      navigate('settings')
      setFocusJwxtSettings(true)
    },
    openLabel: '打开教务',
    reloginLabel: '重新登录',
    settingsLabel: '教务设置'
  }
}

export function buildJwxtConnectorActions(jwxt: UseJwxtResult): JwxtConnectorActions {
  return {
    syncing: jwxt.syncing,
    cancelling: jwxt.cancelling,
    busy: jwxt.busy,
    liveModuleStates: jwxt.liveModuleStates,
    handleConfigure: (baseUrl, loginEntryUrl) => void jwxt.handleConfigure(baseUrl, loginEntryUrl),
    handleOpenLogin: (options?: JwxtOpenLoginOptions) => void jwxt.handleOpenLogin(options),
    handleCheck: () => void jwxt.handleCheck(),
    handleSync: () => void jwxt.handleSync(),
    handleCancel: () => void jwxt.handleCancel(),
    handleOpenCapture: () => jwxt.handleOpenCapture(),
    handleOpenSkeleton: () => jwxt.handleOpenSkeleton(),
    handleOpenLogout: () => jwxt.setLogoutOpen(true),
    handleTrustDomain: (hostname) => void jwxt.handleTrustDomain(hostname),
    handleRemoveTrustedDomain: (hostname) => void jwxt.handleRemoveTrustedDomain(hostname),
    handleSetCourseLink: (jwxtCourseKey, targetCourseId, matchMode) =>
      void jwxt.handleSetCourseLink(jwxtCourseKey, targetCourseId, matchMode),
    handleToggleHideGrades: jwxt.handleToggleHideGrades
  }
}

export function buildJwxtModals(jwxt: UseJwxtResult): JwxtModalsProps {
  return {
    untrustedDomain: jwxt.untrustedDomain,
    onDismissUntrustedDomain: () => jwxt.setUntrustedDomain(null),
    onTrustDomain: (hostname) => void jwxt.handleTrustDomain(hostname),
    trustBusy: jwxt.busy,
    captureOpen: jwxt.captureModalOpen,
    captureKind: jwxt.captureKind,
    capturePreview: jwxt.capturePreview,
    captureLoading: jwxt.captureLoading,
    captureCommitting: jwxt.captureCommitting,
    captureError: jwxt.captureError,
    onCloseCapture: () => jwxt.setCaptureModalOpen(false),
    onSelectCaptureKind: (kind) => void jwxt.handleRunCapturePreview(kind),
    onConfirmCapture: () => void jwxt.handleConfirmCapture(),
    onOpenJwxtPage: () => void jwxt.handleOpenLogin(),
    logoutOpen: jwxt.logoutOpen,
    logoutBusy: jwxt.busy,
    onCloseLogout: () => jwxt.setLogoutOpen(false),
    onConfirmLogout: (options) => void jwxt.handleLogout(options),
    skeletonOpen: jwxt.skeletonModalOpen,
    skeletonReport: jwxt.skeletonReport,
    skeletonLoading: jwxt.skeletonLoading,
    skeletonSaving: jwxt.skeletonSaving,
    skeletonError: jwxt.skeletonError,
    onCloseSkeleton: () => jwxt.setSkeletonModalOpen(false),
    onOpenSkeleton: () => jwxt.handleOpenSkeleton(),
    onRerunSkeleton: () => void jwxt.handleRunSkeletonCapture(),
    onSaveSkeletonFile: (format) => void jwxt.handleSaveSkeletonFile(format),
    onCopySkeletonIssue: () => void jwxt.handleCopySkeletonIssue()
  }
}

export function buildAppSync(
  derived: AppDerivedModel,
  autoSyncError: string | null,
  syncSnapshot: SyncCoordinatorSnapshot,
  handlers: Pick<
    AppSync,
    | 'handleTopSync'
    | 'handleChaoxingDeepSync'
    | 'handleSyncRun'
    | 'handleChaoxingCheck'
    | 'handleChaoxingSync'
    | 'handleCancelSync'
    | 'handleTopCancelSync'
  >
): AppSync {
  return {
    effectiveSyncStatus: derived.effectiveSyncStatus,
    lastCompleteSyncAt: derived.lastCompleteSyncAt,
    autoSyncError,
    isSyncingNow: derived.isSyncingNow,
    syncSnapshot,
    topbarSyncIndicator: derived.topbarSyncIndicator,
    syncOverlay: derived.syncOverlay,
    topbarSyncMeta: derived.topbarSyncMeta,
    ...handlers
  }
}

export function mergeCourseScore(
  current: BootstrapData | null,
  courseId: string,
  overview: CourseScoreOverviewDto
): BootstrapData | null {
  if (!current?.courses.some((course) => course.id === courseId)) return current
  const cached = current.scoreOverviews[courseId]
  if (
    cached &&
    (cached.checkedAt > overview.checkedAt ||
      (cached.availability !== 'unavailable' && overview.availability === 'unavailable'))
  ) {
    return current
  }
  return { ...current, scoreOverviews: { ...current.scoreOverviews, [courseId]: overview } }
}

export function resolvePortalSuspended(
  overlay: Pick<
    OverlayState,
    | 'commandOpen'
    | 'shortcutsOpen'
    | 'quickStartOpen'
    | 'feedbackOpen'
    | 'zoomMenuOpen'
    | 'pdfPreviewTarget'
    | 'globalDownloadsOpen'
    | 'editor'
    | 'submissionModal'
    | 'confirmTask'
  >,
  accountMenuOpen: boolean,
  loginDialogOpen: boolean,
  unipus: Pick<UseUnipusResult, 'loginOpen' | 'logoutOpen'>,
  jwxt: Pick<
    UseJwxtResult,
    'captureModalOpen' | 'skeletonModalOpen' | 'logoutOpen' | 'untrustedDomain'
  >,
  selectedTask: Task | null
): boolean {
  return (
    overlay.commandOpen ||
    overlay.shortcutsOpen ||
    overlay.quickStartOpen ||
    overlay.feedbackOpen ||
    accountMenuOpen ||
    overlay.zoomMenuOpen ||
    Boolean(overlay.pdfPreviewTarget) ||
    overlay.globalDownloadsOpen ||
    Boolean(overlay.editor) ||
    Boolean(selectedTask) ||
    Boolean(overlay.submissionModal) ||
    Boolean(overlay.confirmTask) ||
    loginDialogOpen ||
    unipus.loginOpen ||
    unipus.logoutOpen ||
    jwxt.captureModalOpen ||
    jwxt.skeletonModalOpen ||
    jwxt.logoutOpen ||
    jwxt.untrustedDomain !== null
  )
}

export function buildAppPanels(
  overlay: OverlayState,
  setPdfPreviewTarget: (target: PdfPreviewTarget | null) => void
): AppPanels {
  return {
    commandOpen: overlay.commandOpen,
    setCommandOpen: overlay.setCommandOpen,
    quickStartOpen: overlay.quickStartOpen,
    setQuickStartOpen: overlay.setQuickStartOpen,
    feedbackOpen: overlay.feedbackOpen,
    setFeedbackOpen: overlay.setFeedbackOpen,
    shortcutsOpen: overlay.shortcutsOpen,
    setShortcutsOpen: overlay.setShortcutsOpen,
    materialDownloadsOpen: overlay.materialDownloadsOpen,
    setMaterialDownloadsOpen: overlay.setMaterialDownloadsOpen,
    pdfPreviewTarget: overlay.pdfPreviewTarget,
    setPdfPreviewTarget
  }
}

export function buildAppTaskActions(
  overlay: Pick<OverlayState, 'setSelectedTaskId' | 'setEditor' | 'setSubmissionModal'>,
  actions: Pick<
    AppTaskActions,
    'openNewTaskEditor' | 'handleToggleTask' | 'handleArchiveTask' | 'requestDelete'
  >
): AppTaskActions {
  return {
    setSelectedTaskId: overlay.setSelectedTaskId,
    setEditor: overlay.setEditor,
    setSubmissionModal: overlay.setSubmissionModal,
    ...actions
  }
}

export function toggleDownloadManager(
  portalOverlayOpen: boolean,
  setPortalDownloadsOpen: OverlayState['setPortalDownloadsOpen'],
  setGlobalDownloadsOpen: OverlayState['setGlobalDownloadsOpen']
): void {
  if (portalOverlayOpen) {
    setPortalDownloadsOpen((open) => !open)
    return
  }
  setGlobalDownloadsOpen((open) => !open)
}
