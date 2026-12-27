import type { Dispatch, SetStateAction } from 'react'
import { create } from 'zustand'
import type { IncrementalRefreshResult } from '@shared/bootstrap-refresh'
import type { BootstrapData } from '@shared/types'
import { getStudyNextApi } from '../api/client'

export type ResolvedTheme = 'light' | 'dark'

function initialResolvedTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function resolveStateAction<T>(current: T, action: SetStateAction<T>): T {
  return typeof action === 'function' ? (action as (previous: T) => T)(current) : action
}

export function snapshotIdentity(snapshot: BootstrapData | null): string | null {
  if (!snapshot) return null
  const workspaceId = snapshot.appInfo.workspace.id
  const accountId = snapshot.appInfo.workspace.accountId ?? ''
  const studentId = snapshot.chaoxing.studentId ?? ''
  if (!workspaceId && !accountId && !studentId) return null
  return `${workspaceId}|${accountId}|${studentId}`
}

export interface WorkspaceState {
  data: BootstrapData | null
  loading: boolean
  fatal: string | null
  dataRevision: number
  resolvedTheme: ResolvedTheme
  setData: Dispatch<SetStateAction<BootstrapData | null>>
  setDataSilent: Dispatch<SetStateAction<BootstrapData | null>>
  setLoading: (loading: boolean) => void
  setFatal: (fatal: string | null) => void
  setResolvedTheme: (theme: ResolvedTheme) => void
  refreshBootstrap: () => Promise<BootstrapData>
  refreshBootstrapIncremental: () => Promise<IncrementalRefreshResult>
}

export const useWorkspaceStore = create<WorkspaceState>()((set, get) => ({
  data: null,
  loading: true,
  fatal: null,
  dataRevision: 0,
  resolvedTheme: initialResolvedTheme(),
  setData: (action) =>
    set((state) => ({
      data: resolveStateAction(state.data, action),
      dataRevision: state.dataRevision + 1
    })),
  setDataSilent: (action) =>
    set((state) => ({
      data: resolveStateAction(state.data, action)
    })),
  setLoading: (loading) => set({ loading }),
  setFatal: (fatal) => set({ fatal }),
  setResolvedTheme: (resolvedTheme) => set({ resolvedTheme }),
  refreshBootstrap: async () => {
    const requestRevision = get().dataRevision + 1
    set({ dataRevision: requestRevision })
    const next = await getStudyNextApi().bootstrap()
    // 只有在此期间没有更新的快照或本地修改发生时才覆盖，防止慢请求回卷界面状态。
    if (get().dataRevision === requestRevision) set({ data: next })
    return next
  },
  refreshBootstrapIncremental: async () => {
    const startRevision = get().dataRevision
    const startIdentity = snapshotIdentity(get().data)
    try {
      const next = await getStudyNextApi().bootstrap()
      // 切号后不能提交旧工作区快照，也不能为旧工作区安排重试。
      if (
        snapshotIdentity(get().data) !== startIdentity ||
        (startIdentity !== null && snapshotIdentity(next) !== startIdentity)
      )
        return 'failed'
      // 本地修改或正式刷新使中间快照过时；允许同工作区的通知重试。
      if (startRevision !== get().dataRevision) return 'discarded'
      set({ data: next, dataRevision: get().dataRevision + 1 })
      return 'applied'
    } catch {
      return 'failed'
    }
  }
}))
