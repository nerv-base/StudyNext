import { useEffect, useMemo, useRef } from 'react'
import type { Course } from '@shared/types'
import { useCourseMaterialsController } from './CourseMaterialsTab'
import type { CourseWorkspaceProps, CourseWorkspaceTab } from './types'

interface UseCourseWorkspaceMaterialsInput {
  props: CourseWorkspaceProps
  activeCourse: Course | null
  activeCourseId: string | null
  readOnly: boolean
  clearAllFilters: () => void
  handleSelectCourse: (courseId: string) => void
  setShowDownloads: (open: boolean) => void
  setOverviewOpen: (open: boolean) => void
  setActiveTab: (tab: CourseWorkspaceTab) => void
}

export function useCourseWorkspaceMaterials({
  props,
  activeCourse,
  activeCourseId,
  readOnly,
  clearAllFilters,
  handleSelectCourse,
  setShowDownloads,
  setOverviewOpen,
  setActiveTab
}: UseCourseWorkspaceMaterialsInput) {
  const {
    courses,
    materials,
    focusMaterialId,
    selectedCourseId,
    onFocusMaterialHandled,
    onSelectCourse
  } = props

  const handleLocateDownloadedMaterial = (courseId: string, materialId: string): void => {
    setShowDownloads(false)
    clearAllFilters()
    handleSelectCourse(courseId)
    setOverviewOpen(false)
    setActiveTab('materials')
    materialsController.focusMaterial(materialId)
  }

  const materialsController = useCourseMaterialsController({
    readOnly: !(props.capabilities?.canDownload ?? !readOnly),
    course: activeCourse,
    materials: props.materials,
    downloads: props.downloads,
    localFiles: props.localFiles ?? [],
    notify: props.notify,
    onRecordDownload: props.onRecordDownload,
    onDownloadMaterial: props.onDownloadMaterial,
    onLocateMaterial: handleLocateDownloadedMaterial
  })

  // 一次性的资料精确定位：等课程切换与目录筛选就绪后，再聚焦并高亮目标行。
  const handledMaterialFocusRef = useRef<string | null>(null)
  useEffect(() => {
    if (!focusMaterialId) {
      handledMaterialFocusRef.current = null
      return
    }
    if (handledMaterialFocusRef.current === focusMaterialId) return
    const target = materials.find((item) => item.id === focusMaterialId)
    if (!target || !courses.some((course) => course.id === target.courseId)) {
      handledMaterialFocusRef.current = focusMaterialId
      onFocusMaterialHandled?.()
      return
    }
    if (selectedCourseId !== target.courseId) {
      clearAllFilters()
      setShowDownloads(false)
      onSelectCourse(target.courseId)
      return
    }
    if (activeCourseId !== target.courseId) return
    handledMaterialFocusRef.current = focusMaterialId
    setShowDownloads(false)
    setOverviewOpen(false)
    setActiveTab('materials')
    materialsController.focusMaterial(focusMaterialId)
    onFocusMaterialHandled?.()
  }, [
    activeCourseId,
    clearAllFilters,
    courses,
    focusMaterialId,
    materials,
    materialsController,
    onFocusMaterialHandled,
    onSelectCourse,
    selectedCourseId,
    setActiveTab,
    setOverviewOpen,
    setShowDownloads
  ])

  const downloadedMaterialIds = useMemo(() => {
    const ids = new Set<string>()
    for (const [id, state] of materialsController.downloadStateMap) {
      if (state.hasCompleted) ids.add(id)
    }
    return ids
  }, [materialsController.downloadStateMap])

  return { materialsController, handleLocateDownloadedMaterial, downloadedMaterialIds }
}
