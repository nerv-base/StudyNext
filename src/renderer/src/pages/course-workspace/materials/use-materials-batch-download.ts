import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react'
import type { Course, Material, MaterialLocalFile, PortalDownload } from '@shared/types'
import {
  planBatchMaterialDownload,
  summarizeBatchTransferSession,
  type BatchDispatchFailure,
  type BatchTrackedItem,
  type BatchTransferSummary
} from '@shared/materials'
import { errorMessage } from '../../../lib/format'
import type { ToastKind } from '../../../components/ToastStack'
import { getStudyNextApi } from '@renderer/api/client'
import type { BatchSessionState } from '../types'
import {
  collectBatchRetryTargets,
  dispatchMaterialTargets,
  executeBatchRetryMaterials
} from './batch-download-executor'

export interface UseMaterialsBatchDownloadInput {
  readOnly: boolean
  course: Course | null
  allCourseMaterials: Material[]
  downloads: PortalDownload[]
  localFiles: readonly MaterialLocalFile[]
  selectedMaterialIds: ReadonlySet<string>
  visibleUndownloadedMaterials: Material[]
  notify: (kind: ToastKind, message: string) => void
  onRecordDownload?: ((download: PortalDownload) => void) | undefined
  onDownloadMaterial: (material: Material) => void
  setSelectMode: Dispatch<SetStateAction<boolean>>
  setSelectedMaterialIds: Dispatch<SetStateAction<Set<string>>>
}

export interface MaterialsBatchDownloadState {
  batchDownloading: boolean
  batchSession: BatchSessionState | null
  batchSummary: BatchTransferSummary | null
  onBatchDownload: (includeCompleted?: boolean) => Promise<void>
  onRetryBatchFailed: () => Promise<void>
  onCloseBatchSummary: () => void
  onDownloadCurrentFolderUndownloaded: () => Promise<void>
}

export function useMaterialsBatchDownload({
  readOnly,
  course,
  allCourseMaterials,
  downloads,
  localFiles,
  selectedMaterialIds,
  visibleUndownloadedMaterials,
  notify,
  onRecordDownload,
  onDownloadMaterial,
  setSelectMode,
  setSelectedMaterialIds
}: UseMaterialsBatchDownloadInput): MaterialsBatchDownloadState {
  const [batchDownloading, setBatchDownloading] = useState(false)
  const [batchSession, setBatchSession] = useState<BatchSessionState | null>(null)

  const courseId = course?.id ?? null
  const batchIdRef = useRef(0)
  const batchInFlightRef = useRef(false)
  const materialsCourseRef = useRef(courseId)
  useLayoutEffect(() => {
    materialsCourseRef.current = courseId
    batchInFlightRef.current = false
    setBatchDownloading(false)
    setBatchSession(null)
    return () => {
      batchIdRef.current += 1
    }
  }, [courseId])
  const beginBatch = (owner: string): (() => boolean) => {
    const id = ++batchIdRef.current
    batchInFlightRef.current = true
    setBatchDownloading(true)
    return () => id === batchIdRef.current && owner === materialsCourseRef.current
  }
  const finishBatch = (isCurrent: () => boolean): void => {
    if (!isCurrent()) return
    batchInFlightRef.current = false
    setBatchDownloading(false)
  }

  // Preserve observed terminal states on batch-tracked downloads so clearing the queue
  // never causes completed/failed/cancelled items to regress back to transferring.
  useEffect(() => {
    if (!batchSession || batchSession.trackedDownloads.length === 0) return
    const byId = new Map(downloads.map((item) => [item.id, item]))
    let changed = false
    const updatedTracked = batchSession.trackedDownloads.map((entry) => {
      const record = byId.get(entry.downloadId)
      if (!record || record.state === 'progressing') return entry
      if (entry.terminalState === record.state) return entry
      changed = true
      return { ...entry, terminalState: record.state }
    })
    if (changed) {
      setBatchSession((prev) => (prev ? { ...prev, trackedDownloads: updatedTracked } : prev))
    }
  }, [batchSession, downloads])

  const activeBatchSummary = useMemo(() => {
    if (!batchSession || !course || batchSession.courseId !== course.id) return null
    return summarizeBatchTransferSession(
      batchSession.trackedDownloads,
      batchSession.dispatchFailed,
      downloads,
      {
        courseId: course.id,
        materials: allCourseMaterials,
        localFiles
      }
    )
  }, [batchSession, course, allCourseMaterials, downloads, localFiles])

  const dispatchBatchMaterials = async (
    targets: Material[],
    meta: { skippedCompletedCount: number; skippedInProgressCount: number }
  ): Promise<void> => {
    if (readOnly || !course || targets.length === 0 || batchInFlightRef.current) return
    const isCurrent = beginBatch(course.id)
    try {
      const { trackedDownloads, dispatchFailed } = await dispatchMaterialTargets(targets, {
        downloadApi: getStudyNextApi()?.materials?.download,
        onRecordDownload,
        onDownloadMaterial
      })

      if (!isCurrent()) return
      setBatchSession({
        courseId: course.id,
        trackedDownloads,
        dispatchFailed,
        skippedCompletedCount: meta.skippedCompletedCount,
        skippedInProgressCount: meta.skippedInProgressCount
      })

      const skippedParts: string[] = []
      if (meta.skippedCompletedCount > 0) {
        skippedParts.push(`跳过 ${meta.skippedCompletedCount} 项已下载`)
      }
      if (meta.skippedInProgressCount > 0) {
        skippedParts.push(`跳过 ${meta.skippedInProgressCount} 项下载中`)
      }
      const skipSuffix = skippedParts.length > 0 ? `（${skippedParts.join('，')}）` : ''
      if (dispatchFailed.length === 0) {
        notify(
          'info',
          `已提交 ${trackedDownloads.length || targets.length} 项资料至下载队列${skipSuffix}，实时传输结果见下方批次状态`
        )
        setSelectedMaterialIds(new Set())
        setSelectMode(false)
      } else if (trackedDownloads.length > 0) {
        notify(
          'error',
          `已提交 ${trackedDownloads.length} 项至下载队列，${dispatchFailed.length} 项发起失败：${dispatchFailed[0]?.error ?? '请检查登录状态'}`
        )
        setSelectedMaterialIds(new Set(dispatchFailed.map((item) => item.materialId)))
      } else {
        notify(
          'error',
          `批量下载发起失败（${dispatchFailed.length} 项）：${dispatchFailed[0]?.error ?? '请检查登录状态'}`
        )
        setSelectedMaterialIds(new Set(dispatchFailed.map((item) => item.materialId)))
      }
    } finally {
      finishBatch(isCurrent)
    }
  }

  const handleBatchDownload = async (includeCompleted = false): Promise<void> => {
    if (batchDownloading) return
    const plan = planBatchMaterialDownload(allCourseMaterials, selectedMaterialIds, downloads, {
      includeCompleted,
      localFiles
    })
    if (plan.toDownload.length === 0) {
      if (plan.skippedInProgress.length > 0) {
        notify('info', '所选资料均已在下载队列中')
      } else if (plan.skippedCompleted.length > 0) {
        notify('info', '所选资料均已有可用本地副本，可直接打开或点击「重新下载所选」')
      }
      return
    }
    await dispatchBatchMaterials(plan.toDownload, {
      skippedCompletedCount: includeCompleted ? 0 : plan.skippedCompleted.length,
      skippedInProgressCount: plan.skippedInProgress.length
    })
  }

  const handleRetryBatchFailed = async (): Promise<void> => {
    if (readOnly || !course || !activeBatchSummary || batchInFlightRef.current) return
    const targets = collectBatchRetryTargets(activeBatchSummary, downloads)
    if (targets.transferRetryIds.length === 0 && targets.dispatchRetryMaterialIds.length === 0) {
      notify('info', '本批失败资料已恢复、已有可用本地副本或正在下载中，无需重复下载')
      return
    }

    const isCurrent = beginBatch(course.id)
    try {
      await executeBatchRetryMaterials(
        {
          course,
          allCourseMaterials,
          downloads,
          localFiles,
          notify,
          onRecordDownload,
          onDownloadMaterial,
          isCurrent,
          updateSession: setBatchSession
        },
        targets
      )
    } catch (error) {
      if (isCurrent()) notify('error', errorMessage(error))
    } finally {
      finishBatch(isCurrent)
    }
  }

  const handleDownloadCurrentFolderUndownloaded = async (): Promise<void> => {
    if (
      readOnly ||
      !course ||
      batchInFlightRef.current ||
      visibleUndownloadedMaterials.length === 0
    )
      return
    const downloadBatchApi = getStudyNextApi()?.materials?.downloadBatch
    if (!downloadBatchApi) {
      await dispatchBatchMaterials(visibleUndownloadedMaterials, {
        skippedCompletedCount: 0,
        skippedInProgressCount: 0
      })
      return
    }
    const isCurrent = beginBatch(course.id)
    try {
      const targetIds = visibleUndownloadedMaterials.map((item) => item.id)
      const MAX_BATCH_IDS = 50
      const startedAll: Array<{ materialId: string; downloadId: string; filename: string }> = []
      const failedAll: Array<{ materialId: string; name: string; error: string }> = []
      const skippedAll: Array<{ materialId: string; reason: string }> = []

      // 严格按当前筛选后可见的未下载资料 ID 分批提交，避免搜索过滤时误下载无关文件。
      for (let offset = 0; offset < targetIds.length; offset += MAX_BATCH_IDS) {
        const chunk = targetIds.slice(offset, offset + MAX_BATCH_IDS)
        const batchResult = await downloadBatchApi({
          courseId: course.id,
          materialIds: chunk
        })
        startedAll.push(...batchResult.started)
        failedAll.push(...batchResult.failed)
        skippedAll.push(...batchResult.skipped)
      }

      const materialById = new Map(allCourseMaterials.map((item) => [item.id, item]))
      // 主进程会为每项下载推送事件；这里只补齐 App 尚未知晓的记录，
      // 避免用较旧的快照覆盖更晚到达的进度/完成状态。
      const knownDownloadIds = new Set(downloads.map((item) => item.id))
      let records: PortalDownload[] = []
      try {
        records = (await getStudyNextApi()?.portal?.downloads?.()) ?? []
      } catch {
        records = []
      }
      const recordById = new Map(records.map((item) => [item.id, item]))
      const trackedDownloads: BatchTrackedItem[] = []
      for (const item of startedAll) {
        const record = recordById.get(item.downloadId)
        if (record && !knownDownloadIds.has(record.id)) onRecordDownload?.(record)
        trackedDownloads.push({
          downloadId: item.downloadId,
          materialId: item.materialId,
          name: materialById.get(item.materialId)?.name ?? item.filename
        })
      }
      const dispatchFailed: BatchDispatchFailure[] = failedAll.map((item) => ({
        materialId: item.materialId,
        name: item.name,
        error: item.error
      }))
      let skippedCompletedCount = 0
      let skippedInProgressCount = 0
      for (const item of skippedAll) {
        if (item.reason === 'already_local') skippedCompletedCount += 1
        else if (item.reason === 'in_progress') skippedInProgressCount += 1
      }
      if (!isCurrent()) return
      if (trackedDownloads.length === 0 && dispatchFailed.length === 0) {
        notify('info', '当前目录没有需要下载的资料')
        return
      }
      setBatchSession({
        courseId: course.id,
        trackedDownloads,
        dispatchFailed,
        skippedCompletedCount,
        skippedInProgressCount
      })
      const skippedParts: string[] = []
      if (skippedCompletedCount > 0) skippedParts.push(`跳过 ${skippedCompletedCount} 项已下载`)
      if (skippedInProgressCount > 0) skippedParts.push(`跳过 ${skippedInProgressCount} 项下载中`)
      const skipSuffix = skippedParts.length > 0 ? `（${skippedParts.join('，')}）` : ''
      if (dispatchFailed.length === 0) {
        notify(
          'info',
          `已提交 ${trackedDownloads.length} 项资料至下载队列${skipSuffix}，实时传输结果见下方批次状态`
        )
      } else if (trackedDownloads.length > 0) {
        notify(
          'error',
          `已提交 ${trackedDownloads.length} 项至下载队列，${dispatchFailed.length} 项发起失败：${dispatchFailed[0]?.error ?? '请检查登录状态'}`
        )
      } else {
        notify(
          'error',
          `批量下载发起失败（${dispatchFailed.length} 项）：${dispatchFailed[0]?.error ?? '请检查登录状态'}`
        )
      }
    } catch (error) {
      if (isCurrent()) notify('error', errorMessage(error))
    } finally {
      finishBatch(isCurrent)
    }
  }

  return {
    batchDownloading,
    batchSession,
    batchSummary: activeBatchSummary,
    onBatchDownload: handleBatchDownload,
    onRetryBatchFailed: handleRetryBatchFailed,
    onCloseBatchSummary: () => setBatchSession(null),
    onDownloadCurrentFolderUndownloaded: handleDownloadCurrentFolderUndownloaded
  }
}
