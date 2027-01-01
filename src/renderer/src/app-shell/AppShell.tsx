import { useCallback, type JSX } from 'react'
import type { BootstrapData, StudyNextApi } from '@shared/types'
import { UI_ZOOM_STEP } from '@shared/constants'
import type { useAccountMenu } from '../hooks/useAccountMenu'
import type { UseActivitiesAndScoresResult } from '../hooks/useActivitiesAndScores'
import type { UseAppNavigationResult } from '../hooks/useAppNavigation'
import type { UseAppRuntimeBridgeResult } from '../hooks/useAppRuntimeBridge'
import type { UseAppShortcutsAndZoomResult } from '../hooks/useAppShortcutsAndZoom'
import type { UseExternalConnectorsResult } from '../hooks/useExternalConnectors'
import type { UseJwxtResult } from '../hooks/useJwxt'
import type { UsePortalAndDownloadsResult } from '../hooks/usePortalAndDownloads'
import type { UseStudyNotesWorkflowResult } from '../hooks/useStudyNotesWorkflow'
import type { UseTaskMutationsResult } from '../hooks/useTaskMutations'
import type { UseUnipusResult } from '../hooks/useUnipus'
import type { OverlayState } from '../stores/overlay-store'
import type { ResolvedTheme } from '../stores/workspace-store'
import { createModuleCx } from '../lib/css-modules'
import appShellStyles from './AppShell.module.css'
import { AppMainView, type AppSync } from './AppMainView'
import { AppModals, type AppPanels } from './AppModals'
import { AppTopbar } from './AppTopbar'
import {
  buildAppTaskActions,
  buildJwxtConnectorActions,
  buildJwxtModals,
  buildJwxtSecondary,
  toggleDownloadManager,
  type AppDerivedModel
} from './app-view-model'

const cx = createModuleCx(appShellStyles)

export interface AppShellProps {
  api: StudyNextApi
  resolvedTheme: ResolvedTheme
  account: ReturnType<typeof useAccountMenu>
  nav: UseAppNavigationResult
  portal: UsePortalAndDownloadsResult
  activities: UseActivitiesAndScoresResult
  notes: UseStudyNotesWorkflowResult
  unipus: UseUnipusResult
  jwxt: UseJwxtResult
  externalConnectors: UseExternalConnectorsResult
  derived: AppDerivedModel
  sync: AppSync
  panels: AppPanels
  mutations: UseTaskMutationsResult
  runtime: UseAppRuntimeBridgeResult
  shortcuts: UseAppShortcutsAndZoomResult
  overlay: OverlayState
  portalSuspended: boolean
  refreshBootstrap: () => Promise<BootstrapData>
}

export function AppShell({
  api,
  resolvedTheme,
  account,
  nav,
  portal,
  activities,
  notes,
  unipus,
  jwxt,
  externalConnectors,
  derived,
  sync,
  panels,
  mutations,
  runtime,
  shortcuts,
  overlay,
  portalSuspended,
  refreshBootstrap
}: AppShellProps): JSX.Element {
  const {
    viewData,
    selectedTask,
    accountAuthenticated,
    chaoxingConnected,
    capabilities,
    isWorkspaceReadOnly,
    downloadCounts,
    unipusTopbar,
    jwxtStatus
  } = derived
  const { navigation, navigate } = nav
  const { portalOverlayOpen } = portal
  const { setPortalDownloadsOpen, setGlobalDownloadsOpen } = overlay
  const handleToggleDownloads = useCallback((): void => {
    toggleDownloadManager(portalOverlayOpen, setPortalDownloadsOpen, setGlobalDownloadsOpen)
  }, [portalOverlayOpen, setPortalDownloadsOpen, setGlobalDownloadsOpen])
  const jwxtSecondary = buildJwxtSecondary({
    jwxtStatus,
    jwxtProfile: viewData.jwxt?.profile ?? null,
    setAccountMenuOpen: account.setAccountMenuOpen,
    handleOpenLogin: jwxt.handleOpenLogin,
    navigate,
    setFocusJwxtSettings: nav.setFocusJwxtSettings
  })
  const jwxtConnectorActions = buildJwxtConnectorActions(jwxt)
  const jwxtModals = buildJwxtModals(jwxt)
  const taskActions = buildAppTaskActions(overlay, mutations)
  const zoomMenu = {
    zoomMenuOpen: overlay.zoomMenuOpen,
    zoomMenuRef: shortcuts.zoomMenuRef,
    setZoomMenuOpen: overlay.setZoomMenuOpen,
    handleSetUiZoom: shortcuts.handleSetUiZoom
  }

  return (
    <div
      className={cx('app-shell', 'c3-shell', 'studio-shell')}
      data-route={nav.route}
      data-testid="app-shell"
    >
      <AppTopbar
        data={viewData}
        api={api}
        navigation={navigation}
        portalOverlayOpen={portalOverlayOpen}
        panels={panels}
        downloads={downloadCounts}
        downloadsOpen={
          portalOverlayOpen ? overlay.portalDownloadsOpen : overlay.globalDownloadsOpen
        }
        onToggleDownloads={handleToggleDownloads}
        account={account}
        accountAuthenticated={accountAuthenticated}
        handlePaletteTheme={shortcuts.handlePaletteTheme}
        resolvedTheme={resolvedTheme}
        handleQuickToggleTheme={shortcuts.handleQuickToggleTheme}
        maximized={overlay.maximized}
        platform={viewData.appInfo.platform}
        fullscreen={overlay.fullscreen}
        zoomMenu={zoomMenu}
        sync={sync}
        unipus={unipusTopbar}
        jwxtSecondary={jwxtSecondary}
        isWorkspaceReadOnly={isWorkspaceReadOnly}
        updateActions={runtime.updateActions}
        updateState={overlay.updateState}
        dismissedUpdateVersion={overlay.dismissedUpdateVersion}
        setDismissedUpdateVersion={overlay.setDismissedUpdateVersion}
      />

      <main
        className={cx('main-scroll', 'studio-main')}
        ref={nav.mainScrollRef}
        data-testid="main-scroll"
        aria-label={nav.routeTitle}
      >
        <AppMainView
          key={viewData.appInfo.workspace.id}
          data={viewData}
          navigation={navigation}
          capabilities={capabilities}
          onCourseViewChange={nav.onCourseViewChange}
          onTaskViewChange={nav.onTaskViewChange}
          restoredTaskView={nav.restoredTaskView}
          focusUnipusSettings={unipus.focusUnipusSettings}
          onUnipusSettingsFocused={() => unipus.setFocusUnipusSettings(false)}
          focusJwxtSettings={nav.focusJwxtSettings}
          onJwxtSettingsFocused={() => nav.setFocusJwxtSettings(false)}
          jwxtActions={jwxtConnectorActions}
          externalConnectors={externalConnectors}
          handleOpenExam={nav.handlePaletteExam}
          unipus={viewData.unipus}
          unipusExpiredDismissed={unipus.expiredDismissed}
          onDismissUnipusExpired={() => unipus.setExpiredDismissed(true)}
          unipusActions={unipus.actions}
          sync={sync}
          activities={activities}
          notes={notes}
          account={account}
          portal={portal}
          api={api}
          updateActions={runtime.updateActions}
          handleCheckUpdate={runtime.handleCheckUpdate}
          updateState={overlay.updateState}
          courseFocus={nav.courseFocus}
          panels={panels}
          taskFocusCourseId={nav.taskFocusCourseId}
          setTaskFocusCourseId={nav.setTaskFocusCourseId}
          focusedExamId={nav.focusedExamId}
          setFocusedExamId={nav.setFocusedExamId}
          noticeFocusCourseName={nav.noticeFocusCourseName}
          setNoticeFocusCourseName={nav.setNoticeFocusCourseName}
          focusedNoticeId={nav.focusedNoticeId}
          setFocusedNoticeId={nav.setFocusedNoticeId}
          taskActions={taskActions}
          handlePaletteCourse={nav.handlePaletteCourse}
          handleOpenCourseByActivityKey={nav.handleOpenCourseByActivityKey}
          handleOpenActivity={nav.handleOpenActivity}
          handleToggleFavorite={mutations.handleToggleFavorite}
          handleChaoxingRetryCourse={runtime.handleChaoxingRetryCourse}
          onEnsureCourseFresh={runtime.handleEnsureCourseFresh}
          handleTogglePoint={mutations.handleTogglePoint}
          onMarkNoticeRead={mutations.handleMarkNoticeRead}
          onMarkAllNoticesRead={mutations.handleMarkAllNoticesRead}
          handlePaletteTheme={shortcuts.handlePaletteTheme}
          handleSettingsUpdate={mutations.handleSettingsUpdate}
          refreshBootstrap={refreshBootstrap}
          notify={overlay.notify}
        />
      </main>

      <AppModals
        data={viewData}
        activities={activities}
        account={account}
        notes={notes}
        portal={portal}
        portalSuspended={portalSuspended}
        portalStagedBanner={overlay.portalStagedBanner}
        setPortalStagedBanner={overlay.setPortalStagedBanner}
        globalDownloadsOpen={overlay.globalDownloadsOpen}
        setGlobalDownloadsOpen={setGlobalDownloadsOpen}
        portalDownloadsOpen={overlay.portalDownloadsOpen}
        setPortalDownloadsOpen={setPortalDownloadsOpen}
        panels={panels}
        capabilities={capabilities}
        onOpenAccountSettings={() => {
          navigate('settings')
          unipus.setFocusUnipusSettings(true)
        }}
        chaoxingConnected={chaoxingConnected}
        unipusConnected={unipus.connected}
        isWorkspaceReadOnly={isWorkspaceReadOnly}
        toasts={overlay.toasts}
        dismissToast={overlay.dismissToast}
        editor={overlay.editor}
        selectedTask={selectedTask}
        submissionModal={overlay.submissionModal}
        confirmTask={overlay.confirmTask}
        setConfirmTask={overlay.setConfirmTask}
        deleting={overlay.deleting}
        taskActions={taskActions}
        courseFocus={nav.courseFocus}
        navigation={navigation}
        handlePaletteCourse={nav.handlePaletteCourse}
        handlePaletteMaterial={nav.handlePaletteMaterial}
        handlePaletteNotice={nav.handlePaletteNotice}
        handlePaletteExam={nav.handlePaletteExam}
        handleOpenActivity={nav.handleOpenActivity}
        handlePaletteTheme={shortcuts.handlePaletteTheme}
        onZoomIn={() => shortcuts.applyUiZoom((current) => current + UI_ZOOM_STEP)}
        onZoomOut={() => shortcuts.applyUiZoom((current) => current - UI_ZOOM_STEP)}
        onZoomReset={() => shortcuts.handleSetUiZoom(1)}
        handleChaoxingSync={runtime.handleChaoxingSync}
        handleSaveTask={mutations.handleSaveTask}
        handleTaskRefreshed={mutations.handleTaskRefreshed}
        handleDraftSummaryChange={mutations.handleDraftSummaryChange}
        handleSubmissionStaged={mutations.handleSubmissionStaged}
        refreshBootstrap={refreshBootstrap}
        confirmDelete={mutations.confirmDelete}
        unipusLogin={unipus.loginDialog}
        unipusLogout={unipus.logoutDialog}
        jwxtModals={jwxtModals}
        onOpenJwxtSettings={() => nav.setFocusJwxtSettings(true)}
        notify={overlay.notify}
      />
    </div>
  )
}
