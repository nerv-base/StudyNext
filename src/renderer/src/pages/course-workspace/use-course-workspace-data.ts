import { useMemo } from 'react'
import type {
  AppNotice,
  Chapter,
  Course,
  CourseActivitiesSnapshot,
  CourseScoreOverviewDto,
  Exam,
  Material,
  PortalDownload,
  StudyNote,
  StudyPoint,
  Task
} from '@shared/types'
import {
  examsForCourse,
  findUniqueCourseByName,
  isAmbiguousCourseName,
  sortCourseWorkspaceTasks
} from '@shared/course-context'
import {
  courseNeedsAttention,
  resolveCourseResumeTarget,
  type StudyResumeMap
} from '@shared/course-workflow'
import { countFailedDownloads, filterCourseMaterials } from '@shared/materials'
import { getCourseSemester } from '@shared/semesters'
import { getCourseProgress } from '@shared/study-progress'
import { isTaskActionable, isTaskClosedOrArchived } from '@shared/task-state'
import { isTaskCompleted } from '@shared/task-workflow'
import { buildCourseHeroDial, deduplicateCourseSchedule } from '../../lib/course-schedule-display'
import { DEFAULT_SOURCE_FILTER, filterBySource, type SourceFilter } from '../../lib/platform-filter'
import {
  buildActivityCountByCourseId,
  resolveActiveCourseKey,
  resolveCourseHeaderLinks,
  summarizeCourseScore
} from './workspace-helpers'

export interface UseCourseWorkspaceDataInput {
  courses: Course[]
  chapters: Chapter[]
  points: StudyPoint[]
  tasks: Task[]
  materials: Material[]
  studyNotes: StudyNote[]
  exams: Exam[]
  notices: AppNotice[]
  downloads: PortalDownload[]
  selectedCourseId: string | null
  resumeMap: StudyResumeMap
  activitiesSnapshot: CourseActivitiesSnapshot | null | undefined
  scoreOverviewByCourse: Readonly<Record<string, CourseScoreOverviewDto>> | undefined
  courseQuery: string
  semester: string
  favoritesOnly: boolean
  attentionOnly: boolean
  sourceFilter: SourceFilter
}

export function useCourseWorkspaceData({
  courses,
  chapters,
  points,
  tasks,
  materials,
  studyNotes,
  exams,
  notices,
  downloads,
  selectedCourseId,
  resumeMap,
  activitiesSnapshot,
  scoreOverviewByCourse,
  courseQuery,
  semester,
  favoritesOnly,
  attentionOnly,
  sourceFilter
}: UseCourseWorkspaceDataInput) {
  const attentionCourseIds = useMemo(() => {
    const ids = new Set<string>()
    for (const course of courses) {
      if (courseNeedsAttention(course.id, chapters, points, tasks)) {
        ids.add(course.id)
      }
    }
    return ids
  }, [chapters, courses, points, tasks])

  const filteredCourses = useMemo(() => {
    const q = courseQuery.trim().toLocaleLowerCase()
    return courses
      .filter((course) => {
        if (favoritesOnly && !course.favorite) return false
        if (attentionOnly && !attentionCourseIds.has(course.id)) return false
        if (semester !== '全部学期' && getCourseSemester(course) !== semester) return false
        if (!q) return true
        return `${course.name} ${course.code} ${course.teacher} ${course.className ?? ''} ${course.clazzId ?? ''}`
          .toLocaleLowerCase()
          .includes(q)
      })
      .sort((a, b) => {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1
        return a.name.localeCompare(b.name, 'zh-CN')
      })
  }, [attentionCourseIds, attentionOnly, courses, courseQuery, favoritesOnly, semester])

  const galleryCourses = useMemo(
    () => filterBySource(filteredCourses, sourceFilter),
    [filteredCourses, sourceFilter]
  )

  const hasActiveFilters =
    Boolean(courseQuery.trim()) ||
    semester !== '全部学期' ||
    favoritesOnly ||
    attentionOnly ||
    sourceFilter !== DEFAULT_SOURCE_FILTER

  const activeCourse = useMemo(() => {
    if (selectedCourseId) {
      const exact = courses.find((course) => course.id === selectedCourseId)
      if (exact) return exact
    }
    return filteredCourses[0] ?? courses[0] ?? null
  }, [courses, filteredCourses, selectedCourseId])

  const courseChapters = useMemo(() => {
    if (!activeCourse) return []
    return chapters
      .filter((chapter) => chapter.courseId === activeCourse.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
  }, [activeCourse, chapters])

  const pointsByChapter = useMemo(() => {
    const map = new Map<string, StudyPoint[]>()
    for (const point of points) {
      const list = map.get(point.chapterId) ?? []
      list.push(point)
      map.set(point.chapterId, list)
    }
    for (const list of map.values()) list.sort((a, b) => a.sortOrder - b.sortOrder)
    return map
  }, [points])

  const activeResumeTarget = useMemo(() => {
    if (!activeCourse) return null
    return resolveCourseResumeTarget(
      activeCourse,
      courseChapters,
      pointsByChapter,
      resumeMap[activeCourse.id]
    )
  }, [activeCourse, courseChapters, pointsByChapter, resumeMap])

  const activeProgress = useMemo(
    // 传入完整 course：U校园 课程无任务点明细时使用教材汇总进度（如 37% · 95/257）。
    () => (activeCourse ? getCourseProgress(activeCourse, chapters, points) : null),
    [activeCourse, chapters, points]
  )

  const activeScoreSummary = useMemo(
    () => (activeCourse ? summarizeCourseScore(scoreOverviewByCourse?.[activeCourse.id]) : null),
    [activeCourse, scoreOverviewByCourse]
  )

  const courseTasks = useMemo(() => {
    if (!activeCourse) return []
    return sortCourseWorkspaceTasks(tasks.filter((task) => task.courseId === activeCourse.id))
  }, [activeCourse, tasks])

  /** 本课真正仍可作答的作业：已完成 / 待审核 / 已关闭 / 已归档一律不进入「本课待交」。 */
  const actionableCourseTasks = useMemo(
    () => courseTasks.filter((task) => isTaskActionable(task)),
    [courseTasks]
  )

  const reviewingCourseTaskCount = useMemo(
    () =>
      courseTasks.filter(
        (task) =>
          task.platformStatusKind === 'pending_review' || task.platformStatusKind === 'submitted'
      ).length,
    [courseTasks]
  )

  const nextUrgentTask = useMemo(
    () => courseTasks.find((task) => isTaskActionable(task)) ?? null,
    [courseTasks]
  )

  const allCourseMaterials = useMemo(() => {
    if (!activeCourse) return []
    return filterCourseMaterials(materials, activeCourse.id)
  }, [activeCourse, materials])

  const courseStudyNotes = useMemo(() => {
    if (!activeCourse) return []
    return studyNotes.filter((note) => note.courseId === activeCourse.id)
  }, [activeCourse, studyNotes])

  const courseExams = useMemo(() => {
    if (!activeCourse) return []
    return examsForCourse(activeCourse, courses, exams)
  }, [activeCourse, courses, exams])

  const courseNotices = useMemo(() => {
    if (!activeCourse) return []
    const unique = findUniqueCourseByName(courses, activeCourse.name)
    if (unique?.id !== activeCourse.id) return []
    return notices.filter((notice) => notice.courseName?.trim() === activeCourse.name.trim())
  }, [activeCourse, courses, notices])

  const ambiguousCourse = useMemo(
    () => (activeCourse ? isAmbiguousCourseName(activeCourse, courses) : false),
    [activeCourse, courses]
  )

  const activeCourseKey = useMemo(() => resolveActiveCourseKey(activeCourse), [activeCourse])

  const activeCourseActivities = useMemo(() => {
    if (!activeCourseKey || !activitiesSnapshot) return []
    return activitiesSnapshot.activities.filter((item) => item.courseKey === activeCourseKey)
  }, [activeCourseKey, activitiesSnapshot])

  const activityCountByCourseId = useMemo(
    () => buildActivityCountByCourseId(courses, activitiesSnapshot),
    [activitiesSnapshot, courses]
  )

  /** 去重后的每周排课：彻底消除平台重复下发造成的重复芯片。 */
  const activeCourseSchedule = useMemo(
    () => deduplicateCourseSchedule(activeCourse?.schedule),
    [activeCourse?.schedule]
  )

  /** 封面右侧 88px 表盘的真实读数（绝不虚构 0% / 100%）。 */
  const heroDial = useMemo(
    () =>
      buildCourseHeroDial({
        progress: activeProgress,
        totalTasks: courseTasks.length,
        completedTasks: courseTasks.filter((task) => isTaskCompleted(task)).length,
        pendingTasks: courseTasks.filter((task) => isTaskActionable(task)).length,
        reviewingTasks: courseTasks.filter(
          (task) =>
            task.platformStatusKind === 'pending_review' || task.platformStatusKind === 'submitted'
        ).length,
        archivedTasks: courseTasks.filter((task) => isTaskClosedOrArchived(task)).length,
        materialCount: allCourseMaterials.length,
        activityCount: activeCourseActivities.length
      }),
    [activeCourseActivities.length, activeProgress, allCourseMaterials.length, courseTasks]
  )

  const activeDownloads = downloads.filter((item) => item.state === 'progressing').length
  const failedDownloads = countFailedDownloads(downloads)
  const headerLinks = useMemo(() => resolveCourseHeaderLinks(activeCourse), [activeCourse])

  return {
    attentionCourseIds,
    filteredCourses,
    galleryCourses,
    hasActiveFilters,
    activeCourse,
    courseChapters,
    pointsByChapter,
    activeResumeTarget,
    activeProgress,
    activeScoreSummary,
    courseTasks,
    actionableCourseTasks,
    reviewingCourseTaskCount,
    nextUrgentTask,
    allCourseMaterials,
    courseStudyNotes,
    courseExams,
    courseNotices,
    ambiguousCourse,
    activeCourseKey,
    activeCourseActivities,
    activityCountByCourseId,
    activeCourseSchedule,
    heroDial,
    activeDownloads,
    failedDownloads,
    isUnipusCourse: headerLinks.isUnipusCourse,
    officialUrl: headerLinks.officialUrl,
    textbookPointsLabel: headerLinks.textbookPointsLabel
  }
}
