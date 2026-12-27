import type { AppNotice } from '@shared/types'
import type { NoticeVisualKind } from '@shared/notice-format'

export type NoticeKindFilter = 'all' | NoticeVisualKind

export const KIND_FILTER_OPTIONS: ReadonlyArray<{ value: NoticeKindFilter; label: string }> = [
  { value: 'all', label: '全部类型' },
  { value: 'exam', label: '考试' },
  { value: 'homework', label: '作业' },
  { value: 'announcement', label: '公告' }
]

export function noticeMatchesKeyword(notice: AppNotice, needle: string): boolean {
  if (!needle) return true
  return `${notice.title} ${notice.body} ${notice.courseName ?? ''} ${notice.sender ?? ''}`
    .toLowerCase()
    .includes(needle)
}

export function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '时间未知'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}
