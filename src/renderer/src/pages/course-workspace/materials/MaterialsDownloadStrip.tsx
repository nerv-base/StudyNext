import type { JSX } from 'react'
import { Download, RotateCcw, X } from 'lucide-react'
import { createModuleCx } from '../../../lib/css-modules'
import { Button } from '../../../ui/primitives'
import type { CourseMaterialsController } from '../types'
import styles from './CourseMaterials.module.css'

const cx = createModuleCx(styles)

export interface MaterialsDownloadStripProps {
  controller: CourseMaterialsController
  activeDownloads: number
  failedDownloads: number
  onOpenDownloadManager: () => void
}

export function MaterialsDownloadStrip({
  controller,
  activeDownloads,
  failedDownloads,
  onOpenDownloadManager
}: MaterialsDownloadStripProps): JSX.Element {
  const {
    downloadSummary,
    selectMode,
    batchDownloading,
    batchSession,
    batchSummary,
    batchPlan,
    selectedMaterialIds,
    visibleDownloadableMaterials,
    visibleUndownloadedMaterials
  } = controller

  return (
    <>
      {downloadSummary.total > 0 ||
      downloadSummary.downloadedMaterialCount > 0 ||
      activeDownloads > 0 ||
      failedDownloads > 0 ? (
        <div
          className={cx('materials-download-strip')}
          data-testid="materials-download-strip"
          role="status"
          aria-live="polite"
        >
          <span className={cx('materials-download-strip-text')}>
            {downloadSummary.active > 0
              ? `本课 ${downloadSummary.active} 项下载中`
              : downloadSummary.downloadedMaterialCount > 0
                ? `本课已下载 ${downloadSummary.downloadedMaterialCount} / ${downloadSummary.downloadableMaterialCount} 项资料`
                : '本课暂无本地已下载资料'}
            {downloadSummary.failed > 0 ? ` · ${downloadSummary.failed} 项失败或中断` : ''}
          </span>
          <button type="button" className="text-link" onClick={onOpenDownloadManager}>
            打开下载管理
            {activeDownloads > 0
              ? `（${activeDownloads} 进行中）`
              : failedDownloads > 0
                ? `（${failedDownloads} 失败）`
                : ''}
          </button>
        </div>
      ) : null}
      {batchSummary && batchSession ? (
        <div
          className={cx(
            'materials-batch-summary',
            batchSummary.retryableFailedMaterialIds.length > 0 && 'has-failure'
          )}
          role="region"
          aria-label="批量下载结果"
        >
          <div className={cx('materials-batch-summary-main')}>
            <strong>
              {!batchSummary.isSettled
                ? `本批次传输中：已完成 ${batchSummary.succeeded.length}，进行中 ${batchSummary.transferring.length}`
                : batchSummary.cleared.length > 0 &&
                    batchSummary.succeeded.length === 0 &&
                    batchSummary.allFailedMaterialIds.length === 0
                  ? `本批次记录已清理（${batchSummary.cleared.length} 项）`
                  : batchSummary.allFailedMaterialIds.length > 0
                    ? `本批次结束：成功 ${batchSummary.succeeded.length} 项`
                    : `本批次已完成：成功下载 ${batchSummary.succeeded.length} 项`}
            </strong>
            {batchSummary.dispatchFailed.length > 0 ? (
              <span className={cx('batch-summary-error')}>
                发起失败 {batchSummary.dispatchFailed.length} 项（
                {batchSummary.dispatchFailed.map((item) => item.name).join('、')}）
              </span>
            ) : null}
            {batchSummary.transferFailed.length > 0 ? (
              <span className={cx('batch-summary-error')}>
                传输失败 {batchSummary.transferFailed.length} 项（
                {batchSummary.transferFailed.map((item) => item.name).join('、')}）
              </span>
            ) : null}
            {batchSummary.cancelled.length > 0 ? (
              <span>已取消 {batchSummary.cancelled.length} 项</span>
            ) : null}
            {batchSummary.cleared.length > 0 ? (
              <span>记录已清理 {batchSummary.cleared.length} 项</span>
            ) : null}
            {batchSummary.allFailedMaterialIds.length > 0 &&
            batchSummary.retryableFailedMaterialIds.length === 0 ? (
              <span>原失败项已恢复或正在下载</span>
            ) : null}
            {batchSession.skippedCompletedCount > 0 ? (
              <span>已跳过 {batchSession.skippedCompletedCount} 项已有本地副本</span>
            ) : null}
          </div>
          <div className={cx('materials-batch-summary-actions')}>
            {batchSummary.retryableFailedMaterialIds.length > 0 ? (
              <>
                <button
                  type="button"
                  className={cx('rail-pill')}
                  onClick={() =>
                    controller.onSelectFailedMaterials(batchSummary.retryableFailedMaterialIds)
                  }
                >
                  选中失败项 ({batchSummary.retryableFailedMaterialIds.length})
                </button>
                <button
                  type="button"
                  className={cx('rail-pill', 'active')}
                  disabled={batchDownloading}
                  onClick={() => void controller.onRetryBatchFailed()}
                >
                  <RotateCcw size={11} /> 重试本批失败 (
                  {batchSummary.retryableFailedMaterialIds.length})
                </button>
              </>
            ) : null}
            <button
              type="button"
              className={cx('course-rail-clear')}
              aria-label="关闭批次结果提示"
              onClick={controller.onCloseBatchSummary}
            >
              <X size={12} />
            </button>
          </div>
        </div>
      ) : null}
      {selectMode ? (
        <div className={cx('materials-batch-bar')} role="region" aria-label="批量下载工具栏">
          <div className={cx('materials-batch-info')}>
            <strong>已选 {selectedMaterialIds.size} 项</strong>
            {batchPlan.skippedCompleted.length > 0 ? (
              <span>其中 {batchPlan.skippedCompleted.length} 项已下载（默认跳过防重复）</span>
            ) : null}
            {batchPlan.skippedInProgress.length > 0 ? (
              <span>{batchPlan.skippedInProgress.length} 项下载中</span>
            ) : null}
          </div>
          <div className={cx('materials-batch-actions')}>
            <button
              type="button"
              className={cx('rail-pill')}
              disabled={visibleUndownloadedMaterials.length === 0}
              onClick={() =>
                controller.onSelectMaterials(visibleUndownloadedMaterials.map((item) => item.id))
              }
            >
              全选未下载 ({visibleUndownloadedMaterials.length})
            </button>
            <button
              type="button"
              className={cx('rail-pill')}
              disabled={visibleDownloadableMaterials.length === 0}
              onClick={() =>
                controller.onSelectMaterials(visibleDownloadableMaterials.map((item) => item.id))
              }
            >
              全选可下载 ({visibleDownloadableMaterials.length})
            </button>
            {selectedMaterialIds.size > 0 ? (
              <button
                type="button"
                className={cx('rail-pill')}
                onClick={controller.onClearSelection}
              >
                清空
              </button>
            ) : null}
            {batchPlan.toDownload.length > 0 ? (
              <Button
                variant="primary"
                size="sm"
                disabled={batchDownloading}
                onClick={() => void controller.onBatchDownload(false)}
              >
                <Download size={12} />
                {batchDownloading ? '正在发起…' : `批量下载 (${batchPlan.toDownload.length})`}
              </Button>
            ) : batchPlan.skippedCompleted.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={batchDownloading}
                onClick={() => void controller.onBatchDownload(true)}
              >
                <RotateCcw size={12} />
                {batchDownloading
                  ? '正在发起…'
                  : `重新下载所选 (${batchPlan.skippedCompleted.length})`}
              </Button>
            ) : (
              <Button variant="secondary" size="sm" disabled>
                <Download size={12} /> 请先选择资料
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </>
  )
}
