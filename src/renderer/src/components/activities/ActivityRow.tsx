import type { JSX } from 'react'
import { CalendarClock, ExternalLink } from 'lucide-react'
import { createModuleCx } from '../../lib/css-modules'
import { formatDateTime } from '../../lib/format'
import { Badge, Button } from '../../ui/primitives'
import sharedStyles from './ActivitiesShared.module.css'
import panelStyles from './CourseActivitiesPanel.module.css'
import {
  activityKey,
  formatActivityWindow,
  KIND_LABELS,
  participationLabel,
  participationTone,
  requirementLabels,
  STATUS_LABELS,
  type CourseActivityItem
} from './types'

const cx = createModuleCx(sharedStyles, panelStyles)

export interface ActivityRowProps {
  activity: CourseActivityItem
  focused: boolean
  onOpenOfficialUrl?: ((activity: CourseActivityItem) => void) | undefined
}

export function ActivityRow({
  activity,
  focused,
  onOpenOfficialUrl
}: ActivityRowProps): JSX.Element {
  const key = activityKey(activity)
  const requirements = requirementLabels(activity.requirements)
  return (
    <article
      className={cx('act-row', focused && 'is-focused')}
      data-activity-id={key}
      data-focused={focused ? 'true' : undefined}
    >
      <span className={cx('act-dot', `is-${activity.status}`)} aria-hidden="true" />
      <div className={cx('act-row-main')}>
        <div className={cx('act-row-top')}>
          <span className={cx('act-activity-title')}>{activity.title}</span>
          <span className={cx('act-status', `is-${activity.status}`)}>
            {STATUS_LABELS[activity.status]}
          </span>
          <Badge
            tone={participationTone(activity.participation)}
            className={cx('act-part', `is-${activity.participation}`)}
            title={activity.participationLabel ?? undefined}
          >
            {participationLabel(activity.participation)}
          </Badge>
        </div>
        <div className={cx('act-meta')}>
          <span className={cx('act-time')}>
            <CalendarClock size={12} aria-hidden="true" />
            <span>{formatActivityWindow(activity.startAt, activity.endAt)}</span>
          </span>
          <span className={cx('act-kind', `is-${activity.kind}`)}>
            {KIND_LABELS[activity.kind]}
          </span>
          {requirements.length > 0 ? (
            <span className={cx('act-reqs')}>
              {requirements.map((label) => (
                <span className={cx('act-req')} key={label}>
                  {label}
                </span>
              ))}
            </span>
          ) : null}
          {activity.participation === 'completed' && activity.completedAt ? (
            <span className={cx('act-completed-at')}>
              完成于 {formatDateTime(activity.completedAt)}
            </span>
          ) : null}
        </div>
      </div>
      {onOpenOfficialUrl ? (
        <div className={cx('act-row-actions')}>
          <Button
            variant="ghost"
            size="sm"
            className={cx('act-official')}
            onClick={() => onOpenOfficialUrl(activity)}
            title="在浏览器/学习通官方页面查看并手动完成课堂互动"
          >
            <ExternalLink size={12} aria-hidden="true" />
            前往官方页
          </Button>
        </div>
      ) : null}
    </article>
  )
}
