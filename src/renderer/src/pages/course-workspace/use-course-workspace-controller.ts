import { useCallback, useEffect, useRef, useState } from 'react'
import type { Chapter, Course, StudyNoteKind, StudyPoint } from '@shared/types'
import {
  parseStudyResumeStorage,
  STUDY_RESUME_STORAGE_KEY,
  upsertStudyResumeRecord,
  type ChapterFilterMode,
  type ChapterOfficialDestination,
  type StudyResumeMap
} from '@shared/course-workflow'
import { dataSourceLabel } from '@shared/platform-connector'
import { getStudyNextApi } from '@renderer/api/client'
import { errorMessage } from '../../lib/format'
import { DEFAULT_SOURCE_FILTER, type SourceFilter } from '../../lib/platform-filter'
import type { CourseTaskFilter, CourseWorkspaceProps, CourseWorkspaceTab } from './types'
import { useCourseWorkspaceData } from './use-course-workspace-data'
import { useCourseWorkspaceMaterials } from './use-course-workspace-materials'
import { NOTE_TEMPLATE_TITLE, TAB_ORDER } from './workspace-helpers'

export function useCourseWorkspaceController(props: CourseWorkspaceProps) {
  const {
    onViewContextChange,
    focusCourseId,
    onFocusHandled,
    focusTab,
    onFocusTabHandled,
    downloadPanelOpen,
    onDownloadPanelHandled,
    onSelectCourse,
    onEnsureCourseFresh,
    focusChapterId,
    onFocusChapterHandled,
    focusActivityId,
    onFocusNoteHandled
  } = props
  const [courseQuery, setCourseQuery] = useState('')
  const [semester, setSemester] = useState('全部学期')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [attentionOnly, setAttentionOnly] = useState(false)
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(DEFAULT_SOURCE_FILTER)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [overviewOpen, setOverviewOpen] = useState(false)
  const [bentoNoteFocusId, setBentoNoteFocusId] = useState<string | null>(null)
  const [panelMotion, setPanelMotion] = useState<{
    dir: 'forward' | 'backward' | null
    flip: boolean
  }>({ dir: null, flip: false })
  const [activeTab, setActiveTab] = useState<CourseWorkspaceTab>('chapters')
  const [chapterQuery, setChapterQuery] = useState('')
  const [chapterFilter, setChapterFilter] = useState<ChapterFilterMode>('all')
  const [taskFilter, setTaskFilter] = useState<CourseTaskFilter>('all')
  const [expandedChapterIds, setExpandedChapterIds] = useState<Set<string>>(() => new Set())
  const [focusedChapterId, setFocusedChapterId] = useState<string | null>(null)
  const focusTimerRef = useRef<number | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [pendingPointId, setPendingPointId] = useState<string | null>(null)
  const [showDownloads, setShowDownloads] = useState(false)
  const [downloadDirectory, setDownloadDirectory] = useState<string | null>(null)
  const [resumeMap, setResumeMap] = useState<StudyResumeMap>(() => {
    try {
      return parseStudyResumeStorage(window.localStorage.getItem(STUDY_RESUME_STORAGE_KEY))
    } catch {
      return {}
    }
  })

  const studyNotes = props.studyNotes ?? []
  const localFiles = props.localFiles ?? []
  const readOnly = props.readOnly ?? props.capabilities?.readOnly ?? false
  const activitiesSnapshot = props.activitiesSnapshot ?? null
  const activitiesLoading = props.activitiesLoading ?? false
  const scoreLoadingCourseId = props.scoreLoadingCourseId ?? null

  const recordStudyActivity = (
    courseId: string,
    chapterId: string,
    section?: { number?: string | null; title?: string | null } | null
  ): void => {
    const nextRecord = {
      courseId,
      chapterId,
      sectionNumber: section?.number?.trim() || null,
      sectionTitle: section?.title?.trim() || null,
      updatedAt: new Date().toISOString()
    }
    setResumeMap((prev) => {
      const next = upsertStudyResumeRecord(prev, nextRecord)
      try {
        window.localStorage.setItem(STUDY_RESUME_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // localStorage may be unavailable in restricted contexts; keep in-memory state.
      }
      return next
    })
  }

  const data = useCourseWorkspaceData({
    courses: props.courses,
    chapters: props.chapters,
    points: props.points,
    tasks: props.tasks,
    materials: props.materials,
    studyNotes,
    exams: props.exams,
    notices: props.notices,
    downloads: props.downloads,
    selectedCourseId: props.selectedCourseId,
    resumeMap,
    activitiesSnapshot,
    scoreOverviewByCourse: props.scoreOverviewByCourse,
    courseQuery,
    semester,
    favoritesOnly,
    attentionOnly,
    sourceFilter
  })

  const lastCheckedCourseIdRef = useRef<string | null>(null)
  const selectedCourseId = data.activeCourse?.id ?? null
  const selectedCourseSource = data.activeCourse?.source ?? null
  useEffect(() => {
    if (readOnly || !selectedCourseId || selectedCourseSource !== 'chaoxing') return
    if (lastCheckedCourseIdRef.current === selectedCourseId) return
    lastCheckedCourseIdRef.current = selectedCourseId
    onEnsureCourseFresh?.(selectedCourseId)
  }, [readOnly, selectedCourseId, selectedCourseSource, onEnsureCourseFresh])

  const clearAllFilters = useCallback((): void => {
    setCourseQuery('')
    setSemester('全部学期')
    setFavoritesOnly(false)
    setAttentionOnly(false)
    setSourceFilter(DEFAULT_SOURCE_FILTER)
  }, [])

  useEffect(() => {
    onViewContextChange?.(data.activeCourse?.id ?? null, activeTab)
  }, [data.activeCourse?.id, activeTab, onViewContextChange])

  useEffect(() => {
    if (!focusCourseId) return
    onSelectCourse(focusCourseId)
    clearAllFilters()
    onFocusHandled?.()
  }, [clearAllFilters, focusCourseId, onFocusHandled, onSelectCourse])

  useEffect(() => {
    if (!focusTab) return
    setOverviewOpen(false)
    setActiveTab(focusTab)
    onFocusTabHandled?.()
  }, [focusTab, onFocusTabHandled])

  useEffect(() => {
    if (!downloadPanelOpen) return
    setShowDownloads(true)
    onDownloadPanelHandled()
  }, [downloadPanelOpen, onDownloadPanelHandled])

  const clearChapterFocus = (): void => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current)
      focusTimerRef.current = null
    }
    setFocusedChapterId(null)
  }

  const handleSelectCourse = (courseId: string): void => {
    clearChapterFocus()
    setShowDownloads(false)
    setGalleryOpen(false)
    setOverviewOpen(false)
    onSelectCourse(courseId)
  }

  // 切页方向感过渡：只改 class，不重挂载任何子树（尤其不能重挂载 CourseNotebook）。
  const prevTabRef = useRef<CourseWorkspaceTab>(activeTab)
  const prevCourseIdRef = useRef<string | null>(data.activeCourse?.id ?? null)
  useEffect(() => {
    const prevTab = prevTabRef.current
    const prevCourseId = prevCourseIdRef.current
    const nextCourseId = data.activeCourse?.id ?? null
    prevTabRef.current = activeTab
    prevCourseIdRef.current = nextCourseId
    if (prevCourseId !== nextCourseId) {
      setPanelMotion((prev) => ({ dir: null, flip: prev.flip }))
      return
    }
    if (prevTab === activeTab) return
    const delta = TAB_ORDER.indexOf(activeTab) - TAB_ORDER.indexOf(prevTab)
    if (delta === 0) return
    setPanelMotion((prev) => ({
      dir: delta > 0 ? 'forward' : 'backward',
      flip: !prev.flip
    }))
  }, [activeTab, data.activeCourse?.id])

  const activeCourseId = data.activeCourse?.id ?? null
  useEffect(() => {
    setChapterQuery('')
    setChapterFilter('all')
    setTaskFilter('all')
  }, [activeCourseId])

  const onChapterIntentInvalidateRef = useRef(props.onChapterIntentInvalidate)
  onChapterIntentInvalidateRef.current = props.onChapterIntentInvalidate

  // 切换页签或课程时作废在途的章节附件预览请求，避免慢请求随后弹出过期预览。
  useEffect(() => {
    onChapterIntentInvalidateRef.current?.()
  }, [activeTab, activeCourseId])

  const onRefreshLocalFilesRef = useRef(props.onRefreshLocalFiles)
  onRefreshLocalFilesRef.current = props.onRefreshLocalFiles

  useEffect(() => {
    if (activeTab === 'materials' && activeCourseId) {
      onRefreshLocalFilesRef.current?.()
    }
  }, [activeCourseId, activeTab])

  useEffect(() => {
    if (!showDownloads) return
    let cancelled = false
    void getStudyNextApi()
      ?.portal?.downloadDirectory?.()
      .then((dir) => {
        if (!cancelled && dir) setDownloadDirectory(dir)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [showDownloads])

  const focusAndRevealChapter = (chapterId: string): void => {
    setOverviewOpen(false)
    setActiveTab('chapters')
    setChapterQuery('')
    setChapterFilter('all')
    setExpandedChapterIds((prev) => new Set([...prev, chapterId]))
    setFocusedChapterId(chapterId)
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current)
    }
    focusTimerRef.current = window.setTimeout(() => {
      setFocusedChapterId(null)
      focusTimerRef.current = null
    }, 2600)
    window.requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(
        `.chapter-card[data-chapter-id="${CSS.escape(chapterId)}"]`
      )
      card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }

  useEffect(() => {
    if (!focusChapterId) return
    focusAndRevealChapter(focusChapterId)
    onFocusChapterHandled?.()
  }, [focusChapterId, onFocusChapterHandled])

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current)
        focusTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (data.courseChapters.length === 0) return
    const first = data.courseChapters[0]
    if (!first) return
    setExpandedChapterIds((prev) => {
      if (data.courseChapters.some((ch) => prev.has(ch.id))) return prev
      return new Set([...prev, first.id])
    })
  }, [data.courseChapters])

  const handleResumeLastStudied = (course: Course, chapterId: string): void => {
    clearAllFilters()
    handleSelectCourse(course.id)
    focusAndRevealChapter(chapterId)
  }

  const { materialsController, handleLocateDownloadedMaterial, downloadedMaterialIds } =
    useCourseWorkspaceMaterials({
      props,
      activeCourse: data.activeCourse,
      activeCourseId,
      readOnly,
      clearAllFilters,
      handleSelectCourse,
      setShowDownloads,
      setOverviewOpen,
      setActiveTab
    })

  useEffect(() => {
    if (!focusActivityId) return
    setShowDownloads(false)
    setOverviewOpen(false)
    setActiveTab('activities')
  }, [focusActivityId])

  // U校园 课程不提供学习通课堂活动扫描，聚焦到该页签时回落到章节页。
  useEffect(() => {
    if (activeTab === 'activities' && data.isUnipusCourse) {
      setOverviewOpen(false)
      setActiveTab('chapters')
    }
  }, [activeTab, data.isUnipusCourse])

  const toggleChapter = (id: string): void => {
    setExpandedChapterIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
        if (data.activeCourse) recordStudyActivity(data.activeCourse.id, id)
      }
      return next
    })
  }

  const handleToggleAllChapters = (): void => {
    const allOpen = data.courseChapters.every((ch) => expandedChapterIds.has(ch.id))
    setExpandedChapterIds(allOpen ? new Set() : new Set(data.courseChapters.map((ch) => ch.id)))
  }

  const openOfficialDestination = async (
    course: Course,
    chapter: Chapter,
    destination: ChapterOfficialDestination
  ): Promise<void> => {
    if (!destination.url || destination.kind === 'none') return
    const persistedSection = destination.kind === 'section' ? destination.section : null
    recordStudyActivity(course.id, chapter.id, persistedSection)
    if (props.onOpenPortalUrl) {
      const platformName = dataSourceLabel(course.source)
      let message: string
      if (destination.kind === 'section' && destination.section) {
        const label = `${destination.section.number} ${destination.section.title}`.trim()
        message = `已在${platformName}打开小节「${label}」`
      } else if (destination.kind === 'chapter') {
        message = `已在${platformName}打开章节「${chapter.title}」`
      } else {
        message = `当前章节暂无直达地址，已在${platformName}打开课程页「${course.name}」`
      }
      props.onOpenPortalUrl(destination.url, message)
    } else {
      await props.onOpenChapter(course, chapter)
    }
  }

  const handleOpenChapterWorkflow = async (
    course: Course,
    chapter: Chapter,
    destination: ChapterOfficialDestination
  ): Promise<void> => {
    await openOfficialDestination(course, chapter, destination)
  }

  const handleResumeOfficial = (): void => {
    if (!data.activeCourse || !data.activeResumeTarget?.chapter) return
    void openOfficialDestination(
      data.activeCourse,
      data.activeResumeTarget.chapter,
      data.activeResumeTarget.destination
    )
  }

  const handleTogglePoint = async (point: StudyPoint): Promise<void> => {
    if (point.source === 'chaoxing' || point.source === 'unipus') {
      props.notify('info', '平台章节任务点进度由官方同步，请点击「去学习」在官方页面完成。')
      return
    }
    setPendingPointId(point.id)
    try {
      await props.onTogglePoint(point, point.status !== 'done')
      recordStudyActivity(point.courseId, point.chapterId)
    } catch (error) {
      props.notify('error', errorMessage(error))
    } finally {
      setPendingPointId(null)
    }
  }

  const handleRetryActive = async (): Promise<void> => {
    if (!data.activeCourse || retrying) return
    setRetrying(true)
    try {
      await props.onRetryCourse(data.activeCourse)
    } finally {
      setRetrying(false)
    }
  }

  const handleSelectTab = (tab: CourseWorkspaceTab): void => {
    setOverviewOpen(false)
    setActiveTab(tab)
  }

  const handleOpenNoteFromBento = (noteId: string): void => {
    setOverviewOpen(false)
    setBentoNoteFocusId(noteId)
    setActiveTab('notes')
  }

  const handleCreateNoteFromTemplate = (kind: StudyNoteKind): void => {
    if (!props.onCreateNote) return
    void props
      .onCreateNote({
        courseId: data.activeCourse?.id ?? null,
        title: `${data.activeCourse?.name ?? '本课'} · ${NOTE_TEMPLATE_TITLE[kind]}`,
        content: '',
        kind,
        tags: []
      })
      .then(() => {
        setOverviewOpen(false)
        setActiveTab('notes')
      })
      .catch((error: unknown) => props.notify('error', errorMessage(error)))
  }

  const handleNoteFocusHandled = useCallback(() => {
    setBentoNoteFocusId(null)
    onFocusNoteHandled?.()
  }, [onFocusNoteHandled])

  return {
    ...data,
    studyNotes,
    localFiles,
    readOnly,
    activitiesSnapshot,
    activitiesLoading,
    scoreLoadingCourseId,
    activeCourseId,
    courseQuery,
    setCourseQuery,
    semester,
    setSemester,
    favoritesOnly,
    setFavoritesOnly,
    attentionOnly,
    setAttentionOnly,
    sourceFilter,
    setSourceFilter,
    galleryOpen,
    setGalleryOpen,
    railCollapsed,
    setRailCollapsed,
    overviewOpen,
    setOverviewOpen,
    bentoNoteFocusId,
    panelMotion,
    activeTab,
    chapterQuery,
    setChapterQuery,
    chapterFilter,
    setChapterFilter,
    taskFilter,
    setTaskFilter,
    expandedChapterIds,
    focusedChapterId,
    pendingPointId,
    retrying,
    showDownloads,
    setShowDownloads,
    downloadDirectory,
    resumeMap,
    recordStudyActivity,
    clearAllFilters,
    handleSelectCourse,
    focusAndRevealChapter,
    handleResumeLastStudied,
    materialsController,
    handleLocateDownloadedMaterial,
    downloadedMaterialIds,
    toggleChapter,
    handleToggleAllChapters,
    handleOpenChapterWorkflow,
    handleResumeOfficial,
    handleTogglePoint,
    handleRetryActive,
    handleSelectTab,
    handleOpenNoteFromBento,
    handleCreateNoteFromTemplate,
    handleNoteFocusHandled
  }
}

export type CourseWorkspaceController = ReturnType<typeof useCourseWorkspaceController>
