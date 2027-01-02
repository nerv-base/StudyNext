import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BootstrapData, ChaoxingSessionStatus, PlatformStatusKind } from '@shared/types'
import { SyncController } from '@shared/sync-controller'
import { UNKNOWN_DUE_AT } from '@shared/constants'
import { StudyNextStore } from '../../src/main/storage/store'
import {
  ChaoxingAccessError,
  ChaoxingSessionAdapter,
  type ChaoxingAdapterLike,
  type ChaoxingPullOptions,
  type ChaoxingPullResult
} from '../../src/main/integrations/chaoxing/adapter'
import type {
  SessionHttpClient,
  SessionHttpRequest
} from '../../src/main/integrations/chaoxing/session-client'
import { ChaoxingSessionService } from '../../src/main/integrations/chaoxing/service'
import {
  buildColdCourseSkip,
  buildCourseContentSkipPredicates,
  buildPullPacingOptions,
  buildSmartTaskDetailSkip,
  CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY,
  CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY,
  CHAOXING_COURSE_SYNCED_AT_META_KEY,
  CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY,
  COURSE_CONTENT_TTL_MS,
  collectKnownNoticeExternalIds,
  isCourseContentFresh,
  OPEN_TASK_DETAIL_TTL_MS,
  recordIncrementalPullTimestamps,
  resolveChaoxingSyncMode
} from '../../src/main/integrations/chaoxing/service/incremental'

const stores: StudyNextStore[] = []

afterEach(() => {
  for (const store of stores.splice(0)) store.close()
})

function openStore(): StudyNextStore {
  const store = new StudyNextStore(':memory:')
  stores.push(store)
  return store
}

const AUTH_PROFILE = { name: '测试同学', school: '示例大学', uid: '10001', fid: '427' }

function authCheck(): Awaited<ReturnType<ChaoxingAdapterLike['checkSession']>> {
  return {
    authState: 'authenticated',
    message: '已登录',
    profile: AUTH_PROFILE,
    httpStatus: 200,
    transport: 'session_fetch',
    cookieDomainCount: 2
  }
}

function emptyPull(overrides: Partial<ChaoxingPullResult> = {}): ChaoxingPullResult {
  return {
    courses: [],
    tasks: [],
    errors: [],
    warnings: [],
    checkedAt: new Date().toISOString(),
    ...overrides
  }
}

function chapterResult(
  courseExternalId = '100:201'
): NonNullable<ChaoxingPullResult['chapters']>[number] {
  return {
    courseExternalId,
    sourceUrl: null,
    chapters: [],
    done: 0,
    total: 0
  }
}

function chapterBundle(
  courseExternalId: string,
  externalId: string
): NonNullable<ChaoxingPullResult['chapters']>[number] {
  return {
    ...chapterResult(courseExternalId),
    chapters: [
      {
        externalId,
        title: `章节 ${externalId}`,
        sortOrder: 0,
        progress: 0,
        contentSections: [],
        sections: []
      }
    ]
  }
}

function materialGroup(
  courseExternalId = '100:201'
): NonNullable<ChaoxingPullResult['materials']>[number] {
  return {
    courseExternalId,
    items: [
      {
        externalId: 'material:1',
        name: '课件.pdf',
        kind: 'file',
        fileType: 'pdf',
        size: '1MB',
        url: null,
        sourceUrl: null
      }
    ]
  }
}

function taskRecord(
  courseExternalId: string,
  externalId: string
): NonNullable<ChaoxingPullResult['tasks']>[number] {
  return {
    externalId,
    title: `作业 ${externalId}`,
    description: '',
    courseExternalId,
    dueAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
    platformStatus: '未提交',
    platformStatusKind: 'not_submitted',
    sourceUrl: null,
    submittedAt: null,
    score: null,
    fullScore: null,
    teacherFeedback: null,
    attachments: []
  }
}

function courseBundle(externalId = '100:201'): ChaoxingPullResult['courses'][number] {
  const [courseId, clazzId] = externalId.split(':')
  return {
    externalId,
    courseId: courseId ?? '100',
    clazzId: clazzId ?? '201',
    cpi: '1',
    name: `课程 ${externalId}`,
    teacher: '王老师',
    sourceUrl: `https://mooc1.chaoxing.com/course?courseid=${courseId}&clazzid=${clazzId}`,
    schedule: []
  }
}

function makeAdapter(input: {
  pull?: (signal?: AbortSignal, options?: ChaoxingPullOptions) => Promise<ChaoxingPullResult>
  pullCourse?: (
    externalId: string,
    signal?: AbortSignal,
    options?: ChaoxingPullOptions
  ) => Promise<ChaoxingPullResult>
}): ChaoxingAdapterLike {
  return {
    checkSession: async () => authCheck(),
    pull: input.pull ?? (async () => emptyPull()),
    ...(input.pullCourse ? { pullCourse: input.pullCourse } : {})
  }
}

function seedCourse(store: StudyNextStore, externalId = '100:201') {
  return store.upsertProviderCourse(
    {
      externalId,
      name: `课程 ${externalId}`,
      teacher: '王老师',
      clazzId: externalId.split(':')[1] ?? '201',
      sourceUrl: null
    },
    'chaoxing'
  ).course
}

function seedTask(
  store: StudyNextStore,
  courseId: string,
  externalId: string,
  input: {
    title?: string
    dueAt?: string
    platformStatusKind?: PlatformStatusKind
    score?: string | null
    fullScore?: string | null
    submissionClosed?: boolean
    status?: 'todo' | 'done'
    source?: 'chaoxing' | 'unipus'
  } = {}
): void {
  store.upsertImportedTask(
    {
      title: input.title ?? externalId,
      description: '',
      courseId,
      priority: 'medium',
      kind: 'homework',
      dueAt: input.dueAt ?? new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      reminderOffsets: [],
      ...(input.status ? { status: input.status } : {})
    },
    {
      externalId,
      source: input.source ?? 'chaoxing',
      platformStatusKind: input.platformStatusKind ?? 'not_submitted',
      score: input.score ?? null,
      fullScore: input.fullScore ?? null,
      ...(input.submissionClosed !== undefined ? { submissionClosed: input.submissionClosed } : {})
    }
  )
}

function seedChapter(
  store: StudyNextStore,
  courseId: string,
  externalId: string,
  source: 'chaoxing' | 'unipus' = 'chaoxing'
): void {
  store.upsertSnapshotChapter(
    {
      courseId,
      externalId,
      title: externalId,
      sortOrder: 0,
      progress: 0,
      sections: []
    },
    source
  )
}

function seedMaterial(
  store: StudyNextStore,
  courseId: string,
  externalId: string,
  source: 'chaoxing' | 'unipus' = 'chaoxing'
): void {
  store.replaceProviderMaterials(
    courseId,
    [{ externalId, name: `${externalId}.pdf`, kind: 'file' }],
    source
  )
}

function seedNotice(
  store: StudyNextStore,
  externalId: string,
  source: 'chaoxing' | 'unipus' = 'chaoxing'
): void {
  store.upsertProviderNotice(
    {
      externalId,
      title: externalId,
      body: '',
      publishedAt: new Date().toISOString()
    },
    source
  )
}

describe('学习通同步模式与短期缓存', () => {
  it("mode: 'smart' 绕过 5 分钟缓存并携带全部增量跳过钩子", async () => {
    const store = openStore()
    const pull = vi.fn(async (_signal?: AbortSignal, _options?: ChaoxingPullOptions) =>
      emptyPull({ courses: [courseBundle()] })
    )
    const service = new ChaoxingSessionService(store, makeAdapter({ pull }))

    await service.sync(false)
    expect(pull).toHaveBeenCalledTimes(1)
    const autoOptions = pull.mock.calls[0]?.[1]
    expect(autoOptions?.maxConcurrentRequests).toBeUndefined()
    expect(autoOptions?.courseConcurrency).toBeUndefined()

    const smart = await service.sync(false, { mode: 'smart' })
    expect(smart.lastRunCached).toBe(false)
    expect(pull).toHaveBeenCalledTimes(2)

    const options = pull.mock.calls[1]?.[1]
    expect(options?.shouldSkipCourseChapters).toBeTypeOf('function')
    expect(options?.shouldSkipCourseMaterials).toBeTypeOf('function')
    expect(options?.shouldSkipCourse).toBeTypeOf('function')
    expect(options?.shouldSkipTaskDetail).toBeTypeOf('function')
    expect(options?.knownNoticeExternalIds).toBeInstanceOf(Set)
    expect(options?.maxConcurrentRequests).toBeUndefined()
    expect(options?.courseConcurrency).toBeUndefined()
  })

  it("mode: 'deep' 同时绕过短期缓存与所有增量跳过", async () => {
    const store = openStore()
    const pull = vi.fn(async (_signal?: AbortSignal, _options?: ChaoxingPullOptions) =>
      emptyPull({ courses: [courseBundle()] })
    )
    const service = new ChaoxingSessionService(store, makeAdapter({ pull }))

    await service.sync(false)
    const deep = await service.sync(false, { mode: 'deep' })
    expect(deep.lastRunCached).toBe(false)
    expect(pull).toHaveBeenCalledTimes(2)

    const options = pull.mock.calls[1]?.[1]
    expect(options?.skipScheduleFetch).toBe(false)
    expect(options?.shouldSkipCourseChapters).toBeUndefined()
    expect(options?.shouldSkipCourseMaterials).toBeUndefined()
    expect(options?.shouldSkipCourse).toBeUndefined()
    expect(options?.shouldSkipTaskDetail).toBeUndefined()
    expect(options?.knownNoticeExternalIds).toBeUndefined()
  })

  it("mode: 'auto' 在 5 分钟内复用短期缓存", async () => {
    const store = openStore()
    const pull = vi.fn(async () => emptyPull({ courses: [courseBundle()] }))
    const service = new ChaoxingSessionService(store, makeAdapter({ pull }))

    await service.sync(false)
    const cached = await service.sync(false)
    expect(cached.lastRunCached).toBe(true)
    expect(cached.lastOperationState).toBe('cached')
    expect(pull).toHaveBeenCalledTimes(1)
  })

  it('同步模式解析：显式 mode 优先，force 默认 deep', () => {
    expect(resolveChaoxingSyncMode(false)).toBe('auto')
    expect(resolveChaoxingSyncMode(true)).toBe('deep')
    expect(resolveChaoxingSyncMode(false, 'deep')).toBe('deep')
    expect(resolveChaoxingSyncMode(true, 'smart')).toBe('smart')
  })
})

describe('课程内容 12 小时 TTL', () => {
  it('12 小时内跳过章节与资料，过期后重新读取', () => {
    const store = openStore()
    seedCourse(store)
    const now = Date.now()
    const fresh = new Date(now - 60_000).toISOString()
    store.setMeta(CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY, JSON.stringify({ '100:201': fresh }))
    store.setMeta(
      CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY,
      JSON.stringify({ '100:201': fresh })
    )

    const current = buildCourseContentSkipPredicates(store, now)
    expect(current.shouldSkipCourseChapters('100:201')).toBe(true)
    expect(current.shouldSkipCourseMaterials('100:201')).toBe(true)

    const stale = new Date(now - COURSE_CONTENT_TTL_MS - 60_000).toISOString()
    store.setMeta(CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY, JSON.stringify({ '100:201': stale }))
    store.setMeta(
      CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY,
      JSON.stringify({ '100:201': stale })
    )
    const expired = buildCourseContentSkipPredicates(store, now)
    expect(expired.shouldSkipCourseChapters('100:201')).toBe(false)
    expect(expired.shouldSkipCourseMaterials('100:201')).toBe(false)
    // 本地没有该课程时绝不跳过。
    expect(expired.shouldSkipCourseChapters('999:999')).toBe(false)
  })

  it('资料读取不完整时不盖章资料 TTL，下次仍会重读', () => {
    const store = openStore()
    seedCourse(store)
    const now = Date.now()
    const nowIso = new Date(now).toISOString()
    recordIncrementalPullTimestamps(
      store,
      emptyPull({
        courses: [courseBundle()],
        chapters: [chapterResult()],
        materials: [{ courseExternalId: '100:201', items: [], incomplete: true }]
      }),
      nowIso
    )

    const predicates = buildCourseContentSkipPredicates(store, now)
    expect(predicates.shouldSkipCourseChapters('100:201')).toBe(true)
    expect(predicates.shouldSkipCourseMaterials('100:201')).toBe(false)
  })
})

describe('增量跳过后的学习通汇总计数', () => {
  it('12 小时章节缓存跳过时保留本地学习通章节且不混入 U校园', async () => {
    const store = openStore()
    const course = seedCourse(store)
    seedChapter(store, course.id, 'cx-ch-1')
    seedChapter(store, course.id, 'cx-ch-2')
    const unipusCourse = store.upsertProviderCourse(
      {
        externalId: 'unipus:1',
        name: 'U校园课程',
        teacher: '李老师',
        sourceUrl: null
      },
      'unipus'
    ).course
    seedChapter(store, unipusCourse.id, 'up-ch-1', 'unipus')
    seedChapter(store, unipusCourse.id, 'up-ch-2', 'unipus')
    store.setMeta(
      CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY,
      JSON.stringify({ '100:201': new Date().toISOString() })
    )
    let skippedByPredicate = false
    const pull = vi.fn(async (_signal?: AbortSignal, options?: ChaoxingPullOptions) => {
      skippedByPredicate = options?.shouldSkipCourseChapters?.('100:201') === true
      return emptyPull({
        courses: [courseBundle()],
        skippedChapterCourseExternalIds: skippedByPredicate ? ['100:201'] : []
      })
    })
    const service = new ChaoxingSessionService(store, makeAdapter({ pull }))

    const status = await service.sync(false, { mode: 'smart' })
    expect(skippedByPredicate).toBe(true)
    expect(status.syncedChapters).toBe(2)
    expect(status.message).toContain('2 个章节')
    expect(status.message).not.toContain('0 个章节')
  })

  it('冷门课跳过时保留作业与章节，活跃课程不重复且排除 U校园资料通知', async () => {
    const store = openStore()
    const coldExternalId = '100:1'
    const activeExternalId = '100:2'
    const idleExternalId = '100:3'
    const cold = seedCourse(store, coldExternalId)
    const active = seedCourse(store, activeExternalId)
    const idle = seedCourse(store, idleExternalId)
    const farPast = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const coldDoneTask = {
      dueAt: farPast,
      platformStatusKind: 'reviewed' as const,
      status: 'done' as const
    }
    seedTask(store, cold.id, 'cold-task-1', coldDoneTask)
    seedTask(store, cold.id, 'cold-task-2', coldDoneTask)
    seedTask(store, cold.id, 'cold-unipus-task', { ...coldDoneTask, source: 'unipus' })
    seedChapter(store, cold.id, 'cold-ch-1')
    seedChapter(store, cold.id, 'cold-ch-2')
    seedTask(store, active.id, 'active-stale')
    seedChapter(store, active.id, 'active-fetched-ch')
    seedChapter(store, active.id, 'active-stale-ch')
    seedTask(store, idle.id, 'idle-stale')
    seedChapter(store, idle.id, 'idle-stale-ch')
    seedMaterial(store, cold.id, 'cx-material')
    seedMaterial(store, active.id, 'up-material-1', 'unipus')
    seedMaterial(store, active.id, 'up-material-2', 'unipus')
    seedNotice(store, 'cx-notice')
    seedNotice(store, 'up-notice-1', 'unipus')
    seedNotice(store, 'up-notice-2', 'unipus')
    store.setMeta(
      CHAOXING_COURSE_SYNCED_AT_META_KEY,
      JSON.stringify({ [coldExternalId]: new Date().toISOString() })
    )
    let skippedByPredicate = false
    const pull = vi.fn(async (_signal?: AbortSignal, options?: ChaoxingPullOptions) => {
      skippedByPredicate = options?.shouldSkipCourse?.(coldExternalId) === true
      return emptyPull({
        courses: [
          courseBundle(coldExternalId),
          courseBundle(activeExternalId),
          courseBundle(idleExternalId)
        ],
        tasks: [taskRecord(activeExternalId, 'active-fetched')],
        chapters: [chapterBundle(activeExternalId, 'active-fetched-ch')],
        skippedCourseExternalIds: skippedByPredicate ? [coldExternalId] : []
      })
    })
    const service = new ChaoxingSessionService(store, makeAdapter({ pull }))

    const status = await service.sync(false, { mode: 'smart' })
    expect(skippedByPredicate).toBe(true)
    expect(status.syncedTasks).toBe(3)
    expect(status.syncedChapters).toBe(3)
    expect(status.syncedMaterials).toBe(1)
    expect(status.syncedNotices).toBe(1)
    expect(status.message).toContain('3 项作业')
    expect(status.message).toContain('3 个章节')
    expect(status.message).toContain('1 条通知')
    expect(status.message).toContain('1 个资料')
  })
})

describe('开放作业详情 60 分钟缓存', () => {
  it('只跳过状态与标题未变的远期作业，紧急、未知截止或状态变化必须重读', () => {
    const store = openStore()
    const course = seedCourse(store)
    const now = Date.now()
    const iso = (offsetMs: number): string => new Date(now + offsetMs).toISOString()
    seedTask(store, course.id, 'far', { dueAt: iso(10 * 24 * 60 * 60 * 1000) })
    seedTask(store, course.id, 'urgent', { dueAt: iso(2 * 60 * 60 * 1000) })
    seedTask(store, course.id, 'unknown-due', { dueAt: UNKNOWN_DUE_AT })
    seedTask(store, course.id, 'overdue-open', { dueAt: iso(-60 * 60 * 1000) })
    seedTask(store, course.id, 'overdue-closed', {
      dueAt: iso(-60 * 60 * 1000),
      submissionClosed: true
    })
    seedTask(store, course.id, 'old-overdue', { dueAt: iso(-49 * 60 * 60 * 1000) })
    seedTask(store, course.id, 'reviewed', {
      dueAt: iso(10 * 24 * 60 * 60 * 1000),
      platformStatusKind: 'reviewed',
      score: '90',
      fullScore: '100'
    })
    seedTask(store, course.id, 'reviewed-no-score', {
      dueAt: iso(10 * 24 * 60 * 60 * 1000),
      platformStatusKind: 'reviewed'
    })

    const timestamps = Object.fromEntries(
      store
        .listTasks()
        .filter((task) => task.externalId)
        .map((task) => [task.externalId as string, new Date(now).toISOString()])
    )
    store.setMeta(CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY, JSON.stringify(timestamps))
    const skip = buildSmartTaskDetailSkip(store, now)

    expect(skip('far', 'not_submitted', 'far')).toBe(true)
    expect(skip('urgent', 'not_submitted', 'urgent')).toBe(false)
    expect(skip('unknown-due', 'not_submitted', 'unknown-due')).toBe(false)
    expect(skip('overdue-open', 'not_submitted', 'overdue-open')).toBe(false)
    expect(skip('overdue-closed', 'not_submitted', 'overdue-closed')).toBe(true)
    expect(skip('old-overdue', 'not_submitted', 'old-overdue')).toBe(true)
    expect(skip('far', 'not_submitted', '改过的标题')).toBe(false)
    expect(skip('far', 'submitted', 'far')).toBe(false)
    expect(skip('reviewed', 'reviewed', 'reviewed')).toBe(true)
    expect(skip('reviewed-no-score', 'reviewed', 'reviewed-no-score')).toBe(false)

    const staleAt = new Date(now - OPEN_TASK_DETAIL_TTL_MS - 60_000).toISOString()
    store.setMeta(
      CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY,
      JSON.stringify({ ...timestamps, far: staleAt })
    )
    expect(buildSmartTaskDetailSkip(store, now)('far', 'not_submitted', 'far')).toBe(false)
  })
})

describe('冷课程 24 小时延迟同步', () => {
  it('只跳过已结束、未收藏、无课表且无近期作业的课程', () => {
    const store = openStore()
    const now = Date.now()
    const fresh = new Date(now - 60_000).toISOString()
    const expired = new Date(now - 25 * 60 * 60 * 1000).toISOString()
    const cold = seedCourse(store, '100:1')
    const favorite = seedCourse(store, '100:2')
    store.setCourseFavorite(favorite.id, true)
    const scheduled = store.upsertProviderCourse(
      {
        externalId: '100:3',
        name: '有课表课程',
        teacher: '王老师',
        sourceUrl: null,
        schedule: [
          {
            id: 'session-1',
            weekday: 1,
            startTime: '08:00',
            endTime: '08:45',
            location: '教一 101',
            weeks: '1-16'
          }
        ]
      },
      'chaoxing'
    ).course
    const active = seedCourse(store, '100:4')
    const staleCourse = seedCourse(store, '100:5')
    const dueSoon = seedCourse(store, '100:6')
    seedTask(store, active.id, 'open-task')
    seedTask(store, staleCourse.id, 'archived-task', {
      dueAt: new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString(),
      platformStatusKind: 'reviewed',
      status: 'done'
    })
    seedTask(store, dueSoon.id, 'due-soon-task', {
      dueAt: new Date(now + 3 * 24 * 60 * 60 * 1000).toISOString(),
      platformStatusKind: 'reviewed',
      status: 'done'
    })
    expect(cold.schedule).toHaveLength(0)
    expect(scheduled.name).toBe('有课表课程')
    store.setMeta(
      CHAOXING_COURSE_SYNCED_AT_META_KEY,
      JSON.stringify({
        '100:1': fresh,
        '100:2': fresh,
        '100:3': fresh,
        '100:4': fresh,
        '100:5': expired,
        '100:6': fresh
      })
    )

    const skip = buildColdCourseSkip(store, now)
    expect(skip('100:1')).toBe(true)
    expect(skip('100:2')).toBe(false)
    expect(skip('100:3')).toBe(false)
    expect(skip('100:4')).toBe(false)
    expect(skip('100:5')).toBe(false)
    expect(skip('100:6')).toBe(false)
    expect(skip('999:999')).toBe(false)
  })
})

describe('单课程重试 TTL 与增量时间戳', () => {
  it('onlyIfStaleMs 命中缓存时零请求，过期时按 scanResources: false 拉取并盖章 TTL', async () => {
    const store = openStore()
    const bundle = courseBundle()
    const course = seedCourse(store)
    const freshIso = new Date().toISOString()
    store.setMeta(
      CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY,
      JSON.stringify({ [bundle.externalId]: freshIso })
    )
    store.setMeta(
      CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY,
      JSON.stringify({ [bundle.externalId]: freshIso })
    )
    const pullCourse = vi.fn(
      async (_externalId: string, _signal?: AbortSignal, _options?: ChaoxingPullOptions) =>
        emptyPull({
          courses: [bundle],
          chapters: [chapterResult(bundle.externalId)],
          materials: [materialGroup(bundle.externalId)]
        })
    )
    const service = new ChaoxingSessionService(store, makeAdapter({ pullCourse }))

    const cached = await service.retryCourse(course.id, {
      scanResources: false,
      onlyIfStaleMs: 15 * 60 * 1000
    })
    expect(cached.lastRunCached).toBe(true)
    expect(cached.lastOperationState).toBe('cached')
    expect(pullCourse).not.toHaveBeenCalled()

    const staleIso = new Date(Date.now() - 16 * 60 * 1000).toISOString()
    store.setMeta(
      CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY,
      JSON.stringify({ [bundle.externalId]: staleIso })
    )
    store.setMeta(
      CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY,
      JSON.stringify({ [bundle.externalId]: staleIso })
    )
    const refreshed = await service.retryCourse(course.id, {
      scanResources: false,
      onlyIfStaleMs: 15 * 60 * 1000
    })
    expect(refreshed.lastRunCached).toBe(false)
    expect(pullCourse).toHaveBeenCalledTimes(1)
    expect(pullCourse.mock.calls[0]?.[2]?.scanResources).toBe(false)
    expect(isCourseContentFresh(store, bundle.externalId, 15 * 60 * 1000)).toBe(true)
  })

  it('BLOCKED 之后的下一次拉取使用放慢的请求节奏', async () => {
    const store = openStore()
    const pull = vi
      .fn()
      .mockRejectedValueOnce(
        new ChaoxingAccessError(
          'BLOCKED',
          '学习通要求安全验证',
          'https://mooc1.chaoxing.com/verify'
        )
      )
      .mockResolvedValueOnce(emptyPull({ courses: [courseBundle()] }))
    const service = new ChaoxingSessionService(store, makeAdapter({ pull }))

    const blocked = await service.sync(false)
    expect(blocked.lastOutcome).toBe('failure')
    expect(blocked.challengeUrl).toBe('https://mooc1.chaoxing.com/verify')

    const recovered = await service.sync(false)
    expect(recovered.lastOutcome).toBe('success')
    const options = pull.mock.calls[1]?.[1]
    expect(options?.requestPacingMs).toBe(Math.round(220 * 1.5))
    expect(options?.requestJitterMs).toBe(Math.round(80 * 1.5))
    expect(options?.maxConcurrentRequests).toBeUndefined()
    expect(options?.courseConcurrency).toBeUndefined()
  })
})

describe('增量缓存保留与清理边界', () => {
  const cacheKeys = [
    CHAOXING_COURSE_CHAPTERS_SYNCED_AT_META_KEY,
    CHAOXING_COURSE_MATERIALS_SYNCED_AT_META_KEY,
    CHAOXING_COURSE_SYNCED_AT_META_KEY,
    CHAOXING_TASK_DETAIL_SYNCED_AT_META_KEY
  ]

  it('beginAccountSwitch（退出/更新重启）保留增量 TTL，只有 beginSessionReset 清空', () => {
    const store = openStore()
    const service = new ChaoxingSessionService(store, makeAdapter({}))
    const stamped = JSON.stringify({ '100:201': new Date().toISOString() })
    for (const key of cacheKeys) store.setMeta(key, stamped)
    expect(collectKnownNoticeExternalIds(store)).toEqual(new Set())

    service.beginAccountSwitch()
    for (const key of cacheKeys) expect(store.getMeta(key)).toBe(stamped)

    service.beginSessionReset()
    for (const key of cacheKeys) expect(store.getMeta(key)).toBe('')
    service.endSessionReset()
  })
})

describe('增量 TTL 只在真实读取或平台明确为空时盖章', () => {
  it('章节/资料读取失败（返回 null）时不盖章，下次 smart 同步会重试', () => {
    const store = openStore()
    seedCourse(store)
    const now = Date.now()

    recordIncrementalPullTimestamps(
      store,
      emptyPull({ courses: [courseBundle()], chapters: [], materials: [] }),
      new Date(now).toISOString()
    )

    const predicates = buildCourseContentSkipPredicates(store, now)
    expect(predicates.shouldSkipCourseChapters('100:201')).toBe(false)
    expect(predicates.shouldSkipCourseMaterials('100:201')).toBe(false)
    // 课程本身是读到的，课程级时间戳仍要推进。
    expect(store.getMeta(CHAOXING_COURSE_SYNCED_AT_META_KEY) ?? '').toContain('100:201')
  })

  it('读到真实章节与资料条目时盖章', () => {
    const store = openStore()
    seedCourse(store)
    const now = Date.now()

    recordIncrementalPullTimestamps(
      store,
      emptyPull({
        courses: [courseBundle()],
        chapters: [chapterResult()],
        materials: [materialGroup()]
      }),
      new Date(now).toISOString()
    )

    const predicates = buildCourseContentSkipPredicates(store, now)
    expect(predicates.shouldSkipCourseChapters('100:201')).toBe(true)
    expect(predicates.shouldSkipCourseMaterials('100:201')).toBe(true)
  })

  it('平台明确返回空页时盖章，避免每次同步都重读空课程', () => {
    const store = openStore()
    seedCourse(store)
    const now = Date.now()

    recordIncrementalPullTimestamps(
      store,
      emptyPull({
        courses: [courseBundle()],
        chapters: [],
        materials: [],
        emptyChapterCourseExternalIds: ['100:201'],
        emptyMaterialCourseExternalIds: ['100:201']
      }),
      new Date(now).toISOString()
    )

    const predicates = buildCourseContentSkipPredicates(store, now)
    expect(predicates.shouldSkipCourseChapters('100:201')).toBe(true)
    expect(predicates.shouldSkipCourseMaterials('100:201')).toBe(true)
  })
})

describe('BLOCKED 恢复节奏', () => {
  it('retryCourse 在 BLOCKED 之后同样使用放慢的请求节奏', async () => {
    const store = openStore()
    const bundle = courseBundle()
    const course = seedCourse(store)
    const pull = vi
      .fn()
      .mockRejectedValueOnce(
        new ChaoxingAccessError(
          'BLOCKED',
          '学习通要求安全验证',
          'https://mooc1.chaoxing.com/verify'
        )
      )
    const pullCourse = vi.fn(
      async (_externalId: string, _signal?: AbortSignal, _options?: ChaoxingPullOptions) =>
        emptyPull({ courses: [bundle] })
    )
    const service = new ChaoxingSessionService(store, makeAdapter({ pull, pullCourse }))

    const blocked = await service.sync(false)
    expect(blocked.challengeUrl).toBe('https://mooc1.chaoxing.com/verify')

    await service.retryCourse(course.id, { scanResources: false })
    expect(pullCourse).toHaveBeenCalledTimes(1)
    const options = pullCourse.mock.calls[0]?.[2]
    expect(options?.requestPacingMs).toBe(Math.round(220 * 1.5))
    expect(options?.requestJitterMs).toBe(Math.round(80 * 1.5))
  })

  it('未处于封锁状态时 retryCourse 不额外放慢', async () => {
    const store = openStore()
    const bundle = courseBundle()
    const course = seedCourse(store)
    const pullCourse = vi.fn(
      async (_externalId: string, _signal?: AbortSignal, _options?: ChaoxingPullOptions) =>
        emptyPull({ courses: [bundle] })
    )
    const service = new ChaoxingSessionService(store, makeAdapter({ pullCourse }))

    await service.retryCourse(course.id, { scanResources: false })
    const options = pullCourse.mock.calls[0]?.[2]
    expect(options?.requestPacingMs).toBeUndefined()
    expect(options?.requestJitterMs).toBeUndefined()
  })
})

describe('深度同步低并发慢节流', () => {
  it('deep 使用独立并发与节流，smart/auto 保持原行为', () => {
    const store = openStore()
    const status = new ChaoxingSessionService(store, makeAdapter({})).getStatus()

    expect(buildPullPacingOptions('deep', status)).toEqual({
      maxConcurrentRequests: 1,
      courseConcurrency: 1,
      requestPacingMs: 450,
      requestJitterMs: 180
    })
    expect(buildPullPacingOptions('smart', status)).toEqual({})
    expect(buildPullPacingOptions('auto', status)).toEqual({})

    const blocked: ChaoxingSessionStatus = {
      ...status,
      message: '学习通要求安全验证',
      challengeUrl: 'https://mooc1.chaoxing.com/verify'
    }
    expect(buildPullPacingOptions('deep', blocked)).toEqual({
      maxConcurrentRequests: 1,
      courseConcurrency: 1,
      requestPacingMs: 675,
      requestJitterMs: 270
    })
    expect(buildPullPacingOptions('smart', blocked)).toEqual({
      requestPacingMs: Math.round(220 * 1.5),
      requestJitterMs: Math.round(80 * 1.5)
    })
    expect(buildPullPacingOptions('auto', blocked)).toEqual({
      requestPacingMs: Math.round(220 * 1.5),
      requestJitterMs: Math.round(80 * 1.5)
    })
  })

  it('deep 同步（force 与显式 mode）在正常态下传低并发慢节流', async () => {
    const store = openStore()
    const pull = vi.fn(async (_signal?: AbortSignal, _options?: ChaoxingPullOptions) =>
      emptyPull({ courses: [courseBundle()] })
    )
    const service = new ChaoxingSessionService(store, makeAdapter({ pull }))

    await service.sync(true)
    expect(pull.mock.calls[0]?.[1]).toMatchObject({
      maxConcurrentRequests: 1,
      courseConcurrency: 1,
      requestPacingMs: 450,
      requestJitterMs: 180
    })

    await service.sync(false, { mode: 'deep' })
    expect(pull.mock.calls[1]?.[1]).toMatchObject({
      maxConcurrentRequests: 1,
      courseConcurrency: 1,
      requestPacingMs: 450,
      requestJitterMs: 180
    })
  })

  it('deep 同步（force 与显式 mode）在 BLOCKED 恢复态下传放慢节流', async () => {
    const store = openStore()
    const blockedError = () =>
      new ChaoxingAccessError('BLOCKED', '学习通要求安全验证', 'https://mooc1.chaoxing.com/verify')
    const pull = vi
      .fn()
      .mockRejectedValueOnce(blockedError())
      .mockResolvedValueOnce(emptyPull({ courses: [courseBundle()] }))
      .mockRejectedValueOnce(blockedError())
      .mockResolvedValueOnce(emptyPull({ courses: [courseBundle()] }))
    const service = new ChaoxingSessionService(store, makeAdapter({ pull }))

    await service.sync(false, { mode: 'smart' })
    await service.sync(true)
    expect(pull.mock.calls[1]?.[1]).toMatchObject({
      maxConcurrentRequests: 1,
      courseConcurrency: 1,
      requestPacingMs: 675,
      requestJitterMs: 270
    })

    await service.sync(false, { mode: 'smart' })
    await service.sync(false, { mode: 'deep' })
    expect(pull.mock.calls[3]?.[1]).toMatchObject({
      maxConcurrentRequests: 1,
      courseConcurrency: 1,
      requestPacingMs: 675,
      requestJitterMs: 270
    })
  })

  it('真实适配器在 deep 限流下多课程、课表、考试与通知并发峰值严格为 1', async () => {
    const fixtures = [
      { courseId: '1001', clazzId: '2001', cpi: '3001', name: '课程一' },
      { courseId: '1002', clazzId: '2002', cpi: '3002', name: '课程二' }
    ] as const
    const courseListHtml = `<ul class="course-list">${fixtures
      .map(
        (course) => `<li>
          <a href="/visit/stucoursemiddle?courseid=${course.courseId}&clazzid=${course.clazzId}&cpi=${course.cpi}&ismooc2=1">
            <span class="course-name" title="${course.name}">${course.name}</span>
          </a>
          <p class="line2 color3" title="张老师">张老师</p>
        </li>`
      )
      .join('')}</ul>`
    const courseMiddleHtml =
      '<input name="enc" value="course-enc"><input name="openc" value="course-openc"><input name="t" value="course-t">'
    const scheduleBody = JSON.stringify({
      result: 1,
      data: { curriculum: { maxWeek: 1, currentWeek: 1 }, lessonArray: [] }
    })
    const requests: string[] = []
    let activeRequests = 0
    let maxActiveRequests = 0
    const ok = (url: string, body: string) => ({
      status: 200,
      finalUrl: url,
      body,
      transport: 'session_fetch' as const
    })
    const client: SessionHttpClient = {
      countCookieDomains: async () => 2,
      request: async (input: SessionHttpRequest) => {
        requests.push(input.url)
        activeRequests += 1
        maxActiveRequests = Math.max(maxActiveRequests, activeRequests)
        try {
          await new Promise((resolve) => setTimeout(resolve, 1))
          const { url } = input
          if (url.includes('/mooc2-ans/visit/courses/list')) return ok(url, courseListHtml)
          if (url.includes('/visit/stucoursemiddle')) return ok(url, courseMiddleHtml)
          if (url.includes('/pc/curriculum/getMyLessons')) return ok(url, scheduleBody)
          if (url.includes('/exam-ans/exam/test/examcode/examlist')) {
            return ok(url, '<title>考试列表</title>暂无符合条件的考试')
          }
          if (url.includes('/pc/notice/getNoticeList')) {
            return ok(url, JSON.stringify({ notices: { list: [], lastGetId: 0 } }))
          }
          if (url.includes('/mooc2-ans/mycourse/studentcourse')) return ok(url, '暂无章节')
          if (url.includes('/coursedata/stu-datalist')) return ok(url, '暂无资料')
          return ok(url, '{}')
        } finally {
          activeRequests -= 1
        }
      }
    }
    const adapter = new ChaoxingSessionAdapter(
      client,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { defaultRequestPacingMs: 0, defaultRequestJitterMs: 0 }
    )

    const result = await adapter.pull(undefined, {
      skipSessionCheck: true,
      verifiedUid: null,
      skipScheduleFetch: false,
      maxConcurrentRequests: 1,
      courseConcurrency: 1,
      requestPacingMs: 0,
      requestJitterMs: 0
    })

    expect(result.courses).toHaveLength(2)
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([])
    expect(requests.some((url) => url.includes('/mooc2-ans/visit/courses/list'))).toBe(true)
    expect(requests.filter((url) => url.includes('/visit/stucoursemiddle'))).toHaveLength(2)
    expect(requests.some((url) => url.includes('/pc/curriculum/getMyLessons'))).toBe(true)
    expect(requests.some((url) => url.includes('/exam-ans/exam/test/examcode/examlist'))).toBe(true)
    expect(requests.some((url) => url.includes('/pc/notice/getNoticeList'))).toBe(true)
    expect(requests.some((url) => url.includes('/mooc2-ans/mycourse/studentcourse'))).toBe(true)
    expect(requests.some((url) => url.includes('/coursedata/stu-datalist'))).toBe(true)
    expect(maxActiveRequests).toBe(1)
  })
})

describe('SyncController.refreshCourseIfStale', () => {
  function baseStatus(store: StudyNextStore): ChaoxingSessionStatus {
    return new ChaoxingSessionService(store, makeAdapter({})).getStatus()
  }

  function createController(input: {
    status: ChaoxingSessionStatus
    retryCourse?: ReturnType<typeof vi.fn>
    sync?: ReturnType<typeof vi.fn>
    canRunAutoSync?: boolean
    refreshBootstrap?: ReturnType<typeof vi.fn>
    notify?: ReturnType<typeof vi.fn>
    onStateChange?: () => void
  }) {
    const retryCourse =
      input.retryCourse ?? vi.fn(async () => ({ ...input.status, lastRunCached: false }))
    const sync = input.sync ?? vi.fn(async () => input.status)
    const refreshBootstrap =
      input.refreshBootstrap ?? vi.fn(async () => ({}) as unknown as BootstrapData)
    const notify = input.notify ?? vi.fn()
    const controller = new SyncController({
      api: {
        check: async () => input.status,
        sync: sync as unknown as (
          force?: boolean,
          operationId?: string
        ) => Promise<ChaoxingSessionStatus>,
        retryCourse: retryCourse as unknown as (
          courseId: string,
          operationId?: string,
          options?: { scanResources?: boolean; silent?: boolean; onlyIfStaleMs?: number }
        ) => Promise<ChaoxingSessionStatus>,
        cancel: async () => input.status
      },
      getData: () => null,
      setChaoxingStatus: () => undefined,
      refreshBootstrap: refreshBootstrap as unknown as () => Promise<BootstrapData>,
      setAutoSyncError: () => undefined,
      notify: notify as unknown as (kind: 'info' | 'success' | 'error', message: string) => void,
      errorMessage: (error) => (error instanceof Error ? error.message : String(error)),
      canRunAutoSync: () => input.canRunAutoSync !== false,
      getRecentOpenedTask: () => null,
      delay: async () => undefined,
      ...(input.onStateChange ? { onStateChange: input.onStateChange } : {})
    })
    return { controller, retryCourse, sync, refreshBootstrap, notify }
  }

  it('忙碌或不允许自动同步时直接返回 false，不发起请求也不打扰用户', async () => {
    const store = openStore()
    const status = baseStatus(store)
    const disabled = createController({ status, canRunAutoSync: false })
    expect(await disabled.controller.refreshCourseIfStale('course-1')).toBe(false)
    expect(disabled.retryCourse).not.toHaveBeenCalled()

    let release: (value: ChaoxingSessionStatus) => void = () => undefined
    const pendingSync = new Promise<ChaoxingSessionStatus>((resolve) => {
      release = resolve
    })
    const busySync = vi.fn(() => pendingSync)
    const busy = createController({ status, sync: busySync })
    const manual = busy.controller.runManualSync(false, { silent: true })
    expect(await busy.controller.refreshCourseIfStale('course-1')).toBe(false)
    expect(busy.retryCourse).not.toHaveBeenCalled()
    release(status)
    await manual
    expect(busy.notify).not.toHaveBeenCalled()
  })

  it('课程过期时静默调用 retryCourse 并刷新 bootstrap', async () => {
    const store = openStore()
    const status = baseStatus(store)
    const { controller, retryCourse, refreshBootstrap, notify } = createController({ status })

    expect(await controller.refreshCourseIfStale('course-1', 15 * 60 * 1000)).toBe(true)
    expect(retryCourse).toHaveBeenCalledWith('course-1', expect.any(String), {
      scanResources: false,
      silent: true,
      onlyIfStaleMs: 15 * 60 * 1000
    })
    expect(refreshBootstrap).toHaveBeenCalledTimes(1)
    expect(notify).not.toHaveBeenCalled()
  })

  it('缓存命中或请求失败时返回 false 且不刷新、不报错', async () => {
    const store = openStore()
    const status = baseStatus(store)
    const cached = createController({
      status,
      retryCourse: vi.fn(async () => ({ ...status, lastRunCached: true }))
    })
    expect(await cached.controller.refreshCourseIfStale('course-1')).toBe(false)
    expect(cached.refreshBootstrap).not.toHaveBeenCalled()

    const failed = createController({
      status,
      retryCourse: vi.fn(async () => {
        throw new Error('网络错误')
      })
    })
    expect(await failed.controller.refreshCourseIfStale('course-1')).toBe(false)
    expect(failed.notify).not.toHaveBeenCalled()
  })

  it('runManualSync 会把显式同步模式转发给 api.sync', async () => {
    const store = openStore()
    const status = baseStatus(store)
    const { controller, sync } = createController({ status })
    await controller.runManualSync(false, { silent: true, mode: 'smart' })
    expect(sync).toHaveBeenCalledWith(false, expect.any(String), 'smart')
  })
})
