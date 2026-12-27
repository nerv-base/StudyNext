import type { Dispatch, SetStateAction } from 'react'
import { create } from 'zustand'
import type { SyncCoordinatorSnapshot } from '@shared/sync-controller'

export const INITIAL_SYNC_SNAPSHOT: SyncCoordinatorSnapshot = {
  isSyncing: false,
  activeKind: null,
  progress: null,
  cancelling: false
}

function resolveStateAction<T>(current: T, action: SetStateAction<T>): T {
  return typeof action === 'function' ? (action as (previous: T) => T)(current) : action
}

export interface SyncStoreState {
  autoSyncError: string | null
  syncSnapshot: SyncCoordinatorSnapshot
  setAutoSyncError: Dispatch<SetStateAction<string | null>>
  setSyncSnapshot: Dispatch<SetStateAction<SyncCoordinatorSnapshot>>
}

export const useSyncStore = create<SyncStoreState>()((set) => ({
  autoSyncError: null,
  syncSnapshot: INITIAL_SYNC_SNAPSHOT,
  setAutoSyncError: (action) =>
    set((state) => ({ autoSyncError: resolveStateAction(state.autoSyncError, action) })),
  setSyncSnapshot: (action) =>
    set((state) => ({ syncSnapshot: resolveStateAction(state.syncSnapshot, action) }))
}))
