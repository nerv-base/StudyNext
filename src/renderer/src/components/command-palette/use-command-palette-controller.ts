import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  PALETTE_SCOPES,
  searchCommandPalette,
  type PaletteActionId,
  type PaletteResultItem,
  type PaletteScope
} from '@shared/command-search'
import { buildCourseDisplayMap } from '@shared/today-schedule'
import { useMinuteClock } from '../../hooks/useMinuteClock'
import { hasOpenModal } from '../modal-focus'
import {
  buildRecentPaletteItems,
  getPaletteCycleCandidates,
  getSecondaryAction,
  loadRecentVisits,
  saveRecentVisit,
  type RecentVisitRef
} from './palette-helpers'
import { usePaletteHighlight } from './use-palette-highlight'
import type { CommandPaletteProps } from './types'

export function useCommandPaletteController({
  open,
  onClose,
  courses,
  tasks,
  exams = [],
  materials,
  notes = [],
  notices,
  activities = [],
  chapters,
  workspaceId = 'local',
  onNavigate,
  onOpenTask,
  onOpenCourse,
  onOpenChapter,
  onOpenMaterial,
  onOpenNote,
  onOpenNotice,
  onOpenExam,
  onOpenActivity,
  onOpenTaskInPortal,
  onOpenSubmissionWorkbench,
  onToggleTask,
  onOpenOfficialUrl,
  onCreateTask,
  onCreateNote,
  onOpenDownloads,
  onRefresh,
  onExportIcs,
  onRefreshActivities,
  onOpenQuickStart,
  onOpenFeedback,
  onOpenShortcuts,
  onToggleTheme,
  onZoomIn,
  onZoomOut,
  onZoomReset
}: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<PaletteScope>('all')
  const [scopeLimit, setScopeLimit] = useState(60)
  const [activeIndex, setActiveIndex] = useState(0)
  const [recentVisits, setRecentVisits] = useState<RecentVisitRef[]>(() =>
    loadRecentVisits(workspaceId)
  )
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const emptyActionsRef = useRef<HTMLDivElement | null>(null)
  const pointerPositionRef = useRef<{ x: number; y: number } | null>(null)
  const now = useMinuteClock(open)

  useEffect(() => {
    setRecentVisits(loadRecentVisits(workspaceId))
  }, [workspaceId, open])

  useEffect(() => {
    if (!open) {
      setQuery('')
      setScope('all')
      setScopeLimit(60)
      setActiveIndex(0)
      return
    }
    inputRef.current?.focus()
    const timer = window.setTimeout(() => inputRef.current?.focus(), 24)
    return () => window.clearTimeout(timer)
  }, [open])

  const availableActions = useMemo<Partial<Record<PaletteActionId, boolean>>>(
    () => ({
      'create-note': Boolean(onCreateNote),
      'zoom-in': Boolean(onZoomIn),
      'zoom-out': Boolean(onZoomOut),
      'zoom-reset': Boolean(onZoomReset),
      'export-ics': Boolean(onExportIcs),
      'refresh-activities': Boolean(onRefreshActivities),
      'open-quick-start': Boolean(onOpenQuickStart),
      'open-feedback': Boolean(onOpenFeedback),
      'open-shortcuts': Boolean(onOpenShortcuts)
    }),
    [
      onCreateNote,
      onExportIcs,
      onOpenFeedback,
      onOpenQuickStart,
      onOpenShortcuts,
      onRefreshActivities,
      onZoomIn,
      onZoomOut,
      onZoomReset
    ]
  )

  const searchResult = useMemo(
    () =>
      searchCommandPalette({
        now,
        query,
        scope,
        courses,
        tasks,
        exams,
        materials,
        notes,
        notices,
        activities,
        chapters,
        availableActions,
        scopeLimit
      }),
    [
      now,
      query,
      scope,
      courses,
      tasks,
      exams,
      materials,
      notes,
      notices,
      activities,
      chapters,
      availableActions,
      scopeLimit
    ]
  )

  const courseDisplayMap = useMemo(() => buildCourseDisplayMap(courses), [courses])

  const recentItems = useMemo<PaletteResultItem[]>(() => {
    if (searchResult.tokens.length > 0 || scope !== 'all' || searchResult.commandMode) return []
    return buildRecentPaletteItems({
      courses,
      tasks,
      notes,
      recentVisits,
      courseDisplayMap,
      existingItems: searchResult.items
    })
  }, [
    courseDisplayMap,
    courses,
    notes,
    recentVisits,
    scope,
    searchResult.commandMode,
    searchResult.items,
    searchResult.tokens.length,
    tasks
  ])

  const items = useMemo(
    () => (recentItems.length > 0 ? [...recentItems, ...searchResult.items] : searchResult.items),
    [recentItems, searchResult.items]
  )
  const activeItem = items[activeIndex]
  const secondaryAction = useMemo(
    () =>
      getSecondaryAction(
        activeItem?.target,
        onOpenTaskInPortal,
        onOpenOfficialUrl,
        onOpenSubmissionWorkbench,
        onToggleTask
      ),
    [activeItem, onOpenTaskInPortal, onOpenOfficialUrl, onOpenSubmissionWorkbench, onToggleTask]
  )

  useEffect(() => {
    setScopeLimit(60)
    setActiveIndex(0)
  }, [query, scope])

  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(0, items.length - 1)))
  }, [items.length])

  const executeItem = useCallback(
    (item: PaletteResultItem) => {
      const target = item.target
      if (target.kind === 'expand_scope') {
        setScope(target.scope)
        setScopeLimit(60)
        setActiveIndex(0)
        inputRef.current?.focus()
        return
      }
      if (target.kind === 'load_more') {
        setScopeLimit(target.nextLimit)
        inputRef.current?.focus()
        return
      }
      switch (target.kind) {
        case 'page':
          onNavigate(target.target)
          break
        case 'action':
          if (target.actionId === 'create-task') onCreateTask()
          else if (target.actionId === 'create-note') onCreateNote?.()
          else if (target.actionId === 'refresh') onRefresh()
          else if (target.actionId === 'downloads') onOpenDownloads()
          else if (target.actionId === 'toggle-theme') onToggleTheme()
          else if (target.actionId === 'zoom-in') onZoomIn?.()
          else if (target.actionId === 'zoom-out') onZoomOut?.()
          else if (target.actionId === 'zoom-reset') onZoomReset?.()
          else if (target.actionId === 'export-ics') onExportIcs?.()
          else if (target.actionId === 'refresh-activities') onRefreshActivities?.()
          else if (target.actionId === 'open-quick-start') onOpenQuickStart?.()
          else if (target.actionId === 'open-feedback') onOpenFeedback?.()
          else if (target.actionId === 'open-shortcuts') onOpenShortcuts?.()
          break
        case 'course':
          setRecentVisits(saveRecentVisit(workspaceId, { kind: 'course', id: target.course.id }))
          onOpenCourse(target.course)
          break
        case 'task':
          setRecentVisits(saveRecentVisit(workspaceId, { kind: 'task', id: target.task.id }))
          onOpenTask(target.task)
          break
        case 'chapter':
          onOpenChapter(target.courseId, target.chapterId)
          break
        case 'material':
          onOpenMaterial(target.material)
          break
        case 'note':
          setRecentVisits(saveRecentVisit(workspaceId, { kind: 'note', id: target.note.id }))
          if (onOpenNote) onOpenNote(target.note)
          else onNavigate('courses')
          break
        case 'exam':
          if (onOpenExam) onOpenExam(target.exam)
          else onNavigate('exams')
          break
        case 'notice':
          onOpenNotice(target.notice)
          break
        case 'activity':
          if (onOpenActivity) onOpenActivity(target.activity)
          else onNavigate('courses')
          break
      }
      onClose()
    },
    [
      onClose,
      onCreateNote,
      onCreateTask,
      onNavigate,
      onOpenActivity,
      onOpenChapter,
      onOpenCourse,
      onOpenDownloads,
      onOpenExam,
      onOpenMaterial,
      onOpenNote,
      onOpenNotice,
      onOpenTask,
      onRefresh,
      onExportIcs,
      onRefreshActivities,
      onOpenFeedback,
      onOpenQuickStart,
      onOpenShortcuts,
      onToggleTheme,
      onZoomIn,
      onZoomOut,
      onZoomReset,
      workspaceId
    ]
  )

  const handleSelectScope = useCallback((nextScope: PaletteScope) => {
    setScope(nextScope)
    setScopeLimit(60)
    if (nextScope !== 'command') {
      setQuery((prev) => {
        const trimmed = prev.trimStart()
        if (trimmed.startsWith('>') || trimmed.startsWith('＞')) {
          return trimmed.slice(1).trimStart()
        }
        return prev
      })
    }
    setActiveIndex(0)
    inputRef.current?.focus()
  }, [])

  const cycleCandidates = useMemo(
    () => getPaletteCycleCandidates(searchResult, scope),
    [scope, searchResult]
  )

  const cycleScope = useCallback(
    (direction: 1 | -1): boolean => {
      if (searchResult.commandMode) {
        setQuery((prev) => prev.trimStart().slice(1).trimStart())
        setScope('all')
        setScopeLimit(60)
        setActiveIndex(0)
        return true
      }
      if (cycleCandidates.length <= 1) return false
      const currentIdx = cycleCandidates.findIndex((entry) => entry.id === scope)
      const nextIdx = (currentIdx + direction + cycleCandidates.length) % cycleCandidates.length
      const next = cycleCandidates[nextIdx]
      if (next) {
        setScope(next.id)
        setScopeLimit(60)
        setActiveIndex(0)
        return true
      }
      return false
    },
    [cycleCandidates, scope, searchResult.commandMode]
  )

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (hasOpenModal()) return
      if (event.isComposing || event.keyCode === 229) return

      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }

      if (items.length === 0) {
        const emptyButtons = Array.from(
          emptyActionsRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ??
            []
        )
        const activeEmptyIdx = emptyButtons.indexOf(document.activeElement as HTMLButtonElement)

        if (event.key === 'ArrowDown') {
          if (emptyButtons.length === 0) return
          event.preventDefault()
          const nextIdx = activeEmptyIdx === -1 ? 0 : (activeEmptyIdx + 1) % emptyButtons.length
          emptyButtons[nextIdx]?.focus()
        } else if (event.key === 'ArrowUp') {
          if (emptyButtons.length === 0) return
          event.preventDefault()
          if (activeEmptyIdx <= 0) {
            inputRef.current?.focus()
          } else {
            emptyButtons[activeEmptyIdx - 1]?.focus()
          }
        } else if (event.key === 'ArrowRight' && activeEmptyIdx !== -1 && emptyButtons.length > 1) {
          event.preventDefault()
          emptyButtons[(activeEmptyIdx + 1) % emptyButtons.length]?.focus()
        } else if (event.key === 'ArrowLeft' && activeEmptyIdx !== -1 && emptyButtons.length > 1) {
          event.preventDefault()
          emptyButtons[(activeEmptyIdx - 1 + emptyButtons.length) % emptyButtons.length]?.focus()
        } else if (event.key === 'Tab') {
          if (activeEmptyIdx !== -1) {
            event.preventDefault()
            if (!event.shiftKey && activeEmptyIdx < emptyButtons.length - 1) {
              emptyButtons[activeEmptyIdx + 1]?.focus()
            } else if (event.shiftKey && activeEmptyIdx > 0) {
              emptyButtons[activeEmptyIdx - 1]?.focus()
            } else {
              inputRef.current?.focus()
              if (!event.shiftKey) cycleScope(1)
            }
          } else {
            event.preventDefault()
            const cycled = cycleScope(event.shiftKey ? -1 : 1)
            if (!cycled && emptyButtons.length > 0) {
              const targetIdx = event.shiftKey ? emptyButtons.length - 1 : 0
              emptyButtons[targetIdx]?.focus()
            }
          }
        } else if (
          event.key === 'Backspace' &&
          document.activeElement === inputRef.current &&
          query === '' &&
          scope !== 'all'
        ) {
          event.preventDefault()
          setScope('all')
        }
        return
      }

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActiveIndex((index) => (index + 1) % items.length)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActiveIndex((index) => (index - 1 + items.length) % items.length)
      } else if (event.key === 'Home') {
        event.preventDefault()
        setActiveIndex(0)
      } else if (event.key === 'End') {
        event.preventDefault()
        setActiveIndex(items.length - 1)
      } else if (event.key === 'PageDown') {
        event.preventDefault()
        setActiveIndex((index) => Math.min(items.length - 1, index + 6))
      } else if (event.key === 'PageUp') {
        event.preventDefault()
        setActiveIndex((index) => Math.max(0, index - 6))
      } else if (event.key === 'Tab') {
        event.preventDefault()
        cycleScope(event.shiftKey ? -1 : 1)
      } else if (
        event.key === 'Backspace' &&
        document.activeElement === inputRef.current &&
        query === '' &&
        scope !== 'all'
      ) {
        event.preventDefault()
        setScope('all')
      } else if (event.key === 'Enter' && activeItem) {
        event.preventDefault()
        if ((event.ctrlKey || event.metaKey) && secondaryAction) {
          onClose()
          secondaryAction.run()
        } else {
          executeItem(activeItem)
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [
    activeItem,
    cycleScope,
    executeItem,
    items.length,
    onClose,
    open,
    query,
    scope,
    secondaryAction
  ])

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
    node?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const highlight = usePaletteHighlight({ open, activeIndex, items, searchResult, listRef })
  const activeScopeLabel =
    PALETTE_SCOPES.find((entry) => entry.id === searchResult.effectiveScope)?.label ?? '全部'
  const hasQuery = searchResult.tokens.length > 0

  return {
    query,
    setQuery,
    setScope,
    searchResult,
    items,
    activeIndex,
    setActiveIndex,
    activeItem,
    secondaryAction,
    now,
    inputRef,
    listRef,
    emptyActionsRef,
    pointerPositionRef,
    highlight,
    executeItem,
    handleSelectScope,
    activeScopeLabel,
    hasQuery
  }
}
