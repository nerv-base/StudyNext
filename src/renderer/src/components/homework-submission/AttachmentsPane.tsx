import { useState, type DragEvent, type JSX } from 'react'
import { FileText, Info, Paperclip, Plus, Trash2, UploadCloud } from 'lucide-react'
import {
  formatAttachmentBytes,
  MAX_HOMEWORK_ATTACHMENT_BYTES,
  MAX_HOMEWORK_FILES_PER_QUESTION
} from '@shared/homework-submission'
import type { HomeworkDraftLocalFile } from '@shared/types'
import { createModuleCx } from '../../lib/css-modules'
import { Badge, Button } from '../../ui/primitives'
import badgesStyles from './HomeworkBadges.module.css'
import attachStyles from './HomeworkEditorAttach.module.css'
import probeStyles from './HomeworkProbeQuestion.module.css'

const cx = createModuleCx(attachStyles, badgesStyles, probeStyles)

export interface AttachmentsPaneProps {
  files: HomeworkDraftLocalFile[]
  showNoFileUploaderNotice: boolean
  disabled: boolean
  onPickFiles: () => void
  onDropFiles: (dropped: File[]) => void
  onRemoveFile: (fileId: string) => void
}

export function AttachmentsPane({
  files,
  showNoFileUploaderNotice,
  disabled,
  onPickFiles,
  onDropFiles,
  onRemoveFile
}: AttachmentsPaneProps): JSX.Element {
  const [dragActive, setDragActive] = useState(false)

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (disabled) return
    if (!dragActive) setDragActive(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setDragActive(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragActive(false)
    if (disabled) return
    const dropped = Array.from(event.dataTransfer?.files ?? [])
    if (dropped.length === 0) return
    onDropFiles(dropped)
  }

  return (
    <section className={cx('hw-files-card')} aria-label="待交本地附件">
      <div className={cx('hw-card-head')}>
        <div className={cx('hw-card-head-left')}>
          <Paperclip size={13} aria-hidden="true" />
          <span className={cx('hw-card-title')}>待上传到本地提交区的附件</span>
          <span className={cx('hw-count-pill')}>
            {files.length} / {MAX_HOMEWORK_FILES_PER_QUESTION}
          </span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || files.length >= MAX_HOMEWORK_FILES_PER_QUESTION}
          onClick={onPickFiles}
        >
          <Plus size={13} aria-hidden="true" /> 选择本地文件
        </Button>
      </div>

      {showNoFileUploaderNotice ? (
        <div className={cx('hw-inline-info')}>
          <Info size={13} aria-hidden="true" />
          <span>学习通本题未检测到附件上传框，上传时仅填入正文。</span>
        </div>
      ) : null}

      <div
        className={cx('hw-dropzone', dragActive && 'is-drag-active', disabled && 'is-disabled')}
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <UploadCloud size={18} aria-hidden="true" />
        <div className={cx('hw-dropzone-copy')}>
          <strong>将本地作业文件拖拽到此处</strong>
          <span>
            或点击右上角「选择本地文件」，单文件上限{' '}
            {formatAttachmentBytes(MAX_HOMEWORK_ATTACHMENT_BYTES)}，单题最多{' '}
            {MAX_HOMEWORK_FILES_PER_QUESTION} 个文件
          </span>
        </div>
      </div>

      {files.length > 0 ? (
        <ul className={cx('hw-file-list')}>
          {files.map((file) => {
            const missing = file.exists === false
            return (
              <li
                key={file.id}
                className={cx('hw-file-row', missing && 'is-missing')}
                data-testid="hw-file-row"
              >
                <span className={cx('hw-file-icon')} aria-hidden="true">
                  <FileText size={14} />
                </span>
                <div className={cx('hw-file-main')}>
                  <div className={cx('hw-file-name-row')}>
                    <span
                      className={cx('hw-file-name')}
                      title={file.filePath}
                      data-testid="hw-file-name"
                    >
                      {file.name}
                    </span>
                    {missing ? <Badge tone="danger">文件已移动或删除</Badge> : null}
                  </div>
                  <div className={cx('hw-file-meta')}>
                    <span>{formatAttachmentBytes(file.sizeBytes)}</span>
                    <span className={cx('hw-file-path')} title={file.filePath}>
                      {file.filePath}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className={cx('hw-file-remove')}
                  disabled={disabled}
                  aria-label={`移除附件 ${file.name}`}
                  title="移除附件"
                  onClick={() => onRemoveFile(file.id)}
                >
                  <Trash2 size={13} />
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
