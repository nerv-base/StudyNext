import type {
  BatchRetryResult,
  Course,
  Material,
  MaterialLocalFile,
  PortalDownload
} from '@shared/types'
import {
  chunkBatchRetryDownloadIds,
  mergeBatchRetryResults,
  planBatchMaterialDownload,
  type BatchDispatchFailure,
  type BatchTrackedItem,
  type BatchTransferSummary
} from '@shared/materials'
import { errorMessage } from '../../../lib/format'
import type { ToastKind } from '../../../components/ToastStack'
import { getStudyNextApi } from '@renderer/api/client'
import type { BatchSessionState } from '../types'

export interface DispatchMaterialTargetsDeps {
  downloadApi: ((id: string) => Promise<PortalDownload>) | undefined
  onRecordDownload?: ((download: PortalDownload) => void) | undefined
  onDownloadMaterial: (material: Material) => void
}

export interface DispatchedMaterialTargets {
  trackedDownloads: BatchTrackedItem[]
  dispatchFailed: BatchDispatchFailure[]
}

export async function dispatchMaterialTargets(
  targets: readonly Material[],
  { downloadApi, onRecordDownload, onDownloadMaterial }: DispatchMaterialTargetsDeps
): Promise<DispatchedMaterialTargets> {
  const trackedDownloads: BatchTrackedItem[] = []
  const dispatchFailed: BatchDispatchFailure[] = []
  for (const item of targets) {
    try {
      if (downloadApi) {
        const record = await downloadApi(item.id)
        if (record?.id) {
          onRecordDownload?.(record)
          trackedDownloads.push({
            downloadId: record.id,
            materialId: item.id,
            name: item.name
          })
        }
      } else {
        onDownloadMaterial(item)
      }
    } catch (error) {
      dispatchFailed.push({
        materialId: item.id,
        name: item.name,
        error: errorMessage(error)
      })
    }
  }
  return { trackedDownloads, dispatchFailed }
}

export interface BatchRetryTargets {
  transferRetryIds: string[]
  dispatchRetryMaterialIds: string[]
}

export function collectBatchRetryTargets(
  batchSummary: BatchTransferSummary,
  downloads: readonly PortalDownload[]
): BatchRetryTargets {
  const downloadsById = new Map(downloads.map((item) => [item.id, item]))
  const transferRetryIds = batchSummary.retryableTransferFailed
    .filter((item) => downloadsById.has(item.downloadId))
    .map((item) => item.downloadId)
  const clearedTransferMaterialIds = batchSummary.retryableTransferFailed
    .filter((item) => !downloadsById.has(item.downloadId))
    .map((item) => item.materialId)
  return {
    transferRetryIds,
    dispatchRetryMaterialIds: [
      ...batchSummary.retryableDispatchFailed.map((item) => item.materialId),
      ...clearedTransferMaterialIds
    ]
  }
}

export interface BatchRetryExecutionInput {
  course: Course
  allCourseMaterials: Material[]
  downloads: PortalDownload[]
  localFiles: readonly MaterialLocalFile[]
  notify: (kind: ToastKind, message: string) => void
  onRecordDownload?: ((download: PortalDownload) => void) | undefined
  onDownloadMaterial: (material: Material) => void
  isCurrent: () => boolean
  updateSession: (session: BatchSessionState) => void
}

export async function executeBatchRetryMaterials(
  {
    course,
    allCourseMaterials,
    downloads,
    localFiles,
    notify,
    onRecordDownload,
    onDownloadMaterial,
    isCurrent,
    updateSession
  }: BatchRetryExecutionInput,
  { transferRetryIds, dispatchRetryMaterialIds }: BatchRetryTargets
): Promise<void> {
  const nextTracked: BatchTrackedItem[] = []
  const nextDispatchFailed: BatchDispatchFailure[] = []
  const alreadyHandledMaterialIds = new Set<string>()
  let skippedCompletedCount = 0
  let skippedInProgressCount = 0

  // 1. Transfer failures still in queue: strictly go through main-process retryFailedDownloads()
  const batchRetryApi = getStudyNextApi()?.portal?.retryFailedDownloads
  if (transferRetryIds.length > 0 && batchRetryApi) {
    const retryResults: BatchRetryResult[] = []
    for (const chunk of chunkBatchRetryDownloadIds(transferRetryIds)) {
      retryResults.push(
        await batchRetryApi({
          courseId: course.id,
          downloadIds: chunk
        })
      )
    }
    const result = mergeBatchRetryResults(retryResults)
    const materialById = new Map(allCourseMaterials.map((item) => [item.id, item]))
    for (const started of result.startedItems) {
      if (started.materialId) alreadyHandledMaterialIds.add(started.materialId)
      nextTracked.push({
        downloadId: started.downloadId,
        materialId: started.materialId ?? started.downloadId,
        name:
          (started.materialId ? materialById.get(started.materialId)?.name : null) ??
          started.filename
      })
    }
    for (const fail of result.failed) {
      if (fail.materialId) alreadyHandledMaterialIds.add(fail.materialId)
      nextDispatchFailed.push({
        materialId: fail.materialId ?? fail.id,
        name: fail.filename,
        error: fail.error
      })
    }
    for (const skip of result.skipped) {
      if (skip.reason === 'already_local' || skip.reason === 'already_recovered') {
        skippedCompletedCount += 1
      } else if (skip.reason === 'in_progress') {
        skippedInProgressCount += 1
      }
    }
  }

  // 2. Dispatch failures (and cleared-queue failures): re-plan against current verified localFiles & downloads
  const remainingDispatchIds = dispatchRetryMaterialIds.filter(
    (id) => !alreadyHandledMaterialIds.has(id)
  )
  if (remainingDispatchIds.length > 0) {
    const plan = planBatchMaterialDownload(allCourseMaterials, remainingDispatchIds, downloads, {
      localFiles
    })
    skippedCompletedCount += plan.skippedCompleted.length
    skippedInProgressCount += plan.skippedInProgress.length
    const dispatched = await dispatchMaterialTargets(plan.toDownload, {
      downloadApi: getStudyNextApi()?.materials?.download,
      onRecordDownload,
      onDownloadMaterial
    })
    nextTracked.push(...dispatched.trackedDownloads)
    nextDispatchFailed.push(...dispatched.dispatchFailed)
  }

  if (!isCurrent()) return
  if (nextTracked.length === 0 && nextDispatchFailed.length === 0) {
    notify('info', '本批失败资料已恢复、已有可用本地副本或正在下载中，无需重复下载')
    return
  }

  updateSession({
    courseId: course.id,
    trackedDownloads: nextTracked,
    dispatchFailed: nextDispatchFailed,
    skippedCompletedCount,
    skippedInProgressCount
  })

  if (nextDispatchFailed.length === 0) {
    notify('info', `已重新发起 ${nextTracked.length} 项失败下载`)
  } else if (nextTracked.length > 0) {
    notify(
      'error',
      `已重试 ${nextTracked.length} 项，${nextDispatchFailed.length} 项发起失败：${nextDispatchFailed[0]?.error ?? ''}`
    )
  } else {
    notify('error', `重试发起失败：${nextDispatchFailed[0]?.error ?? '请检查登录状态'}`)
  }
}
