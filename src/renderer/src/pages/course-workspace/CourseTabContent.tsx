import type { JSX } from 'react'
import { formatRemainingCompact } from '@shared/domain'
import type { Course } from '@shared/types'
import { createModuleCx } from '../../lib/css-modules'
import { CourseActivitiesPanel } from '../../components/CourseActivitiesPanel'
import { CourseNotebook } from '../../components/CourseNotebook'
import { CourseChaptersTab } from './CourseChaptersTab'
import { CourseMaterialsTab } from './CourseMaterialsTab'
import { CourseOverviewBento } from './CourseOverviewBento'
import { CourseTasksTab } from './CourseTasksTab'
import { CourseUpdatesTab } from './CourseUpdatesTab'
import type { CourseWorkspaceProps } from './types'
import type { CourseWorkspaceController } from './use-course-workspace-controller'
import pulseStyles from './CoursePulse.module.css'

const cx = createModuleCx(pulseStyles)

interface CourseTabContentProps {
  props: CourseWorkspaceProps
  workspace: CourseWorkspaceController
  activeCourse: Course
}

export function CourseTabContent({
  props,
  workspace,
  activeCourse
}: CourseTabContentProps): JSX.Element {
  const {
    activeTab,
    panelMotion,
    overviewOpen,
    courseChapters,
    pointsByChapter,
    activeProgress,
    activeResumeTarget,
    courseStudyNotes,
    chapterQuery,
    setChapterQuery,
    chapterFilter,
    setChapterFilter,
    expandedChapterIds,
    toggleChapter,
    handleToggleAllChapters,
    focusedChapterId,
    pendingPointId,
    handleTogglePoint,
    handleOpenChapterWorkflow,
    recordStudyActivity,
    officialUrl,
    retrying,
    handleRetryActive,
    courseTasks,
    readOnly,
    taskFilter,
    setTaskFilter,
    isUnipusCourse,
    activeCourseKey,
    activeCourseActivities,
    activitiesSnapshot,
    activitiesLoading,
    materialsController,
    activeDownloads,
    failedDownloads,
    studyNotes,
    bentoNoteFocusId,
    allCourseMaterials,
    courseExams,
    courseNotices,
    ambiguousCourse,
    scoreLoadingCourseId,
    activeCourseSchedule,
    activeScoreSummary,
    downloadedMaterialIds,
    actionableCourseTasks,
    reviewingCourseTaskCount,
    handleLocateDownloadedMaterial,
    handleCreateNoteFromTemplate,
    handleSelectTab,
    handleOpenNoteFromBento,
    handleNoteFocusHandled,
    focusAndRevealChapter
  } = workspace

  const { onCreateNote, onUpdateNote, onDeleteNote, onExportNoteMarkdown } = props

  const showOverviewPane = overviewOpen && courseChapters.length > 0
  const panelClassName = [
    'course-tab-panel',
    panelMotion.dir ? `dir-${panelMotion.dir}` : '',
    panelMotion.flip ? 'motion-a' : 'motion-b'
  ]
    .filter(Boolean)
    .join(' ')

  const overviewBento = (
    <CourseOverviewBento
      course={activeCourse}
      chapterCount={courseChapters.length}
      tasks={courseTasks}
      materials={allCourseMaterials}
      notes={courseStudyNotes}
      exams={courseExams}
      notices={courseNotices}
      activities={activeCourseActivities}
      schedule={activeCourseSchedule}
      scoreSummary={activeScoreSummary}
      homeworkDraftSummaries={props.homeworkDraftSummaries}
      downloadedMaterialIds={downloadedMaterialIds}
      readOnly={readOnly}
      officialUrl={officialUrl}
      refreshing={retrying}
      onShowTab={handleSelectTab}
      onOpenTask={props.onOpenTask}
      onOpenTaskInPortal={props.onOpenTaskInPortal}
      onOpenSubmissionWorkbench={props.onOpenSubmissionWorkbench}
      onOpenMaterial={(material) => handleLocateDownloadedMaterial(activeCourse.id, material.id)}
      onOpenNote={handleOpenNoteFromBento}
      onCreateNoteFromTemplate={props.onCreateNote ? handleCreateNoteFromTemplate : undefined}
      onRefreshCourse={
        activeCourse.source === 'chaoxing' ? () => void handleRetryActive() : undefined
      }
      onOpenOfficial={() => props.onOpenOfficial(activeCourse)}
    />
  )

  /** 有章节时的宽屏伴随脉搏栏：避免 3 条折叠章节漂在 1200px 空白海洋里。 */
  const coursePulse = (
    <div className={cx('course-pulse')}>
      <section className={cx('course-pulse-card')}>
        <h2 className={cx('course-pulse-title')}>本课待交</h2>
        {actionableCourseTasks.length === 0 ? (
          <p className={cx('course-pulse-hint')}>
            本课暂无待交作业
            {reviewingCourseTaskCount > 0 ? `（另有 ${reviewingCourseTaskCount} 项待审核）` : ''}
          </p>
        ) : (
          <ul className={cx('course-pulse-list')}>
            {actionableCourseTasks.slice(0, 3).map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  className={cx('course-pulse-row')}
                  onClick={() => props.onOpenTask(task)}
                >
                  <span className={cx('course-pulse-row-title')}>{task.title}</span>
                  <span className={cx('course-pulse-row-meta')}>
                    {formatRemainingCompact(task.dueAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className={cx('course-pulse-link')}
          onClick={() => handleSelectTab('tasks')}
        >
          查看课程作业
        </button>
      </section>

      <section className={cx('course-pulse-card')}>
        <h2 className={cx('course-pulse-title')}>本课笔记</h2>
        {courseStudyNotes.length === 0 ? (
          <p className={cx('course-pulse-hint')}>本课还没有笔记。</p>
        ) : (
          <ul className={cx('course-pulse-list')}>
            {courseStudyNotes.slice(0, 2).map((note) => (
              <li key={note.id}>
                <button
                  type="button"
                  className={cx('course-pulse-row')}
                  onClick={() => handleOpenNoteFromBento(note.id)}
                >
                  <span className={cx('course-pulse-row-title')}>{note.title}</span>
                  <span className={cx('course-pulse-row-meta')}>
                    {note.reviewState === 'to_review' ? '待复习' : '已记录'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className={cx('course-pulse-link')}
          onClick={() => handleSelectTab('notes')}
        >
          打开学习笔记
        </button>
      </section>

      <section className={cx('course-pulse-card')}>
        <h2 className={cx('course-pulse-title')}>课件与动态</h2>
        <ul className={cx('course-pulse-facts')}>
          <li>
            <button
              type="button"
              className={cx('course-pulse-fact')}
              onClick={() => handleSelectTab('materials')}
            >
              <span>课件资料</span>
              <span className={cx('course-pulse-fact-count')}>{allCourseMaterials.length} 份</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className={cx('course-pulse-fact')}
              onClick={() => handleSelectTab('updates')}
            >
              <span>考试与通知</span>
              <span className={cx('course-pulse-fact-count')}>
                {courseExams.length + courseNotices.length} 条
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  )

  return (
    <div
      className={panelClassName}
      id="course-tab-panel"
      role="tabpanel"
      aria-labelledby={
        activeTab === 'activities' && isUnipusCourse
          ? 'course-tab-chapters'
          : `course-tab-${activeTab}`
      }
    >
      {showOverviewPane ? (
        <div className={cx('course-overview-pane')}>{overviewBento}</div>
      ) : activeTab === 'chapters' ? (
        <CourseChaptersTab
          course={activeCourse}
          chapters={courseChapters}
          pointsByChapter={pointsByChapter}
          progress={activeProgress}
          resumeTarget={activeResumeTarget}
          notes={courseStudyNotes}
          chapterQuery={chapterQuery}
          onChapterQueryChange={setChapterQuery}
          chapterFilter={chapterFilter}
          onChapterFilterChange={setChapterFilter}
          expandedChapterIds={expandedChapterIds}
          onToggleChapter={toggleChapter}
          onToggleAllChapters={handleToggleAllChapters}
          focusedChapterId={focusedChapterId}
          pendingPointId={pendingPointId}
          onTogglePoint={handleTogglePoint}
          onOpenChapterNote={props.onOpenChapterNote}
          onOpenDestination={handleOpenChapterWorkflow}
          onOpenResource={props.onOpenResource}
          onRecordStudyActivity={recordStudyActivity}
          overviewSlot={overviewBento}
          pulseSlot={coursePulse}
          officialUrl={officialUrl}
          refreshing={retrying}
          onRefreshCourse={
            activeCourse.source === 'chaoxing' ? () => void handleRetryActive() : undefined
          }
          onOpenOfficial={() => props.onOpenOfficial(activeCourse)}
        />
      ) : activeTab === 'tasks' ? (
        <CourseTasksTab
          course={activeCourse}
          tasks={courseTasks}
          homeworkDraftSummaries={props.homeworkDraftSummaries}
          readOnly={readOnly}
          capabilities={props.capabilities}
          taskFilter={taskFilter}
          onTaskFilterChange={setTaskFilter}
          onCreateTaskForCourse={props.onCreateTaskForCourse}
          onOpenTask={props.onOpenTask}
          onOpenTaskInPortal={props.onOpenTaskInPortal}
          onOpenSubmissionWorkbench={props.onOpenSubmissionWorkbench}
          onToggleTask={props.onToggleTask}
          onArchiveTask={props.onArchiveTask}
        />
      ) : activeTab === 'activities' && !isUnipusCourse ? (
        <div className={cx('course-activities-pane')} data-testid="course-activities-pane">
          <CourseActivitiesPanel
            activities={activitiesSnapshot?.activities ?? []}
            scans={activitiesSnapshot?.scans ?? []}
            health={activitiesSnapshot?.health ?? null}
            ignoredCourseKeys={activitiesSnapshot?.ignoredCourseKeys ?? []}
            loading={activitiesLoading}
            readOnly={readOnly}
            selectedCourseKey={activeCourseKey}
            courseName={activeCourse.name}
            lastCheckedAt={activitiesSnapshot?.checkedAt ?? null}
            onRefresh={
              props.onRefreshActivities
                ? () => props.onRefreshActivities?.(activeCourseKey ?? undefined)
                : undefined
            }
            onToggleCourseIgnored={props.onToggleCourseActivityIgnored}
            focusedActivityId={props.focusActivityId}
            onConsumeFocusedActivity={props.onFocusActivityHandled}
            onOpenOfficialUrl={(activity) => {
              if (activity.sourceUrl && props.onOpenPortalUrl) {
                props.onOpenPortalUrl(activity.sourceUrl, `已在官方页面打开「${activity.title}」`)
              } else {
                props.onOpenOfficial(activeCourse)
              }
            }}
          />
        </div>
      ) : activeTab === 'materials' ? (
        <CourseMaterialsTab
          readOnly={!(props.capabilities?.canDownload ?? !readOnly)}
          course={activeCourse}
          controller={materialsController}
          downloads={props.downloads}
          localFiles={workspace.localFiles}
          notes={courseStudyNotes}
          activeDownloads={activeDownloads}
          failedDownloads={failedDownloads}
          officialUrl={officialUrl}
          onOpenDownloadManager={() => workspace.setShowDownloads(true)}
          onOpenOfficial={props.onOpenOfficial}
          onOpenPortalUrl={props.onOpenPortalUrl}
          notify={props.notify}
          onOpenLocalMaterial={props.onOpenLocalMaterial}
          onRevealLocalMaterial={props.onRevealLocalMaterial}
          onOpenDownload={props.onOpenDownload}
          onRevealDownload={props.onRevealDownload}
          onCancelDownload={props.onCancelDownload}
          onRetryDownload={props.onRetryDownload}
          onDownloadMaterial={props.onDownloadMaterial}
          onPreviewMaterial={props.onPreviewMaterial}
          onOpenPdfPreview={props.onOpenPdfPreview}
          onOpenMaterialNote={props.onOpenMaterialNote}
        />
      ) : activeTab === 'notes' &&
        onCreateNote &&
        onUpdateNote &&
        onDeleteNote &&
        onExportNoteMarkdown ? (
        <CourseNotebook
          key={activeCourse.id}
          dirtyDrafts={props.noteDrafts}
          course={activeCourse}
          chapters={courseChapters}
          tasks={courseTasks}
          exams={courseExams}
          materials={allCourseMaterials}
          notes={studyNotes}
          readOnly={readOnly}
          focusNoteId={bentoNoteFocusId ?? props.focusNoteId}
          onFocusNoteHandled={handleNoteFocusHandled}
          onCreateNote={onCreateNote}
          onUpdateNote={onUpdateNote}
          onDeleteNote={onDeleteNote}
          onExportMarkdown={onExportNoteMarkdown}
          onJumpChapter={(chapterId) => focusAndRevealChapter(chapterId)}
          onJumpTask={(task) => props.onOpenTask(task)}
          onJumpMaterial={(material) => {
            const dlState = materialsController.downloadStateMap.get(material.id)
            if (dlState?.hasCompleted && props.onOpenLocalMaterial) {
              props.onOpenLocalMaterial(material.id)
            } else {
              handleLocateDownloadedMaterial(activeCourse.id, material.id)
            }
          }}
          onSendNoteToHomeworkSubmission={props.onSendNoteToHomeworkSubmission}
          notify={props.notify}
        />
      ) : (
        <CourseUpdatesTab
          course={activeCourse}
          courseExams={courseExams}
          courseNotices={courseNotices}
          exams={props.exams}
          notices={props.notices}
          ambiguous={ambiguousCourse}
          scoreOverview={props.scoreOverviewByCourse?.[activeCourse.id] ?? null}
          scoreLoading={scoreLoadingCourseId === activeCourse.id}
          onRefreshScore={props.onRefreshCourseScore}
          onOpenOfficial={props.onOpenOfficial}
          onOpenExamReviewNote={props.onOpenExamReviewNote}
          onCreateTaskFromNotice={props.onCreateTaskFromNotice}
          onSaveNoticeAsNote={props.onSaveNoticeAsNote}
          onViewAllExams={props.onViewAllExams}
          onViewAllNotices={props.onViewAllNotices}
          notify={props.notify}
        />
      )}
    </div>
  )
}
