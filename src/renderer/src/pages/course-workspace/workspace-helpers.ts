import type {
  Course,
  CourseActivitiesSnapshot,
  CourseScoreOverviewDto,
  StudyNoteKind
} from '@shared/types'
import { getCourseOfficialUrl } from '@shared/course-context'
import { resolveUnipusPortalTargetUrl } from '@shared/portal-url'
import type { CourseScoreHighlight, CourseScoreSummary, CourseWorkspaceTab } from './types'

/** 六个页签的固定顺序，用于计算切页方向（±10px 的方向感过渡）。 */
export const TAB_ORDER: readonly CourseWorkspaceTab[] = [
  'chapters',
  'tasks',
  'activities',
  'materials',
  'notes',
  'updates'
]

export const NOTE_TEMPLATE_TITLE: Readonly<Record<StudyNoteKind, string>> = {
  lecture: '课堂笔记',
  review: '复习提纲',
  draft: '作业草稿',
  mistake: '错题复盘'
}

export function formatScoreNumber(value: number): string {
  if (Number.isInteger(value)) return String(value)
  return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

/**
 * 课程头部下方的成绩概览条：仅在已加载成绩（ok / partial）时展示。
 * 最多 2 项关键构成（优先带权重且有得分的项），完整明细在「考试与通知」页签。
 */
export function summarizeCourseScore(
  overview: CourseScoreOverviewDto | null | undefined
): CourseScoreSummary | null {
  if (!overview) return null
  if (overview.availability !== 'ok' && overview.availability !== 'partial') return null
  const overall = overview.overallScore === null ? '—' : formatScoreNumber(overview.overallScore)
  const max = overview.maxScore === null ? null : formatScoreNumber(overview.maxScore)
  const highlights: CourseScoreHighlight[] = []
  for (const weight of overview.weights) {
    if (highlights.length >= 2) break
    const label = weight.label.trim()
    if (!label) continue
    const parts: string[] = []
    if (weight.earnedScore !== null && weight.fullScore !== null) {
      parts.push(`${formatScoreNumber(weight.earnedScore)}/${formatScoreNumber(weight.fullScore)}`)
    } else if (weight.earnedScore !== null) {
      parts.push(formatScoreNumber(weight.earnedScore))
    } else if (weight.originScore != null) {
      parts.push(formatScoreNumber(weight.originScore))
    }
    if (weight.detail?.trim()) parts.push(weight.detail.trim())
    if (parts.length === 0) continue
    highlights.push({ key: weight.key, label, value: parts.join(' · ') })
  }
  return { overall, max, highlights }
}

export function resolveActiveCourseKey(course: Course | null): string | null {
  if (!course || course.source !== 'chaoxing') return null
  const parts = (course.externalId ?? '').split(':')
  const courseId = parts[0]?.trim()
  const clazzId = (course.clazzId ?? parts[1])?.trim()
  if (!courseId || !clazzId) return null
  return `${courseId}:${clazzId}`
}

/** 课程画廊用：每门课的课堂活动次数（按 courseKey 聚合后回填到 course.id）。 */
export function buildActivityCountByCourseId(
  courses: readonly Course[],
  activitiesSnapshot: CourseActivitiesSnapshot | null | undefined
): Map<string, number> {
  const countsByKey = new Map<string, number>()
  for (const item of activitiesSnapshot?.activities ?? []) {
    countsByKey.set(item.courseKey, (countsByKey.get(item.courseKey) ?? 0) + 1)
  }
  const map = new Map<string, number>()
  for (const course of courses) {
    if (course.source !== 'chaoxing') continue
    const parts = (course.externalId ?? '').split(':')
    const courseId = parts[0]?.trim()
    const clazzId = (course.clazzId ?? parts[1])?.trim()
    if (!courseId || !clazzId) continue
    const count = countsByKey.get(`${courseId}:${clazzId}`) ?? 0
    if (count > 0) map.set(course.id, count)
  }
  return map
}

export interface CourseHeaderLinks {
  isUnipusCourse: boolean
  officialUrl: string | null
  textbookPointsLabel: string | null
}

export function resolveCourseHeaderLinks(course: Course | null): CourseHeaderLinks {
  const isUnipusCourse = course?.source === 'unipus'
  const officialUrl = course
    ? isUnipusCourse
      ? (resolveUnipusPortalTargetUrl(
          course.learningProgress?.continueStudyUrl,
          course.sourceUrl
        ) ?? getCourseOfficialUrl(course))
      : getCourseOfficialUrl(course)
    : null
  const textbookProgress = isUnipusCourse ? (course?.learningProgress ?? null) : null
  const textbookPointsLabel =
    textbookProgress && textbookProgress.totalPoints !== null
      ? textbookProgress.finishedPoints === null
        ? `共 ${textbookProgress.totalPoints} 任务点（进度待同步）`
        : `${textbookProgress.finishedPoints} / ${textbookProgress.totalPoints} 任务点`
      : null
  return { isUnipusCourse, officialUrl, textbookPointsLabel }
}
