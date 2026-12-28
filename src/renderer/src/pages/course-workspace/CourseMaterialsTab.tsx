import { useLayoutEffect, useMemo, useRef, useState, type JSX } from 'react'
import { Folder } from 'lucide-react'
import type { Material } from '@shared/types'
import { canDownloadMaterial } from '@shared/materials'
import { normalizePortalTargetUrl } from '@shared/portal-url'
import { createModuleCx } from '../../lib/css-modules'
import { errorMessage } from '../../lib/format'
import { Button, EmptyState } from '../../ui/primitives'
import { getStudyNextApi } from '@renderer/api/client'
import type { CourseMaterialsTabProps } from './types'
import { MaterialsToolbar } from './materials/MaterialsToolbar'
import { MaterialsDownloadStrip } from './materials/MaterialsDownloadStrip'
import { MaterialRow } from './materials/MaterialRow'
import styles from './materials/CourseMaterials.module.css'

const cx = createModuleCx(styles)

export { useCourseMaterialsController } from './materials/use-course-materials-controller'
export { CourseDownloadsSheet } from './materials/CourseDownloadsSheet'

export function CourseMaterialsTab({
  readOnly = false,
  course,
  controller,
  downloads,
  localFiles,
  notes,
  activeDownloads,
  failedDownloads,
  officialUrl,
  onOpenDownloadManager,
  onOpenOfficial,
  onOpenPortalUrl,
  notify,
  onOpenLocalMaterial,
  onRevealLocalMaterial,
  onOpenDownload,
  onRevealDownload,
  onCancelDownload,
  onRetryDownload,
  onDownloadMaterial,
  onPreviewMaterial,
  onOpenPdfPreview,
  onOpenMaterialNote
}: CourseMaterialsTabProps): JSX.Element {
  const {
    query,
    folderPath,
    kindFilter,
    downloadFilter,
    selectMode,
    selectedMaterialIds,
    allCourseMaterials,
    courseMaterials,
    downloadStateMap,
    focusedMaterialId
  } = controller

  /** 当前是否处于目录 / 类型 / 关键词的局部范围：局部范围下绝不能声称「全课已下载」。 */
  const isScopedView = Boolean(folderPath) || kindFilter !== 'all' || query.trim() !== ''

  const noteCountByMaterialId = useMemo(() => {
    const map = new Map<string, number>()
    for (const note of notes) {
      if (!note.materialId) continue
      map.set(note.materialId, (map.get(note.materialId) ?? 0) + 1)
    }
    return map
  }, [notes])

  const [previewingId, setPreviewingId] = useState<string | null>(null)
  const previewRequestSeq = useRef(0)
  const mountedRef = useRef(false)
  const previewCourseId = course?.id
  const previewCourseRef = useRef(previewCourseId)
  useLayoutEffect(() => {
    mountedRef.current = true
    previewCourseRef.current = previewCourseId
    setPreviewingId(null)
    return () => {
      mountedRef.current = false
      previewRequestSeq.current += 1
    }
  }, [previewCourseId])

  const handleOnlinePdfPreview = async (item: Material, hasLocalCopy: boolean): Promise<void> => {
    if (!item.objectId || item.courseId !== previewCourseId) return
    const pdfPreview = getStudyNextApi()?.chaoxing?.pdfPreview
    if (!pdfPreview) {
      notify('info', '当前版本暂不支持在线 PDF 预览，请下载后查看')
      return
    }
    const seq = ++previewRequestSeq.current
    const isCurrent = (): boolean =>
      mountedRef.current &&
      seq === previewRequestSeq.current &&
      previewCourseRef.current === item.courseId
    setPreviewingId(item.id)
    try {
      const result = await pdfPreview(item.objectId)
      if (!isCurrent()) return
      if (result && result.status === 'success' && result.pdfUrl) {
        const pdfUrl = result.pdfUrl
        const pageSuffix = result.pageCount ? `（共 ${result.pageCount} 页）` : ''
        if (onOpenPdfPreview) {
          onOpenPdfPreview({
            title: item.name,
            pdfUrl,
            pageCount: result.pageCount,
            canDownload: !readOnly && canDownloadMaterial(item) && !hasLocalCopy,
            onDownload: () => onDownloadMaterial(item)
          })
        } else if (onOpenPortalUrl && normalizePortalTargetUrl(pdfUrl)) {
          onOpenPortalUrl(pdfUrl, `已打开「${item.name}」在线 PDF 预览${pageSuffix}`)
        } else {
          await getStudyNextApi()?.app?.openExternal(pdfUrl)
          if (isCurrent()) notify('info', `已在系统浏览器打开「${item.name}」PDF 预览${pageSuffix}`)
        }
      } else {
        notify(
          'info',
          result?.status === 'converting'
            ? '该资料正在转换，请稍后再试'
            : '该资料暂不支持在线 PDF 预览，请下载后查看'
        )
      }
    } catch (error) {
      if (isCurrent()) notify('error', errorMessage(error))
    } finally {
      if (isCurrent()) setPreviewingId(null)
    }
  }

  return (
    <div className={cx('course-materials-pane')} data-testid="course-materials-pane">
      <MaterialsToolbar controller={controller} />
      <MaterialsDownloadStrip
        controller={controller}
        activeDownloads={activeDownloads}
        failedDownloads={failedDownloads}
        onOpenDownloadManager={onOpenDownloadManager}
      />
      {courseMaterials.length === 0 ? (
        <EmptyState
          compact
          icon={<Folder size={18} />}
          title={
            allCourseMaterials.length === 0
              ? '暂无课程资料'
              : downloadFilter === 'downloaded' && !query.trim()
                ? '本课还没有已下载资料'
                : downloadFilter === 'undownloaded' && !query.trim()
                  ? isScopedView
                    ? '当前目录/筛选下没有未下载资料'
                    : '本课可下载资料已全部下载'
                  : '没有匹配的资料'
          }
          description={
            allCourseMaterials.length === 0
              ? '老师上传在学习通资料栏中的课件、文档与链接会同步到这里。'
              : downloadFilter === 'downloaded' && !query.trim()
                ? '下载后的课件会显示在这里，支持直接本地打开与定位目录。'
                : downloadFilter === 'undownloaded' && !query.trim()
                  ? isScopedView
                    ? '这里只是当前目录或筛选范围；返回全部资料后可以继续批量下载。'
                    : '切换到「全部」或「已下载」可直接打开本地文件。'
                  : '试试调整关键词或清除类型与下载状态筛选。'
          }
          action={
            allCourseMaterials.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  controller.onQueryChange('')
                  controller.onKindFilterChange('all')
                  controller.onDownloadFilterChange('all')
                  controller.onFolderPathChange('')
                }}
              >
                {isScopedView ? '返回全部资料' : '重置筛选'}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className={cx('studio-flat-list')}>
          {courseMaterials.map((item) => (
            <MaterialRow
              key={item.id}
              item={item}
              readOnly={readOnly}
              course={course}
              folderPath={folderPath}
              query={query}
              allCourseMaterials={allCourseMaterials}
              downloads={downloads}
              localFiles={localFiles}
              downloadStateMap={downloadStateMap}
              selectedMaterialIds={selectedMaterialIds}
              focusedMaterialId={focusedMaterialId}
              selectMode={selectMode}
              previewingId={previewingId}
              officialUrl={officialUrl}
              noteCount={noteCountByMaterialId.get(item.id) ?? 0}
              controller={controller}
              onCancelDownload={onCancelDownload}
              onRetryDownload={onRetryDownload}
              onDownloadMaterial={onDownloadMaterial}
              onOpenLocalMaterial={onOpenLocalMaterial}
              onRevealLocalMaterial={onRevealLocalMaterial}
              onOpenDownload={onOpenDownload}
              onRevealDownload={onRevealDownload}
              onOpenPortalUrl={onOpenPortalUrl}
              onOpenOfficial={onOpenOfficial}
              onPreviewMaterial={onPreviewMaterial}
              onOpenPdfPreview={onOpenPdfPreview}
              onOpenMaterialNote={onOpenMaterialNote}
              onOnlinePdfPreview={handleOnlinePdfPreview}
            />
          ))}
        </div>
      )}
    </div>
  )
}
