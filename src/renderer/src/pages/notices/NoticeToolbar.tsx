import type { JSX, RefObject } from 'react'
import { Search } from 'lucide-react'
import type { AppNotice } from '@shared/types'
import type { NoticeVisualKind } from '@shared/notice-format'
import { SourceFilterPills } from '../../components/SourceBadges'
import type { SourceFilter } from '../../lib/platform-filter'
import { createModuleCx } from '../../lib/css-modules'
import layoutStyles from './NoticesLayout.module.css'
import { KIND_FILTER_OPTIONS, type NoticeKindFilter } from './notice-helpers'

const cx = createModuleCx(layoutStyles)

export interface NoticeToolbarProps {
  query: string
  onQueryChange: (value: string) => void
  filter: 'all' | 'unread'
  onFilterChange: (value: 'all' | 'unread') => void
  activeFilterClassName?: string | undefined
  filterSwitchRef: RefObject<HTMLDivElement | null>
  filterSlider: { left: number; width: number; ready: boolean }
  totalCount: number
  unreadCount: number
  availableKinds: ReadonlySet<NoticeVisualKind>
  kindFilter: NoticeKindFilter
  onKindFilterChange: (value: NoticeKindFilter) => void
  showSourceFilter: boolean
  sourceFilter: SourceFilter
  onSourceFilterChange: (value: SourceFilter) => void
  allNotices: readonly AppNotice[]
  hasFilter: boolean
  onResetFilters: () => void
}

/** 通知中心工具栏：搜索、全部/未读分段器、类型与来源筛选。 */
export function NoticeToolbar({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  activeFilterClassName,
  filterSwitchRef,
  filterSlider,
  totalCount,
  unreadCount,
  availableKinds,
  kindFilter,
  onKindFilterChange,
  showSourceFilter,
  sourceFilter,
  onSourceFilterChange,
  allNotices,
  hasFilter,
  onResetFilters
}: NoticeToolbarProps): JSX.Element {
  return (
    <div className={cx('notices-toolbar')}>
      <label className="search-box">
        <Search size={15} />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索标题、课程或发送人"
          aria-label="搜索通知"
        />
      </label>
      <div
        className={
          filterSlider.ready
            ? `segmented ${cx('notice-filter-switch', 'has-slider')}`
            : `segmented ${cx('notice-filter-switch')}`
        }
        ref={filterSwitchRef}
      >
        <span
          className={
            filterSlider.ready ? cx('notice-filter-slider', 'is-ready') : cx('notice-filter-slider')
          }
          style={{
            transform: `translateX(${filterSlider.left}px)`,
            width: `${filterSlider.width}px`
          }}
          aria-hidden="true"
        />
        <button
          type="button"
          className={filter === 'all' ? `active ${activeFilterClassName ?? ''}`.trim() : ''}
          onClick={() => onFilterChange('all')}
        >
          全部 {totalCount}
        </button>
        <button
          type="button"
          className={filter === 'unread' ? `active ${activeFilterClassName ?? ''}`.trim() : ''}
          onClick={() => onFilterChange('unread')}
        >
          未读 {unreadCount}
        </button>
      </div>
      {availableKinds.size > 1 ? (
        <div className={cx('notices-kind-pills')} role="group" aria-label="按通知类型筛选">
          {KIND_FILTER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={cx('notices-kind-pill', kindFilter === option.value && 'active')}
              aria-pressed={kindFilter === option.value}
              onClick={() => onKindFilterChange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
      {showSourceFilter ? (
        <SourceFilterPills
          items={allNotices}
          value={sourceFilter}
          onChange={onSourceFilterChange}
        />
      ) : null}
      {hasFilter ? (
        <button type="button" className={cx('notices-reset-filters')} onClick={onResetFilters}>
          清除筛选
        </button>
      ) : null}
    </div>
  )
}
