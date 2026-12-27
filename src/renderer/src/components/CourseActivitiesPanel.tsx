import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { CheckCircle2, Eye, Inbox, Loader2, RefreshCw } from 'lucide-react'
import { createModuleCx } from '../lib/css-modules'
import { relativeTime } from '../lib/format'
import { Button, EmptyState } from '../ui/primitives'
import sharedStyles from './activities/ActivitiesShared.module.css'
import panelStyles from './activities/CourseActivitiesPanel.module.css'
import { ActivityFilterToolbar } from './activities/ActivityFilterToolbar'
import { CourseActivityBanners } from './activities/CourseActivityBanners'
import { CourseActivityGroup } from './activities/CourseActivityGroup'
import {
  activityKey,
  compareActivities,
  type CourseActivitiesPanelProps,
  type CourseActivityRequirement,
  type CourseGroup,
  type StatusFilter
} from './activities/types'

export type {
  CourseActivitiesPanelProps,
  CourseActivityHealth,
  CourseActivityItem,
  CourseActivityKind,
  CourseActivityParticipation,
  CourseActivityRequirement,
  CourseActivityScanItem,
  CourseActivityScanStatus,
  CourseActivityStatus
} from './activities/types'

const cx = createModuleCx(sharedStyles, panelStyles)

export function CourseActivitiesPanel({
  activities,
  scans = [],
  health = null,
  ignoredCourseKeys = [],
  loading = false,
  readOnly = false,
  selectedCourseKey = null,
  courseName = null,
  focusedActivityId = null,
  onConsumeFocusedActivity,
  error = null,
  lastCheckedAt = null,
  onRefresh,
  onToggleCourseIgnored,
  onOpenOfficialUrl,
  onOpenCourse
}: CourseActivitiesPanelProps): JSX.Element {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [requirementFilter, setRequirementFilter] = useState<CourseActivityRequirement[]>([])
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null)
  const highlightTimerRef = useRef<number | null>(null)

  const scopedActivities = useMemo(
    () =>
      selectedCourseKey
        ? activities.filter((activity) => activity.courseKey === selectedCourseKey)
        : activities,
    [activities, selectedCourseKey]
  )

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current)
        highlightTimerRef.current = null
      }
    }
  }, [])

  // 一次性聚焦：来自活动提醒/仪表盘的跳转，命中后先清筛选再高亮目标行。
  useEffect(() => {
    if (!focusedActivityId) return
    const matched = scopedActivities.find(
      (activity) =>
        activity.id === focusedActivityId ||
        activity.externalId === focusedActivityId ||
        activityKey(activity) === focusedActivityId
    )
    if (!matched) {
      // 已有活动但未命中，或尚未选择课程范围：直接消费，避免切课后重复回放。
      if (scopedActivities.length > 0 || !selectedCourseKey) onConsumeFocusedActivity?.()
      return
    }
    const key = activityKey(matched)
    setStatusFilter('all')
    setRequirementFilter([])
    setHighlightedKey(key)
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current)
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedKey(null)
      highlightTimerRef.current = null
    }, 2400)
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const row = document.querySelector<HTMLElement>(`[data-activity-id=${CSS.escape(key)}]`)
        row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      })
    })
    onConsumeFocusedActivity?.()
  }, [focusedActivityId, onConsumeFocusedActivity, scopedActivities, selectedCourseKey])

  const requirementFiltered = useMemo(() => {
    if (requirementFilter.length === 0) return scopedActivities
    return scopedActivities.filter((activity) =>
      activity.requirements.some((requirement) => requirementFilter.includes(requirement))
    )
  }, [requirementFilter, scopedActivities])

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: requirementFiltered.length,
      active: 0,
      scheduled: 0,
      ended: 0,
      unknown: 0
    }
    for (const activity of requirementFiltered) counts[activity.status] += 1
    return counts
  }, [requirementFiltered])

  const visibleActivities = useMemo(
    () =>
      requirementFiltered
        .filter((activity) => statusFilter === 'all' || activity.status === statusFilter)
        .sort(compareActivities),
    [requirementFiltered, statusFilter]
  )

  const courseNames = useMemo(() => {
    const names = new Map<string, string>()
    for (const scan of scans) {
      const label = scan.courseName?.trim()
      if (label) names.set(scan.courseKey, label)
    }
    for (const activity of activities) {
      const label = activity.courseName?.trim()
      if (label) names.set(activity.courseKey, label)
    }
    if (selectedCourseKey && courseName) names.set(selectedCourseKey, courseName)
    return names
  }, [activities, courseName, scans, selectedCourseKey])

  const hasFilters = statusFilter !== 'all' || requirementFilter.length > 0

  const groups = useMemo((): CourseGroup[] => {
    const map = new Map<string, CourseGroup>()
    const ensure = (courseKey: string, name: string | null): CourseGroup => {
      const existing = map.get(courseKey)
      if (existing) {
        if (!existing.courseName && name) existing.courseName = name
        return existing
      }
      const group: CourseGroup = { courseKey, courseName: name, activities: [] }
      map.set(courseKey, group)
      return group
    }
    if (selectedCourseKey && (!hasFilters || visibleActivities.length > 0)) {
      ensure(selectedCourseKey, courseName ?? courseNames.get(selectedCourseKey) ?? null)
    }
    for (const activity of visibleActivities) {
      ensure(
        activity.courseKey,
        activity.courseName ?? courseNames.get(activity.courseKey) ?? null
      ).activities.push(activity)
    }
    return [...map.values()]
  }, [courseName, courseNames, hasFilters, selectedCourseKey, visibleActivities])

  const incompleteKeys = useMemo(() => {
    if (health) return health.incompleteCourseKeys
    return scans.filter((scan) => scan.status !== 'ok').map((scan) => scan.courseKey)
  }, [health, scans])

  const incompleteWarnings = useMemo(() => {
    if (health) return health.warnings
    return scans
      .filter((scan) => scan.status !== 'ok')
      .map((scan) => {
        const label = scan.courseName?.trim() || scan.courseKey
        const detail = scan.message?.replace(/\s+/g, ' ').trim()
        return scan.status === 'partial'
          ? `课程「${label}」扫描不完整：${detail ?? '部分活动未能读取'}。`
          : `课程「${label}」活动读取失败：${detail ?? '原因未知'}；这不代表没有签到。`
      })
  }, [health, scans])

  const scopedIgnoredKeys = useMemo(
    () =>
      selectedCourseKey
        ? ignoredCourseKeys.filter((key) => key === selectedCourseKey)
        : ignoredCourseKeys,
    [ignoredCourseKeys, selectedCourseKey]
  )

  const effectiveLastCheckedAt = useMemo(() => {
    if (lastCheckedAt) return lastCheckedAt
    if (health?.latestCheckedAt) return health.latestCheckedAt
    let latest: string | null = null
    for (const scan of scans) {
      if (!latest || Date.parse(scan.checkedAt) > Date.parse(latest)) latest = scan.checkedAt
    }
    return latest
  }, [health, lastCheckedAt, scans])

  const toggleRequirement = (requirement: CourseActivityRequirement): void => {
    setRequirementFilter((current) =>
      current.includes(requirement)
        ? current.filter((item) => item !== requirement)
        : [...current, requirement]
    )
  }

  const clearFilters = (): void => {
    setStatusFilter('all')
    setRequirementFilter([])
  }

  const renderRefreshButton = (): JSX.Element => (
    <Button
      variant="secondary"
      size="sm"
      className={cx('act-refresh')}
      onClick={() => {
        void onRefresh?.()
      }}
      disabled={!onRefresh || loading || readOnly}
      title={
        readOnly
          ? '只读工作区不能写入活动扫描结果'
          : onRefresh
            ? '重新读取课堂活动（只读）'
            : '当前未接入课堂活动刷新'
      }
      aria-label="重新读取课堂活动"
    >
      {loading ? (
        <Loader2 size={13} className={cx('act-spin')} aria-hidden="true" />
      ) : (
        <RefreshCw size={13} aria-hidden="true" />
      )}
      {loading ? '读取中' : '重新读取'}
    </Button>
  )

  return (
    <section
      className={cx('act-panel')}
      data-testid="act-panel"
      aria-label="课堂活动（只读）"
      aria-busy={loading}
    >
      <header className={cx('act-head')}>
        <div className={cx('act-head-copy')}>
          <div className={cx('act-title-row')}>
            <h2 className={cx('act-title')}>
              课堂活动 <span className={cx('act-count')}>{scopedActivities.length}</span>
            </h2>
            <span className={cx('act-readonly')} data-testid="act-readonly">
              <Eye size={12} aria-hidden="true" />
              只读监测 · 请在官方页面完成课堂互动
            </span>
          </div>
          <p className={cx('act-subtitle')}>
            仅读取课表中的签到/课堂活动摘要；不会自动签到、抢答或提交任何内容。
          </p>
        </div>
        <div className={cx('act-head-actions')}>{renderRefreshButton()}</div>
      </header>

      <CourseActivityBanners
        error={error}
        loading={loading}
        readOnly={readOnly}
        incompleteKeys={incompleteKeys}
        incompleteWarnings={incompleteWarnings}
        scopedIgnoredKeys={scopedIgnoredKeys}
        courseNames={courseNames}
        onRefresh={onRefresh}
        onToggleCourseIgnored={onToggleCourseIgnored}
      />

      <ActivityFilterToolbar
        statusFilter={statusFilter}
        statusCounts={statusCounts}
        requirementFilter={requirementFilter}
        onStatusFilterChange={setStatusFilter}
        onToggleRequirement={toggleRequirement}
        onClearFilters={clearFilters}
      />

      {loading && scopedActivities.length === 0 ? (
        <div className={cx('act-loading')} role="status" aria-live="polite">
          <div className={cx('act-loading-line')}>
            <Loader2 size={14} className={cx('act-spin')} aria-hidden="true" />
            正在读取课堂活动…
          </div>
          <div className={cx('act-skeleton')} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      ) : groups.length === 0 ? (
        <EmptyState
          className={cx('act-empty')}
          icon={<Inbox size={18} aria-hidden="true" />}
          title={hasFilters ? '没有符合筛选条件的课堂活动' : '暂无可显示的课堂活动'}
          description={
            hasFilters
              ? '调整状态或签到要求筛选；读取失败时请重新读取，不要据此判断没有签到。'
              : '只读监测不会自动签到。活动开始后请前往学习通官方页面完成互动。'
          }
          action={
            <div className={cx('act-empty-actions')}>
              {hasFilters ? (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  清除筛选
                </Button>
              ) : null}
              {renderRefreshButton()}
            </div>
          }
        />
      ) : (
        <div className={cx('act-groups')}>
          {groups.map((group) => {
            const name = group.courseName ?? courseNames.get(group.courseKey) ?? group.courseKey
            const ignored = ignoredCourseKeys.includes(group.courseKey)
            return (
              <CourseActivityGroup
                key={group.courseKey}
                group={group}
                courseName={name}
                ignored={ignored}
                highlightedKey={highlightedKey}
                readOnly={readOnly}
                onOpenCourse={onOpenCourse}
                onOpenOfficialUrl={onOpenOfficialUrl}
                onToggleCourseIgnored={onToggleCourseIgnored}
              />
            )
          })}
        </div>
      )}

      <footer className={cx('act-foot')}>
        <span className={cx('act-foot-note')}>
          <CheckCircle2 size={12} aria-hidden="true" />
          只读监测，不会自动签到或提交；请在学习通官方页面完成课堂互动。
        </span>
        <span className={cx('act-foot-time')}>
          {effectiveLastCheckedAt
            ? `最近读取：${relativeTime(effectiveLastCheckedAt)}`
            : '尚未读取课堂活动'}
        </span>
      </footer>
    </section>
  )
}
