import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BellRing, CheckCheck, LogIn, RefreshCw } from 'lucide-react'
import type { AppNotice, Course } from '@shared/types'
import {
  findMatchingCoursesByName,
  groupNoticesByDate,
  parseNoticeContent,
  resolveScopedMarkReadPlan,
  type NoticeVisualKind,
  type ParsedNoticeContent
} from '@shared/notice-format'
import { getStudyNextApi } from '@renderer/api/client'
import { Button, EmptyState } from '../ui/primitives'
import {
  DEFAULT_SOURCE_FILTER,
  filterBySource,
  shouldShowSourceFilter,
  matchesSourceFilter,
  type SourceFilter
} from '../lib/platform-filter'
import { createModuleCx } from '../lib/css-modules'
import layoutStyles from './notices/NoticesLayout.module.css'
import stateStyles from './notices/NoticesStates.module.css'
import { NoticeListRow } from './notices/NoticeListRow'
import { NoticeReaderPane } from './notices/NoticeReaderPane'
import { NoticeToolbar } from './notices/NoticeToolbar'
import { noticeMatchesKeyword, type NoticeKindFilter } from './notices/notice-helpers'

const cx = createModuleCx(layoutStyles, stateStyles)

interface NoticesProps {
  notices: AppNotice[]
  courses: Course[]
  authenticated?: boolean | undefined
  onConnectChaoxing?: (() => void) | undefined
  onQuickSync?: (() => void) | undefined
  focusCourseName?: string | null
  onFocusHandled?: () => void
  focusedNoticeId?: string | null | undefined
  onConsumeFocusedNotice?: (() => void) | undefined
  onOpenCourse: (course: Course) => void
  onCreateTaskFromNotice?: ((notice: AppNotice, course: Course | null) => void) | undefined
  onSaveNoticeAsNote?: ((notice: AppNotice, course: Course | null) => void) | undefined
  /** 只读历史工作区：不可修改已读状态。 */
  readOnly?: boolean | undefined
  onMarkNoticeRead?: ((id: string) => Promise<void>) | undefined
  onMarkAllNoticesRead?: ((ids?: string[]) => Promise<void>) | undefined
}

const FOCUS_HIGHLIGHT_MS = 2400
const COPY_FEEDBACK_MS = 1500

export function Notices({
  notices: allNotices,
  courses,
  authenticated = false,
  onConnectChaoxing,
  onQuickSync,
  focusCourseName,
  onFocusHandled,
  focusedNoticeId,
  onConsumeFocusedNotice,
  onOpenCourse,
  onCreateTaskFromNotice,
  onSaveNoticeAsNote,
  readOnly = false,
  onMarkNoticeRead,
  onMarkAllNoticesRead
}: NoticesProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [kindFilter, setKindFilter] = useState<NoticeKindFilter>('all')
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(DEFAULT_SOURCE_FILTER)
  const [highlightedNoticeId, setHighlightedNoticeId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set<string>())
  const [picked, setPicked] = useState<{ noticeId: string; courseId: string } | null>(null)
  const [copyState, setCopyState] = useState<{ id: string; ok: boolean } | null>(null)
  // 标记已读进行中：防止重复点击与并发批量操作。
  const [markingId, setMarkingId] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)
  const highlightTimerRef = useRef<number | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const lastFocusedNoticeRef = useRef<string | null>(null)
  const filterSwitchRef = useRef<HTMLDivElement | null>(null)
  const [filterSlider, setFilterSlider] = useState<{
    left: number
    width: number
    ready: boolean
  }>({ left: 0, width: 0, ready: false })

  useEffect(() => {
    if (!focusCourseName) return
    setQuery(focusCourseName)
    setFilter('all')
    onFocusHandled?.()
  }, [focusCourseName, onFocusHandled])

  const parsedById = useMemo(() => {
    const map = new Map<string, ParsedNoticeContent>()
    for (const notice of allNotices) map.set(notice.id, parseNoticeContent(notice))
    return map
  }, [allNotices])

  const courseMatchesById = useMemo(() => {
    const map = new Map<string, Course[]>()
    for (const notice of allNotices) {
      map.set(notice.id, findMatchingCoursesByName(courses, notice.courseName))
    }
    return map
  }, [allNotices, courses])

  const availableKinds = useMemo(() => {
    const kinds = new Set<NoticeVisualKind>()
    for (const notice of allNotices) {
      const parsed = parsedById.get(notice.id)
      if (parsed) kinds.add(parsed.kind)
    }
    return kinds
  }, [allNotices, parsedById])

  const showSourceFilter = useMemo(
    () => shouldShowSourceFilter(allNotices, sourceFilter),
    [allNotices, sourceFilter]
  )

  const notices = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return filterBySource(allNotices, sourceFilter).filter((notice) => {
      if (filter === 'unread' && notice.read !== false) return false
      if (kindFilter !== 'all' && parsedById.get(notice.id)?.kind !== kindFilter) return false
      return noticeMatchesKeyword(notice, needle)
    })
  }, [allNotices, filter, kindFilter, parsedById, query, sourceFilter])

  const groups = useMemo(() => groupNoticesByDate(notices), [notices])

  const selectedNotice = useMemo(
    () => notices.find((notice) => notice.id === selectedId) ?? notices[0] ?? null,
    [notices, selectedId]
  )

  // One-shot deep-link focus (4A-01): consume the request, reveal the row behind any
  // active filter/search, then clear the highlight after a short pulse.
  useEffect(() => {
    if (!focusedNoticeId) {
      lastFocusedNoticeRef.current = null
      return
    }
    if (lastFocusedNoticeRef.current === focusedNoticeId) return
    lastFocusedNoticeRef.current = focusedNoticeId
    onConsumeFocusedNotice?.()

    const target = allNotices.find((notice) => notice.id === focusedNoticeId)
    if (!target) return

    if (filter === 'unread' && target.read !== false) setFilter('all')
    if (!matchesSourceFilter(target.source, sourceFilter)) setSourceFilter('all')
    if (kindFilter !== 'all' && parsedById.get(target.id)?.kind !== kindFilter) setKindFilter('all')
    const pendingQuery = focusCourseName ?? query
    if (!noticeMatchesKeyword(target, pendingQuery.trim().toLowerCase())) setQuery('')

    setSelectedId(focusedNoticeId)
    setHighlightedNoticeId(focusedNoticeId)
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current)
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedNoticeId(null)
      highlightTimerRef.current = null
    }, FOCUS_HIGHLIGHT_MS)

    window.requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(
        `[data-testid="notice-row"][data-notice-id="${CSS.escape(focusedNoticeId)}"]`
      )
      row?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }, [
    allNotices,
    filter,
    focusCourseName,
    focusedNoticeId,
    kindFilter,
    onConsumeFocusedNotice,
    parsedById,
    query,
    sourceFilter
  ])

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current)
        highlightTimerRef.current = null
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = null
      }
    }
  }, [])

  const unread = allNotices.filter((notice) => notice.read === false).length
  const hasFilter =
    filter !== 'all' || sourceFilter !== 'all' || kindFilter !== 'all' || query.trim() !== ''
  // 批量已读的作用域由 Wave 1 契约决定：筛选激活且可见未读为 0 时，plan.visible=false，
  // 页面既不渲染按钮也绝不会退化成「清空全局未读」。
  const markAllPlan = useMemo(
    () => resolveScopedMarkReadPlan(allNotices, notices, hasFilter, readOnly),
    [allNotices, notices, hasFilter, readOnly]
  )

  const runMarkRead = async (id: string): Promise<void> => {
    if (!onMarkNoticeRead || readOnly || markingAll || markingId === id) return
    setMarkingId(id)
    try {
      await onMarkNoticeRead(id)
    } catch {
      // 上层已用 toast 反馈失败；这里只负责复位进行中状态。
    } finally {
      setMarkingId((current) => (current === id ? null : current))
    }
  }

  const runMarkAllRead = async (ids?: string[]): Promise<void> => {
    if (!onMarkAllNoticesRead || readOnly || markingAll) return
    setMarkingAll(true)
    try {
      await onMarkAllNoticesRead(ids)
    } catch {
      // 同上：失败反馈由上层 toast 负责。
    } finally {
      setMarkingAll(false)
    }
  }

  const resetFilters = (): void => {
    setQuery('')
    setFilter('all')
    setKindFilter('all')
    setSourceFilter('all')
  }

  const toggleExpanded = (id: string): void => {
    setExpandedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleRowActivate = (id: string): void => {
    setSelectedId(id)
    toggleExpanded(id)
  }

  /** 窄屏「选择教学班」：立即展开行内候选选择区，而不是只切换右侧面板选中项。 */
  const ensureExpanded = (id: string): void => {
    setExpandedIds((current) => {
      if (current.has(id)) return current
      const next = new Set(current)
      next.add(id)
      return next
    })
  }

  const selectCourseClass = (id: string): void => {
    setSelectedId(id)
    ensureExpanded(id)
  }

  const openExternal = (url: string): void => {
    void getStudyNextApi().app.openExternal(url)
  }

  const copyNoticeText = async (notice: AppNotice): Promise<void> => {
    const parsed = parsedById.get(notice.id)
    const lines: string[] = [notice.title]
    if (parsed?.hasStructuredFields) {
      // 结构化通知：事实网格即完整内容，只追加解析出的自由正文，绝不回退原始 body。
      for (const field of parsed.fields) lines.push(`${field.label}：${field.value}`)
      const detail = parsed.detailBody.trim()
      if (detail) lines.push(detail)
    } else {
      const detail = parsed?.detailBody.trim() || notice.body.trim()
      if (detail) lines.push(detail)
    }
    let ok = false
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      ok = true
    } catch {
      ok = false
    }
    setCopyState({ id: notice.id, ok })
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState(null)
      copyTimerRef.current = null
    }, COPY_FEEDBACK_MS)
  }

  // 「全部 / 未读」分段器的平滑滑动底板：纯装饰，不参与命中测试。
  useLayoutEffect(() => {
    const root = filterSwitchRef.current
    if (!root) return
    const measure = (): void => {
      const active = root.querySelector<HTMLElement>('button.active')
      if (!active) {
        setFilterSlider((prev) => (prev.ready ? { ...prev, ready: false } : prev))
        return
      }
      const left = active.offsetLeft
      const width = active.offsetWidth
      setFilterSlider((prev) =>
        prev.ready && prev.left === left && prev.width === width
          ? prev
          : { left, width, ready: true }
      )
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    root.querySelectorAll('button').forEach((button) => observer.observe(button))
    return () => observer.disconnect()
  }, [filter, allNotices.length, unread])

  const selectedParsed = selectedNotice ? (parsedById.get(selectedNotice.id) ?? null) : null
  const selectedMatches = selectedNotice ? (courseMatchesById.get(selectedNotice.id) ?? []) : []
  const pickedCourseId =
    picked && selectedNotice && picked.noticeId === selectedNotice.id ? picked.courseId : null
  const selectedCourse =
    selectedMatches.length === 1
      ? (selectedMatches[0] ?? null)
      : (selectedMatches.find((course) => course.id === pickedCourseId) ?? null)
  const selectedDetail = selectedParsed
    ? selectedParsed.hasStructuredFields
      ? // 纯结构化通知：事实网格下方只允许出现解析出的自由正文，禁止回退原始 body。
        selectedParsed.detailBody.trim()
      : selectedParsed.detailBody.trim() || (selectedNotice?.body ?? '').trim()
    : (selectedNotice?.body ?? '').trim()

  return (
    <section className={`page ${cx('notices-page')}`} data-testid="notices-page">
      <header className="page-header">
        <div className="page-header-copy">
          <div className={cx('notices-heading-row')}>
            <h1 className="page-title">通知中心</h1>
            <span className={cx('notices-heading-counts')}>
              <span className={cx('notices-heading-count')}>{allNotices.length} 条</span>
              {unread > 0 ? (
                <span className={cx('notices-heading-count', 'is-unread')}>未读 {unread}</span>
              ) : (
                <span className={cx('notices-heading-count', 'is-clear')}>全部已读</span>
              )}
            </span>
          </div>
        </div>
        <div className={cx('notices-summary')}>
          {markAllPlan.visible && onMarkAllNoticesRead ? (
            <button
              type="button"
              className={`btn small ${cx('notice-mark-all-btn')}`}
              data-testid="notices-mark-all-read"
              disabled={markAllPlan.disabled || markingAll}
              title={readOnly ? '只读工作区无法修改已读状态' : '标为已读后，后续同步仍保持已读'}
              onClick={() => {
                void runMarkAllRead(markAllPlan.ids)
              }}
            >
              <CheckCheck size={13} aria-hidden="true" />
              {markAllPlan.label}
            </button>
          ) : null}
        </div>
      </header>

      <NoticeToolbar
        query={query}
        onQueryChange={setQuery}
        filter={filter}
        onFilterChange={setFilter}
        activeFilterClassName={cx('filter-active')}
        filterSwitchRef={filterSwitchRef}
        filterSlider={filterSlider}
        totalCount={allNotices.length}
        unreadCount={unread}
        availableKinds={availableKinds}
        kindFilter={kindFilter}
        onKindFilterChange={setKindFilter}
        showSourceFilter={showSourceFilter}
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
        allNotices={allNotices}
        hasFilter={hasFilter}
        onResetFilters={resetFilters}
      />

      <div className={cx('notices-workbench', selectedNotice && 'has-reader')}>
        <div className={cx('notices-list')} data-testid="notices-list">
          {notices.length === 0 ? (
            <EmptyState
              icon={<BellRing size={22} />}
              title={
                allNotices.length === 0
                  ? authenticated
                    ? '暂无学习通通知'
                    : '登录学习通后查看课程通知'
                  : '没有符合条件的通知'
              }
              description={
                allNotices.length === 0
                  ? authenticated
                    ? '当前还没有同步到课程通知或系统消息，点击下方按钮可立即刷新。'
                    : '登录学习通账号后，课程公告、作业提醒与教师消息会自动同步到这里。'
                  : '尝试清除搜索关键词或切换“全部 / 未读”与类型筛选。'
              }
              {...(allNotices.length === 0 && !authenticated && onConnectChaoxing
                ? {
                    action: (
                      <Button variant="primary" size="sm" onClick={onConnectChaoxing}>
                        <LogIn size={13} /> 登录学习通
                      </Button>
                    )
                  }
                : allNotices.length === 0 && authenticated && onQuickSync
                  ? {
                      action: (
                        <Button variant="primary" size="sm" onClick={onQuickSync}>
                          <RefreshCw size={13} /> 立即同步通知
                        </Button>
                      )
                    }
                  : {})}
            />
          ) : (
            groups.map((group) => (
              <div className={cx('notices-group')} key={group.bucket}>
                <div className={cx('notices-group-head')}>
                  <span className={cx('notices-group-label')}>{group.label}</span>
                  <span className={cx('notices-group-count')}>{group.items.length}</span>
                </div>
                {group.items.map((notice) => {
                  const parsed = parsedById.get(notice.id)
                  const matches = courseMatchesById.get(notice.id) ?? []
                  const uniqueCourse = matches.length === 1 ? (matches[0] ?? null) : null
                  const rowPickedCourseId =
                    picked && picked.noticeId === notice.id ? picked.courseId : null
                  const rowCourse =
                    uniqueCourse ??
                    (rowPickedCourseId
                      ? (matches.find((course) => course.id === rowPickedCourseId) ?? null)
                      : null)
                  return (
                    <NoticeListRow
                      key={notice.id}
                      notice={notice}
                      parsed={parsed}
                      matches={matches}
                      uniqueCourse={uniqueCourse}
                      rowCourse={rowCourse}
                      isUnread={notice.read === false}
                      isHighlighted={highlightedNoticeId === notice.id}
                      isSelected={selectedNotice?.id === notice.id}
                      isExpanded={expandedIds.has(notice.id)}
                      pickedCourseId={rowPickedCourseId}
                      copyState={copyState}
                      readOnly={readOnly}
                      markingAll={markingAll}
                      markingId={markingId}
                      onActivate={handleRowActivate}
                      onMarkRead={onMarkNoticeRead ? runMarkRead : undefined}
                      onCreateTaskFromNotice={onCreateTaskFromNotice}
                      onSaveNoticeAsNote={onSaveNoticeAsNote}
                      onOpenCourse={onOpenCourse}
                      onSelectCourseClass={selectCourseClass}
                      onPickCourse={(noticeId, courseId) => setPicked({ noticeId, courseId })}
                      onCopyNotice={copyNoticeText}
                      onOpenExternal={openExternal}
                    />
                  )
                })}
              </div>
            ))
          )}
        </div>

        {selectedNotice && selectedParsed ? (
          <NoticeReaderPane
            notice={selectedNotice}
            parsed={selectedParsed}
            detail={selectedDetail}
            matches={selectedMatches}
            selectedCourse={selectedCourse}
            readOnly={readOnly}
            markingAll={markingAll}
            markingId={markingId}
            copyState={copyState}
            onPickCourse={(courseId) => setPicked({ noticeId: selectedNotice.id, courseId })}
            onOpenCourse={onOpenCourse}
            onMarkRead={onMarkNoticeRead ? runMarkRead : undefined}
            onCreateTaskFromNotice={onCreateTaskFromNotice}
            onSaveNoticeAsNote={onSaveNoticeAsNote}
            onOpenExternal={openExternal}
            onCopyNotice={copyNoticeText}
          />
        ) : null}
      </div>
    </section>
  )
}
