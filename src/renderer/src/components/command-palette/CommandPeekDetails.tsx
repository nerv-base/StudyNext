import { useMemo, type ReactNode } from 'react'
import type {
  Chapter,
  Course,
  HomeworkDraftSummary,
  StudyNote,
  StudyPoint,
  Task
} from '@shared/types'
import { formatRemainingCompact } from '@shared/domain'
import { TASK_KIND_LABEL } from '@shared/constants'
import { countMarkdownCheckboxes, extractMarkdownPlainText } from '@shared/markdown'
import { STUDY_NOTE_KIND_LABEL, STUDY_NOTE_REVIEW_LABEL } from '@shared/notes'
import type { ScheduleAdjustment } from '@shared/schedule-rules'
import { getCourseSemester } from '@shared/semesters'
import { buildCourseDisplayMap, findNextUpcomingClass } from '@shared/today-schedule'
import {
  formatDraftSummaryLabel,
  getTaskScoreView,
  getTaskStatusView,
  isPlatformTask,
  isTaskActionable
} from '@shared/task-state'
import { getCourseProgress } from '@shared/study-progress'
import { formatUnknownDueLabel, isPlaceholderTaskDescription } from '@shared/task-workflow'
import type { PaletteResultItem } from '@shared/command-search'
import { createModuleCx } from '../../lib/css-modules'
import { formatDateTime, formatDueAt, formatShortDay } from '../../lib/format'
import draftPillStyles from '../DraftStagePill.module.css'
import peekStyles from './CommandPeek.module.css'
import { truncateText } from './palette-helpers'

const peekCx = createModuleCx(peekStyles)
const draftPillCx = createModuleCx(draftPillStyles)

export function PeekRow({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === '') return null
  return (
    <div className={peekCx('command-peek-row')}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

interface CommandPeekDetailsProps {
  item: PaletteResultItem
  now: Date
  scheduleAdjustments?: readonly ScheduleAdjustment[] | undefined
  courses: readonly Course[]
  tasks: readonly Task[]
  chapters: readonly Chapter[]
  studyPoints: readonly StudyPoint[]
  notes: readonly StudyNote[]
  homeworkDraftSummaries: Readonly<Record<string, HomeworkDraftSummary>>
}

export function CommandPeekDetails({
  item,
  now,
  scheduleAdjustments,
  courses,
  tasks,
  chapters,
  studyPoints,
  notes,
  homeworkDraftSummaries
}: CommandPeekDetailsProps) {
  const { target } = item
  const courseDisplayMap = useMemo(() => buildCourseDisplayMap(courses), [courses])
  switch (target.kind) {
    case 'task': {
      const { task } = target
      const due = formatDueAt(task.dueAt)
      const status = getTaskStatusView(task, now)
      const score = getTaskScoreView(task)
      const course = task.courseId ? (courses.find((c) => c.id === task.courseId) ?? null) : null
      const draftSummary = homeworkDraftSummaries[task.id] ?? null
      const linkedNoteCount = notes.filter((n) => n.taskId === task.id).length
      const descSnippet = isPlaceholderTaskDescription(task.description)
        ? ''
        : truncateText(task.description, 140)
      return (
        <>
          <dl>
            {course ? (
              <PeekRow label="课程">
                <span className={peekCx('command-peek-course')}>
                  <span
                    className={peekCx('command-peek-course-dot')}
                    style={{ background: course.color }}
                    aria-hidden="true"
                  />
                  <span>{courseDisplayMap.get(course.id)?.fullLabel ?? course.name}</span>
                </span>
              </PeekRow>
            ) : null}
            <PeekRow label="类型">{TASK_KIND_LABEL[task.kind]}</PeekRow>
            <PeekRow label="状态">
              {status.closedLabel ?? status.platformLabel ?? status.localLabel}
            </PeekRow>
            <PeekRow label="截止">{due || formatUnknownDueLabel(task)}</PeekRow>
            {due && isTaskActionable(task) ? (
              <PeekRow label="倒计时">{formatRemainingCompact(task.dueAt, now)}</PeekRow>
            ) : null}
            {draftSummary ? (
              <PeekRow label="本地草稿">
                <span
                  className={[
                    draftPillCx('draft-stage-pill', draftSummary.lastStagedAt && 'is-staged'),
                    peekCx('command-peek-draft-pill')
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {formatDraftSummaryLabel(draftSummary)}
                </span>
              </PeekRow>
            ) : null}
            {linkedNoteCount > 0 ? (
              <PeekRow label="关联笔记">{`${linkedNoteCount} 篇笔记`}</PeekRow>
            ) : null}
            {isPlatformTask(task) || score.hasScore ? (
              <PeekRow label="成绩">{score.text}</PeekRow>
            ) : null}
            <PeekRow label="教师批语">{task.teacherFeedback?.trim()}</PeekRow>
          </dl>
          {descSnippet ? (
            <div className={peekCx('command-peek-snippet-block')}>
              <div className={peekCx('command-peek-snippet-label')}>作业说明</div>
              <p className={peekCx('command-peek-snippet')}>{descSnippet}</p>
            </div>
          ) : null}
        </>
      )
    }
    case 'course': {
      const { course } = target
      const next = findNextUpcomingClass([course], now, 14, scheduleAdjustments)
      const progress = getCourseProgress(course, chapters, studyPoints)
      const pendingCount = tasks.filter(
        (t) => t.courseId === course.id && isTaskActionable(t)
      ).length
      return (
        <>
          <dl>
            <PeekRow label="教师">{course.teacher.trim() || '未标注'}</PeekRow>
            <PeekRow label="学期">{getCourseSemester(course)}</PeekRow>
            <PeekRow label="教学班">{course.className?.trim()}</PeekRow>
            <PeekRow label="待交作业">
              {pendingCount > 0 ? `${pendingCount} 项待交` : '暂无待交'}
            </PeekRow>
            {next ? (
              <PeekRow label={next.kind === 'live' ? '正在上课' : '下次上课'}>
                {[
                  `${formatShortDay(next.date)} ${next.session.startTime}–${next.session.endTime}`,
                  next.session.location
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </PeekRow>
            ) : (
              <PeekRow label="排课">
                {course.schedule.length ? `${course.schedule.length} 个课表时段` : '暂无排课'}
              </PeekRow>
            )}
          </dl>
          {progress.total > 0 && progress.percent !== null ? (
            <div className={peekCx('command-peek-progress-block')}>
              <div className={peekCx('command-peek-progress-meta')}>
                <span>章节进度</span>
                <span>
                  {progress.done}/{progress.total} · {Math.round(progress.percent)}%
                </span>
              </div>
              <div className={peekCx('command-peek-progress')} aria-hidden="true">
                <div
                  className={peekCx('command-peek-progress-fill')}
                  style={{
                    width: `${Math.min(100, Math.max(0, Math.round(progress.percent)))}%`,
                    background: course.color
                  }}
                />
              </div>
            </div>
          ) : null}
        </>
      )
    }
    case 'note': {
      const { note } = target
      const checklist = countMarkdownCheckboxes(note.content)
      const course = note.courseId ? (courses.find((c) => c.id === note.courseId) ?? null) : null
      const bodySnippet = truncateText(extractMarkdownPlainText(note.content), 160)
      return (
        <>
          <dl>
            {course ? (
              <PeekRow label="所属课程">
                <span className={peekCx('command-peek-course')}>
                  <span
                    className={peekCx('command-peek-course-dot')}
                    style={{ background: course.color }}
                    aria-hidden="true"
                  />
                  <span>{course.name}</span>
                </span>
              </PeekRow>
            ) : null}
            <PeekRow label="类型">{STUDY_NOTE_KIND_LABEL[note.kind]}</PeekRow>
            <PeekRow label="复习">{STUDY_NOTE_REVIEW_LABEL[note.reviewState]}</PeekRow>
            <PeekRow label="清单">
              {checklist.total ? `${checklist.checked} / ${checklist.total} 已完成` : null}
            </PeekRow>
          </dl>
          {bodySnippet ? (
            <div className={peekCx('command-peek-snippet-block')}>
              <div className={peekCx('command-peek-snippet-label')}>内容摘录</div>
              <p className={peekCx('command-peek-snippet')}>{bodySnippet}</p>
            </div>
          ) : null}
        </>
      )
    }
    case 'chapter':
      return (
        <dl>
          <PeekRow label="章节进度">{`${Math.round(target.chapter.progress)}%`}</PeekRow>
          <PeekRow label="最近学习">
            {target.chapter.lastStudiedAt ? formatDateTime(target.chapter.lastStudiedAt) : null}
          </PeekRow>
        </dl>
      )
    case 'material':
      return (
        <dl>
          <PeekRow label="类型">{item.badge?.text}</PeekRow>
          <PeekRow label="目录">{target.material.folderPath}</PeekRow>
          <PeekRow label="大小">{target.material.size}</PeekRow>
          <PeekRow label="更新于">{formatDateTime(target.material.updatedAt)}</PeekRow>
        </dl>
      )
    case 'exam':
      return (
        <dl>
          <PeekRow label="状态">{item.badge?.text}</PeekRow>
          <PeekRow label="课程">{target.exam.courseName}</PeekRow>
          <PeekRow label="开始">
            {target.exam.startAt ? formatDateTime(target.exam.startAt) : '时间待确认'}
          </PeekRow>
          <PeekRow label="结束">
            {target.exam.endAt ? formatDateTime(target.exam.endAt) : null}
          </PeekRow>
        </dl>
      )
    case 'notice':
      return (
        <dl>
          <PeekRow label="发布者">{target.notice.sender}</PeekRow>
          <PeekRow label="发布时间">{formatDateTime(target.notice.publishedAt)}</PeekRow>
          <PeekRow label="内容">{extractMarkdownPlainText(target.notice.body)}</PeekRow>
        </dl>
      )
    case 'activity':
      return (
        <dl>
          <PeekRow label="状态">{item.badge?.text}</PeekRow>
          <PeekRow label="参与情况">{target.activity.participationLabel}</PeekRow>
          <PeekRow label="开始">
            {target.activity.startAt ? formatDateTime(target.activity.startAt) : null}
          </PeekRow>
          <PeekRow label="结束">
            {target.activity.endAt ? formatDateTime(target.activity.endAt) : null}
          </PeekRow>
        </dl>
      )
    default:
      return item.subtitle ? (
        <p className={peekCx('command-peek-description')}>{item.subtitle}</p>
      ) : null
  }
}
