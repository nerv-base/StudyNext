import type { JSX } from 'react'
import { ChevronRight, Download, Folder, FolderOpen, Search, X } from 'lucide-react'
import { normalizeMaterialFolderPath } from '@shared/materials'
import { createModuleCx } from '../../../lib/css-modules'
import type { CourseMaterialsController } from '../types'
import styles from './CourseMaterials.module.css'

const cx = createModuleCx(styles)

export interface MaterialsToolbarProps {
  controller: CourseMaterialsController
}

export function MaterialsToolbar({ controller }: MaterialsToolbarProps): JSX.Element {
  const {
    query,
    folderPath,
    kindFilter,
    downloadFilter,
    selectMode,
    batchDownloading,
    allCourseMaterials,
    courseMaterials,
    visibleUndownloadedMaterials,
    kindCounts,
    hasFolders,
    subFolders,
    downloadSummary
  } = controller

  return (
    <>
      {hasFolders ? (
        <div
          className={cx('course-folder-breadcrumbs')}
          data-testid="materials-breadcrumbs"
          role="navigation"
          aria-label="资料文件夹路径"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
            marginBottom: 10
          }}
        >
          <button
            type="button"
            className={cx('rail-pill', folderPath === '' && 'active')}
            data-testid="materials-breadcrumb"
            data-active={folderPath === '' ? 'true' : 'false'}
            onClick={() => controller.onFolderPathChange('')}
          >
            <FolderOpen size={12} aria-hidden="true" /> 全部目录
          </button>
          {normalizeMaterialFolderPath(folderPath)
            .split(' / ')
            .filter(Boolean)
            .map((segment, index, parts) => {
              const targetPath = parts.slice(0, index + 1).join(' / ')
              const isCurrent = targetPath === normalizeMaterialFolderPath(folderPath)
              return (
                <button
                  key={targetPath}
                  type="button"
                  className={cx('rail-pill', isCurrent && 'active')}
                  data-testid="materials-breadcrumb"
                  data-active={isCurrent ? 'true' : 'false'}
                  onClick={() => controller.onFolderPathChange(targetPath)}
                >
                  <ChevronRight size={11} aria-hidden="true" /> {segment}
                </button>
              )
            })}
          {subFolders.map((folder) => (
            <button
              key={folder.path}
              type="button"
              className={cx('rail-pill')}
              onClick={() => controller.onFolderPathChange(folder.path)}
              title={`进入文件夹：${folder.path}`}
            >
              <Folder size={12} aria-hidden="true" /> {folder.name} ({folder.totalItemCount})
            </button>
          ))}
        </div>
      ) : null}
      <div className={cx('course-pane-bar')}>
        <div className={cx('course-pane-tools')}>
          <span className={cx('course-progress-caption')}>
            {courseMaterials.length === allCourseMaterials.length
              ? `共 ${allCourseMaterials.length} 项资料`
              : `显示 ${courseMaterials.length} / ${allCourseMaterials.length} 项`}
          </span>
          {kindCounts.activeKinds > 1 ? (
            <div className={cx('course-filter-pills')} role="group" aria-label="按资料类型筛选">
              <button
                type="button"
                className={cx('rail-pill', kindFilter === 'all' && 'active')}
                aria-pressed={kindFilter === 'all'}
                onClick={() => controller.onKindFilterChange('all')}
              >
                全部
              </button>
              {kindCounts.file > 0 ? (
                <button
                  type="button"
                  className={cx('rail-pill', kindFilter === 'file' && 'active')}
                  aria-pressed={kindFilter === 'file'}
                  onClick={() => controller.onKindFilterChange('file')}
                >
                  文件 {kindCounts.file}
                </button>
              ) : null}
              {kindCounts.folder > 0 ? (
                <button
                  type="button"
                  className={cx('rail-pill', kindFilter === 'folder' && 'active')}
                  aria-pressed={kindFilter === 'folder'}
                  onClick={() => controller.onKindFilterChange('folder')}
                >
                  文件夹 {kindCounts.folder}
                </button>
              ) : null}
              {kindCounts.link > 0 ? (
                <button
                  type="button"
                  className={cx('rail-pill', kindFilter === 'link' && 'active')}
                  aria-pressed={kindFilter === 'link'}
                  onClick={() => controller.onKindFilterChange('link')}
                >
                  链接 {kindCounts.link}
                </button>
              ) : null}
            </div>
          ) : null}
          {downloadSummary.downloadableMaterialCount > 0 ? (
            <div className={cx('course-filter-pills')} role="group" aria-label="按下载状态筛选">
              <button
                type="button"
                className={cx('rail-pill', downloadFilter === 'undownloaded' && 'active')}
                aria-pressed={downloadFilter === 'undownloaded'}
                onClick={() =>
                  controller.onDownloadFilterChange(
                    downloadFilter === 'undownloaded' ? 'all' : 'undownloaded'
                  )
                }
              >
                未下载 {downloadSummary.undownloadedMaterialCount}
              </button>
              <button
                type="button"
                className={cx('rail-pill', downloadFilter === 'downloaded' && 'active')}
                aria-pressed={downloadFilter === 'downloaded'}
                onClick={() =>
                  controller.onDownloadFilterChange(
                    downloadFilter === 'downloaded' ? 'all' : 'downloaded'
                  )
                }
              >
                已下载 {downloadSummary.downloadedMaterialCount}
              </button>
            </div>
          ) : null}
        </div>
        <div className={cx('course-pane-tools')}>
          {downloadSummary.downloadableMaterialCount > 0 ? (
            <button
              type="button"
              className={cx('rail-pill', selectMode && 'active')}
              aria-pressed={selectMode}
              onClick={controller.onToggleSelectMode}
            >
              {selectMode ? '退出批量' : '批量选择'}
            </button>
          ) : null}
          {!selectMode && visibleUndownloadedMaterials.length > 0 ? (
            <button
              type="button"
              className={cx('rail-pill')}
              disabled={batchDownloading}
              title={
                folderPath
                  ? `下载当前目录及子目录中未下载的 ${visibleUndownloadedMaterials.length} 项资料`
                  : `下载本课未下载的 ${visibleUndownloadedMaterials.length} 项资料`
              }
              onClick={() => void controller.onDownloadCurrentFolderUndownloaded()}
            >
              <Download size={11} />
              {batchDownloading
                ? '正在发起…'
                : folderPath
                  ? `下载本目录 (${visibleUndownloadedMaterials.length})`
                  : `下载未下载 (${visibleUndownloadedMaterials.length})`}
            </button>
          ) : null}
          <label className={cx('mini-search')}>
            <Search size={12} />
            <input
              value={query}
              onChange={(event) => controller.onQueryChange(event.target.value)}
              placeholder="搜索课件文件名…"
              aria-label="搜索课件"
            />
            {query ? (
              <button
                type="button"
                className={cx('course-rail-clear')}
                aria-label="清除资料搜索"
                onClick={() => controller.onQueryChange('')}
              >
                <X size={11} />
              </button>
            ) : null}
          </label>
        </div>
      </div>
    </>
  )
}
