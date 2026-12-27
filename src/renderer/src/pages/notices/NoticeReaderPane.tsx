import type { JSX } from 'react'
import { Check, Copy, ExternalLink, NotebookPen, Plus } from 'lucide-react'
import type { AppNotice, Course } from '@shared/types'
import type { NoticeStructuredField, ParsedNoticeContent } from '@shared/notice-format'
import { getCourseClassLabel } from '@shared/course-identity'
import { SourcePill } from '../../components/SourceBadges'
import { sourceGroupLabel } from '../../lib/platform-filter'
import { createModuleCx } from '../../lib/css-modules'
import readerStyles from './NoticesReader.module.css'
import { formatTime } from './notice-helpers'

const cx = createModuleCx(readerStyles)

/** 结构化事实网格：两列「标签 / 值」，供右侧精读面板与窄屏行内展开共用。 */
export function NoticeFieldGrid({
  fields
}: {
  fields: readonly NoticeStructuredField[]
}): JSX.Element {
  return (
    <dl className={cx('notice-fields')}>
      {fields.map((field, index) => (
        <div className={cx('notice-field')} key={`${field.label}-${index}`}>
          <dt>{field.label}</dt>
          <dd>{field.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** 同名多教学班消歧：候选教学班选择区，右侧精读面板与窄屏行内展开共用同一份结构。 */
export function NoticeCoursePicker({
  matches,
  pickedCourseId,
  onPick,
  onOpenCourse
}: {
  matches: readonly Course[]
  pickedCourseId: string | null
  onPick: (courseId: string) => void
  onOpenCourse: (course: Course) => void
}): JSX.Element {
  return (
    <div className={cx('notice-course-picker')}>
      <p className={cx('notice-course-picker-label')}>
        同名课程 {matches.length} 个教学班，请选择要操作的教学班
      </p>
      <ul className={cx('notice-course-picker-list')}>
        {matches.map((course) => {
          const isPicked = pickedCourseId === course.id
          return (
            <li key={course.id}>
              <button
                type="button"
                className={cx('notice-course-option', isPicked && 'is-picked')}
                aria-pressed={isPicked}
                onClick={() => onPick(course.id)}
              >
                <span
                  className={cx('notice-course-dot')}
                  style={{ background: course.color }}
                  aria-hidden="true"
                />
                <span className={cx('notice-course-option-main')}>
                  <span className={cx('notice-course-option-name')}>
                    {course.className?.trim() || getCourseClassLabel(course)}
                  </span>
                  <span className={cx('notice-course-option-sub')}>
                    {course.teacher?.trim() || '教师待确认'} · {sourceGroupLabel(course.source)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className={cx('notice-course-option-go')}
                onClick={() => onOpenCourse(course)}
              >
                进入
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export interface NoticeReaderPaneProps {
  notice: AppNotice
  parsed: ParsedNoticeContent
  detail: string
  matches: readonly Course[]
  selectedCourse: Course | null
  readOnly: boolean
  markingAll: boolean
  markingId: string | null
  copyState: { id: string; ok: boolean } | null
  onPickCourse: (courseId: string) => void
  onOpenCourse: (course: Course) => void
  onMarkRead?: ((id: string) => void) | undefined
  onCreateTaskFromNotice?: ((notice: AppNotice, course: Course | null) => void) | undefined
  onSaveNoticeAsNote?: ((notice: AppNotice, course: Course | null) => void) | undefined
  onOpenExternal: (url: string) => void
  onCopyNotice: (notice: AppNotice) => void
}

/** 宽屏右侧独立精读与处理面板。 */
export function NoticeReaderPane({
  notice,
  parsed,
  detail,
  matches,
  selectedCourse,
  readOnly,
  markingAll,
  markingId,
  copyState,
  onPickCourse,
  onOpenCourse,
  onMarkRead,
  onCreateTaskFromNotice,
  onSaveNoticeAsNote,
  onOpenExternal,
  onCopyNotice
}: NoticeReaderPaneProps): JSX.Element {
  const url = notice.url ?? null
  return (
    <aside className={cx('notice-reader')} aria-label="通知详情">
      <header className={cx('notice-reader-head')}>
        <div className={cx('notice-reader-meta')}>
          <span className={cx('notice-reader-time')}>{formatTime(notice.publishedAt)}</span>
          <span className={cx('notice-reader-course')}>
            {notice.courseName?.trim() || '课程通知'}
          </span>
          {notice.sender?.trim() ? (
            <span className={cx('notice-reader-sender')}>{notice.sender.trim()}</span>
          ) : null}
          <SourcePill source={notice.source} />
        </div>
        <h2 className={cx('notice-reader-title')}>
          <span className={cx('notice-kind-tag', `is-${parsed.kind}`)}>{parsed.kindLabel}</span>
          {parsed.cleanTitle}
        </h2>
        {parsed.cleanTitle !== notice.title ? (
          <p className={cx('notice-reader-raw')}>
            <span className={cx('notice-reader-raw-label')}>原文标题</span>
            {notice.title}
          </p>
        ) : null}
      </header>

      <div className={cx('notice-reader-body')}>
        {parsed.hasStructuredFields ? <NoticeFieldGrid fields={parsed.fields} /> : null}
        {detail ? (
          <p className={cx('notice-detail-body')}>{detail}</p>
        ) : parsed.hasStructuredFields ? null : (
          <p className={cx('notice-detail-body', 'is-empty')}>这条通知没有更多正文内容。</p>
        )}
      </div>

      {matches.length > 1 ? (
        <NoticeCoursePicker
          matches={matches}
          pickedCourseId={selectedCourse?.id ?? null}
          onPick={onPickCourse}
          onOpenCourse={onOpenCourse}
        />
      ) : null}

      <footer className={cx('notice-reader-actions')}>
        {onMarkRead && notice.read === false ? (
          <button
            type="button"
            className="btn small"
            disabled={readOnly || markingAll || markingId === notice.id}
            onClick={() => onMarkRead(notice.id)}
          >
            <Check size={13} aria-hidden="true" /> 标为已读
          </button>
        ) : null}
        {onCreateTaskFromNotice ? (
          <button
            type="button"
            className="btn small"
            onClick={() => onCreateTaskFromNotice(notice, selectedCourse)}
          >
            <Plus size={13} aria-hidden="true" /> 转为任务
          </button>
        ) : null}
        {onSaveNoticeAsNote ? (
          <button
            type="button"
            className="btn small"
            onClick={() => onSaveNoticeAsNote(notice, selectedCourse)}
          >
            <NotebookPen size={13} aria-hidden="true" /> 存为笔记
          </button>
        ) : null}
        {selectedCourse ? (
          <button type="button" className="btn small" onClick={() => onOpenCourse(selectedCourse)}>
            进入课程
          </button>
        ) : null}
        {url ? (
          <button type="button" className="btn small" onClick={() => onOpenExternal(url)}>
            打开原文 <ExternalLink size={13} aria-hidden="true" />
          </button>
        ) : null}
        <button type="button" className="btn ghost small" onClick={() => onCopyNotice(notice)}>
          <Copy size={13} aria-hidden="true" />{' '}
          {copyState?.id === notice.id ? (copyState.ok ? '已复制' : '复制失败') : '复制全文'}
        </button>
      </footer>
    </aside>
  )
}
