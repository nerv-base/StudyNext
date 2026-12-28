import { useEffect, useId, useState, type CSSProperties, type JSX } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Clock3,
  CloudOff,
  ExternalLink,
  LogIn,
  MapPin,
  Plus,
  RefreshCw
} from 'lucide-react'
import type { Course, NavigateTarget, ThemeMode } from '@shared/types'
import { createModuleCx } from '../../lib/css-modules'
import { relativeTime } from '../../lib/format'
import { Button } from '../../ui/primitives'
import { QuickStartGuide } from '../../components/QuickStartGuide'
import { buildHeroMetaItems, OpalHeroArtwork, syncBannerTone } from './OpalHeroArtwork'
import focusHeroStyles from './TodayFocusHero.module.css'
import todayHeroStyles from './TodayHero.module.css'
import type { DashboardData } from './use-dashboard-data'

const cx = createModuleCx(todayHeroStyles, focusHeroStyles)

interface TodayHeroHeaderProps {
  data: DashboardData
  theme: ThemeMode
  readOnly: boolean
  courseCount: number
  taskCount: number
  noteCount: number
  onQuickSync: () => void
  onCreateTask: () => void
  onOpenChaoxingHome: () => void
  onOpenChaoxingVerification?: (() => void) | undefined
  onConnectChaoxing?: (() => void) | undefined
  onOpenCommandPalette?: (() => void) | undefined
  onToggleTheme?: (() => void) | undefined
  onOpenCourse: (course: Course) => void
  onNavigate: (target: NavigateTarget) => void
  scrollToWeekTimetable: () => void
}

export function TodayHeroHeader({
  data,
  theme,
  readOnly,
  courseCount,
  taskCount,
  noteCount,
  onQuickSync,
  onCreateTask,
  onOpenChaoxingHome,
  onOpenChaoxingVerification,
  onConnectChaoxing,
  onOpenCommandPalette,
  onToggleTheme,
  onOpenCourse,
  onNavigate,
  scrollToWeekTimetable
}: TodayHeroHeaderProps): JSX.Element {
  const semesterTipId = useId()
  const [semesterTipDismissed, setSemesterTipDismissed] = useState(false)

  useEffect(() => {
    const dismissTip = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setSemesterTipDismissed(true)
    }
    window.addEventListener('keydown', dismissTip)
    return () => window.removeEventListener('keydown', dismissTip)
  }, [])

  const {
    authenticated,
    courseDisplay,
    currentWeek,
    dataCondition,
    dateHeading,
    deskGreetingWhisper,
    examWeekInfo,
    isCleanLoginOnboarding,
    isStaleSuccess,
    isSyncing,
    lastCompleteSyncAt,
    nextClass,
    openCount,
    securityBlocked,
    semesterWindow,
    sereneClearHint,
    activeClearMessage,
    showSyncStatusStrip,
    syncStripDetail,
    todoEmpty,
    todayAdjustment,
    todaySessions,
    totalWeeks
  } = data

  const platformName = '学习通'
  const platformAuthenticated = authenticated

  /**
   * Morning Opal 焦点卡的单一事实来源：完全由现有 Dashboard 状态推导，
   * 不引入任何新的数据获取或副作用。
   */
  const heroFocus = (() => {
    const live = todaySessions.find((item) => item.state === 'live')
    const upcoming = live ? null : todaySessions.find((item) => item.state === 'next')
    const later = live || upcoming ? null : todaySessions.find((item) => item.state === 'later')
    const sessionEntry = live ?? upcoming ?? later

    if (sessionEntry) {
      const { course, session, timeHint } = sessionEntry
      const kicker = live
        ? `正在上课 · ${timeHint || '进行中'}`
        : upcoming
          ? `下一节课 · ${timeHint || '即将开始'}`
          : `今日待上 · ${timeHint || session.startTime}`
      return {
        tone: live ? ('live' as const) : ('upcoming' as const),
        kicker,
        title: courseDisplay(course).title,
        metaItems: buildHeroMetaItems(
          `${session.startTime}–${session.endTime}`,
          session.location || '地点待确认',
          course.teacher
        ),
        onPrimary: (): void => onOpenCourse(course)
      }
    }

    if (nextClass) {
      const { course, session } = nextClass
      return {
        tone: 'upcoming' as const,
        kicker: `下一节课 · ${nextClass.dayLabel || '近期排课'}`,
        title: courseDisplay(course).title,
        metaItems: buildHeroMetaItems(
          `${session.startTime}–${session.endTime}`,
          session.location || '地点待确认',
          course.teacher
        ),
        onPrimary: (): void => onOpenCourse(course)
      }
    }

    return {
      tone: 'quiet' as const,
      kicker: '今日学习节奏',
      title: todayAdjustment?.kind === 'holiday' ? '今日放假停课' : '今日暂无待上课程',
      metaItems: [
        {
          key: 'quiet',
          icon: 'time' as const,
          text:
            openCount > 0
              ? `当前有 ${openCount} 项待交作业，适合集中推进`
              : sereneClearHint || activeClearMessage || '可自由安排复习与整理笔记'
        }
      ],
      onPrimary: (): void => onNavigate('courses')
    }
  })()

  if (isCleanLoginOnboarding) {
    return (
      <QuickStartGuide
        mode="embedded"
        context={{
          authenticated,
          courseCount,
          taskCount,
          noteCount
        }}
        theme={theme}
        onConnectChaoxing={() => (onConnectChaoxing ? onConnectChaoxing() : onNavigate('settings'))}
        onCreateTask={onCreateTask}
        onNavigate={onNavigate}
        {...(onOpenCommandPalette ? { onOpenCommandPalette } : {})}
        {...(onToggleTheme ? { onToggleTheme } : {})}
      />
    )
  }

  return (
    <>
      <header className={cx('today-hero')}>
        <div className={cx('today-hero-copy')}>
          <div className={cx('today-date-line')}>
            <h1 className={`page-title ${cx('today-title')}`} data-testid="today-title">
              <span className={cx('today-h1-word')}>今天</span>
              <span className={cx('today-h1-date')}>{dateHeading}</span>
            </h1>
            {currentWeek ? (
              <span className={cx('today-week-pill')}>第 {currentWeek} 周</span>
            ) : null}
            {currentWeek ? (
              <div
                className={cx('semester-pulse', semesterTipDismissed && 'is-tip-dismissed')}
                role="group"
                tabIndex={0}
                aria-label="学期进度"
                aria-describedby={semesterTipId}
                onFocus={() => setSemesterTipDismissed(false)}
                onMouseEnter={() => setSemesterTipDismissed(false)}
              >
                <span
                  className={cx('semester-pulse-bar')}
                  style={
                    {
                      '--semester-ratio': `${Math.min(100, Math.max(6, Math.round((currentWeek / totalWeeks) * 100)))}%`
                    } as CSSProperties
                  }
                  aria-hidden="true"
                >
                  <span className={cx('semester-pulse-fill')} />
                </span>
                <span className={cx('semester-pulse-ratio')} aria-hidden="true">
                  {currentWeek}/{totalWeeks}
                </span>
                {examWeekInfo.nextExamDays !== null ? (
                  <span className={cx('semester-pulse-exam-dot')} aria-hidden="true" />
                ) : null}
                <span className={cx('semester-pulse-tip')} id={semesterTipId} role="tooltip">
                  第 {currentWeek} / {totalWeeks} 周{semesterWindow.maxWeek <= 0 ? '（预计）' : ''}
                  {examWeekInfo.nextExamDays === null
                    ? ' · 暂无近期考试'
                    : examWeekInfo.nextExamDays === 0
                      ? ' · 今天有考试'
                      : ` · 距最近考试 ${examWeekInfo.nextExamDays} 天`}
                </span>
              </div>
            ) : null}
            {todayAdjustment ? (
              <span
                className={cx('today-week-pill', 'today-adjustment-pill')}
                title={todayAdjustment.label}
              >
                {todayAdjustment.kind === 'holiday' ? '放假停课' : '调休'} · {todayAdjustment.label}
              </span>
            ) : null}
          </div>
          <p className={cx('today-summary')}>
            {dataCondition === 'success' && lastCompleteSyncAt ? (
              <span className={cx('today-summary-muted', 'today-summary-sync')}>
                <span className={cx('today-summary-dot', 'is-live')} aria-hidden="true" />
                已同步 {relativeTime(lastCompleteSyncAt)}
              </span>
            ) : (
              <span className={cx('today-summary-muted')}>
                {todaySessions.length > 0 ? `今日 ${todaySessions.length} 节课` : '今日无排课'}
                {' · '}
                {openCount > 0 ? `${openCount} 项待交` : '暂无待交'}
              </span>
            )}
          </p>
          <p className={cx('today-chill-whisper')}>{deskGreetingWhisper}</p>
        </div>

        <div className={cx('today-hero-actions')} data-testid="today-hero-actions">
          {platformAuthenticated ? (
            <>
              <Button
                className={cx('today-hero-action-secondary')}
                variant="secondary"
                size="sm"
                onClick={onQuickSync}
                disabled={isSyncing}
              >
                <RefreshCw size={13} className={isSyncing ? 'spin' : undefined} />
                {isSyncing ? '同步中…' : '立即同步'}
              </Button>
              <Button
                className={cx('today-hero-action-secondary')}
                variant="secondary"
                size="sm"
                onClick={() => onOpenChaoxingHome()}
              >
                <ExternalLink size={13} /> {platformName}
              </Button>
            </>
          ) : null}
          <Button
            className={cx('today-hero-action-primary')}
            variant="primary"
            size="sm"
            onClick={onCreateTask}
            disabled={readOnly}
            {...(readOnly ? { title: '只读历史工作区不可新建任务，请先登录学习通' } : {})}
          >
            <Plus size={13} /> 新建任务
          </Button>
        </div>
      </header>

      {showSyncStatusStrip ? (
        <div
          className={cx(
            'today-sync-strip',
            `tone-${isStaleSuccess ? 'warning' : syncBannerTone(dataCondition)}`
          )}
          role={dataCondition === 'failure' ? 'alert' : 'status'}
        >
          <div className={cx('today-sync-strip-main')}>
            <span className={cx('today-sync-strip-icon')} aria-hidden="true">
              {dataCondition === 'failure' ||
              dataCondition === 'partial' ||
              dataCondition === 'expired' ? (
                <AlertTriangle size={14} />
              ) : isStaleSuccess ? (
                <Clock3 size={14} />
              ) : (
                <CloudOff size={14} />
              )}
            </span>
            <strong className={cx('today-sync-strip-label')}>
              {isStaleSuccess ? '本地数据已较久未更新' : todoEmpty.summary}
            </strong>
            <span className={cx('today-sync-strip-detail')}>{syncStripDetail}</span>
          </div>
          <div className={cx('today-sync-strip-actions')}>
            {securityBlocked ? (
              <>
                <button
                  type="button"
                  className={cx('studio-strip-cta')}
                  onClick={() => (onOpenChaoxingVerification ?? onOpenChaoxingHome)()}
                >
                  <ExternalLink size={12} /> 去学习通处理验证
                </button>
                <button
                  type="button"
                  className="text-link"
                  onClick={onQuickSync}
                  disabled={isSyncing}
                >
                  重试同步 <ArrowRight size={12} />
                </button>
              </>
            ) : dataCondition === 'not_connected' ||
              dataCondition === 'expired' ||
              (!authenticated && dataCondition === 'unknown') ? (
              <button
                type="button"
                className={cx('studio-strip-cta')}
                onClick={() => (onConnectChaoxing ? onConnectChaoxing() : onNavigate('settings'))}
              >
                <LogIn size={12} /> 登录学习通
              </button>
            ) : (
              <>
                {dataCondition === 'failure' || dataCondition === 'partial' ? (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => onNavigate('settings')}
                  >
                    查看详情
                  </button>
                ) : null}
                <button
                  type="button"
                  className="text-link"
                  onClick={onQuickSync}
                  disabled={isSyncing}
                >
                  {dataCondition === 'failure' ? '重试同步' : '立即同步'} <ArrowRight size={12} />
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}

      <section className={cx('opal-focus-hero', `is-${heroFocus.tone}`)} aria-label="今日专注">
        <div className={cx('opal-focus-hero-copy')}>
          <span className={cx('opal-focus-hero-kicker')}>
            <Clock3 size={13} aria-hidden="true" />
            <span>{heroFocus.kicker}</span>
          </span>
          <h2 className={cx('opal-focus-hero-title')}>{heroFocus.title}</h2>
          <p className={cx('opal-focus-hero-meta')}>
            {heroFocus.metaItems.map((item) => (
              <span key={item.key} className={cx('opal-focus-hero-meta-item')}>
                {item.icon === 'time' ? (
                  <CalendarClock size={13} aria-hidden="true" />
                ) : item.icon === 'place' ? (
                  <MapPin size={13} aria-hidden="true" />
                ) : (
                  <BookOpen size={13} aria-hidden="true" />
                )}
                <span>{item.text}</span>
              </span>
            ))}
          </p>
          <div className={cx('opal-focus-hero-actions')}>
            <button
              type="button"
              className={cx('opal-focus-hero-cta', 'is-primary')}
              onClick={heroFocus.onPrimary}
            >
              <span>进入课程空间</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={cx('opal-focus-hero-cta', 'is-secondary')}
              onClick={scrollToWeekTimetable}
            >
              <CalendarClock size={14} aria-hidden="true" />
              <span>展开本周课表</span>
            </button>
          </div>
        </div>
        <OpalHeroArtwork />
      </section>
    </>
  )
}
