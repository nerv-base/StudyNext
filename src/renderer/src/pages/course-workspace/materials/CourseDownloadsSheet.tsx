import type { JSX } from 'react'
import { X } from 'lucide-react'
import type { PortalDownload } from '@shared/types'
import { createModuleCx } from '../../../lib/css-modules'
import { errorMessage } from '../../../lib/format'
import { DownloadQueue } from '../../../components/DownloadQueue'
import { getStudyNextApi } from '@renderer/api/client'
import type { CourseDownloadsSheetProps } from '../types'
import styles from './CourseMaterials.module.css'

const cx = createModuleCx(styles)

export function CourseDownloadsSheet({
  readOnly = false,
  downloads,
  localFiles,
  courses,
  materials,
  activeCourseId,
  downloadDirectory,
  onLocateMaterial,
  onOpen,
  onReveal,
  onCancel,
  onRetry,
  onDelete,
  onClear,
  onClose,
  notify
}: CourseDownloadsSheetProps): JSX.Element {
  const handleRetryAllFailed = async (
    courseId: string | null,
    failedItems: PortalDownload[]
  ): Promise<void> => {
    if (failedItems.length === 0) return
    const batchRetryApi = getStudyNextApi()?.portal?.retryFailedDownloads
    if (batchRetryApi) {
      try {
        const result = await batchRetryApi({
          courseId,
          downloadIds: failedItems.map((item) => item.id)
        })
        const started = result.startedDownloadIds.length
        const failed = result.failed.length
        const skipped = result.skipped.length
        if (started === 0 && failed === 0) {
          notify('info', '没有需要重试的失败任务（已排除进行中、已恢复或已有本地副本的记录）')
        } else if (failed === 0) {
          notify(
            'info',
            `已重新发起 ${started} 项失败下载${skipped > 0 ? `（跳过 ${skipped} 项无需重试）` : ''}`
          )
        } else if (started > 0) {
          notify(
            'error',
            `已重试 ${started} 项，仍有 ${failed} 项发起失败：${result.failed[0]?.error ?? ''}`
          )
        } else {
          notify('error', `重试发起失败：${result.failed[0]?.error ?? '请稍后再试'}`)
        }
      } catch (error) {
        notify('error', errorMessage(error))
      }
      return
    }
    for (const item of failedItems) {
      onRetry(item)
    }
  }

  return (
    <div className={cx('course-downloads-sheet')}>
      <div className={cx('course-downloads-head')}>
        <h3>下载管理</h3>
        <button type="button" className="btn ghost small" onClick={onClose}>
          <X size={13} /> 返回课程
        </button>
      </div>
      <DownloadQueue
        readOnly={readOnly}
        downloads={downloads}
        localFiles={localFiles}
        courses={courses}
        materials={materials}
        activeCourseId={activeCourseId}
        downloadDirectory={downloadDirectory}
        onLocateMaterial={onLocateMaterial}
        onRetryAllFailed={(courseId, items) => void handleRetryAllFailed(courseId, items)}
        onOpen={onOpen}
        onReveal={onReveal}
        onCancel={onCancel}
        onRetry={onRetry}
        onDelete={onDelete}
        onClear={onClear}
      />
    </div>
  )
}
