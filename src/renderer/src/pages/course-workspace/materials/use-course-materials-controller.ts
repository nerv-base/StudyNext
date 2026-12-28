import { useEffect, useMemo, useRef, useState } from 'react'
import {
  canDownloadMaterial,
  filterCourseMaterials,
  filterMaterialsInFolder,
  listMaterialFolders,
  normalizeMaterialFolderPath,
  planBatchMaterialDownload,
  resolveMaterialDownloadState,
  summarizeCourseDownloads,
  type MaterialDownloadState
} from '@shared/materials'
import type { CourseMaterialsController, UseCourseMaterialsControllerInput } from '../types'
import { useMaterialsBatchDownload } from './use-materials-batch-download'

export function useCourseMaterialsController({
  readOnly = false,
  course,
  materials,
  downloads,
  localFiles,
  notify,
  onRecordDownload,
  onDownloadMaterial,
  onLocateMaterial
}: UseCourseMaterialsControllerInput): CourseMaterialsController {
  const [query, setQuery] = useState('')
  const [folderPath, setFolderPath] = useState('')
  const [kindFilter, setKindFilter] = useState<'all' | 'file' | 'folder' | 'link'>('all')
  const [downloadFilter, setDownloadFilter] = useState<'all' | 'downloaded' | 'undownloaded'>('all')
  const [selectMode, setSelectMode] = useState(false)
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<Set<string>>(() => new Set())
  const [focusedMaterialId, setFocusedMaterialId] = useState<string | null>(null)
  const materialFocusTimerRef = useRef<number | null>(null)

  const courseId = course?.id ?? null

  useEffect(() => {
    setQuery('')
    setFolderPath('')
    setKindFilter('all')
    setDownloadFilter('all')
    setSelectMode(false)
    setSelectedMaterialIds(new Set())
  }, [courseId])

  useEffect(() => {
    return () => {
      if (materialFocusTimerRef.current !== null) {
        window.clearTimeout(materialFocusTimerRef.current)
        materialFocusTimerRef.current = null
      }
    }
  }, [])

  const allCourseMaterials = useMemo(() => {
    if (!course) return []
    return filterCourseMaterials(materials, course.id)
  }, [course, materials])

  const courseHasFolders = useMemo(
    () => allCourseMaterials.some((item) => Boolean(item.folderPath?.trim())),
    [allCourseMaterials]
  )

  const materialSubFolders = useMemo(
    () => (courseHasFolders ? listMaterialFolders(allCourseMaterials, folderPath) : []),
    [allCourseMaterials, courseHasFolders, folderPath]
  )

  const materialKindCounts = useMemo(() => {
    let file = 0
    let folder = 0
    let link = 0
    for (const item of allCourseMaterials) {
      if (item.kind === 'folder') folder += 1
      else if (item.kind === 'link') link += 1
      else file += 1
    }
    return { file, folder, link, activeKinds: [file, folder, link].filter((n) => n > 0).length }
  }, [allCourseMaterials])

  const materialDownloadStateMap = useMemo(() => {
    const map = new Map<string, MaterialDownloadState>()
    for (const item of allCourseMaterials) {
      map.set(item.id, resolveMaterialDownloadState(item, downloads, localFiles))
    }
    return map
  }, [allCourseMaterials, downloads, localFiles])

  const courseDownloadSummary = useMemo(
    () => summarizeCourseDownloads(allCourseMaterials, downloads, localFiles),
    [allCourseMaterials, downloads, localFiles]
  )

  const courseMaterials = useMemo(() => {
    if (!course) return []
    const base = filterCourseMaterials(materials, course.id, {
      query,
      kind: kindFilter,
      downloadStatus: downloadFilter,
      downloads,
      localFiles
    })
    if (!courseHasFolders || !folderPath) return base
    return filterMaterialsInFolder(base, folderPath, query.trim() || null)
  }, [
    course,
    courseHasFolders,
    downloadFilter,
    downloads,
    folderPath,
    kindFilter,
    localFiles,
    materials,
    query
  ])

  const visibleDownloadableMaterials = useMemo(
    () => (readOnly ? [] : courseMaterials.filter((item) => canDownloadMaterial(item))),
    [courseMaterials, readOnly]
  )

  const visibleUndownloadedMaterials = useMemo(
    () =>
      visibleDownloadableMaterials.filter((item) => {
        const state = materialDownloadStateMap.get(item.id)
        return !state?.hasCompleted && !state?.isDownloading
      }),
    [materialDownloadStateMap, visibleDownloadableMaterials]
  )

  const batchPlan = useMemo(
    () =>
      planBatchMaterialDownload(allCourseMaterials, selectedMaterialIds, downloads, {
        localFiles
      }),
    [allCourseMaterials, downloads, localFiles, selectedMaterialIds]
  )

  const {
    batchDownloading,
    batchSession,
    batchSummary: activeBatchSummary,
    onBatchDownload: handleBatchDownload,
    onRetryBatchFailed: handleRetryBatchFailed,
    onCloseBatchSummary,
    onDownloadCurrentFolderUndownloaded: handleDownloadCurrentFolderUndownloaded
  } = useMaterialsBatchDownload({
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
  })

  const toggleMaterialSelected = (materialId: string): void => {
    setSelectedMaterialIds((prev) => {
      const next = new Set(prev)
      if (next.has(materialId)) next.delete(materialId)
      else next.add(materialId)
      return next
    })
  }

  const focusMaterial = (materialId: string): void => {
    const target =
      allCourseMaterials.find((item) => item.id === materialId) ??
      materials.find((item) => item.id === materialId)
    if (target && (!course || target.courseId === course.id)) {
      // 目标资料可能位于嵌套目录，先切换目录，否则筛选后行不可见。
      setFolderPath(normalizeMaterialFolderPath(target.folderPath ?? ''))
    }
    setQuery('')
    setKindFilter('all')
    setDownloadFilter('all')
    setFocusedMaterialId(materialId)
    if (materialFocusTimerRef.current !== null) {
      window.clearTimeout(materialFocusTimerRef.current)
    }
    materialFocusTimerRef.current = window.setTimeout(() => {
      setFocusedMaterialId(null)
      materialFocusTimerRef.current = null
    }, 2600)
    // 目录切换后需要先完成一次渲染，再滚动到目标行。
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const row = document.querySelector<HTMLElement>(
          `.materials-item[data-material-id=${CSS.escape(materialId)}]`
        )
        row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      })
    })
  }

  const selectFailedMaterials = (materialIds: readonly string[]): void => {
    setSelectMode(true)
    setSelectedMaterialIds(new Set(materialIds))
    const firstFailedId = materialIds[0]
    if (firstFailedId && course) {
      onLocateMaterial(course.id, firstFailedId)
    }
  }

  return {
    query,
    folderPath,
    kindFilter,
    downloadFilter,
    selectMode,
    selectedMaterialIds,
    batchDownloading,
    batchSession,
    batchSummary: activeBatchSummary,
    batchPlan,
    allCourseMaterials,
    courseMaterials,
    visibleDownloadableMaterials,
    visibleUndownloadedMaterials,
    kindCounts: materialKindCounts,
    hasFolders: courseHasFolders,
    subFolders: materialSubFolders,
    downloadSummary: courseDownloadSummary,
    downloadStateMap: materialDownloadStateMap,
    focusedMaterialId,
    onQueryChange: setQuery,
    onFolderPathChange: setFolderPath,
    onKindFilterChange: setKindFilter,
    onDownloadFilterChange: setDownloadFilter,
    onToggleSelectMode: () =>
      setSelectMode((open) => {
        if (open) setSelectedMaterialIds(new Set())
        return !open
      }),
    onToggleSelected: toggleMaterialSelected,
    onSelectMaterials: (ids) => setSelectedMaterialIds(new Set(ids)),
    onClearSelection: () => setSelectedMaterialIds(new Set()),
    onBatchDownload: handleBatchDownload,
    onRetryBatchFailed: handleRetryBatchFailed,
    onSelectFailedMaterials: selectFailedMaterials,
    onCloseBatchSummary,
    onDownloadCurrentFolderUndownloaded: handleDownloadCurrentFolderUndownloaded,
    focusMaterial
  }
}
