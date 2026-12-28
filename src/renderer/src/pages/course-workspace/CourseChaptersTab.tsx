import { useMemo, type JSX } from 'react'
import {
  BookMarked,
  CheckCircle2,
  ChevronRight,
  Circle,
  ExternalLink,
  Lock,
  NotebookPen,
  Paperclip,
  Search,
  X
} from 'lucide-react'
import { STUDY_POINT_LABEL } from '@shared/constants'
import {
  getChapterWorkflowSummary,
  resolveChapterOfficialDestination,
  type ChapterOfficialDestination,
  type ChapterWorkflowSummary
} from '@shared/course-workflow'
import {
  normalizePortalTargetUrl,
  resolveUnipusPortalTargetUrl,
  unipusChapterResourceDetailUrl
} from '@shared/portal-url'
import { formatDateTime, formatMinutes } from '../../lib/format'
import { createModuleCx } from '../../lib/css-modules'
import { Button, EmptyState } from '../../ui/primitives'
import unipusStyles from '../../components/Unipus.module.css'
import chapterListStyles from './CourseChaptersList.module.css'
import chapterStyles from './CourseChaptersTab.module.css'
import type { CourseChaptersTabProps } from './types'

const cx = createModuleCx(chapterStyles, chapterListStyles, unipusStyles)

/**
 * U校园 单元在被动采集到真实小节目录之前（`sections` / `studyPoints` 均为空），
 * 展开时给出可执行的说明，避免点击单元行看起来「没有反应」。
 */
function buildUnipusChapterHint(
  requiredTaskCount: number | null | undefined,
  electiveTaskCount: number | null | undefined
): string {
  const taskParts: string[] = []
  if (requiredTaskCount) taskParts.push(`${requiredTaskCount} 项必修任务点`)
  if (electiveTaskCount) taskParts.push(`${electiveTaskCount} 项选修任务点`)
  if (taskParts.length === 0) {
    return '打开一次 U校园 官方课程页后，StudyNext 会自动同步本单元的完整小节目录与逐节进度。'
  }
  return `该单元包含 ${taskParts.join('、')}。打开一次 U校园 官方课程页后，StudyNext 会自动同步完整小节目录与逐节进度。`
}

export function CourseChaptersTab({
  course,
  chapters,
  pointsByChapter,
  progress,
  resumeTarget,
  notes,
  chapterQuery,
  onChapterQueryChange,
  chapterFilter,
  onChapterFilterChange,
  expandedChapterIds,
  onToggleChapter,
  onToggleAllChapters,
  focusedChapterId,
  pendingPointId,
  onTogglePoint,
  onOpenChapterNote,
  onOpenDestination,
  onOpenResource,
  onRecordStudyActivity,
  overviewSlot,
  pulseSlot
}: CourseChaptersTabProps): JSX.Element {
  const chapterSummaryMap = useMemo(() => {
    const map = new Map<string, ChapterWorkflowSummary>()
    for (const chapter of chapters) {
      map.set(chapter.id, getChapterWorkflowSummary(chapter, pointsByChapter.get(chapter.id) ?? []))
    }
    return map
  }, [chapters, pointsByChapter])

  const unfinishedChapterCount = useMemo(
    () =>
      chapters.filter((chapter) => chapterSummaryMap.get(chapter.id)?.status === 'incomplete')
        .length,
    [chapterSummaryMap, chapters]
  )

  const filteredChapters = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase()
    return chapters.filter((chapter) => {
      if (
        chapterFilter === 'incomplete' &&
        chapterSummaryMap.get(chapter.id)?.status !== 'incomplete'
      ) {
        return false
      }
      if (!q) return true
      if (chapter.title.toLowerCase().includes(q)) return true
      if (
        chapter.sections.some(
          (sec) =>
            sec.title.toLowerCase().includes(q) ||
            sec.resources.some((res) => res.name.toLowerCase().includes(q))
        )
      ) {
        return true
      }
      const chPoints = pointsByChapter.get(chapter.id) ?? []
      return chPoints.some((pt) => pt.title.toLowerCase().includes(q))
    })
  }, [chapterFilter, chapterQuery, chapterSummaryMap, chapters, pointsByChapter])

  const chapterIndexMap = useMemo(() => {
    const map = new Map<string, number>()
    chapters.forEach((chapter, index) => map.set(chapter.id, index + 1))
    return map
  }, [chapters])

  const noteCountByChapterId = useMemo(() => {
    const map = new Map<string, number>()
    for (const note of notes) {
      if (!note.chapterId) continue
      map.set(note.chapterId, (map.get(note.chapterId) ?? 0) + 1)
    }
    return map
  }, [notes])

  const allExpanded = chapters.every((chapter) => expandedChapterIds.has(chapter.id))
  const isUnipusCourse = course.source === 'unipus'
  const platformName = isUnipusCourse ? 'U校园' : '学习通'

  return (
    <div className={cx('course-chapters-pane')} data-testid="course-chapters-pane">
      {chapters.length > 0 || (progress?.total ?? 0) > 0 ? (
        <div className={cx('course-pane-bar')}>
          <div className={cx('course-progress-summary')}>
            <span className={cx('course-progress-pct')}>
              {progress?.percent !== null && progress?.percent !== undefined
                ? `${progress.percent}%`
                : progress?.state === 'no_tasks'
                  ? '暂无任务点'
                  : '—'}
            </span>
            <div className={cx('course-progress-bar')}>
              <div
                className={cx('course-progress-fill')}
                style={{
                  width: `${progress?.percent ?? 0}%`,
                  background: course.color
                }}
              />
            </div>
            <span className={cx('course-progress-caption')}>
              {progress && progress.total > 0
                ? `已完成 ${progress.done} / ${progress.total} 个任务点${
                    unfinishedChapterCount > 0
                      ? ` · 剩余 ${unfinishedChapterCount} 章未完成`
                      : resumeTarget && resumeTarget.lockedChapterCount > 0
                        ? ` · 另有 ${resumeTarget.lockedChapterCount} 章未解锁`
                        : ''
                  }${
                    resumeTarget && resumeTarget.remainingMinutes > 0
                      ? ` · 约 ${formatMinutes(resumeTarget.remainingMinutes)}`
                      : ''
                  }`
                : `共 ${chapters.length} 章 · 暂无任务点${
                    resumeTarget && resumeTarget.sectionPendingCount > 0
                      ? ` · 小节待完成 ${resumeTarget.sectionPendingCount} 项`
                      : ''
                  }${
                    resumeTarget && resumeTarget.lockedChapterCount > 0
                      ? ` · ${resumeTarget.lockedChapterCount} 章未解锁`
                      : ''
                  }`}
            </span>
          </div>
          {chapters.length > 0 ? (
            <div className={cx('course-pane-tools')}>
              <div className={cx('course-filter-pills')} role="group" aria-label="筛选章节状态">
                <button
                  type="button"
                  className={cx('rail-pill', chapterFilter === 'all' && 'active')}
                  aria-pressed={chapterFilter === 'all'}
                  onClick={() => onChapterFilterChange('all')}
                >
                  全部
                </button>
                <button
                  type="button"
                  className={cx('rail-pill', chapterFilter === 'incomplete' && 'active')}
                  aria-pressed={chapterFilter === 'incomplete'}
                  onClick={() => onChapterFilterChange('incomplete')}
                >
                  未完成 {unfinishedChapterCount}
                </button>
              </div>
              <label className={cx('mini-search')}>
                <Search size={12} />
                <input
                  value={chapterQuery}
                  onChange={(event) => onChapterQueryChange(event.target.value)}
                  placeholder="搜索章节、小节或附件…"
                  aria-label="搜索章节"
                />
                {chapterQuery ? (
                  <button
                    type="button"
                    className={cx('course-rail-clear')}
                    aria-label="清除章节搜索"
                    onClick={() => onChapterQueryChange('')}
                  >
                    <X size={11} />
                  </button>
                ) : null}
              </label>
              <button type="button" className="text-link" onClick={onToggleAllChapters}>
                {allExpanded ? '全部折叠' : '全部展开'}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {chapters.length === 0 ? (
        <>
          <div className={cx('course-chapters-notice', 'is-quiet')} role="status">
            <span className={cx('course-chapters-notice-icon')} aria-hidden="true">
              <BookMarked size={14} />
            </span>
            <div className={cx('course-chapters-notice-copy')}>
              <span className={cx('course-chapters-notice-title')}>该课程暂无同步章节</span>
              <span className={cx('course-chapters-notice-text')}>
                {isUnipusCourse
                  ? '同步后 U校园 数字教材的单元、必修/选修要求与学习期限会集中显示在这里。'
                  : '章节目录尚未同步到本机；下方的课程总览已汇总本课已有的作业、课件、笔记与排课。'}
              </span>
            </div>
          </div>
          {overviewSlot}
        </>
      ) : filteredChapters.length === 0 ? (
        <EmptyState
          compact
          icon={<BookMarked size={18} />}
          title={
            chapters.length === 0
              ? '该课程暂无同步章节'
              : chapterFilter === 'incomplete' && !chapterQuery.trim()
                ? resumeTarget?.kind === 'all_done'
                  ? '当前没有未完成章节'
                  : resumeTarget?.kind === 'locked_only'
                    ? '当前没有可继续的未完成章节'
                    : '当前没有已识别的未完成章节'
                : '没有匹配的章节内容'
          }
          description={
            chapters.length === 0
              ? isUnipusCourse
                ? '同步后 U校园 数字教材的单元、必修/选修要求与学习期限会集中显示在这里。'
                : '可以直接点击右上角「进入学习通课堂」查看官方章节，或刷新本课同步。'
              : chapterFilter === 'incomplete' && !chapterQuery.trim()
                ? resumeTarget?.kind === 'all_done'
                  ? '已同步的章节学习任务都已完成，切换到「全部」可随时回顾。'
                  : resumeTarget?.kind === 'locked_only'
                    ? '当前仍有未解锁章节，尚未全部完成；切换到「全部」可查看锁定状态。'
                    : '已同步章节暂无未完成任务点或小节任务统计，切换到「全部」可查看完整目录。'
                : '换一个关键词或切换章节筛选试试。'
          }
          action={
            chapterQuery.trim() || chapterFilter !== 'all' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onChapterQueryChange('')
                  onChapterFilterChange('all')
                }}
              >
                {chapterFilter === 'incomplete' && !chapterQuery.trim()
                  ? '查看全部章节'
                  : '重置筛选'}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className={cx('course-chapters-layout')}>
          <div className={cx('course-chapters-main')}>
            <div className={cx('studio-chapter-list')}>
              {filteredChapters.map((chapter, idx) => {
                const expanded =
                  chapterQuery.trim().length > 0 || expandedChapterIds.has(chapter.id)
                const focused = focusedChapterId === chapter.id
                const chPoints = pointsByChapter.get(chapter.id) ?? []
                const donePoints = chPoints.filter((pt) => pt.status === 'done').length
                const chPercent =
                  isUnipusCourse && (chapter.progress > 0 || chPoints.length > 0)
                    ? Math.round(chapter.progress)
                    : chPoints.length > 0
                      ? Math.round((donePoints / chPoints.length) * 100)
                      : null
                const contentSectionIds = new Set(
                  chapter.sections.map((section) => section.chapterId)
                )
                const { requiredTaskCount, electiveTaskCount } = chapter.learningStrategy ?? {}
                const chSummary = chapterSummaryMap.get(chapter.id)
                const hasChildren = chapter.sections.length > 0 || chPoints.length > 0
                const chapterNumber = chapterIndexMap.get(chapter.id) ?? idx + 1
                // U校园 单元卡片的一键「去学习」入口：单元直达 > 本单元所属教材 > 教材继续学习 > 课程页。
                // 同一课程可能包含多本教材的单元，必须用 chapter.externalId 派生本单元自己的教材详情页，
                // 否则会误开到另一本教材的课程页。
                const unipusChapterFallbackUrl = isUnipusCourse
                  ? unipusChapterResourceDetailUrl(chapter.externalId, course.sourceUrl)
                  : null
                const unipusStudyDestination: ChapterOfficialDestination | null = isUnipusCourse
                  ? (() => {
                      const chapterUrl = resolveUnipusPortalTargetUrl(
                        chapter.sourceUrl,
                        unipusChapterFallbackUrl
                      )
                      if (chapterUrl) return { kind: 'chapter', url: chapterUrl, section: null }
                      const courseUrl =
                        unipusChapterFallbackUrl ??
                        resolveUnipusPortalTargetUrl(
                          course.learningProgress?.continueStudyUrl,
                          unipusChapterFallbackUrl
                        ) ??
                        normalizePortalTargetUrl(course.sourceUrl)
                      if (courseUrl) return { kind: 'course', url: courseUrl, section: null }
                      return { kind: 'none', url: null, section: null }
                    })()
                  : null
                const chapterDestination =
                  unipusStudyDestination ??
                  resolveChapterOfficialDestination(course, chapter, {
                    chapterPoints: chPoints,
                    mode:
                      chSummary?.status === 'incomplete'
                        ? 'resume'
                        : chSummary?.status === 'locked'
                          ? 'chapter_only'
                          : 'review'
                  })
                const chapterUrl = chapterDestination.url
                // 无任务点明细时用平台汇总的必修/选修数量代替空白态。
                const showStrategyTaskPills =
                  chPoints.length === 0 &&
                  (Boolean(requiredTaskCount) || Boolean(electiveTaskCount))
                // 尚未被动采集到小节目录的 U校园 单元：展开后给出明确的下一步。
                const unipusChapterHint =
                  isUnipusCourse && !hasChildren
                    ? buildUnipusChapterHint(requiredTaskCount, electiveTaskCount)
                    : null
                return (
                  <div
                    key={chapter.id}
                    data-chapter-id={chapter.id}
                    data-testid="chapter-card"
                    data-focused={focused ? 'true' : 'false'}
                    className={cx(
                      'chapter-card',
                      'studio-chapter',
                      expanded && 'expanded',
                      focused && 'focused'
                    )}
                  >
                    <div className={cx('studio-chapter-head')}>
                      <button
                        type="button"
                        className={cx('chapter-toggle', 'studio-chapter-toggle')}
                        data-testid="chapter-toggle"
                        onClick={() => onToggleChapter(chapter.id)}
                        aria-expanded={expanded}
                      >
                        <span className={cx('studio-chapter-chev', expanded && 'is-open')}>
                          <ChevronRight size={14} />
                        </span>
                        <span className={cx('studio-chapter-idx')}>
                          {String(chapterNumber).padStart(2, '0')}
                        </span>
                        <span className={cx('studio-chapter-title')}>{chapter.title}</span>
                        {chapter.learningStrategy?.caption ? (
                          <span className={cx('studio-chapter-caption')}>
                            {chapter.learningStrategy.caption}
                          </span>
                        ) : null}
                        {chapter.learningStrategy?.requirement ? (
                          <span
                            className={cx(
                              'studio-chapter-req',
                              chapter.learningStrategy.requirement
                            )}
                          >
                            {chapter.learningStrategy.requirement === 'required' ? '必修' : '选修'}
                          </span>
                        ) : null}
                        {chapter.learningStrategy?.studyEndAt ? (
                          <span className={cx('studio-chapter-deadline')}>
                            截止 {formatDateTime(chapter.learningStrategy.studyEndAt)}
                          </span>
                        ) : null}
                      </button>
                      <div className={cx('studio-chapter-right')} data-testid="chapter-right">
                        {chPoints.length > 0 ? (
                          <span
                            className={cx('studio-chapter-meta-chip')}
                            data-testid="chapter-meta-chip"
                          >
                            {donePoints}/{chPoints.length}
                          </span>
                        ) : !isUnipusCourse && chSummary && chSummary.sectionTotal > 0 ? (
                          <span
                            className={cx('studio-chapter-meta-chip')}
                            data-testid="chapter-meta-chip"
                          >
                            {chSummary.sectionDone}/{chSummary.sectionTotal} 节
                          </span>
                        ) : null}
                        {showStrategyTaskPills ? (
                          <>
                            {requiredTaskCount ? (
                              <span className={cx('studio-chapter-task-pill', 'required')}>
                                必修 {requiredTaskCount} 项任务点
                              </span>
                            ) : null}
                            {electiveTaskCount ? (
                              <span className={cx('studio-chapter-task-pill')}>
                                选修 {electiveTaskCount} 项任务点
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <>
                            {requiredTaskCount ? (
                              <span
                                className={cx('studio-chapter-meta-chip')}
                                data-testid="chapter-meta-chip"
                              >
                                必修 {requiredTaskCount} 项
                              </span>
                            ) : null}
                            {electiveTaskCount ? (
                              <span
                                className={cx('studio-chapter-meta-chip')}
                                data-testid="chapter-meta-chip"
                              >
                                选修 {electiveTaskCount} 项
                              </span>
                            ) : null}
                          </>
                        )}
                        <div className={cx('progress-track', 'studio-chapter-track')}>
                          <div
                            className={cx('progress-fill')}
                            style={{
                              width: `${chPercent ?? 0}%`,
                              background: course.color
                            }}
                          />
                        </div>
                        <span className={cx('studio-chapter-pct')}>
                          {chPercent !== null ? `${chPercent}%` : isUnipusCourse ? '—' : '无任务点'}
                        </span>
                        {onOpenChapterNote ? (
                          <button
                            type="button"
                            className={cx('studio-action-pill')}
                            title={
                              (noteCountByChapterId.get(chapter.id) ?? 0) > 0
                                ? `打开本章节关联笔记（${noteCountByChapterId.get(chapter.id)} 篇）`
                                : `为「${chapter.title}」新建章节笔记`
                            }
                            onClick={() => onOpenChapterNote(course, chapter, chPoints)}
                          >
                            <NotebookPen size={11} />
                            {(noteCountByChapterId.get(chapter.id) ?? 0) > 0
                              ? `笔记 ${noteCountByChapterId.get(chapter.id)}`
                              : '笔记'}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className={cx(
                            'chapter-open',
                            'studio-action-pill',
                            !chapterUrl && 'is-disabled'
                          )}
                          data-testid="chapter-open"
                          disabled={!chapterUrl}
                          aria-disabled={!chapterUrl}
                          title={
                            chapterDestination.kind === 'section' && chapterDestination.section
                              ? `在官方页面打开小节「${chapterDestination.section.number ? `${chapterDestination.section.number} ` : ''}${chapterDestination.section.title}」`
                              : chapterDestination.kind === 'chapter'
                                ? `在${platformName}官方页面打开该章节`
                                : chapterDestination.kind === 'course'
                                  ? `当前章节缺少直达地址，将在${platformName}打开所属课程页`
                                  : `该章节及所属课程均缺少可用的${platformName}官方入口`
                          }
                          onClick={() =>
                            void onOpenDestination(course, chapter, chapterDestination)
                          }
                        >
                          去学习 <ExternalLink size={11} />
                        </button>
                      </div>
                    </div>

                    {expanded && hasChildren ? (
                      <div className={cx('chapter-body', 'studio-chapter-body')}>
                        {chapter.sections.map((section, sIdx) => {
                          const sectionUrl = !section.locked
                            ? isUnipusCourse
                              ? resolveUnipusPortalTargetUrl(
                                  section.sourceUrl,
                                  unipusChapterFallbackUrl
                                )
                              : normalizePortalTargetUrl(section.sourceUrl)
                            : null
                          return (
                            <div
                              key={`${chapter.id}-sec-${section.number || sIdx}`}
                              className={cx('studio-section-row')}
                            >
                              <div className={cx('studio-section-main')}>
                                <span
                                  className={cx(
                                    'studio-sec-icon',
                                    section.completed ? 'done' : section.locked ? 'locked' : null
                                  )}
                                  title={
                                    section.completed
                                      ? '已完成'
                                      : section.locked
                                        ? '未解锁'
                                        : '未完成'
                                  }
                                >
                                  {section.completed ? (
                                    <CheckCircle2 size={14} />
                                  ) : section.locked ? (
                                    <Lock size={13} />
                                  ) : (
                                    <Circle size={14} />
                                  )}
                                </span>
                                {section.number ? (
                                  <span className={cx('studio-sec-num')}>{section.number}</span>
                                ) : null}
                                <span className={cx('studio-sec-title')}>{section.title}</span>
                                {section.kind && section.kind !== 'other' ? (
                                  <span className={cx('studio-point-meta')}>
                                    {STUDY_POINT_LABEL[section.kind]}
                                  </span>
                                ) : null}
                                {section.pendingCount > 0 ? (
                                  <span className={cx('studio-sec-pending')}>
                                    待完成 {section.pendingCount}
                                  </span>
                                ) : null}
                                {sectionUrl ? (
                                  <button
                                    type="button"
                                    className={cx('studio-section-open')}
                                    title={`在${platformName}官方页面打开该小节`}
                                    onClick={() =>
                                      void onOpenDestination(course, chapter, {
                                        kind: 'section',
                                        url: sectionUrl,
                                        section
                                      })
                                    }
                                  >
                                    去学习 <ExternalLink size={10} />
                                  </button>
                                ) : null}
                              </div>
                              {section.resources.length > 0 ? (
                                <div className={cx('studio-sec-resources')}>
                                  {section.resources.map((res, rIdx) => (
                                    <button
                                      key={`${res.objectId ?? res.name}-${rIdx}`}
                                      type="button"
                                      className={cx('studio-resource-chip')}
                                      onClick={() => {
                                        onRecordStudyActivity(course.id, chapter.id, section)
                                        void onOpenResource(res, section.sourceUrl)
                                      }}
                                    >
                                      <Paperclip size={11} />
                                      <span>{res.name}</span>
                                      {res.size ? <small>{res.size}</small> : null}
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          )
                        })}

                        {chPoints
                          .filter(
                            (point) => !isUnipusCourse || !contentSectionIds.has(point.externalId)
                          )
                          .map((point) => (
                            <button
                              key={point.id}
                              type="button"
                              data-testid="study-point"
                              data-done={point.status === 'done' ? 'true' : 'false'}
                              className={cx(
                                'study-point',
                                'studio-point-row',
                                point.status === 'done' && 'done'
                              )}
                              disabled={pendingPointId === point.id}
                              onClick={() => void onTogglePoint(point)}
                            >
                              <span className={cx('studio-sec-icon')}>
                                {point.status === 'done' ? (
                                  <CheckCircle2 size={14} />
                                ) : (
                                  <Circle size={14} />
                                )}
                              </span>
                              <span className={cx('studio-sec-title')}>{point.title}</span>
                              <span className={cx('studio-point-meta')}>
                                {STUDY_POINT_LABEL[point.kind]}
                                {point.durationMinutes
                                  ? ` · ${formatMinutes(point.durationMinutes)}`
                                  : ''}
                              </span>
                            </button>
                          ))}
                      </div>
                    ) : null}

                    {expanded && unipusChapterHint ? (
                      <div className={cx('studio-chapter-body', 'unipus-chapter-hint-body')}>
                        <p className={cx('unipus-chapter-hint-text')}>{unipusChapterHint}</p>
                        {chapterUrl ? (
                          <button
                            type="button"
                            className={cx('unipus-chapter-hint-action')}
                            title={`在${platformName}官方页面打开该课程页并同步本单元目录`}
                            onClick={() =>
                              void onOpenDestination(course, chapter, chapterDestination)
                            }
                          >
                            打开 U校园 课程页并同步目录
                            <ExternalLink size={11} />
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
          {pulseSlot ? <aside className={cx('course-chapters-aside')}>{pulseSlot}</aside> : null}
        </div>
      )}
    </div>
  )
}
