import { createElement, type JSX } from 'react'
import type { Course, Task } from '@shared/types'
import { resolveCourseMotif } from '@shared/course-motif'
import type { ExamScheduleBucket } from '@shared/today-schedule'
import { CourseMotifArt } from '../../components/CourseMotifArt'
import { createModuleCx } from '../../lib/css-modules'
import weekSessionStyles from './CalendarWeekSession.module.css'

const cx = createModuleCx(weekSessionStyles)

export type CalendarView = 'timetable' | 'day' | 'month'
/** 课表视图分段器顺序：与下方按钮顺序严格一致，供方向感衔接动效判断前后关系。 */
export const CALENDAR_VIEW_ORDER: readonly CalendarView[] = ['timetable', 'day', 'month']
/** 视图切换方向：next / prev 触发方向感入场，none 表示无过渡（首次加载或同视图）。 */
export type CalendarViewDir = 'next' | 'prev' | 'none'

export const WEEKDAY_NAMES = ['日', '一', '二', '三', '四', '五', '六']

export const EXAM_BUCKET_LABEL: Record<ExamScheduleBucket, string> = {
  ongoing: '进行中',
  upcoming: '即将开始',
  past: '已结束',
  unknown: '时间待确认'
}

export interface SliderRect {
  left: number
  top: number
  width: number
  height: number
}

/** 测量分段器内当前激活按钮的位置，驱动共享滑动指示器（纯装饰，aria-hidden）。 */
export function measureActiveThumb(root: HTMLElement): SliderRect | null {
  const active = root.querySelector<HTMLElement>(
    'button[aria-selected="true"], button[aria-pressed="true"], button.active'
  )
  if (!active) return null
  const width = active.offsetWidth
  const height = active.offsetHeight
  const maxLeft = Math.max(0, root.clientWidth - width)
  const maxTop = Math.max(0, root.clientHeight - height)
  return {
    left: Math.min(Math.max(0, active.offsetLeft - root.scrollLeft), maxLeft),
    top: Math.min(Math.max(0, active.offsetTop - root.scrollTop), maxTop),
    width,
    height
  }
}

export function sameRect(current: SliderRect | null, next: SliderRect | null): boolean {
  if (current === next) return true
  if (!current || !next) return false
  return (
    current.left === next.left &&
    current.top === next.top &&
    current.width === next.width &&
    current.height === next.height
  )
}

export function taskColor(task: Task, courseById: ReadonlyMap<string, Course>): string {
  if (!task.courseId) return 'var(--warning)'
  return courseById.get(task.courseId)?.color ?? 'var(--warning)'
}

/**
 * 装饰层永远 `aria-hidden`，且是 `.week-session-name` 的兄弟节点，
 * 因此 `.week-session-name` 的文本契约保持 100% 不变。
 * 母题与「我的课程」封面同源（`resolveCourseMotif`），同一门课两处图形一致。
 */
export function WeekSessionMotif({ course }: { course: Course }): JSX.Element {
  return createElement(
    'span',
    { className: cx('week-session-motif'), 'aria-hidden': 'true' },
    createElement(CourseMotifArt, { kind: resolveCourseMotif(course), variant: 'tile' })
  )
}
