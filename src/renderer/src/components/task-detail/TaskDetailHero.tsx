import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { BookOpen, Check, Copy } from 'lucide-react'
import type { Course, Task } from '@shared/types'
import { formatTaskShareText, getTaskScoreView } from '@shared/task-state'
import type { getTaskDetailDueBanner } from '@shared/task-workflow'
import { kindLabel, priorityLabel } from '../../lib/format'
import { createModuleCx } from '../../lib/css-modules'
import { Badge } from '../../ui/primitives'
import { platformStatusTone, scoreTone } from '../../ui/status'
import styles from './TaskDetail.module.css'

const cx = createModuleCx(styles)

type DueBanner = ReturnType<typeof getTaskDetailDueBanner>
type ScoreView = ReturnType<typeof getTaskScoreView>
type ScoreRingTier = 'emerald' | 'cobalt' | 'amber' | 'crimson'

const SCORE_NUMBER_RE = /-?\d+(?:\.\d+)?/

function scorePercent(score: string | null, fullScore: string | null): number | null {
  const value = Number(SCORE_NUMBER_RE.exec(score ?? '')?.[0] ?? Number.NaN)
  if (!Number.isFinite(value) || value < 0) return null
  const full = Number(SCORE_NUMBER_RE.exec(fullScore ?? '')?.[0] ?? Number.NaN)
  const percent = Number.isFinite(full) && full > 0 ? (value / full) * 100 : value
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return null
  return percent
}

function scoreRingTier(percent: number): ScoreRingTier {
  if (percent >= 90) return 'emerald'
  if (percent >= 80) return 'cobalt'
  if (percent >= 60) return 'amber'
  return 'crimson'
}

interface TaskDetailHeroProps {
  task: Task
  course: Course | null
  dueBanner: DueBanner
  remainingText: string
  showStandaloneCountdown: boolean
  platformTask: boolean
  platformLabel: string
  done: boolean
  scoreView: ScoreView
  onOpenCourse?: (() => void) | undefined
  onCopyError: (message: string) => void
}

export function TaskDetailHero({
  task,
  course,
  dueBanner,
  remainingText,
  showStandaloneCountdown,
  platformTask,
  platformLabel,
  done,
  scoreView,
  onOpenCourse,
  onCopyError
}: TaskDetailHeroProps) {
  const [copiedShare, setCopiedShare] = useState(false)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const handleCopyShareText = async (): Promise<void> => {
    const text = formatTaskShareText(task, course?.name)
    try {
      await navigator.clipboard.writeText(text)
      setCopiedShare(true)
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setCopiedShare(false)
      }, 1800)
    } catch {
      onCopyError('复制到剪贴板失败，请手动复制任务标题与截止时间')
    }
  }

  const confirmedOfficialSubmission =
    platformTask &&
    Boolean(
      task.submittedAt ||
      ['submitted', 'pending_review', 'reviewed', 'done'].includes(task.platformStatusKind)
    )
  const showSeparatePlatformPill =
    platformTask && !dueBanner.label.startsWith(platformLabel) && platformLabel !== '未同步'
  const scoreRing = scoreView.state === 'graded' ? scorePercent(task.score, task.fullScore) : null

  return (
    <header className={cx('b2-detail-hero')}>
      <div className={cx('b2-detail-hero-main')}>
        <h2 className={cx('b2-detail-title')} data-testid="task-detail-title">
          {task.title}
        </h2>
        <div className={cx('b2-detail-pills')}>
          {confirmedOfficialSubmission ? <Badge tone="success">官方已确认提交</Badge> : null}
          {showSeparatePlatformPill ? (
            <Badge tone={platformStatusTone(task.platformStatusKind)}>{platformLabel}</Badge>
          ) : !platformTask ? (
            <Badge tone={done ? 'success' : 'neutral'}>{done ? '已完成' : '未完成'}</Badge>
          ) : null}
          <span
            className={cx('b2-detail-due', `is-${dueBanner.tone}`)}
            data-testid="task-detail-due"
            data-due-tone={dueBanner.tone}
          >
            {dueBanner.label}
          </span>
          {showStandaloneCountdown ? (
            <span className={cx('b2-detail-countdown')}>{remainingText}</span>
          ) : null}
          <span className={cx('b2-detail-kind-pill')}>{kindLabel(task.kind)}</span>
          {task.priority === 'high' ? (
            <Badge tone="danger">{priorityLabel(task.priority)}</Badge>
          ) : null}
        </div>
        <div className={cx('b2-detail-course-line')}>
          <BookOpen size={13} aria-hidden="true" />
          {course && onOpenCourse ? (
            <button
              type="button"
              className="link-button"
              onClick={onOpenCourse}
              title="进入该课程空间查看章节与资料"
            >
              {course.name}
            </button>
          ) : (
            <span>{course?.name ?? '未关联课程'}</span>
          )}
          {course?.className ? (
            <span className={cx('b2-detail-class')} title={course.className}>
              {course.className}
            </span>
          ) : null}
          <button
            type="button"
            className={cx('task-copy-share-btn', copiedShare && 'is-copied')}
            onClick={() => void handleCopyShareText()}
            title={`复制提醒文案：${formatTaskShareText(task, course?.name)}`}
            aria-label="复制任务提醒文案"
          >
            {copiedShare ? (
              <Check size={12} aria-hidden="true" />
            ) : (
              <Copy size={12} aria-hidden="true" />
            )}
            <span>{copiedShare ? '已复制' : '复制提醒'}</span>
          </button>
        </div>
      </div>
      {scoreView.state === 'graded' ? (
        <div className={cx('b2-hero-score')} data-score-state={scoreView.state}>
          {scoreRing !== null ? (
            <svg
              className={cx('b2-score-ring', `is-${scoreRingTier(scoreRing)}`)}
              viewBox="0 0 36 36"
              fill="none"
              aria-hidden="true"
            >
              <circle className={cx('b2-score-ring-track')} cx="18" cy="18" r="15" />
              <circle
                className={cx('b2-score-ring-arc')}
                cx="18"
                cy="18"
                r="15"
                pathLength={100}
                style={{ '--ring-fill': `${Math.round(scoreRing)}` } as CSSProperties}
              />
            </svg>
          ) : null}
          <div className={cx('b2-hero-score-copy')}>
            <strong className={cx('b2-score', scoreTone(scoreView.state))}>{scoreView.text}</strong>
            <span>已出分</span>
          </div>
        </div>
      ) : null}
    </header>
  )
}
