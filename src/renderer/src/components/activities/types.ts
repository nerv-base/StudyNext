import { formatDateTime, formatTime } from '../../lib/format'

export type CourseActivityKind =
  | 'ordinary'
  | 'photo'
  | 'qr'
  | 'gesture'
  | 'position'
  | 'code'
  | 'other'
  | 'unknown'

export type CourseActivityStatus = 'scheduled' | 'active' | 'ended' | 'unknown'

export type CourseActivityParticipation = 'completed' | 'not_completed' | 'unknown'

export type CourseActivityRequirement = 'photo' | 'location' | 'face' | 'qr' | 'code' | 'unknown'

export type CourseActivityScanStatus = 'ok' | 'partial' | 'unavailable'

export interface CourseActivityItem {
  id?: string | undefined
  externalId?: string | undefined
  activeId?: string | undefined
  courseKey: string
  courseName: string | null
  title: string
  kind: CourseActivityKind
  status: CourseActivityStatus
  participation: CourseActivityParticipation
  participationLabel?: string | null | undefined
  requirements: readonly CourseActivityRequirement[]
  startAt: string | null
  endAt: string | null
  completedAt?: string | null | undefined
  sourceUrl?: string | null | undefined
  lastSeenAt?: string | null | undefined
}

export interface CourseActivityScanItem {
  courseKey: string
  courseName: string | null
  status: CourseActivityScanStatus
  checkedAt: string
  message: string | null
  activityCount: number
}

export interface CourseActivityHealth {
  totalScannedCourses: number
  okCourses: number
  partialCourses: number
  unavailableCourses: number
  hasIncompleteScans: boolean
  latestCheckedAt: string | null
  incompleteCourseKeys: readonly string[]
  warnings: readonly string[]
}

export interface CourseActivitiesPanelProps {
  activities: readonly CourseActivityItem[]
  scans?: readonly CourseActivityScanItem[] | undefined
  health?: CourseActivityHealth | null | undefined
  ignoredCourseKeys?: readonly string[] | undefined
  loading?: boolean | undefined
  readOnly?: boolean | undefined
  selectedCourseKey?: string | null | undefined
  courseName?: string | null | undefined
  focusedActivityId?: string | null | undefined
  onConsumeFocusedActivity?: (() => void) | undefined
  error?: string | null | undefined
  lastCheckedAt?: string | null | undefined
  onRefresh?: (() => void | Promise<void>) | undefined
  onToggleCourseIgnored?:
    | ((courseKey: string, ignored: boolean) => void | Promise<void>)
    | undefined
  onOpenOfficialUrl?: ((activity: CourseActivityItem) => void) | undefined
  onOpenCourse?: ((courseKey: string) => void) | undefined
}

export type StatusFilter = 'all' | CourseActivityStatus

export interface CourseGroup {
  courseKey: string
  courseName: string | null
  activities: CourseActivityItem[]
}

export const STATUS_LABELS: Record<CourseActivityStatus, string> = {
  scheduled: '未开始',
  active: '进行中',
  ended: '已结束',
  unknown: '状态未知'
}

export const KIND_LABELS: Record<CourseActivityKind, string> = {
  ordinary: '普通签到',
  photo: '拍照签到',
  qr: '二维码签到',
  gesture: '手势签到',
  position: '位置签到',
  code: '签到码签到',
  other: '其他活动',
  unknown: '未知活动'
}

const REQUIREMENT_LABELS: Record<CourseActivityRequirement, string> = {
  photo: '拍照',
  location: '定位',
  face: '人脸',
  qr: '二维码',
  code: '签到码',
  unknown: '要求未知'
}

const STATUS_ORDER: Record<CourseActivityStatus, number> = {
  active: 0,
  scheduled: 1,
  unknown: 2,
  ended: 3
}

export function activityKey(activity: CourseActivityItem): string {
  return (
    activity.externalId ??
    activity.id ??
    `${activity.courseKey}:${activity.activeId ?? activity.title}:${activity.startAt ?? ''}`
  )
}

function sameLocalDay(a: string, b: string): boolean {
  const left = new Date(a)
  const right = new Date(b)
  if (!Number.isFinite(left.getTime()) || !Number.isFinite(right.getTime())) return false
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  )
}

export function formatActivityWindow(startAt: string | null, endAt: string | null): string {
  if (!startAt && !endAt) return '时间待确认'
  if (startAt && endAt) {
    return sameLocalDay(startAt, endAt)
      ? `${formatDateTime(startAt)} – ${formatTime(endAt)}`
      : `${formatDateTime(startAt)} – ${formatDateTime(endAt)}`
  }
  if (startAt) return `${formatDateTime(startAt)} 开始`
  return `截止 ${formatDateTime(endAt ?? '')}`
}

export function compareActivities(a: CourseActivityItem, b: CourseActivityItem): number {
  const statusDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
  if (statusDiff !== 0) return statusDiff
  const aTime = a.startAt ? Date.parse(a.startAt) : Number.NaN
  const bTime = b.startAt ? Date.parse(b.startAt) : Number.NaN
  const aValid = Number.isFinite(aTime)
  const bValid = Number.isFinite(bTime)
  if (aValid && bValid) {
    return a.status === 'ended' ? bTime - aTime : aTime - bTime
  }
  if (aValid) return -1
  if (bValid) return 1
  return a.title.localeCompare(b.title, 'zh-CN')
}

export function participationTone(
  participation: CourseActivityParticipation
): 'success' | 'warning' | 'neutral' {
  if (participation === 'completed') return 'success'
  if (participation === 'not_completed') return 'warning'
  return 'neutral'
}

export function participationLabel(participation: CourseActivityParticipation): string {
  if (participation === 'completed') return '已完成'
  if (participation === 'not_completed') return '未完成'
  return '待确认'
}

export function requirementLabels(requirements: readonly CourseActivityRequirement[]): string[] {
  const labels: string[] = []
  for (const requirement of requirements) {
    if (requirement === 'unknown') continue
    const label = REQUIREMENT_LABELS[requirement]
    if (!labels.includes(label)) labels.push(label)
  }
  return labels
}
