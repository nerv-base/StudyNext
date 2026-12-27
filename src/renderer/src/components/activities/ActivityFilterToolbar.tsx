import type { JSX } from 'react'
import { Camera, KeyRound, MapPin, QrCode, ScanFace } from 'lucide-react'
import { createModuleCx } from '../../lib/css-modules'
import sharedStyles from './ActivitiesShared.module.css'
import type { CourseActivityRequirement, StatusFilter } from './types'

const cx = createModuleCx(sharedStyles)

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'active', label: '进行中' },
  { value: 'scheduled', label: '未开始' },
  { value: 'ended', label: '已结束' }
]

const REQUIREMENT_FILTERS: Array<{
  value: Exclude<CourseActivityRequirement, 'unknown'>
  label: string
  icon: JSX.Element
}> = [
  { value: 'photo', label: '拍照', icon: <Camera size={12} aria-hidden="true" /> },
  { value: 'location', label: '定位', icon: <MapPin size={12} aria-hidden="true" /> },
  { value: 'face', label: '人脸', icon: <ScanFace size={12} aria-hidden="true" /> },
  { value: 'qr', label: '二维码', icon: <QrCode size={12} aria-hidden="true" /> },
  { value: 'code', label: '签到码', icon: <KeyRound size={12} aria-hidden="true" /> }
]

export interface ActivityFilterToolbarProps {
  statusFilter: StatusFilter
  statusCounts: Record<StatusFilter, number>
  requirementFilter: readonly CourseActivityRequirement[]
  onStatusFilterChange: (value: StatusFilter) => void
  onToggleRequirement: (requirement: CourseActivityRequirement) => void
  onClearFilters: () => void
}

export function ActivityFilterToolbar({
  statusFilter,
  statusCounts,
  requirementFilter,
  onStatusFilterChange,
  onToggleRequirement,
  onClearFilters
}: ActivityFilterToolbarProps): JSX.Element {
  return (
    <div className={cx('act-toolbar')}>
      <div className={cx('act-seg')} role="group" aria-label="按活动状态筛选">
        {STATUS_FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            className={cx('act-seg-item', statusFilter === filter.value && 'is-active')}
            aria-pressed={statusFilter === filter.value}
            onClick={() => onStatusFilterChange(filter.value)}
          >
            {filter.label}
            <span className={cx('act-seg-count')}>{statusCounts[filter.value]}</span>
          </button>
        ))}
      </div>
      <div className={cx('act-chips')} role="group" aria-label="按签到要求筛选">
        {REQUIREMENT_FILTERS.map((filter) => {
          const active = requirementFilter.includes(filter.value)
          return (
            <button
              key={filter.value}
              type="button"
              className={cx('act-chip', active && 'is-active')}
              aria-pressed={active}
              onClick={() => onToggleRequirement(filter.value)}
            >
              {filter.icon}
              {filter.label}
            </button>
          )
        })}
        {requirementFilter.length > 0 ? (
          <button
            type="button"
            className={cx('act-chip', 'act-chip-clear')}
            onClick={onClearFilters}
          >
            清除筛选
          </button>
        ) : null}
      </div>
    </div>
  )
}
