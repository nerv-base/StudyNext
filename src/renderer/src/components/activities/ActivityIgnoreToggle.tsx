import type { JSX } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { createModuleCx } from '../../lib/css-modules'
import panelStyles from './CourseActivitiesPanel.module.css'

const cx = createModuleCx(panelStyles)

export interface ActivityIgnoreToggleProps {
  courseKey: string
  courseName: string
  ignored: boolean
  readOnly: boolean
  onToggleCourseIgnored?:
    | ((courseKey: string, ignored: boolean) => void | Promise<void>)
    | undefined
}

export function ActivityIgnoreToggle({
  courseKey,
  courseName,
  ignored,
  readOnly,
  onToggleCourseIgnored
}: ActivityIgnoreToggleProps): JSX.Element | null {
  if (!onToggleCourseIgnored) return null
  return (
    <button
      type="button"
      className={cx('act-ignore-toggle', ignored && 'is-ignored')}
      aria-pressed={ignored}
      aria-label={ignored ? `恢复 ${courseName} 的活动提醒` : `忽略 ${courseName} 的活动提醒`}
      disabled={readOnly}
      title={
        readOnly
          ? '只读工作区不能修改活动提醒设置'
          : ignored
            ? '恢复此课的活动提醒'
            : '忽略此课活动提醒（仅影响提醒，不影响只读监测）'
      }
      onClick={() => {
        void onToggleCourseIgnored(courseKey, !ignored)
      }}
    >
      {ignored ? <BellOff size={12} aria-hidden="true" /> : <Bell size={12} aria-hidden="true" />}
      {ignored ? '恢复此课提醒' : '忽略此课提醒'}
    </button>
  )
}
