import type { JSX } from 'react'
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  Link2,
  NotebookPen,
  RotateCcw,
  X
} from 'lucide-react'
import type { Course, Material, MaterialLocalFile, PortalDownload } from '@shared/types'
import {
  canDownloadMaterial,
  downloadInlineText,
  downloadStateLabel,
  formatDownloadBytes,
  materialFolderOpenUrl,
  materialPreviewKind,
  materialTarget,
  materialTypeLabel,
  normalizeMaterialFolderPath,
  resolveMaterialDownloadState,
  type MaterialDownloadState
} from '@shared/materials'
import { normalizePortalTargetUrl } from '@shared/portal-url'
import { createModuleCx } from '../../../lib/css-modules'
import { formatOptionalDateTime } from '../../../lib/format'
import type { CourseMaterialsController, CourseMaterialsTabProps } from '../types'
import { materialFileExtension, resolveLocalFolderPath } from './materials-helpers'
import styles from './MaterialRow.module.css'

const cx = createModuleCx(styles)

export interface MaterialRowProps {
  item: Material
  readOnly: boolean
  course: Course
  folderPath: string
  query: string
  allCourseMaterials: Material[]
  downloads: PortalDownload[]
  localFiles: readonly MaterialLocalFile[]
  downloadStateMap: ReadonlyMap<string, MaterialDownloadState>
  selectedMaterialIds: ReadonlySet<string>
  focusedMaterialId: string | null
  selectMode: boolean
  previewingId: string | null
  officialUrl: string | null
  noteCount: number
  controller: CourseMaterialsController
  onCancelDownload: (download: PortalDownload) => void
  onRetryDownload: (download: PortalDownload) => void
  onDownloadMaterial: (material: Material) => void
  onOpenLocalMaterial: CourseMaterialsTabProps['onOpenLocalMaterial']
  onRevealLocalMaterial: CourseMaterialsTabProps['onRevealLocalMaterial']
  onOpenDownload: (download: PortalDownload) => void
  onRevealDownload: (download: PortalDownload) => void
  onOpenPortalUrl: CourseMaterialsTabProps['onOpenPortalUrl']
  onOpenOfficial: (course: Course) => void
  onPreviewMaterial: (material: Material) => void
  onOpenPdfPreview: CourseMaterialsTabProps['onOpenPdfPreview']
  onOpenMaterialNote: CourseMaterialsTabProps['onOpenMaterialNote']
  onOnlinePdfPreview: (item: Material, hasLocalCopy: boolean) => void
}

export function MaterialRow({
  item,
  readOnly,
  course,
  folderPath,
  query,
  allCourseMaterials,
  downloads,
  localFiles,
  downloadStateMap,
  selectedMaterialIds,
  focusedMaterialId,
  selectMode,
  previewingId,
  officialUrl,
  noteCount,
  controller,
  onCancelDownload,
  onRetryDownload,
  onDownloadMaterial,
  onOpenLocalMaterial,
  onRevealLocalMaterial,
  onOpenDownload,
  onRevealDownload,
  onOpenPortalUrl,
  onOpenOfficial,
  onPreviewMaterial,
  onOpenPdfPreview,
  onOpenMaterialNote,
  onOnlinePdfPreview
}: MaterialRowProps): JSX.Element {
  const target = materialTarget(item)
  const previewKind = materialPreviewKind(item)
  const opensInPortal = Boolean(target && normalizePortalTargetUrl(target))
  const downloadable = !readOnly && canDownloadMaterial(item)
  const folderUrl = materialFolderOpenUrl(item, officialUrl)
  const trimmedFolderPath = item.folderPath?.trim() ?? ''
  const showFolderContext = trimmedFolderPath.length > 0 && (!folderPath || query.trim().length > 0)
  const targetFolderPath = item.kind === 'folder' ? resolveLocalFolderPath(item) : ''
  const hasSyncedFolderItems =
    item.kind === 'folder' &&
    targetFolderPath.length > 0 &&
    allCourseMaterials.some((candidate) => {
      if (candidate.id === item.id) return false
      const candidateFolder = normalizeMaterialFolderPath(candidate.folderPath)
      return (
        candidateFolder === targetFolderPath || candidateFolder.startsWith(`${targetFolderPath} / `)
      )
    })
  const dlState =
    downloadStateMap.get(item.id) ?? resolveMaterialDownloadState(item, downloads, localFiles)
  const download = dlState.latest
  const localFile = dlState.localFile
  const hasLocalCopy = dlState.hasCompleted
  const isDownloading = dlState.isDownloading
  const isSelected = selectedMaterialIds.has(item.id)
  const isFocused = focusedMaterialId === item.id
  const showOnlinePreview = item.kind !== 'folder' && Boolean(item.objectId) && !hasLocalCopy
  const showGenericPreview =
    Boolean(target) && previewKind !== 'none' && !(showOnlinePreview && previewKind !== 'external')
  const Icon = item.kind === 'folder' ? Folder : item.kind === 'link' ? Link2 : FileText
  const fileExt = item.kind === 'file' ? materialFileExtension(item.name) : ''

  return (
    <div
      data-testid="material-row"
      data-material-id={item.id}
      data-file-ext={fileExt}
      data-focused={isFocused ? 'true' : undefined}
      className={cx(
        'materials-item',
        'studio-material-row',
        isSelected && 'selected',
        isFocused && 'focused',
        isFocused && 'is-focused'
      )}
    >
      {selectMode ? (
        <input
          type="checkbox"
          className={cx('materials-select-check')}
          checked={isSelected}
          disabled={!downloadable}
          aria-label={`选择 ${item.name}`}
          title={downloadable ? `选择 ${item.name}` : '文件夹或非学习通官方链接不支持批量下载'}
          onChange={() => controller.onToggleSelected(item.id)}
        />
      ) : null}
      <span className={cx('studio-mat-icon')}>
        <Icon size={15} />
      </span>
      <div
        className={cx('studio-work-main', 'materials-main')}
        data-testid="material-row-main"
        title={
          previewKind === 'external'
            ? opensInPortal
              ? '该文件不支持应用内预览，将在学习通官方页面打开'
              : '该链接不在学习通域名，将在系统浏览器打开'
            : undefined
        }
      >
        <span className={cx('studio-work-title')} data-testid="material-row-title">
          {item.name}
        </span>
        <span className={cx('studio-work-sub')} data-testid="material-row-meta">
          {materialTypeLabel(item)}
          {showFolderContext ? ` · 目录：${trimmedFolderPath}` : ''}
          {item.size ? ` · ${item.size}` : ''}
          {item.updatedAt ? ` · ${formatOptionalDateTime(item.updatedAt)}` : ''}
        </span>
      </div>
      <div className={cx('studio-work-tail')}>
        {download ? (
          <span
            className={cx(
              'download-inline-state',
              download.state,
              download.state === 'completed' && !hasLocalCopy && 'is-missing-local'
            )}
            data-testid="material-row-download-state"
            data-download-state={download.state}
            title={
              download.state === 'completed' && !hasLocalCopy
                ? '历史下载记录已完成，但本地文件已被移动或删除，请重新下载'
                : downloadStateLabel(download)
            }
          >
            {download.state === 'completed' && !hasLocalCopy
              ? '已完成 · 本地已移除'
              : downloadInlineText(download)}
          </span>
        ) : localFile ? (
          <span
            className={cx('download-inline-state', 'completed')}
            data-testid="material-row-download-state"
            data-download-state="completed"
            title={`本地已保存：${localFile.savePath}`}
          >
            已下载 · {formatDownloadBytes(localFile.fileSize)}
          </span>
        ) : null}
        {isDownloading && dlState.active ? (
          <button
            type="button"
            className={cx('studio-action-pill')}
            onClick={() => onCancelDownload(dlState.active!)}
            disabled={readOnly}
          >
            <X size={11} /> 取消
          </button>
        ) : null}
        {hasLocalCopy ? (
          <>
            {onOpenPdfPreview && /\.pdf$/i.test(localFile?.savePath || item.name) ? (
              <button
                type="button"
                className={cx('studio-action-pill')}
                aria-label={`应用内预览 PDF ${item.name}`}
                title="在应用内只读预览已下载的 PDF"
                onClick={() =>
                  onOpenPdfPreview({
                    title: item.name,
                    localMaterialId: item.id
                  })
                }
              >
                <Eye size={11} /> 应用内预览
              </button>
            ) : null}
            <button
              type="button"
              className={cx('studio-action-pill', !isDownloading && 'primary')}
              aria-label={`打开已下载文件 ${item.name}`}
              onClick={() => {
                if (onOpenLocalMaterial) {
                  onOpenLocalMaterial(item.id)
                } else if (dlState.completed) {
                  onOpenDownload(dlState.completed)
                }
              }}
            >
              打开文件
            </button>
            <button
              type="button"
              className={cx('studio-action-pill', 'icon-only')}
              title="打开所在文件夹"
              aria-label={`定位 ${item.name} 所在文件夹`}
              onClick={() => {
                if (onRevealLocalMaterial) {
                  onRevealLocalMaterial(item.id)
                } else if (dlState.completed) {
                  onRevealDownload(dlState.completed)
                }
              }}
            >
              <FolderOpen size={11} />
            </button>
          </>
        ) : null}
        {dlState.canRetryLatest && download ? (
          <button
            type="button"
            className={cx('studio-action-pill')}
            onClick={() => onRetryDownload(download)}
            disabled={readOnly}
          >
            <RotateCcw size={11} /> 重试
          </button>
        ) : null}
        {item.kind === 'folder' ? (
          <>
            {hasSyncedFolderItems ? (
              <button
                type="button"
                className={cx('studio-action-pill', 'primary')}
                title={`进入本地已同步目录「${targetFolderPath}」`}
                onClick={() => controller.onFolderPathChange(targetFolderPath)}
              >
                <FolderOpen size={11} /> 进入目录
              </button>
            ) : null}
            <button
              type="button"
              className={cx('studio-action-pill', !folderUrl && 'is-disabled')}
              disabled={!folderUrl}
              aria-disabled={!folderUrl}
              title={
                folderUrl ? '文件夹内容需在学习通官方页面浏览' : '缺少可用的学习通官方课程入口'
              }
              onClick={() => {
                if (!folderUrl) return
                if (onOpenPortalUrl) {
                  onOpenPortalUrl(folderUrl, `已在官方页面打开目录，请查找「${item.name}」`)
                } else {
                  onOpenOfficial(course)
                }
              }}
            >
              <ExternalLink size={11} /> 官方页浏览
            </button>
          </>
        ) : null}
        {showOnlinePreview ? (
          <button
            type="button"
            className={cx('studio-action-pill')}
            disabled={previewingId === item.id}
            aria-label={`在线预览 ${item.name}`}
            title={`在线 PDF 预览 ${item.name}`}
            onClick={() => void onOnlinePdfPreview(item, hasLocalCopy)}
          >
            <Eye size={11} /> {previewingId === item.id ? '解析中…' : '在线预览'}
          </button>
        ) : null}
        {showGenericPreview ? (
          <button
            type="button"
            className={cx('studio-action-pill')}
            aria-label={
              previewKind === 'external'
                ? opensInPortal
                  ? `在官方页面打开 ${item.name}`
                  : `在浏览器打开 ${item.name}`
                : `预览 ${item.name}`
            }
            title={
              previewKind === 'external'
                ? opensInPortal
                  ? '该文件不支持应用内预览，将在学习通官方页面打开'
                  : '该链接不在学习通域名，将在系统浏览器打开'
                : `预览 ${item.name}`
            }
            onClick={() => onPreviewMaterial(item)}
          >
            {previewKind === 'external' ? (
              <>
                <ExternalLink size={11} /> {opensInPortal ? '官方页打开' : '外部打开'}
              </>
            ) : (
              <>
                <Eye size={11} /> 预览
              </>
            )}
          </button>
        ) : null}
        {downloadable ? (
          <button
            type="button"
            className={cx(
              'studio-action-pill',
              isDownloading && 'is-disabled',
              !isDownloading && !hasLocalCopy && 'primary'
            )}
            disabled={isDownloading}
            aria-disabled={isDownloading}
            aria-label={hasLocalCopy ? `重新下载 ${item.name}` : `下载 ${item.name}`}
            title={
              hasLocalCopy ? '该资料已有可用本地副本，点击将重新下载新副本' : `下载 ${item.name}`
            }
            onClick={() => onDownloadMaterial(item)}
          >
            {hasLocalCopy ? (
              <>
                <RotateCcw size={11} /> {isDownloading ? '下载中…' : '重新下载'}
              </>
            ) : (
              <>
                <Download size={11} /> {isDownloading ? '下载中…' : '下载'}
              </>
            )}
          </button>
        ) : null}
        {onOpenMaterialNote && item.kind !== 'folder' ? (
          <button
            type="button"
            className={cx('studio-action-pill', 'icon-only')}
            aria-label={`为 ${item.name} 记笔记`}
            title={
              noteCount > 0
                ? `打开该课件关联笔记（${noteCount} 篇）`
                : `为课件「${item.name}」记笔记`
            }
            onClick={() => onOpenMaterialNote(course, item)}
          >
            <NotebookPen size={11} />
          </button>
        ) : null}
      </div>
    </div>
  )
}
