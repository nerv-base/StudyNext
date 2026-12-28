import type { JSX } from 'react'
import { format } from 'date-fns'
import { Clock3, MapPin } from 'lucide-react'
import type { Course, Task } from '@shared/types'
import {
  findTaskClassConflict,
  isCalendarTaskOverdue,
  type DayAgenda,
  type DayExamItem
} from '@shared/today-schedule'
import type { ScheduleAdjustment } from '@shared/schedule-rules'
import { getTaskStatusView, isTaskActionable, isTaskClosedOrArchived } from '@shared/task-state'
import { createModuleCx } from '../../lib/css-modules'
import { formatTime } from '../../lib/format'
import { EXAM_BUCKET_LABEL, WEEKDAY_NAMES } from './calendar-helpers'
import agendaStyles from './CalendarAgenda.module.css'

const cx = createModuleCx(agendaStyles)

export interface CalendarMonthAgendaProps {
  selectedDate: Date
  selectedAgenda: DayAgenda
  now: Date
  courseById: ReadonlyMap<string, Course>
  courseLabel: (course: Course) => string
  semesterCourses: readonly Course[]
  scheduleAdjustments?: readonly ScheduleAdjustment[] | undefined
  onOpenCourse: (course: Course) => void
  onOpenTask: (task: Task) => void
  onOpenExam: (item: DayExamItem) => void
  onOpenDayView: () => void
}

/** 月视图右侧日程面板：选中日期的课程、考试与截止任务摘要。 */
export function CalendarMonthAgenda({
  selectedDate,
  selectedAgenda,
  now,
  courseById,
  courseLabel,
  semesterCourses,
  scheduleAdjustments,
  onOpenCourse,
  onOpenTask,
  onOpenExam,
  onOpenDayView
}: CalendarMonthAgendaProps): JSX.Element {
  return (
    <aside className={`card ${cx('agenda-panel')}`}>
      <div className={cx('agenda-head-row')}>
        <div className={cx('agenda-date')} data-testid="agenda-date">
          {format(selectedDate, 'yyyy 年 M 月 d 日')}
        </div>
        <button type="button" className={cx('agenda-day-link')} onClick={onOpenDayView}>
          日视图
        </button>
      </div>
      <div className={cx('agenda-sub')}>
        周{WEEKDAY_NAMES[selectedDate.getDay()]} · {selectedAgenda.sessions.length} 节课 ·{' '}
        {selectedAgenda.tasks.length} 项任务
        {selectedAgenda.exams.length > 0 ? ` · ${selectedAgenda.exams.length} 场考试` : ''}
      </div>

      <div className={cx('agenda-section-title')}>课程安排</div>
      {selectedAgenda.sessions.length === 0 ? (
        <div className={cx('mini-empty')} style={{ padding: '10px 0' }}>
          当天没有课程。
        </div>
      ) : (
        selectedAgenda.sessions.map(({ course, session }) => (
          <button
            type="button"
            className={cx('agenda-item', 'agenda-course-item')}
            key={`${course.id}-${session.id}`}
            onClick={() => onOpenCourse(course)}
          >
            <span className={cx('agenda-time')}>{session.startTime}</span>
            <span className={cx('agenda-main')}>
              {courseLabel(course)}
              <span
                className={cx('agenda-location')}
                style={{ display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <MapPin size={9} /> {session.location || '地点待确认'} · {session.endTime}
              </span>
            </span>
          </button>
        ))
      )}

      {selectedAgenda.exams.length > 0 ? (
        <>
          <div className={cx('agenda-section-title')}>考试安排</div>
          {selectedAgenda.exams.map((item) => (
            <button
              type="button"
              className={cx('agenda-item')}
              key={item.exam.id}
              onClick={() => onOpenExam(item)}
            >
              <span className={cx('agenda-time')}>
                {item.exam.startAt ? formatTime(item.exam.startAt) : '--:--'}
              </span>
              <div className={cx('agenda-main')}>
                {item.exam.title}
                <div className={cx('agenda-location')}>
                  {item.exam.courseName || '课程未标注'} · {EXAM_BUCKET_LABEL[item.bucket]}
                </div>
              </div>
            </button>
          ))}
        </>
      ) : null}

      <div className={cx('agenda-section-title')}>截止任务</div>
      {selectedAgenda.tasks.length === 0 ? (
        <div className={cx('mini-empty')} style={{ padding: '10px 0' }}>
          当天没有任务截止。
        </div>
      ) : (
        selectedAgenda.tasks.map((task) => {
          const statusView = getTaskStatusView(task, now)
          const overdue = isCalendarTaskOverdue(task, now)
          const closedOrArchived = isTaskClosedOrArchived(task)
          const settled = !isTaskActionable(task) && !closedOrArchived
          const course = task.courseId ? courseById.get(task.courseId) : null
          const classConflict = findTaskClassConflict(task, semesterCourses, scheduleAdjustments)
          return (
            <button
              type="button"
              className={cx('agenda-item')}
              key={task.id}
              onClick={() => onOpenTask(task)}
            >
              <span
                className={cx('agenda-time')}
                style={{ display: 'flex', alignItems: 'center', gap: 3 }}
              >
                <Clock3 size={9} /> {formatTime(task.dueAt)}
              </span>
              <div
                className={cx('agenda-main')}
                style={{
                  textDecoration: settled ? 'line-through' : 'none',
                  opacity: closedOrArchived ? 0.72 : undefined
                }}
              >
                {task.title}
                <div className={cx('agenda-location')}>
                  {course ? courseLabel(course) : '未关联课程'}
                  {classConflict ? (
                    <>
                      {' '}
                      <span
                        className={cx('ddl-class-conflict-pill', 'is-compact')}
                        title={
                          classConflict.kind === 'during_class'
                            ? `与「${classConflict.courseName}」${classConflict.startTime}–${classConflict.endTime} 上课重合`
                            : `「${classConflict.courseName}」下课后 15 分钟内截止`
                        }
                      >
                        {classConflict.kind === 'during_class' ? '上课时截止' : '下课即截止'}
                      </span>
                    </>
                  ) : null}
                  {statusView.platformLabel ? (
                    <>
                      {' '}
                      <span className={cx('agenda-status-chip', overdue && 'is-overdue')}>
                        {statusView.platformLabel}
                        {closedOrArchived && statusView.closedLabel
                          ? ` · ${statusView.closedLabel}`
                          : ''}
                      </span>
                    </>
                  ) : closedOrArchived ? (
                    <>
                      {' '}
                      <span className={cx('agenda-status-chip')}>已归档</span>
                    </>
                  ) : overdue ? (
                    <>
                      {' '}
                      <span className={cx('agenda-status-chip', 'is-overdue')}>已逾期</span>
                    </>
                  ) : null}
                </div>
              </div>
            </button>
          )
        })
      )}

      <div
        style={{
          marginTop: 16,
          paddingTop: 12,
          borderTop: '1px solid var(--border)',
          color: 'var(--text-faint)',
          fontSize: 9.5,
          lineHeight: 1.6
        }}
      >
        课程按学习通课表的周次显示；单双周按 weeks 字段过滤，调休与放假以设置中的本地规则优先。
      </div>
    </aside>
  )
}
