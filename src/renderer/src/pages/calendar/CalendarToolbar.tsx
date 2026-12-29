import { useEffect, useLayoutEffect, useRef, useState, type JSX } from 'react'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import type { SemesterOption } from '@shared/semesters'
import {
  measureActiveThumb,
  sameRect,
  type CalendarView,
  type SliderRect
} from './calendar-helpers'
import { createModuleCx } from '../../lib/css-modules'
import toolbarStyles from './CalendarToolbar.module.css'

const cx = createModuleCx(toolbarStyles)

export interface CalendarStepperProps {
  prevLabel: string
  todayLabel: string
  nextLabel: string
  onPrev: () => void
  onToday: () => void
  onNext: () => void
}

/** 周/日/月视图共用的上一步、今天、下一步导航器。 */
export function CalendarStepper({
  prevLabel,
  todayLabel,
  nextLabel,
  onPrev,
  onToday,
  onNext
}: CalendarStepperProps): JSX.Element {
  return (
    <div className={cx('studio-timetable-stepper')}>
      <button
        type="button"
        className={`btn icon-only small ${cx('stepper-icon-btn')}`}
        onClick={onPrev}
        aria-label={prevLabel}
      >
        <ChevronLeft size={14} />
      </button>
      <button type="button" className="btn small" onClick={onToday}>
        {todayLabel}
      </button>
      <button
        type="button"
        className={`btn icon-only small ${cx('stepper-icon-btn')}`}
        onClick={onNext}
        aria-label={nextLabel}
      >
        <ChevronRight size={14} />
      </button>
    </div>
  )
}

export interface CalendarControlsProps {
  view: CalendarView
  onSwitchView: (view: CalendarView) => void
  semesterOptions: readonly SemesterOption[]
  semesterKey: string | null
  onSelectSemester: (semesterKey: string | null) => void
  canExportIcs: boolean
  onExportIcs?: ((semester: string | null) => void) | undefined
}

/** 页头操作区：学期选择、ICS 导出与日/周/月视图分段器（含共享滑动指示器）。 */
export function CalendarControls({
  view,
  onSwitchView,
  semesterOptions,
  semesterKey,
  onSelectSemester,
  canExportIcs,
  onExportIcs
}: CalendarControlsProps): JSX.Element {
  const viewTabsRef = useRef<HTMLDivElement>(null)
  const [viewSlider, setViewSlider] = useState<SliderRect | null>(null)
  const [sliderIsInitial, setSliderIsInitial] = useState(true)

  // 三视图分段器共享滑动指示器：useLayoutEffect + ResizeObserver 保证首帧与缩放都不越界。
  useLayoutEffect(() => {
    const root = viewTabsRef.current
    if (!root) return
    const measure = (): void => {
      const next = measureActiveThumb(root)
      setViewSlider((current) => (sameRect(current, next) ? current : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    for (const child of Array.from(root.children)) observer.observe(child)
    return () => observer.disconnect()
  }, [view])

  // 首帧以 is-initial（无 transition）静默落位；待该帧绘制完成后解除，
  // 之后（含用户第一次点击）每次切换都走顺滑过渡。
  useEffect(() => {
    if (!viewSlider || !sliderIsInitial) return
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setSliderIsInitial(false))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [viewSlider, sliderIsInitial])

  return (
    <div className="header-actions">
      {semesterOptions.length > 1 ? (
        <select
          className={cx('semester-select')}
          aria-label="选择课表学期"
          value={semesterKey ?? 'all'}
          onChange={(event) => {
            const value = event.target.value
            onSelectSemester(value === 'all' ? null : value)
          }}
        >
          <option value="all">全部学期</option>
          {semesterOptions.map((option) => (
            <option value={option.key} key={option.key}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}
      {onExportIcs && canExportIcs ? (
        <button
          type="button"
          className="btn small"
          onClick={() => onExportIcs(semesterKey)}
          title="将当前课表导出为标准 .ics 日历文件（可导入手机或系统日历）"
        >
          <Download size={13} aria-hidden="true" /> 导出 .ics
        </button>
      ) : null}
      <div
        className={`segmented ${cx(
          'head-segmented',
          'calendar-view-tabs',
          viewSlider && 'is-slider-ready'
        )}`}
        data-testid="calendar-view-tabs"
        ref={viewTabsRef}
      >
        <button
          type="button"
          className={view === 'timetable' ? `active ${cx('tab-active')}` : ''}
          onClick={() => onSwitchView('timetable')}
        >
          周课表
        </button>
        <button
          type="button"
          className={view === 'day' ? `active ${cx('tab-active')}` : ''}
          onClick={() => onSwitchView('day')}
        >
          日视图
        </button>
        <button
          type="button"
          className={view === 'month' ? `active ${cx('tab-active')}` : ''}
          onClick={() => onSwitchView('month')}
        >
          月视图
        </button>
        {viewSlider ? (
          <span
            className={cx('calendar-view-slider', sliderIsInitial && 'is-initial')}
            aria-hidden="true"
            style={{
              transform: `translate3d(${viewSlider.left}px, ${viewSlider.top}px, 0)`,
              width: `${viewSlider.width}px`,
              height: `${viewSlider.height}px`
            }}
          />
        ) : null}
      </div>
    </div>
  )
}

export interface CalendarMonthToolbarProps {
  title: string
  onPrev: () => void
  onToday: () => void
  onNext: () => void
}

/** 月视图顶部工具栏：翻页、回到今天、标题与图例提示。 */
export function CalendarMonthToolbar({
  title,
  onPrev,
  onToday,
  onNext
}: CalendarMonthToolbarProps): JSX.Element {
  return (
    <div className={cx('calendar-toolbar')}>
      <CalendarStepper
        prevLabel="上一页"
        todayLabel="今天"
        nextLabel="下一页"
        onPrev={onPrev}
        onToday={onToday}
        onNext={onNext}
      />
      <div className={cx('calendar-title')}>{title}</div>
      <span className="spacer" style={{ flex: 1 }} />
      <span style={{ color: 'var(--text-faint)', fontSize: 10 }}>课程以圆点显示，红标为考试</span>
    </div>
  )
}
