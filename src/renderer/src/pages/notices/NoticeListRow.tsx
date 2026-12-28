import type { CSSProperties, JSX } from 'react'
import { Check, ChevronDown, Copy, ExternalLink, NotebookPen, Plus } from 'lucide-react'
import type { AppNotice, Course } from '@shared/types'
import type { ParsedNoticeContent } from '@shared/notice-format'
import { SourcePill } from '../../components/SourceBadges'
import { sourceGroupLabel } from '../../lib/platform-filter'
import { createModuleCx } from '../../lib/css-modules'
import layoutStyles from './NoticesLayout.module.css'
import readerStyles from './NoticesReader.module.css'
import stateStyles from './NoticesStates.module.css'
import { NoticeCoursePicker, NoticeFieldGrid } from './NoticeReaderPane'
import { formatTime } from './notice-helpers'

const cx = createModuleCx(layoutStyles, readerStyles, stateStyles)

export interface NoticeListRowProps {
  notice: AppNotice
  parsed: ParsedNoticeContent | undefined
  matches: readonly Course[]
  uniqueCourse: Course | null
  rowCourse: Course | null
  isUnread: boolean
  isHighlighted: boolean
  isSelected: boolean
  isExpanded: boolean
  pickedCourseId: string | null
  copyState: { id: string; ok: boolean } | null
  readOnly: boolean
  markingAll: boolean
  markingId: string | null
  onActivate: (id: string) => void
  onMarkRead?: ((id: string) => void) | undefined
  onCreateTaskFromNotice?: ((notice: AppNotice, course: Course | null) => void) | undefined
  onSaveNoticeAsNote?: ((notice: AppNotice, course: Course | null) => void) | undefined
  onOpenCourse: (course: Course) => void
  onSelectCourseClass: (id: string) => void
  onPickCourse: (noticeId: string, courseId: string) => void
  onCopyNotice: (notice: AppNotice) => void
  onOpenExternal: (url: string) => void
}

/** 通知列表行：宽屏在右侧精读，窄屏展开行内详情。 */
export function NoticeListRow({
  notice,
  parsed,
  matches,
  uniqueCourse,
  rowCourse,
  isUnread,
  isHighlighted,
  isSelected,
  isExpanded,
  pickedCourseId,
  copyState,
  readOnly,
  markingAll,
  markingId,
  onActivate,
  onMarkRead,
  onCreateTaskFromNotice,
  onSaveNoticeAsNote,
  onOpenCourse,
  onSelectCourseClass,
  onPickCourse,
  onCopyNotice,
  onOpenExternal
}: NoticeListRowProps): JSX.Element {
  const courseName = notice.courseName?.trim() ?? ''
  const sender = notice.sender?.trim() ?? ''
  const summaryText = parsed?.summaryLine.trim() ?? ''
  const summary = summaryText && summaryText !== parsed?.cleanTitle.trim() ? summaryText : ''
  const url = notice.url ?? null

  return (
    <article
      className={cx(
        'notice-row',
        !isUnread && 'is-read',
        isSelected && 'is-selected',
        isHighlighted && 'is-focused',
        isExpanded && 'is-expanded'
      )}
      data-testid="notice-row"
      data-notice-id={notice.id}
      data-focused={isHighlighted ? 'true' : 'false'}
      data-selected={isSelected ? 'true' : 'false'}
      data-expanded={isExpanded ? 'true' : 'false'}
      tabIndex={0}
      style={
        {
          '--notice-accent': uniqueCourse?.color ?? 'var(--ds-accent)'
        } as CSSProperties
      }
      onClick={() => onActivate(notice.id)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onActivate(notice.id)
      }}
    >
      <div className={cx('notice-row-top')}>
        <span className={cx('notice-unread-dot', !isUnread && 'is-read')} aria-hidden="true" />
        {parsed ? (
          <span className={cx('notice-kind-tag', `is-${parsed.kind}`)}>{parsed.kindLabel}</span>
        ) : null}
        <strong className={cx('notice-row-title')} title={notice.title}>
          {parsed ? parsed.cleanTitle : notice.title}
        </strong>
        <SourcePill source={notice.source} variant="notice" />
        <span className={cx('notice-row-time')}>{formatTime(notice.publishedAt)}</span>
      </div>
      {summary ? <p className={cx('notice-row-summary')}>{summary}</p> : null}
      <div className={cx('notice-row-foot')}>
        <span className={cx('notice-course-dot')} aria-hidden="true" />
        <span className={cx('notice-course-name')}>{courseName || '课程通知'}</span>
        {sender && sender !== courseName ? (
          <span className={cx('notice-sender')}>{sender}</span>
        ) : !sender ? (
          <span className={cx('notice-sender')}>{sourceGroupLabel(notice.source)}</span>
        ) : null}
        <span className={cx('notice-row-expand')} aria-hidden="true">
          <ChevronDown size={13} />
        </span>
        <div
          className={cx('notice-actions', 'notice-actions-wrap')}
          onClick={(event) => event.stopPropagation()}
        >
          {onMarkRead && isUnread ? (
            <button
              type="button"
              className={`btn ghost small ${cx('notice-mark-read-btn')}`}
              data-testid="notice-mark-read"
              title="标记为已读（同步后仍保持已读）"
              disabled={readOnly || markingAll || markingId === notice.id}
              onClick={() => onMarkRead(notice.id)}
            >
              <Check size={13} aria-hidden="true" /> 标为已读
            </button>
          ) : null}
          {onCreateTaskFromNotice ? (
            <button
              type="button"
              className="btn ghost small"
              title="以本通知内容新建本地任务与提醒"
              onClick={() => onCreateTaskFromNotice(notice, rowCourse)}
            >
              <Plus size={13} /> 转为任务
            </button>
          ) : null}
          {onSaveNoticeAsNote ? (
            <button
              type="button"
              className="btn ghost small"
              title="将本通知保存为学习笔记"
              onClick={() => onSaveNoticeAsNote(notice, rowCourse)}
            >
              <NotebookPen size={13} /> 存为笔记
            </button>
          ) : null}
          {uniqueCourse ? (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => onOpenCourse(uniqueCourse)}
            >
              进入课程
            </button>
          ) : matches.length > 1 ? (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => onSelectCourseClass(notice.id)}
            >
              选择教学班
            </button>
          ) : null}
          {url ? (
            <button type="button" className="btn ghost small" onClick={() => onOpenExternal(url)}>
              打开 <ExternalLink size={13} />
            </button>
          ) : null}
        </div>
      </div>
      {isExpanded && parsed ? (
        <div className={cx('notice-row-detail')} onClick={(event) => event.stopPropagation()}>
          {parsed.hasStructuredFields ? <NoticeFieldGrid fields={parsed.fields} /> : null}
          {parsed.detailBody.trim() ? (
            <p className={cx('notice-detail-body')}>{parsed.detailBody}</p>
          ) : !parsed.hasStructuredFields && notice.body.trim() ? (
            <p className={cx('notice-detail-body')}>{notice.body}</p>
          ) : null}
          {matches.length > 1 ? (
            <NoticeCoursePicker
              matches={matches}
              pickedCourseId={pickedCourseId}
              onPick={(courseId) => onPickCourse(notice.id, courseId)}
              onOpenCourse={onOpenCourse}
            />
          ) : null}
          <div className={cx('notice-row-detail-actions')}>
            <button type="button" className="btn ghost small" onClick={() => onCopyNotice(notice)}>
              <Copy size={13} aria-hidden="true" />{' '}
              {copyState?.id === notice.id ? (copyState.ok ? '已复制' : '复制失败') : '复制全文'}
            </button>
          </div>
        </div>
      ) : null}
    </article>
  )
}
