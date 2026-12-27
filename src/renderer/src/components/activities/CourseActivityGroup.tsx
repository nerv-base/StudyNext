import type { JSX } from 'react'
import { BellOff, ShieldCheck } from 'lucide-react'
import { createModuleCx } from '../../lib/css-modules'
import sharedStyles from './ActivitiesShared.module.css'
import panelStyles from './CourseActivitiesPanel.module.css'
import { ActivityIgnoreToggle } from './ActivityIgnoreToggle'
import { ActivityRow } from './ActivityRow'
import { activityKey, type CourseActivityItem, type CourseGroup } from './types'

const cx = createModuleCx(sharedStyles, panelStyles)

export interface CourseActivityGroupProps {
  group: CourseGroup
  courseName: string
  ignored: boolean
  highlightedKey: string | null
  readOnly: boolean
  onOpenCourse?: ((courseKey: string) => void) | undefined
  onOpenOfficialUrl?: ((activity: CourseActivityItem) => void) | undefined
  onToggleCourseIgnored?:
    | ((courseKey: string, ignored: boolean) => void | Promise<void>)
    | undefined
}

export function CourseActivityGroup({
  group,
  courseName,
  ignored,
  highlightedKey,
  readOnly,
  onOpenCourse,
  onOpenOfficialUrl,
  onToggleCourseIgnored
}: CourseActivityGroupProps): JSX.Element {
  return (
    <section
      className={cx('act-group', ignored && 'is-ignored')}
      aria-label={`${courseName} 的课堂活动`}
    >
      <header className={cx('act-group-head')}>
        <div className={cx('act-group-title')}>
          {onOpenCourse ? (
            <button
              type="button"
              className={cx('act-course-link')}
              onClick={() => onOpenCourse(group.courseKey)}
              title={`打开课程：${courseName}`}
            >
              {courseName}
            </button>
          ) : (
            <span className={cx('act-course-name')}>{courseName}</span>
          )}
          <span className={cx('act-group-count')}>{group.activities.length} 项</span>
          {ignored ? (
            <span className={cx('act-ignored-tag')}>
              <BellOff size={11} aria-hidden="true" />
              已忽略提醒
            </span>
          ) : null}
        </div>
        <ActivityIgnoreToggle
          courseKey={group.courseKey}
          courseName={courseName}
          ignored={ignored}
          readOnly={readOnly}
          onToggleCourseIgnored={onToggleCourseIgnored}
        />
      </header>
      {group.activities.length === 0 ? (
        <div className={cx('act-group-empty')}>
          <ShieldCheck size={14} aria-hidden="true" />
          此课程暂无已读取的课堂活动；读取失败不代表没有签到。
        </div>
      ) : (
        <div className={cx('act-list')}>
          {group.activities.map((activity) => {
            const key = activityKey(activity)
            return (
              <ActivityRow
                key={key}
                activity={activity}
                focused={highlightedKey === key}
                onOpenOfficialUrl={onOpenOfficialUrl}
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
