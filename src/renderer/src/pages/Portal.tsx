import type { JSX } from 'react'
import { createModuleCx } from '../lib/css-modules'
import portalStyles from './Portal.module.css'
import { PortalBanners } from './portal/PortalBanners'
import { PortalDownloadsDrawer, PortalPlaceholder, PortalToolsDrawer } from './portal/PortalDrawer'
import { PortalToolbar } from './portal/PortalToolbar'
import { usePortalController, type PortalProps } from './portal/use-portal-controller'

export type { PortalProps }

const portalCx = createModuleCx(portalStyles)

export function Portal(props: PortalProps): JSX.Element {
  const {
    readOnly = false,
    unipusConnected = false,
    stagedBanner = null,
    onDismissStagedBanner,
    verificationBanner = null,
    onDismissVerificationBanner,
    onRetrySyncFromVerification,
    onOpenAccountSettings,
    notify
  } = props
  const controller = usePortalController(props)
  const {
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
  } = controller

  return (
    <div className={`studio-portal ${portalCx('studio-portal')}`} data-testid="portal-root">
      <PortalToolbar
        state={state}
        security={security}
        isUnipus={isUnipus}
        isLoading={isLoading}
        active={active}
        busy={busy}
        loginLabel={loginLabel}
        cleanUrl={cleanUrl}
        platformLabel={platformLabel}
        showDownloads={showDownloads}
        showTools={showTools}
        activeDownloadCount={activeDownloadCount}
        unipusConnected={unipusConnected}
        onOpenAccountSettings={onOpenAccountSettings}
        onClose={handleClose}
        onBack={back}
        onForward={forward}
        onReload={reload}
        onOpenPlatform={openEntryById}
        onToggleDownloads={toggleDownloads}
        onToggleTools={toggleTools}
        onOpenInBrowser={openInitialInBrowser}
      />

      <PortalBanners
        stagedBanner={stagedBanner}
        onDismissStagedBanner={onDismissStagedBanner}
        verificationBanner={verificationBanner}
        onDismissVerificationBanner={onDismissVerificationBanner}
        onRetrySyncFromVerification={onRetrySyncFromVerification}
        onOpenCoursesEntry={() => openEntryById('entry-courses')}
        uploadStatus={uploadStatus}
        stateError={state.error}
        stateStatus={state.state}
        platformLabel={platformLabel}
        busy={busy}
        onOpenInitialInBrowser={openInitialInBrowser}
      />

      {showDownloads ? (
        <PortalDownloadsDrawer
          api={api}
          downloads={downloads}
          activeDownloadCount={activeDownloadCount}
          readOnly={readOnly}
          notify={notify}
          refreshDownloads={refreshDownloads}
          onClose={closeDownloads}
        />
      ) : null}

      {showTools ? (
        <PortalToolsDrawer
          isUnipus={isUnipus}
          security={security}
          platformLabel={platformLabel}
          readOnly={readOnly}
          busy={busy}
          confirmClear={confirmClear}
          setConfirmClear={setConfirmClear}
          onLogout={runLogout}
          onClose={closeTools}
          visibleEntries={visibleEntries}
          activeEntryId={state.entryId}
          onOpenEntry={openEntry}
          navigationLog={state.navigationLog}
          onClearNavigationLog={clearNavigationLog}
        />
      ) : null}

      <PortalPlaceholder
        stageRef={stageRef}
        activeEntryLabel={activeEntry?.label}
        title={state.title}
        platformLabel={platformLabel}
        isLoading={isLoading}
      />
    </div>
  )
}
