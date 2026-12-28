import {
  BellRing,
  BookOpen,
  Calendar,
  CalendarClock,
  ChevronRight,
  Compass,
  Download,
  FileText,
  FolderOpen,
  Keyboard,
  LayoutDashboard,
  ListChecks,
  MessageSquarePlus,
  Moon,
  NotebookPen,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Sun,
  ZoomIn,
  ZoomOut
} from 'lucide-react'
import {
  PALETTE_SCOPES,
  splitHighlightSegments,
  type PaletteResultItem,
  type PaletteScope
} from '@shared/command-search'
import { getCourseOfficialUrl } from '@shared/course-context'
import { STUDY_NOTE_KIND_LABEL } from '@shared/notes'
import { normalizePortalTargetUrl } from '@shared/portal-url'
import { getCourseSemester } from '@shared/semesters'
import { buildCourseDisplayMap } from '@shared/today-schedule'
import { getTaskPortalAction, isPlatformTask, isTaskActionable } from '@shared/task-state'
import { formatUnknownDueLabel } from '@shared/task-workflow'
import type { Course, StudyNote, Task } from '@shared/types'
import { createModuleCx } from '../../lib/css-modules'
import { formatDueAt } from '../../lib/format'
import type { CommandPaletteProps } from './types'
import resultsStyles from './CommandPaletteResults.module.css'

const resultsCx = createModuleCx(resultsStyles)

export interface RecentVisitRef {
  kind: 'task' | 'course' | 'note'
  id: string
}

const RECENT_VISITS_MAX = 3

function recentStorageKey(workspaceId: string): string {
  return `studynext:cmdk-recent:${workspaceId || 'local'}`
}

export function loadRecentVisits(workspaceId: string): RecentVisitRef[] {
  try {
    const raw = window.localStorage.getItem(recentStorageKey(workspaceId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    const out: RecentVisitRef[] = []
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      if (
        (rec.kind === 'task' || rec.kind === 'course' || rec.kind === 'note') &&
        typeof rec.id === 'string' &&
        rec.id
      ) {
        out.push({ kind: rec.kind, id: rec.id })
      }
      if (out.length >= RECENT_VISITS_MAX) break
    }
    return out
  } catch {
    return []
  }
}

export function saveRecentVisit(workspaceId: string, ref: RecentVisitRef): RecentVisitRef[] {
  const prev = loadRecentVisits(workspaceId).filter(
    (entry) => !(entry.kind === ref.kind && entry.id === ref.id)
  )
  const next = [ref, ...prev].slice(0, RECENT_VISITS_MAX)
  try {
    window.localStorage.setItem(recentStorageKey(workspaceId), JSON.stringify(next))
  } catch {
    // Ignore storage quota or private mode failures.
  }
  return next
}

export function truncateText(value: string, maxChars: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars - 1)}…` : cleaned
}

export function getItemIcon(item: PaletteResultItem): typeof Search {
  switch (item.target.kind) {
    case 'page':
      switch (item.target.target) {
        case 'dashboard':
          return LayoutDashboard
        case 'courses':
          return BookOpen
        case 'tasks':
          return ListChecks
        case 'exams':
          return CalendarClock
        case 'notices':
          return BellRing
        case 'settings':
          return SettingsIcon
        default:
          return LayoutDashboard
      }
    case 'action':
      switch (item.target.actionId) {
        case 'create-task':
          return Plus
        case 'create-note':
          return NotebookPen
        case 'refresh':
          return RefreshCw
        case 'downloads':
          return Download
        case 'toggle-theme':
          return Moon
        case 'zoom-in':
          return ZoomIn
        case 'zoom-out':
          return ZoomOut
        case 'zoom-reset':
          return Sun
        case 'export-ics':
          return Calendar
        case 'refresh-activities':
          return RefreshCw
        case 'open-quick-start':
          return Compass
        case 'open-feedback':
          return MessageSquarePlus
        case 'open-shortcuts':
          return Keyboard
      }
      break
    case 'course':
      return BookOpen
    case 'task':
      return ListChecks
    case 'chapter':
      return BookOpen
    case 'material':
      return item.target.material.kind === 'folder' ? FolderOpen : FileText
    case 'note':
      return NotebookPen
    case 'exam':
      return CalendarClock
    case 'notice':
      return BellRing
    case 'activity':
      return Radio
    case 'expand_scope':
    case 'load_more':
      return ChevronRight
  }
  return Search
}

export interface SecondaryAction {
  label: string
  run: () => void
}

export function getSecondaryAction(
  target: PaletteResultItem['target'] | undefined,
  onOpenTaskInPortal: CommandPaletteProps['onOpenTaskInPortal'],
  onOpenOfficialUrl: CommandPaletteProps['onOpenOfficialUrl'],
  onOpenSubmissionWorkbench: CommandPaletteProps['onOpenSubmissionWorkbench'],
  onToggleTask: CommandPaletteProps['onToggleTask']
): SecondaryAction | null {
  if (target?.kind === 'task') {
    const { task } = target
    if (
      onOpenSubmissionWorkbench &&
      isTaskActionable(task) &&
      (task.kind === 'homework' || task.source === 'chaoxing')
    ) {
      return { label: '准备提交', run: () => onOpenSubmissionWorkbench(task) }
    }
    if (onOpenTaskInPortal) {
      const action = getTaskPortalAction(task, null)
      if (action.target) return { label: action.label, run: () => onOpenTaskInPortal(task) }
    }
    if (onToggleTask && !isPlatformTask(task)) {
      return {
        label: task.status === 'done' ? '标记为待完成' : '标记为完成',
        run: () => onToggleTask(task)
      }
    }
  }
  if (target?.kind === 'course' && onOpenOfficialUrl) {
    const url = getCourseOfficialUrl(target.course)
    if (url) {
      const message = `已在学习通打开「${target.course.name}」课程页`
      return { label: '打开学习通课程页', run: () => onOpenOfficialUrl(url, message) }
    }
  }
  if (target?.kind === 'activity' && onOpenOfficialUrl) {
    const url = normalizePortalTargetUrl(target.activity.sourceUrl)
    if (url) {
      return {
        label: '打开学习通活动页',
        run: () => onOpenOfficialUrl(url, '已在官方页面打开课堂活动')
      }
    }
  }
  return null
}

export function buildRecentPaletteItems({
  courses,
  tasks,
  notes,
  recentVisits,
  courseDisplayMap,
  existingItems
}: {
  courses: readonly Course[]
  tasks: readonly Task[]
  notes: readonly StudyNote[]
  recentVisits: readonly RecentVisitRef[]
  courseDisplayMap: ReturnType<typeof buildCourseDisplayMap>
  existingItems: readonly PaletteResultItem[]
}): PaletteResultItem[] {
  const existingTargetKeys = new Set<string>()
  for (const item of existingItems) {
    if (item.target.kind === 'task') existingTargetKeys.add(`task:${item.target.task.id}`)
    else if (item.target.kind === 'course')
      existingTargetKeys.add(`course:${item.target.course.id}`)
    else if (item.target.kind === 'note') existingTargetKeys.add(`note:${item.target.note.id}`)
  }
  const courseById = new Map(courses.map((c) => [c.id, c]))
  const out: PaletteResultItem[] = []
  for (const ref of recentVisits) {
    if (existingTargetKeys.has(`${ref.kind}:${ref.id}`)) continue
    if (ref.kind === 'task') {
      const task = tasks.find((t) => t.id === ref.id)
      if (!task) continue
      const course = task.courseId ? courseById.get(task.courseId) : undefined
      out.push({
        id: `recent-task-${task.id}`,
        group: 'recent',
        groupLabel: '最近访问',
        scope: 'task',
        title: task.title,
        subtitle: [
          course ? (courseDisplayMap.get(course.id)?.fullLabel ?? course.name) : '本地任务',
          formatDueAt(task.dueAt) || formatUnknownDueLabel(task)
        ]
          .filter(Boolean)
          .join(' · '),
        actionHint: '查看详情',
        accentColor: course?.color,
        target: { kind: 'task', task },
        score: 1000
      })
    } else if (ref.kind === 'course') {
      const course = courseById.get(ref.id)
      if (!course) continue
      out.push({
        id: `recent-course-${course.id}`,
        group: 'recent',
        groupLabel: '最近访问',
        scope: 'course',
        title: course.name,
        subtitle: [
          courseDisplayMap.get(course.id)?.classTag,
          course.teacher,
          getCourseSemester(course)
        ]
          .filter(Boolean)
          .join(' · '),
        actionHint: '进入课程',
        accentColor: course.color,
        target: { kind: 'course', course },
        score: 1000
      })
    } else if (ref.kind === 'note') {
      const note = notes.find((n) => n.id === ref.id)
      if (!note) continue
      const course = note.courseId ? courseById.get(note.courseId) : undefined
      out.push({
        id: `recent-note-${note.id}`,
        group: 'recent',
        groupLabel: '最近访问',
        scope: 'note',
        title: note.title,
        subtitle: [course?.name ?? '课程笔记', STUDY_NOTE_KIND_LABEL[note.kind]].join(' · '),
        actionHint: '打开笔记',
        accentColor: course?.color,
        target: { kind: 'note', note },
        score: 1000
      })
    }
  }
  return out
}

export function getPaletteCycleCandidates(
  searchResult: {
    tokens: readonly string[]
    countsByScope: Record<PaletteScope, number>
  },
  scope: PaletteScope
): typeof PALETTE_SCOPES {
  return searchResult.tokens.length > 0
    ? PALETTE_SCOPES.filter(
        (entry) =>
          entry.id === 'all' || entry.id === scope || searchResult.countsByScope[entry.id] > 0
      )
    : PALETTE_SCOPES
}

export function HighlightText({ text, tokens }: { text: string; tokens: readonly string[] }) {
  const segments = splitHighlightSegments(text, tokens)
  if (segments.length === 1 && !segments[0]?.matched) {
    return <>{text}</>
  }
  return (
    <>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark key={index} className={resultsCx('command-match')}>
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        )
      )}
    </>
  )
}
