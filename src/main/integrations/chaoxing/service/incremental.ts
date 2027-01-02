import { isDueAtUnknown } from '@shared/domain'
import type { ChaoxingSessionStatus, ChaoxingSyncMode, PlatformStatusKind } from '@shared/types'
import type { StudyNextStore } from '../../../storage/store'
import {
  DEEP_SYNC_COURSE_CONCURRENCY,
  DEEP_SYNC_MAX_CONCURRENT_REQUESTS,
  DEEP_SYNC_REQUEST_GAP_MS,
  DEEP_SYNC_REQUEST_JITTER_MS,
  GLOBAL_REQUEST_GAP_MS,
  GLOBAL_REQUEST_JITTER_MS,
  RECOVERY_PACING_MULTIPLIER,
  type ChaoxingPullOptions,
  type ChaoxingPullResult
} from '../adapter/types'

export const COURSE_CONTENT_TTL_MS = 12 * 60 * 60 * 1000
export const OPEN_TASK_DETAIL_TTL_MS = 60 * 60 * 1000
export const URGENT_TASK_WINDOW_MS = 24 * 60 * 60 * 1000
export const RECENT_OVERDUE_WINDOW_MS = 48 * 60 * 60 * 1000
export const COLD_COURSE_TTL_MS = 24 * 60 * 60 * 1000
export const COLD_COURSE_TASK_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
export const ON_ENTER_COURSE_STALE_MS = 15 * 60 * 1000

export const CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY = 'chaoxing_course_chapters_synced_at'
export const CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY = 'chaoxing_course_materials_synced_at'
export const CHAOXING_COURSE_SYNCED_AT_META_KEY = 'chaoxing_course_synced_at'
export const CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY = 'chaoxing_task_detail_synced_at'

const OPEN_PLATFORM_STATUSES: ReadonlySet<PlatformStatusKind> = new Set([
  'not_submitted',
  'submitted',
  'pending_review',
  'unknown'
])

type TimestampMap = Record<string, string>

function readTimestampMap(store: StudyNextStore, key: string): TimestampMap {
  const raw = store.getMeta(key)
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const timestamps: TimestampMap = {}
    for (const [externalId, value] of Object.entries(parsed)) {
      if (externalId && typeof value === 'string' && value.trim()) {
        timestamps[externalId] = value
      }
    }
    return timestamps
  } catch {
    return {}
  }
}

function writeTimestampMap(store: StudyNextStore, key: string, timestamps: TimestampMap): void {
  store.setMeta(key, JSON.stringify(timestamps))
}

function isTimestampFresh(raw: string | undefined, ttlMs: number, nowMs: number): boolean {
  if (!raw) return false
  const timestamp = Date.parse(raw)
  if (!Number.isFinite(timestamp)) return false
  const age = nowMs - timestamp
  return age >= 0 && age < ttlMs
}

/** 安全验证/频率限制之后的第一次拉取必须放慢；未处于封锁状态时不加任何覆盖。 */
export function buildRecoveryPacingOptions(
  status: ChaoxingSessionStatus
): Pick<ChaoxingPullOptions, 'requestPacingMs' | 'requestJitterMs'> {
  if (!isRecoveringPacingStatus(status)) return {}
  return {
    requestPacingMs: Math.round(GLOBAL_REQUEST_GAP_MS * RECOVERY_PACING_MULTIPLIER),
    requestJitterMs: Math.round(GLOBAL_REQUEST_JITTER_MS * RECOVERY_PACING_MULTIPLIER)
  }
}

function isRecoveringPacingStatus(status: ChaoxingSessionStatus): boolean {
  return Boolean(
    status.challengeUrl ||
    status.message.includes('安全验证') ||
    status.message.includes('频率限制')
  )
}

export function buildPullPacingOptions(
  mode: ChaoxingSyncMode,
  status: ChaoxingSessionStatus
): Pick<
  ChaoxingPullOptions,
  'requestPacingMs' | 'requestJitterMs' | 'maxConcurrentRequests' | 'courseConcurrency'
> {
  if (mode !== 'deep') return buildRecoveryPacingOptions(status)
  const recovering = isRecoveringPacingStatus(status)
  return {
    maxConcurrentRequests: DEEP_SYNC_MAX_CONCURRENT_REQUESTS,
    courseConcurrency: DEEP_SYNC_COURSE_CONCURRENCY,
    requestPacingMs: recovering
      ? Math.round(DEEP_SYNC_REQUEST_GAP_MS * RECOVERY_PACING_MULTIPLIER)
      : DEEP_SYNC_REQUEST_GAP_MS,
    requestJitterMs: recovering
      ? Math.round(DEEP_SYNC_REQUEST_JITTER_MS * RECOVERY_PACING_MULTIPLIER)
      : DEEP_SYNC_REQUEST_JITTER_MS
  }
}

export function resolveChaoxingSyncMode(force: boolean, mode?: ChaoxingSyncMode): ChaoxingSyncMode {
  return mode ?? (force ? 'deep' : 'auto')
}

export function buildSmartTaskDetailSkip(
  store: StudyNextStore,
  nowMs = Date.now()
): (externalId: string, platformStatusKind: PlatformStatusKind, title?: string) => boolean {
  const localTasks = new Map<
    string,
    {
      platformStatusKind: PlatformStatusKind
      title: string
      dueAt: string
      score: string | null
      fullScore: string | null
      submissionClosed?: boolean
    }
  >()
  for (const task of store.listTasks()) {
    if (task.source !== 'chaoxing' || !task.externalId) continue
    localTasks.set(task.externalId, {
      platformStatusKind: task.platformStatusKind,
      title: task.title,
      dueAt: task.dueAt,
      score: task.score,
      fullScore: task.fullScore,
      ...(task.submissionClosed !== undefined ? { submissionClosed: task.submissionClosed } : {})
    })
  }
  const detailTimestamps = readTimestampMap(store, CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY)

  return (externalId, platformStatusKind, title) => {
    const existing = localTasks.get(externalId)
    if (!existing) return false

    if (platformStatusKind === 'reviewed' || platformStatusKind === 'done') {
      return (
        existing.platformStatusKind === platformStatusKind &&
        !isDueAtUnknown(existing.dueAt) &&
        (existing.score !== null || existing.fullScore !== null)
      )
    }

    if (existing.platformStatusKind !== platformStatusKind) return false
    if (title !== undefined && existing.title.trim() !== title.trim()) return false
    if (isDueAtUnknown(existing.dueAt)) return false
    if (!isTimestampFresh(detailTimestamps[externalId], OPEN_TASK_DETAIL_TTL_MS, nowMs)) {
      return false
    }

    const dueAtMs = Date.parse(existing.dueAt)
    const isOverdue = dueAtMs < nowMs
    const closedOverdue = existing.submissionClosed === true && isOverdue
    const isUrgent =
      dueAtMs > nowMs - RECENT_OVERDUE_WINDOW_MS && dueAtMs <= nowMs + URGENT_TASK_WINDOW_MS
    return !isUrgent || closedOverdue
  }
}

export function buildCourseContentSkipPredicates(
  store: StudyNextStore,
  nowMs = Date.now()
): {
  shouldSkipCourseChapters: (courseExternalId: string) => boolean
  shouldSkipCourseMaterials: (courseExternalId: string) => boolean
} {
  const chapters = readTimestampMap(store, CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY)
  const materials = readTimestampMap(store, CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY)
  const hasLocalCourse = (courseExternalId: string): boolean =>
    store.findCourseByExternalId('chaoxing', courseExternalId) !== null

  return {
    shouldSkipCourseChapters: (courseExternalId) =>
      hasLocalCourse(courseExternalId) &&
      isTimestampFresh(chapters[courseExternalId], COURSE_CONTENT_TTL_MS, nowMs),
    shouldSkipCourseMaterials: (courseExternalId) =>
      hasLocalCourse(courseExternalId) &&
      isTimestampFresh(materials[courseExternalId], COURSE_CONTENT_TTL_MS, nowMs)
  }
}

export function buildColdCourseSkip(
  store: StudyNextStore,
  nowMs = Date.now()
): (courseExternalId: string) => boolean {
  const courseTimestamps = readTimestampMap(store, CHAOXING_COURSE_SYNCED_AT_META_KEY)
  const tasks = store.listTasks().filter((task) => task.source === 'chaoxing')
  const tasksByCourse = new Map<string, typeof tasks>()
  for (const task of tasks) {
    if (!task.courseId) continue
    const courseTasks = tasksByCourse.get(task.courseId)
    if (courseTasks) courseTasks.push(task)
    else tasksByCourse.set(task.courseId, [task])
  }

  return (courseExternalId) => {
    const course = store.findCourseByExternalId('chaoxing', courseExternalId)
    if (!course || course.favorite || course.schedule.length > 0) return false
    if (!isTimestampFresh(courseTimestamps[courseExternalId], COLD_COURSE_TTL_MS, nowMs)) {
      return false
    }
    for (const task of tasksByCourse.get(course.id) ?? []) {
      if (task.status !== 'done' || OPEN_PLATFORM_STATUSES.has(task.platformStatusKind)) {
        return false
      }
      if (!isDueAtUnknown(task.dueAt)) {
        const dueAtMs = Date.parse(task.dueAt)
        if (Math.abs(dueAtMs - nowMs) <= COLD_COURSE_TASK_WINDOW_MS) return false
      }
    }
    return true
  }
}

export function collectKnownNoticeExternalIds(store: StudyNextStore): ReadonlySet<string> {
  const known = new Set<string>()
  let rows: Array<{ external_id: string | null }> = []
  try {
    rows = store.db
      .prepare("SELECT external_id FROM app_notices WHERE source = 'chaoxing'")
      .all() as unknown as Array<{ external_id: string | null }>
  } catch {
    return known
  }
  for (const row of rows) {
    if (typeof row.external_id === 'string' && row.external_id.trim()) {
      known.add(row.external_id)
    }
  }
  return known
}

export function isCourseContentFresh(
  store: StudyNextStore,
  courseExternalId: string,
  staleMs: number,
  nowMs = Date.now()
): boolean {
  const chapters = readTimestampMap(store, CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY)
  const materials = readTimestampMap(store, CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY)
  return (
    isTimestampFresh(chapters[courseExternalId], staleMs, nowMs) &&
    isTimestampFresh(materials[courseExternalId], staleMs, nowMs)
  )
}

export function recordIncrementalPullTimestamps(
  store: StudyNextStore,
  result: ChaoxingPullResult,
  nowIso: string
): void {
  const coldSkipped = new Set(result.skippedCourseExternalIds ?? [])
  const chapterSkipped = new Set(result.skippedChapterCourseExternalIds ?? [])
  const materialSkipped = new Set(result.skippedMaterialCourseExternalIds ?? [])
  const fetchedChapterCourseIds = new Set(
    (result.chapters ?? []).map((chapters) => chapters.courseExternalId)
  )
  const fetchedMaterialCourseIds = new Set(
    (result.materials ?? []).map((group) => group.courseExternalId)
  )
  const emptyChapterCourseIds = new Set(result.emptyChapterCourseExternalIds ?? [])
  const emptyMaterialCourseIds = new Set(result.emptyMaterialCourseExternalIds ?? [])
  const courseTimestamps = readTimestampMap(store, CHAOXING_COURSE_SYNCED_AT_META_KEY)
  const chapterTimestamps = readTimestampMap(store, CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY)
  const materialTimestamps = readTimestampMap(store, CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY)
  const detailTimestamps = readTimestampMap(store, CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY)
  const materialGroupsByCourse = new Map<string, NonNullable<ChaoxingPullResult['materials']>>()
  for (const group of result.materials ?? []) {
    const groups = materialGroupsByCourse.get(group.courseExternalId)
    if (groups) groups.push(group)
    else materialGroupsByCourse.set(group.courseExternalId, [group])
  }

  for (const course of result.courses) {
    const { externalId, name } = course
    const wasColdSkipped = coldSkipped.has(externalId)
    const hasTaskError = result.errors.some(
      (error) => error.startsWith(`${name}\uFF1A`) || error.startsWith(`${name}:`)
    )
    if (!wasColdSkipped && !hasTaskError) {
      courseTimestamps[externalId] = nowIso
    }
    const hasChapterWarning = result.warnings.some((warning) =>
      warning.startsWith(`\u7ae0\u8282 ${name}`)
    )
    if (
      !wasColdSkipped &&
      !chapterSkipped.has(externalId) &&
      !hasChapterWarning &&
      (fetchedChapterCourseIds.has(externalId) || emptyChapterCourseIds.has(externalId))
    ) {
      chapterTimestamps[externalId] = nowIso
    }
    const hasMaterialWarning = result.warnings.some((warning) =>
      warning.startsWith(`\u8d44\u6599 ${name}`)
    )
    const incomplete = (materialGroupsByCourse.get(externalId) ?? []).some(
      (group) => group.incomplete === true
    )
    if (
      !wasColdSkipped &&
      !materialSkipped.has(externalId) &&
      !incomplete &&
      !hasMaterialWarning &&
      (fetchedMaterialCourseIds.has(externalId) || emptyMaterialCourseIds.has(externalId))
    ) {
      materialTimestamps[externalId] = nowIso
    }
  }

  const retainedTaskIds = new Set(
    store
      .listTasks()
      .filter(
        (task) =>
          task.source === 'chaoxing' &&
          typeof task.externalId === 'string' &&
          task.externalId.length > 0
      )
      .map((task) => task.externalId as string)
  )
  for (const task of result.tasks) retainedTaskIds.add(task.externalId)
  for (const externalId of Object.keys(detailTimestamps)) {
    if (!retainedTaskIds.has(externalId)) delete detailTimestamps[externalId]
  }
  for (const task of result.tasks) {
    if (task.detailRead === true) detailTimestamps[task.externalId] = nowIso
  }

  writeTimestampMap(store, CHAOXING_COURSE_SYNCED_AT_META_KEY, courseTimestamps)
  writeTimestampMap(store, CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY, chapterTimestamps)
  writeTimestampMap(store, CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY, materialTimestamps)
  writeTimestampMap(store, CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY, detailTimestamps)
}

export function clearIncrementalSyncCaches(store: StudyNextStore): void {
  store.setMeta(CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY, '')
  store.setMeta(CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY, '')
  store.setMeta(CHAOXING_COURSE_SYNCED_AT_META_KEY, '')
  store.setMeta(CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY, '')
}
