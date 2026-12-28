import type { CSSProperties, JSX } from 'react'
import { BookOpen, LayoutGrid, LogIn, PanelLeftOpen, RefreshCw } from 'lucide-react'
import { createModuleCx } from '../lib/css-modules'
import { Button, EmptyState } from '../ui/primitives'
import courseStyles from './CourseWorkspace.module.css'
import { CourseGallery } from './course-workspace/CourseGallery'
import { CourseHeroHeader } from './course-workspace/CourseHeroHeader'
import { CourseDownloadsSheet } from './course-workspace/CourseMaterialsTab'
import { CourseRail } from './course-workspace/CourseRail'
import { CourseTabContent } from './course-workspace/CourseTabContent'
import { CourseResumeBanner, CourseTabs } from './course-workspace/CourseTabs'
import type { CourseWorkspaceProps } from './course-workspace/types'
import { useCourseWorkspaceController } from './course-workspace/use-course-workspace-controller'

export type { CourseWorkspaceTab } from './course-workspace/types'

const courseCx = createModuleCx(courseStyles)

export function CourseWorkspace(props: CourseWorkspaceProps): JSX.Element {
  const workspace = useCourseWorkspaceController(props)
  const {
    activeCourse,
    activeCourseId,
    activeTab,
    activeResumeTarget,
    filteredCourses,
    galleryCourses,
    hasActiveFilters,
    courseQuery,
    setCourseQuery,
    semester,
    setSemester,
    favoritesOnly,
    setFavoritesOnly,
    attentionOnly,
    setAttentionOnly,
    sourceFilter,
    setSourceFilter,
    galleryOpen,
    setGalleryOpen,
    railCollapsed,
    setRailCollapsed,
    overviewOpen,
    setOverviewOpen,
    showDownloads,
    setShowDownloads,
    downloadDirectory,
    resumeMap,
    handleSelectCourse,
    handleResumeLastStudied,
    handleLocateDownloadedMaterial,
    retrying,
    handleRetryActive,
    officialUrl,
    isUnipusCourse,
    textbookPointsLabel,
    heroDial,
    activeDownloads,
    failedDownloads,
    handleResumeOfficial,
    recordStudyActivity,
    focusAndRevealChapter,
    handleSelectTab
  } = workspace

  const readOnly = workspace.readOnly
  const heroCompact = activeTab === 'notes' || activeTab === 'materials'

  return (
    <div
      className={courseCx(
        'studio-course-shell',
        galleryOpen && 'is-gallery-mode',
        railCollapsed && !galleryOpen && 'is-rail-collapsed'
      )}
      data-testid="course-workspace-shell"
      style={{ '--course-accent': activeCourse?.color || 'var(--ds-accent)' } as CSSProperties}
    >
      <CourseRail
        courses={props.courses}
        chapters={props.chapters}
        points={props.points}
        tasks={props.tasks}
        materials={props.materials}
        downloads={props.downloads}
        query={courseQuery}
        onQueryChange={setCourseQuery}
        semester={semester}
        onSemesterChange={setSemester}
        favoritesOnly={favoritesOnly}
        onToggleFavoritesOnly={() => setFavoritesOnly((value) => !value)}
        attentionOnly={attentionOnly}
        onToggleAttentionOnly={() => setAttentionOnly((value) => !value)}
        filteredCourses={filteredCourses}
        activeCourseId={activeCourseId}
        resumeMap={resumeMap}
        onResumeLastStudied={handleResumeLastStudied}
        onSelectCourse={handleSelectCourse}
        showDownloads={showDownloads}
        onToggleDownloads={() => setShowDownloads((open) => !open)}
        activeDownloads={activeDownloads}
        failedDownloads={failedDownloads}
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
        galleryOpen={galleryOpen}
        onToggleGallery={() => {
          setShowDownloads(false)
          setGalleryOpen((open) => !open)
        }}
        railCollapsed={railCollapsed}
        onToggleRailCollapsed={() => setRailCollapsed((collapsed) => !collapsed)}
      />

      <section
        className={courseCx('course-stage')}
        data-testid="course-stage"
        aria-label="课程工作台"
        style={
          activeCourse ? ({ '--course-color': activeCourse.color } as CSSProperties) : undefined
        }
      >
        {showDownloads ? (
          <CourseDownloadsSheet
            readOnly={!(props.capabilities?.canDownload ?? !readOnly)}
            downloads={props.downloads}
            localFiles={props.localFiles ?? []}
            courses={props.courses}
            materials={props.materials}
            activeCourseId={activeCourseId}
            downloadDirectory={downloadDirectory}
            onLocateMaterial={handleLocateDownloadedMaterial}
            onOpen={props.onOpenDownload}
            onReveal={props.onRevealDownload}
            onCancel={props.onCancelDownload}
            onRetry={props.onRetryDownload}
            onDelete={props.onDeleteDownload}
            onClear={props.onClearDownloads}
            onClose={() => setShowDownloads(false)}
            notify={props.notify}
          />
        ) : galleryOpen ? (
          <CourseGallery
            courses={galleryCourses}
            allCourses={props.courses}
            activeCourseId={activeCourseId}
            activeCourseName={activeCourse?.name ?? null}
            chapters={props.chapters}
            points={props.points}
            tasks={props.tasks}
            materials={props.materials}
            activityCountByCourseId={workspace.activityCountByCourseId}
            academicProgress={props.academicProgress ?? []}
            readOnly={readOnly}
            hasActiveFilters={hasActiveFilters}
            query={courseQuery}
            onQueryChange={setCourseQuery}
            semester={semester}
            onSemesterChange={setSemester}
            favoritesOnly={favoritesOnly}
            onToggleFavoritesOnly={() => setFavoritesOnly((value) => !value)}
            attentionOnly={attentionOnly}
            onToggleAttentionOnly={() => setAttentionOnly((value) => !value)}
            sourceFilter={sourceFilter}
            onSourceFilterChange={setSourceFilter}
            onSelectCourse={handleSelectCourse}
            onToggleFavorite={(course) => void props.onToggleFavorite(course)}
            onBackToCourse={() => setGalleryOpen(false)}
            onClearFilters={workspace.clearAllFilters}
          />
        ) : !activeCourse ? (
          <div className={courseCx('course-stage-empty')} data-testid="course-stage-empty">
            <EmptyState
              icon={<BookOpen size={22} />}
              title="还没有课程数据"
              description={
                props.authenticated
                  ? '学习通已连接，点击立即同步后你的全部课程、章节进度、作业与课件会集中在这里。'
                  : '登录并同步学习通账号后，你的全部课程、章节进度、作业与课件会集中在这里。'
              }
              {...(!props.authenticated && props.onConnectChaoxing
                ? {
                    action: (
                      <Button variant="primary" size="sm" onClick={props.onConnectChaoxing}>
                        <LogIn size={13} /> 登录学习通
                      </Button>
                    )
                  }
                : props.authenticated && props.onQuickSync
                  ? {
                      action: (
                        <Button variant="primary" size="sm" onClick={props.onQuickSync}>
                          <RefreshCw size={13} /> 立即同步课程
                        </Button>
                      )
                    }
                  : {})}
            />
          </div>
        ) : (
          <>
            {railCollapsed ? (
              <div className={courseCx('course-stage-capsule')}>
                <button
                  type="button"
                  className={courseCx('course-stage-capsule-toggle')}
                  aria-label="展开侧栏"
                  title="展开侧栏"
                  onClick={() => setRailCollapsed(false)}
                >
                  <PanelLeftOpen size={14} aria-hidden="true" />
                </button>
                <span className={courseCx('course-stage-capsule-name')}>{activeCourse.name}</span>
                <button
                  type="button"
                  className={courseCx('course-stage-capsule-hub')}
                  onClick={() => {
                    setShowDownloads(false)
                    setGalleryOpen(true)
                  }}
                >
                  <LayoutGrid size={13} aria-hidden="true" />
                  <span>全部课程</span>
                </button>
              </div>
            ) : null}

            <CourseHeroHeader
              course={activeCourse}
              schedule={workspace.activeCourseSchedule}
              textbookPointsLabel={textbookPointsLabel}
              heroDial={heroDial}
              chapterCount={workspace.courseChapters.length}
              compact={heroCompact}
              overviewOpen={overviewOpen}
              onToggleOverview={() => setOverviewOpen((open) => !open)}
              retrying={retrying}
              readOnly={readOnly}
              officialUrl={officialUrl}
              isUnipusCourse={isUnipusCourse}
              onRetryActive={handleRetryActive}
              onOpenOfficial={props.onOpenOfficial}
              onToggleFavorite={props.onToggleFavorite}
              scoreSummary={workspace.activeScoreSummary}
              onShowUpdates={() => handleSelectTab('updates')}
            />

            {activeTab !== 'notes' && activeResumeTarget ? (
              <CourseResumeBanner
                course={activeCourse}
                resumeTarget={activeResumeTarget}
                nextUrgentTask={workspace.nextUrgentTask}
                onRecordStudyActivity={recordStudyActivity}
                onFocusChapter={focusAndRevealChapter}
                onOpenTask={props.onOpenTask}
                onOpenOfficialResume={handleResumeOfficial}
                onShowTasks={() => handleSelectTab('tasks')}
              />
            ) : null}

            <CourseTabs
              activeTab={activeTab}
              counts={{
                chapters: workspace.courseChapters.length,
                tasks: workspace.courseTasks.length,
                activities: workspace.activeCourseActivities.length,
                materials: workspace.allCourseMaterials.length,
                notes: workspace.courseStudyNotes.length,
                updates: workspace.courseExams.length + workspace.courseNotices.length
              }}
              showActivities={!isUnipusCourse}
              onSelect={handleSelectTab}
            />

            <CourseTabContent props={props} workspace={workspace} activeCourse={activeCourse} />
          </>
        )}
      </section>
    </div>
  )
}
