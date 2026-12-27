import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppUpdateState, BootstrapData, StudyNextApi, Task } from '@shared/types'
import { getStudyNextApi } from '../../src/renderer/src/api/client'
import { useOverlayStore } from '../../src/renderer/src/stores/overlay-store'
import { useSyncStore } from '../../src/renderer/src/stores/sync-store'
import { snapshotIdentity, useWorkspaceStore } from '../../src/renderer/src/stores/workspace-store'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { resolve, reject, promise }
}

function makeBootstrap(workspaceId: string, studentId = `student-${workspaceId}`): BootstrapData {
  return {
    appInfo: {
      workspace: {
        id: workspaceId,
        accountId: `account-${workspaceId}`,
        mode: 'account'
      }
    },
    chaoxing: { studentId }
  } as unknown as BootstrapData
}

function stubStudyNextWindow(studynext: unknown): void {
  vi.stubGlobal('window', { studynext })
}

beforeEach(() => {
  useOverlayStore.getState().clearToastTimers()
  useOverlayStore.setState(useOverlayStore.getInitialState(), true)
  useWorkspaceStore.setState(useWorkspaceStore.getInitialState(), true)
  useSyncStore.setState(useSyncStore.getInitialState(), true)
  vi.useRealTimers()
})

afterEach(() => {
  useOverlayStore.getState().clearToastTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('getStudyNextApi', () => {
  it('每次调用都动态读取 window.studynext，不缓存模块加载时的引用', () => {
    const first = { marker: 'first' } as unknown as StudyNextApi
    const second = { marker: 'second' } as unknown as StudyNextApi

    stubStudyNextWindow(first)
    expect(getStudyNextApi()).toBe(first)

    stubStudyNextWindow(second)
    expect(getStudyNextApi()).toBe(second)
  })

  it('同一个 window 上替换 studynext 后立即生效', () => {
    const first = { marker: 'first' } as unknown as StudyNextApi
    const second = { marker: 'second' } as unknown as StudyNextApi
    const target = { studynext: first }

    vi.stubGlobal('window', target)
    expect(getStudyNextApi()).toBe(first)

    target.studynext = second
    expect(getStudyNextApi()).toBe(second)
  })
})

describe('workspace store', () => {
  it('setData 自增 revision，setDataSilent 更新数据但不自增 revision', () => {
    const first = makeBootstrap('workspace-a')
    const second = makeBootstrap('workspace-b')
    const third = makeBootstrap('workspace-c')

    useWorkspaceStore.getState().setData(first)
    expect(useWorkspaceStore.getState().data).toBe(first)
    expect(useWorkspaceStore.getState().dataRevision).toBe(1)

    useWorkspaceStore.getState().setDataSilent(second)
    expect(useWorkspaceStore.getState().data).toBe(second)
    expect(useWorkspaceStore.getState().dataRevision).toBe(1)

    useWorkspaceStore.getState().setDataSilent(() => third)
    expect(useWorkspaceStore.getState().data).toBe(third)
    expect(useWorkspaceStore.getState().dataRevision).toBe(1)

    useWorkspaceStore.getState().setData(first)
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)
  })

  it('refreshBootstrap 的旧响应不会覆盖更新后的数据（revision 防回卷）', async () => {
    const stale = makeBootstrap('stale')
    const local = makeBootstrap('local')
    const pending = deferred<BootstrapData>()
    const bootstrap = vi.fn<StudyNextApi['bootstrap']>().mockImplementation(() => pending.promise)
    stubStudyNextWindow({ bootstrap })

    const refreshing = useWorkspaceStore.getState().refreshBootstrap()
    expect(useWorkspaceStore.getState().dataRevision).toBe(1)

    useWorkspaceStore.getState().setData(local)
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)

    pending.resolve(stale)
    await expect(refreshing).resolves.toBe(stale)
    expect(useWorkspaceStore.getState().data).toBe(local)
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)
  })

  it('后发起的 refreshBootstrap 优先，先发起的旧响应被丢弃', async () => {
    const stale = makeBootstrap('stale')
    const fresh = makeBootstrap('fresh')
    const first = deferred<BootstrapData>()
    const second = deferred<BootstrapData>()
    const bootstrap = vi
      .fn<StudyNextApi['bootstrap']>()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise)
    stubStudyNextWindow({ bootstrap })

    const pendingFirst = useWorkspaceStore.getState().refreshBootstrap()
    const pendingSecond = useWorkspaceStore.getState().refreshBootstrap()
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)

    first.resolve(stale)
    await pendingFirst
    expect(useWorkspaceStore.getState().data).toBeNull()

    second.resolve(fresh)
    await pendingSecond
    expect(useWorkspaceStore.getState().data).toBe(fresh)
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)
  })

  it('setDataSilent 不打断在途 refreshBootstrap，完整快照仍可落地', async () => {
    const initial = makeBootstrap('workspace-a')
    const silent = makeBootstrap('workspace-a')
    const full = makeBootstrap('workspace-a')
    useWorkspaceStore.getState().setData(initial)
    const pending = deferred<BootstrapData>()
    stubStudyNextWindow({
      bootstrap: vi.fn<StudyNextApi['bootstrap']>().mockImplementation(() => pending.promise)
    })

    const refreshing = useWorkspaceStore.getState().refreshBootstrap()
    useWorkspaceStore.getState().setDataSilent(silent)
    expect(useWorkspaceStore.getState().data).toBe(silent)
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)

    pending.resolve(full)
    await refreshing
    expect(useWorkspaceStore.getState().data).toBe(full)
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)
  })

  it('refreshBootstrapIncremental 在切号后丢弃旧工作区快照', async () => {
    const original = makeBootstrap('workspace-a', 'student-a')
    const switched = makeBootstrap('workspace-b', 'student-b')
    useWorkspaceStore.getState().setData(original)
    const pending = deferred<BootstrapData>()
    stubStudyNextWindow({
      bootstrap: vi.fn<StudyNextApi['bootstrap']>().mockImplementation(() => pending.promise)
    })

    const incremental = useWorkspaceStore.getState().refreshBootstrapIncremental()
    useWorkspaceStore.getState().setData(switched)
    pending.resolve(makeBootstrap('workspace-a', 'student-a'))

    await expect(incremental).resolves.toBe('failed')
    expect(useWorkspaceStore.getState().data).toBe(switched)
    expect(snapshotIdentity(useWorkspaceStore.getState().data)).toBe(
      'workspace-b|account-workspace-b|student-b'
    )
  })

  it('refreshBootstrapIncremental 在同工作区本地修改后丢弃中间快照', async () => {
    const original = makeBootstrap('workspace-a', 'student-a')
    const localEdit = makeBootstrap('workspace-a', 'student-a')
    useWorkspaceStore.getState().setData(original)
    const pending = deferred<BootstrapData>()
    stubStudyNextWindow({
      bootstrap: vi.fn<StudyNextApi['bootstrap']>().mockImplementation(() => pending.promise)
    })

    const incremental = useWorkspaceStore.getState().refreshBootstrapIncremental()
    useWorkspaceStore.getState().setData(localEdit)
    pending.resolve(makeBootstrap('workspace-a', 'student-a'))

    await expect(incremental).resolves.toBe('discarded')
    expect(useWorkspaceStore.getState().data).toBe(localEdit)
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)
  })

  it('refreshBootstrapIncremental 在身份与 revision 未变化时应用并推进 revision', async () => {
    const original = makeBootstrap('workspace-a', 'student-a')
    const next = makeBootstrap('workspace-a', 'student-a')
    useWorkspaceStore.getState().setData(original)
    stubStudyNextWindow({
      bootstrap: vi.fn<StudyNextApi['bootstrap']>().mockResolvedValue(next)
    })

    await expect(useWorkspaceStore.getState().refreshBootstrapIncremental()).resolves.toBe(
      'applied'
    )
    expect(useWorkspaceStore.getState().data).toBe(next)
    expect(useWorkspaceStore.getState().dataRevision).toBe(2)
  })
})

describe('overlay store', () => {
  it('notify 追加 toast，并在 5 秒后自动移除', () => {
    vi.useFakeTimers()
    useOverlayStore.getState().notify('success', '已保存')

    expect(useOverlayStore.getState().toasts).toEqual([
      { id: expect.any(Number), kind: 'success', message: '已保存' }
    ])
    vi.advanceTimersByTime(4999)
    expect(useOverlayStore.getState().toasts).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(useOverlayStore.getState().toasts).toEqual([])
  })

  it('dismissToast 立即移除目标 toast、清理定时器并保留其余 toast', () => {
    vi.useFakeTimers()
    useOverlayStore.getState().notify('info', '第一条')
    useOverlayStore.getState().notify('error', '第二条')
    const [first, second] = useOverlayStore.getState().toasts
    if (!first || !second) throw new Error('expected two toasts')

    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout')
    useOverlayStore.getState().dismissToast(first.id)
    expect(clearTimeoutSpy).toHaveBeenCalled()
    clearTimeoutSpy.mockRestore()
    expect(useOverlayStore.getState().toasts).toEqual([second])

    vi.advanceTimersByTime(5000)
    expect(useOverlayStore.getState().toasts).toEqual([])
  })

  it('toast 队列最多保留最近 4 条', () => {
    vi.useFakeTimers()
    for (let index = 0; index < 5; index += 1) {
      useOverlayStore.getState().notify('info', `消息 ${index}`)
    }
    expect(useOverlayStore.getState().toasts.map((toast) => toast.message)).toEqual([
      '消息 1',
      '消息 2',
      '消息 3',
      '消息 4'
    ])
  })

  it('弹窗、面板与窗口状态切换保持同步', () => {
    const updateState: AppUpdateState = {
      stage: 'idle',
      currentVersion: '0.8.2',
      latestVersion: null,
      releaseUrl: null,
      publishedAt: null,
      notesPreview: null,
      canAutoInstall: false,
      downloadedBytes: 0,
      totalBytes: null,
      percent: null,
      downloadedFilePath: null,
      message: '',
      checkedAt: null
    }
    const task = { id: 'task-1' } as unknown as Task
    const overlay = useOverlayStore.getState()

    overlay.setSelectedTaskId('task-1')
    overlay.setSubmissionModal({ taskId: 'task-1' })
    overlay.setPortalStagedBanner({
      taskId: 'task-1',
      taskTitle: '课程作业',
      message: '已填入提交区',
      cloudDraftSaved: true,
      uploadedCount: 1,
      failedCount: 0
    })
    overlay.setEditor({ task: null, defaultCourseId: 'course-1' })
    overlay.setConfirmTask(task)
    overlay.setDeleting(true)
    overlay.setCommandOpen(true)
    overlay.setQuickStartOpen(true)
    overlay.setFeedbackOpen(true)
    overlay.setShortcutsOpen(true)
    overlay.setPdfPreviewTarget({ title: '课程资料.pdf' })
    overlay.setZoomMenuOpen(true)
    overlay.setMaterialDownloadsOpen(true)
    overlay.setGlobalDownloadsOpen(true)
    overlay.setPortalDownloadsOpen(true)
    overlay.setMaximized(true)
    overlay.setUpdateState(updateState)
    overlay.setDismissedUpdateVersion('0.8.3')

    const next = useOverlayStore.getState()
    expect(next.selectedTaskId).toBe('task-1')
    expect(next.submissionModal).toEqual({ taskId: 'task-1' })
    expect(next.portalStagedBanner?.taskTitle).toBe('课程作业')
    expect(next.editor).toEqual({ task: null, defaultCourseId: 'course-1' })
    expect(next.confirmTask).toBe(task)
    expect(next.deleting).toBe(true)
    expect(next.commandOpen).toBe(true)
    expect(next.quickStartOpen).toBe(true)
    expect(next.feedbackOpen).toBe(true)
    expect(next.shortcutsOpen).toBe(true)
    expect(next.pdfPreviewTarget).toEqual({ title: '课程资料.pdf' })
    expect(next.zoomMenuOpen).toBe(true)
    expect(next.materialDownloadsOpen).toBe(true)
    expect(next.globalDownloadsOpen).toBe(true)
    expect(next.portalDownloadsOpen).toBe(true)
    expect(next.maximized).toBe(true)
    expect(next.updateState).toBe(updateState)
    expect(next.dismissedUpdateVersion).toBe('0.8.3')

    next.setCommandOpen((open) => !open)
    next.setSelectedTaskId(null)
    next.setEditor(null)
    next.setConfirmTask(null)
    expect(useOverlayStore.getState().commandOpen).toBe(false)
    expect(useOverlayStore.getState().selectedTaskId).toBeNull()
    expect(useOverlayStore.getState().editor).toBeNull()
    expect(useOverlayStore.getState().confirmTask).toBeNull()
  })
})

describe('sync store', () => {
  it('保存自动同步错误与同步协调器快照', () => {
    useSyncStore.getState().setAutoSyncError('自动同步失败')
    useSyncStore.getState().setSyncSnapshot((snapshot) => ({
      ...snapshot,
      isSyncing: true,
      activeKind: 'manual_sync'
    }))

    expect(useSyncStore.getState().autoSyncError).toBe('自动同步失败')
    expect(useSyncStore.getState().syncSnapshot).toMatchObject({
      isSyncing: true,
      activeKind: 'manual_sync'
    })
  })
})
