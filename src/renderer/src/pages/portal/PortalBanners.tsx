import type { JSX } from 'react'
import { AlertTriangle, CheckCircle2, LockKeyhole, UploadCloud, X } from 'lucide-react'
import type { PortalState, PortalUploadEvent } from '@shared/types'
import { PortalVerificationBanner } from '../../components/PortalVerificationBanner'
import type { PortalVerificationBanner as PortalVerificationBannerState } from '../../hooks/usePortalAndDownloads'
import { createModuleCx } from '../../lib/css-modules'
import portalStyles from '../Portal.module.css'
import drawerStyles from './PortalDrawer.module.css'
import type { PortalStagedBannerState } from './use-portal-controller'

const portalCx = createModuleCx(portalStyles)
const drawerCx = createModuleCx(drawerStyles)

export interface PortalStagedBannerProps {
  banner: PortalStagedBannerState
  platformLabel: string
  onDismiss?: (() => void) | undefined
}

export function PortalStagedBanner({
  banner,
  platformLabel,
  onDismiss
}: PortalStagedBannerProps): JSX.Element {
  const failedFiles = banner.failedFiles ?? []
  const warnings = banner.warnings ?? []
  const hasIssues = failedFiles.length > 0 || warnings.length > 0
  const isWarning = banner.tone === 'warning' || hasIssues

  return (
    <div
      className={drawerCx('portal-staged-banner', isWarning && 'is-warning')}
      data-testid="portal-staged-banner"
      role={isWarning ? 'alert' : 'status'}
      aria-live="polite"
    >
      <div className={drawerCx('portal-staged-banner-main')}>
        {isWarning ? (
          <AlertTriangle size={15} aria-hidden="true" />
        ) : (
          <CheckCircle2 size={15} aria-hidden="true" />
        )}
        <span>
          <strong>
            {isWarning ? '已部分填入' : '已填入'}「{banner.taskTitle}」提交区
            {banner.cloudDraftSaved ? '并暂时保存' : ''}（未提交）
          </strong>{' '}
          {banner.message}
          {banner.failedCount > 0 ? ` — 其中 ${banner.failedCount} 个附件未能上传。` : ' —'}{' '}
          请核对下方正文与附件无误后，手动点击{platformLabel}页面的「提交」按钮。
        </span>
      </div>

      {onDismiss ? (
        <button
          type="button"
          className={drawerCx('portal-staged-banner-close')}
          aria-label="关闭提交准备提示"
          onClick={onDismiss}
        >
          <X size={13} />
        </button>
      ) : null}

      {hasIssues ? (
        <div className={drawerCx('portal-staged-banner-detail')}>
          {failedFiles.length > 0 ? (
            <ul className={drawerCx('portal-staged-banner-failures')}>
              {failedFiles.map((file, idx) => (
                <li key={`staged-failure-${idx}-${file.name}`}>
                  <span className={drawerCx('portal-staged-banner-file')}>{file.name}</span>
                  <span className={drawerCx('portal-staged-banner-reason')}>{file.reason}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {warnings.length > 0 ? (
            <div className={drawerCx('portal-staged-banner-warnings')}>
              {warnings.map((warning, idx) => (
                <span key={`staged-warning-${idx}`}>· {warning}</span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export interface PortalBannersProps {
  stagedBanner: PortalStagedBannerState | null | undefined
  onDismissStagedBanner?: (() => void) | undefined
  verificationBanner: PortalVerificationBannerState | null | undefined
  onDismissVerificationBanner?: (() => void) | undefined
  onRetrySyncFromVerification?: (() => void) | undefined
  onOpenCoursesEntry: () => void
  uploadStatus: PortalUploadEvent | null
  stateError: string | null
  stateStatus: PortalState['state']
  platformLabel: string
  busy: boolean
  onOpenInitialInBrowser: () => void
}

export function PortalBanners({
  stagedBanner,
  onDismissStagedBanner,
  verificationBanner,
  onDismissVerificationBanner,
  onRetrySyncFromVerification,
  onOpenCoursesEntry,
  uploadStatus,
  stateError,
  stateStatus,
  platformLabel,
  busy,
  onOpenInitialInBrowser
}: PortalBannersProps): JSX.Element {
  return (
    <>
      {stagedBanner ? (
        <PortalStagedBanner
          banner={stagedBanner}
          platformLabel={platformLabel}
          onDismiss={onDismissStagedBanner}
        />
      ) : null}

      {verificationBanner ? (
        <PortalVerificationBanner
          banner={verificationBanner}
          onRetrySync={() => onRetrySyncFromVerification?.()}
          onOpenCoursesEntry={onOpenCoursesEntry}
          onDismiss={() => onDismissVerificationBanner?.()}
          busy={busy}
        />
      ) : null}

      {uploadStatus ? (
        <div className={drawerCx('studio-portal-banner', uploadStatus.state)}>
          <UploadCloud size={14} />
          <span>
            <strong>
              {uploadStatus.state === 'started'
                ? '附件上传中'
                : uploadStatus.state === 'completed'
                  ? '附件上传成功'
                  : '附件上传失败'}
            </strong>{' '}
            {uploadStatus.message}
          </span>
        </div>
      ) : null}

      {stateError ? (
        <div
          className={drawerCx(
            'studio-portal-banner',
            (stateStatus === 'error' || stateStatus === 'blocked') && 'error'
          )}
        >
          <LockKeyhole size={14} />
          <span>
            {stateStatus === 'blocked' ? (
              <strong>已阻止不安全跳转：</strong>
            ) : stateStatus === 'error' ? (
              <strong>官方页面未能完成加载：</strong>
            ) : null}
            {stateError}
          </span>
          {stateStatus === 'error' ? (
            <button
              type="button"
              className={portalCx('studio-action-pill')}
              onClick={onOpenInitialInBrowser}
            >
              改用系统浏览器
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
