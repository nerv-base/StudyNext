import type { JSX, MouseEvent } from 'react'
import {
  ArrowRight,
  ExternalLink,
  LayoutGrid,
  MapPin,
  Play,
  RefreshCw,
  Star,
  UserRound
} from 'lucide-react'
import type { Course } from '@shared/types'
import { SourcePill } from '../../components/SourceBadges'
import { createModuleCx } from '../../lib/css-modules'
import {
  pickCourseCoverPattern,
  type CourseHeroDial as CourseHeroDialModel,
  type CourseScheduleDisplayItem
} from '../../lib/course-schedule-display'
import { Button } from '../../ui/primitives'
import courseStyles from '../CourseWorkspace.module.css'
import { CourseCoverPatternArt } from './CourseGallery'
import { CourseHeroDial } from './CourseTabs'
import { WEEKDAY_LABELS, type CourseScoreSummary } from './types'

const courseCx = createModuleCx(courseStyles)

interface CourseHeroHeaderProps {
  course: Course
  schedule: readonly CourseScheduleDisplayItem[]
  textbookPointsLabel: string | null
  heroDial: CourseHeroDialModel
  chapterCount: number
  compact: boolean
  overviewOpen: boolean
  onToggleOverview: () => void
  retrying: boolean
  readOnly: boolean
  officialUrl: string | null
  isUnipusCourse: boolean
  onRetryActive: () => Promise<void>
  onOpenOfficial: (course: Course) => void
  onToggleFavorite: (course: Course) => Promise<void>
  scoreSummary: CourseScoreSummary | null
  onShowUpdates: () => void
}

export function CourseHeroHeader({
  course,
  schedule,
  textbookPointsLabel,
  heroDial,
  chapterCount,
  compact,
  overviewOpen,
  onToggleOverview,
  retrying,
  readOnly,
  officialUrl,
  isUnipusCourse,
  onRetryActive,
  onOpenOfficial,
  onToggleFavorite,
  scoreSummary,
  onShowUpdates
}: CourseHeroHeaderProps): JSX.Element {
  const handleToggleFavoriteClick = (event: MouseEvent<HTMLButtonElement>): void => {
    // 收藏星弹性微弹跳：尊重 prefers-reduced-motion，不支持 WAAPI 时静默跳过。
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reduceMotion && typeof event.currentTarget.animate === 'function') {
      event.currentTarget.animate(
        [
          { transform: 'scale(0.9)' },
          { transform: 'scale(1.18)', offset: 0.55 },
          { transform: 'scale(1)' }
        ],
        { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      )
    }
    void onToggleFavorite(course)
  }

  return (
    <>
      <header className={courseCx('course-hero', compact && 'is-compact')}>
        <CourseCoverPatternArt
          pattern={pickCourseCoverPattern(course.id)}
          className={courseCx('course-hero-pattern')}
        />
        <div className={courseCx('course-hero-main')}>
          <div className={courseCx('course-hero-title-row')}>
            <span className={courseCx('course-hero-swatch')} aria-hidden="true" />
            <h1
              className={`page-title ${courseCx('course-hero-title')}`}
              data-testid="course-hero-title"
            >
              {course.name}
            </h1>
            <SourcePill source={course.source} variant="hero" />
            <button
              type="button"
              className={courseCx('course-fav-toggle', course.favorite && 'active')}
              data-testid="course-fav-toggle"
              aria-label={course.favorite ? `取消收藏 ${course.name}` : `收藏 ${course.name}`}
              aria-pressed={course.favorite}
              onClick={handleToggleFavoriteClick}
              disabled={readOnly}
            >
              <Star size={14} fill={course.favorite ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div className={courseCx('course-hero-meta')} data-testid="course-hero-meta">
            <span>
              <UserRound size={12} /> {course.teacher || '未标注教师'}
            </span>
            {course.semester ? <span>{course.semester}</span> : null}
            {course.className ? <span>{course.className}</span> : null}
            {course.credit != null ? (
              <span className={courseCx('course-hero-credit')} data-testid="course-hero-credit">
                {course.credit} 学分
              </span>
            ) : null}
            {course.courseNature ? (
              <span className={courseCx('course-hero-nature')}>{course.courseNature}</span>
            ) : null}
            {textbookPointsLabel ? (
              <span className={courseCx('course-hero-textbook')} title="U校园 数字教材任务点进度">
                教材进度 {textbookPointsLabel}
              </span>
            ) : null}
            {schedule.slice(0, 3).map((slot) => (
              <span key={slot.key} className={courseCx('course-hero-slot')}>
                <MapPin size={11} />
                {WEEKDAY_LABELS[slot.weekday]} {slot.startTime}–{slot.endTime}
                {slot.location ? ` · ${slot.location}` : ''}
                {slot.weeksLabel ? ` · ${slot.weeksLabel}` : ''}
              </span>
            ))}
          </div>
        </div>

        <CourseHeroDial dial={heroDial} compact={compact} />

        <div className={courseCx('course-hero-actions')}>
          {chapterCount > 0 ? (
            <button
              type="button"
              className={courseCx('course-hero-overview-toggle', overviewOpen && 'active')}
              aria-pressed={overviewOpen}
              onClick={onToggleOverview}
            >
              <LayoutGrid size={13} aria-hidden="true" />
              {overviewOpen ? '收起总览' : '课程总览'}
            </button>
          ) : null}
          {course.source === 'chaoxing' ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void onRetryActive()}
              disabled={retrying || readOnly}
            >
              <RefreshCw size={13} className={retrying ? 'spin' : undefined} />
              {retrying ? '同步中…' : '刷新本课'}
            </Button>
          ) : null}
          <Button
            variant={officialUrl ? 'primary' : 'secondary'}
            size="sm"
            disabled={!officialUrl}
            title={
              officialUrl
                ? isUnipusCourse
                  ? '在隔离的 U校园 门户中继续学习该课程'
                  : '在应用内打开学习通课程页面'
                : '该课程暂无可靠的官方入口'
            }
            onClick={() => onOpenOfficial(course)}
          >
            {isUnipusCourse ? <Play size={13} /> : <ExternalLink size={13} />}
            {isUnipusCourse ? '继续学习' : '进入学习通课堂'}
          </Button>
        </div>
      </header>

      {scoreSummary ? (
        <div className={courseCx('course-score-strip')} role="group" aria-label="成绩概览">
          <div className={courseCx('course-score-strip-main')}>
            <span className={courseCx('course-score-strip-label')}>综合成绩</span>
            <span className={courseCx('course-score-strip-total')}>
              {scoreSummary.overall}
              {scoreSummary.max ? (
                <span className={courseCx('course-score-strip-max')}> / {scoreSummary.max}</span>
              ) : null}
            </span>
          </div>
          {scoreSummary.highlights.map((highlight) => (
            <div className={courseCx('course-score-strip-highlight')} key={highlight.key}>
              <span className={courseCx('course-score-strip-highlight-label')}>
                {highlight.label}
              </span>
              <span className={courseCx('course-score-strip-highlight-value')}>
                {highlight.value}
              </span>
            </div>
          ))}
          <button
            type="button"
            className={`text-link ${courseCx('course-score-strip-link')}`}
            onClick={onShowUpdates}
          >
            查看明细 <ArrowRight size={12} />
          </button>
        </div>
      ) : null}
    </>
  )
}
