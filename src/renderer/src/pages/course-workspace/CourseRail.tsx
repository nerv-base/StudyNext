import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type JSX
} from 'react'
import { Download, History, LayoutGrid, PanelLeftClose, Search, Star, X } from 'lucide-react'
import { resolveGlobalLastStudiedCourse } from '@shared/course-workflow'
import { listSemesterOptions } from '@shared/semesters'
import { isTaskActionable } from '@shared/task-state'
import { getCourseProgress } from '@shared/study-progress'
import type { Course } from '@shared/types'
import { SourceFilterPills, SourcePill } from '../../components/SourceBadges'
import { createModuleCx } from '../../lib/css-modules'
import {
  DEFAULT_SOURCE_FILTER,
  filterBySource,
  shouldShowSourceFilter,
  type SourceFilter
} from '../../lib/platform-filter'
import railStyles from './CourseRail.module.css'
import {
  buildCourseSubtitleIndex,
  resolveCourseFullTitle,
  resolveCourseSubtitle,
  type CourseRailProps,
  type CourseRailStats
} from './types'

/** SSR（单元测试的 renderToStaticMarkup）下 useLayoutEffect 只会告警，退回 useEffect。 */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

interface CourseRailSliderState {
  top: number
  height: number
  ready: boolean
  animated: boolean
}

const IDLE_SLIDER: CourseRailSliderState = { top: 0, height: 0, ready: false, animated: false }

const railCx = createModuleCx(railStyles)

interface CourseRailGroup {
  key: string
  label: string
  courses: Course[]
}

export function CourseRail({
  courses,
  chapters,
  points,
  tasks,
  materials,
  downloads,
  query,
  onQueryChange,
  semester,
  onSemesterChange,
  favoritesOnly,
  onToggleFavoritesOnly,
  attentionOnly,
  onToggleAttentionOnly,
  filteredCourses,
  activeCourseId,
  resumeMap,
  onResumeLastStudied,
  onSelectCourse,
  showDownloads,
  onToggleDownloads,
  activeDownloads,
  failedDownloads,
  sourceFilter: controlledSourceFilter,
  onSourceFilterChange,
  galleryOpen = false,
  onToggleGallery,
  railCollapsed = false,
  onToggleRailCollapsed
}: CourseRailProps): JSX.Element {
  // 未传入受控值时保留内部状态，保证组件单独使用（含 SSR 快照测试）依然完整可用。
  const [internalSourceFilter, setInternalSourceFilter] =
    useState<SourceFilter>(DEFAULT_SOURCE_FILTER)
  const sourceFilter = controlledSourceFilter ?? internalSourceFilter
  const setSourceFilter = (next: SourceFilter): void => {
    setInternalSourceFilter(next)
    onSourceFilterChange?.(next)
  }

  const semesterOptions = useMemo(() => listSemesterOptions(courses), [courses])

  const lastStudiedCourse = useMemo(
    () => resolveGlobalLastStudiedCourse(courses, chapters, resumeMap),
    [chapters, courses, resumeMap]
  )

  const showSourceFilter = useMemo(
    () => shouldShowSourceFilter(courses, sourceFilter),
    [courses, sourceFilter]
  )
  const visibleCourses = useMemo(
    () => filterBySource(filteredCourses, sourceFilter),
    [filteredCourses, sourceFilter]
  )

  /** 重名消歧索引：始终基于全量课程，避免筛选后「重名课」被误判为唯一课名。 */
  const subtitleIndex = useMemo(() => buildCourseSubtitleIndex(courses), [courses])

  const courseStatsMap = useMemo(() => {
    const map = new Map<string, CourseRailStats>()
    for (const course of courses) {
      // 传入完整 course：U校园 课程在没有任务点明细时使用教材汇总进度。
      const prog = getCourseProgress(course, chapters, points)
      const pendingTasks = tasks.filter(
        (task) => task.courseId === course.id && isTaskActionable(task)
      ).length
      const materialCount = materials.filter((item) => item.courseId === course.id).length
      map.set(course.id, {
        progress: prog.percent,
        progressDone: prog.done,
        progressTotal: prog.total,
        pendingTasks,
        materialCount
      })
    }
    return map
  }, [chapters, courses, materials, points, tasks])

  /**
   * 安静的语义分组：最需要触达的课程（待交 / 收藏）置顶，其余按平台归拢。
   * 只有真正出现 ≥ 2 个分组、且未处于单滤镜视图时才显示 11px 分组小标。
   */
  const groups = useMemo<CourseRailGroup[]>(() => {
    const attention: Course[] = []
    const chaoxing: Course[] = []
    const unipus: Course[] = []
    for (const course of visibleCourses) {
      const stats = courseStatsMap.get(course.id)
      const needsAttention = course.favorite || (stats?.pendingTasks ?? 0) > 0
      if (needsAttention) attention.push(course)
      else if (course.source === 'unipus') unipus.push(course)
      else chaoxing.push(course)
    }
    const list: CourseRailGroup[] = []
    if (attention.length > 0)
      list.push({ key: 'attention', label: '待处理 / 置顶', courses: attention })
    if (chaoxing.length > 0) list.push({ key: 'chaoxing', label: '学习通课程', courses: chaoxing })
    if (unipus.length > 0) list.push({ key: 'unipus', label: 'U校园课程', courses: unipus })
    return list
  }, [courseStatsMap, visibleCourses])

  const showGroupLabels = groups.length >= 2 && !favoritesOnly && !attentionOnly

  const hasFilters =
    Boolean(query.trim()) ||
    semester !== '全部学期' ||
    favoritesOnly ||
    attentionOnly ||
    sourceFilter !== DEFAULT_SOURCE_FILTER
  const clearFilters = (): void => {
    onQueryChange('')
    onSemesterChange('全部学期')
    if (favoritesOnly) onToggleFavoritesOnly()
    if (attentionOnly) onToggleAttentionOnly()
    setSourceFilter(DEFAULT_SOURCE_FILTER)
  }

  const listRef = useRef<HTMLDivElement>(null)
  const [railSlider, setRailSlider] = useState<CourseRailSliderState>(IDLE_SLIDER)

  /**
   * 共享纵向滑动高亮：跟随 `[data-testid="course-rail-item"][data-active="true"]` 的 offsetTop / offsetHeight，
   * 首次落位不做过渡（避免飞越），切课时 200ms 顺滑跟手。
   */
  useIsomorphicLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const measure = (): void => {
      const active = list.querySelector<HTMLElement>(
        '[data-testid="course-rail-item"][data-active="true"]'
      )
      if (!active) {
        setRailSlider((prev) => (prev.ready ? { ...prev, ready: false } : prev))
        return
      }
      const top = active.offsetTop
      const height = active.offsetHeight
      setRailSlider((prev) => {
        if (!prev.ready) return { top, height, ready: true, animated: false }
        if (prev.top === top && prev.height === height) return prev
        return { top, height, ready: true, animated: true }
      })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    list
      .querySelectorAll<HTMLElement>('[data-testid="course-rail-item"]')
      .forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [activeCourseId, groups])

  return (
    <aside
      className={railCx('course-rail')}
      data-testid="course-rail"
      aria-label="课程列表"
      data-collapsed={railCollapsed}
      data-gallery-open={galleryOpen ? 'true' : 'false'}
    >
      <div className={railCx('course-rail-top')}>
        <div className={railCx('course-rail-head')}>
          {onToggleGallery ? (
            <button
              type="button"
              className={railCx('course-rail-gallery-btn', galleryOpen && 'active')}
              aria-pressed={galleryOpen}
              title="以书架形式浏览全部课程"
              onClick={onToggleGallery}
            >
              <LayoutGrid size={13} aria-hidden="true" />
              <span className={railCx('course-rail-gallery-label')}>全部课程</span>
              <span className={railCx('course-rail-gallery-count')}>{visibleCourses.length}</span>
            </button>
          ) : null}
          {onToggleRailCollapsed ? (
            <button
              type="button"
              className={railCx('course-rail-collapse-btn')}
              aria-label="收起侧栏"
              title="收起侧栏，专注当前课程"
              onClick={onToggleRailCollapsed}
            >
              <PanelLeftClose size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <label className={railCx('course-rail-search')}>
          <Search size={13} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="筛选课程…"
            aria-label="筛选课程"
          />
          {query ? (
            <button
              type="button"
              className={railCx('course-rail-clear')}
              aria-label="清除搜索"
              onClick={() => onQueryChange('')}
            >
              <X size={12} aria-hidden="true" />
            </button>
          ) : null}
        </label>
        <div className={railCx('course-rail-filters')} data-testid="course-rail-filters">
          {semesterOptions.length > 1 ? (
            <select
              className={railCx('course-rail-select')}
              aria-label="筛选课程学期"
              value={semester}
              onChange={(event) => onSemesterChange(event.target.value)}
            >
              <option value="全部学期">全部学期</option>
              {semesterOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : (
            <span className={railCx('course-rail-count')}>{visibleCourses.length} 门课程</span>
          )}
          <button
            type="button"
            className={railCx('rail-pill', favoritesOnly && 'active')}
            aria-pressed={favoritesOnly}
            onClick={onToggleFavoritesOnly}
          >
            <Star size={11} fill={favoritesOnly ? 'currentColor' : 'none'} aria-hidden="true" />
            收藏
          </button>
          <button
            type="button"
            className={railCx('rail-pill', attentionOnly && 'active')}
            aria-pressed={attentionOnly}
            title="仅显示有未完成章节或待交作业的课程"
            onClick={onToggleAttentionOnly}
          >
            待处理
          </button>
        </div>
        {showSourceFilter ? (
          <SourceFilterPills
            className={railCx('course-rail-source-filter')}
            items={courses}
            value={sourceFilter}
            onChange={setSourceFilter}
            rail
          />
        ) : null}
        {sourceFilter !== 'all' ? (
          <button type="button" className="btn small" onClick={clearFilters}>
            清除全部筛选
          </button>
        ) : null}
        {lastStudiedCourse && lastStudiedCourse.course.id !== activeCourseId ? (
          <button
            type="button"
            className={railCx('course-rail-resume')}
            data-testid="course-rail-resume"
            title={`回到上次学习的课程：${lastStudiedCourse.course.name}`}
            onClick={() =>
              onResumeLastStudied(lastStudiedCourse.course, lastStudiedCourse.record.chapterId)
            }
          >
            <History size={12} aria-hidden="true" />
            <span className={railCx('course-rail-resume-name')}>
              继续上次：{lastStudiedCourse.course.name}
            </span>
          </button>
        ) : null}
      </div>

      <div className={railCx('course-rail-list')} ref={listRef}>
        <span
          className={railCx(
            'course-rail-slider',
            railSlider.ready && 'is-ready',
            railSlider.animated && 'is-animated'
          )}
          style={{
            transform: `translateY(${railSlider.top}px)`,
            height: `${railSlider.height}px`
          }}
          aria-hidden="true"
        />
        {visibleCourses.length === 0 ? (
          <div className={railCx('course-rail-empty')}>
            <div>没有匹配的课程</div>
            {hasFilters && sourceFilter === 'all' ? (
              <button type="button" className="btn small" onClick={clearFilters}>
                清除全部筛选
              </button>
            ) : null}
          </div>
        ) : (
          groups.map((group) => (
            <div className={railCx('course-rail-group')} key={group.key}>
              {showGroupLabels ? (
                <div className={railCx('course-rail-group-label')} aria-hidden="true">
                  {group.label}
                </div>
              ) : null}
              {group.courses.map((course) => {
                const stats = courseStatsMap.get(course.id)
                const isSelected = activeCourseId === course.id
                const isLastStudied = lastStudiedCourse?.course.id === course.id
                const progress = stats?.progress ?? null
                const pendingTasks = stats?.pendingTasks ?? 0
                return (
                  <button
                    key={course.id}
                    type="button"
                    data-course-id={course.id}
                    data-testid="course-rail-item"
                    data-active={isSelected ? 'true' : 'false'}
                    className={railCx('course-rail-item', isSelected && 'active')}
                    title={resolveCourseFullTitle(course)}
                    style={
                      { '--course-accent': course.color || 'var(--ds-accent)' } as CSSProperties
                    }
                    onClick={() => onSelectCourse(course.id)}
                  >
                    <span className={railCx('course-rail-dot')} aria-hidden="true" />
                    <span className={railCx('course-rail-info')}>
                      <span className={railCx('course-rail-name')} data-testid="course-rail-name">
                        <span className={railCx('course-rail-title-text')}>{course.name}</span>
                      </span>
                      <span className={railCx('course-rail-sub')}>
                        <span className={railCx('course-rail-sub-text')}>
                          {resolveCourseSubtitle(course, subtitleIndex)}
                          {isLastStudied ? (
                            <span className={railCx('course-rail-recent-tag')}> · 上次学习</span>
                          ) : null}
                        </span>
                        {course.source === 'unipus' ? (
                          <span
                            className={railCx('course-rail-source-mark')}
                            title="U校园 课程"
                            aria-hidden="true"
                          />
                        ) : (
                          <SourcePill
                            source={course.source}
                            className={railCx('course-rail-source')}
                            variant="rail"
                          />
                        )}
                        {course.favorite ? (
                          <Star
                            size={10}
                            className={railCx('course-rail-star')}
                            fill="currentColor"
                            aria-hidden="true"
                          />
                        ) : null}
                      </span>
                      {progress !== null ? (
                        <span className={railCx('course-rail-progress')} aria-hidden="true">
                          <span
                            className={railCx('course-rail-progress-fill')}
                            style={{ width: `${progress}%` }}
                          />
                        </span>
                      ) : null}
                    </span>
                    <span className={railCx('course-rail-meta')}>
                      {progress !== null ? (
                        <span className={railCx('course-rail-pct')}>{progress}%</span>
                      ) : null}
                      {pendingTasks > 0 ? (
                        <span
                          className={railCx('course-rail-badge')}
                          title={`${pendingTasks} 项待交作业`}
                        >
                          {pendingTasks}
                        </span>
                      ) : null}
                    </span>
                  </button>
                )
              })}
            </div>
          ))
        )}
      </div>

      <div className={railCx('course-rail-foot')}>
        <button
          type="button"
          className={railCx('rail-downloads-btn', showDownloads && 'active')}
          data-testid="rail-downloads-btn"
          onClick={onToggleDownloads}
        >
          <Download size={13} aria-hidden="true" />
          <span>下载管理</span>
          {activeDownloads > 0 ? (
            <span className={railCx('course-rail-badge')} title={`${activeDownloads} 项正在下载`}>
              {activeDownloads}
            </span>
          ) : failedDownloads > 0 ? (
            <span
              className={railCx('course-rail-badge', 'danger')}
              title={`${failedDownloads} 项下载失败或中断`}
            >
              {failedDownloads}
            </span>
          ) : downloads.length > 0 ? (
            <span className={railCx('rail-downloads-total')}>{downloads.length}</span>
          ) : null}
        </button>
      </div>
    </aside>
  )
}
