import type { JSX } from 'react'
import { FileText, NotebookPen, Plus, Sparkles } from 'lucide-react'
import { createModuleCx } from '../../lib/css-modules'
import { formatShortcutLabel } from '../../lib/platform'
import { useWorkspaceStore } from '../../stores/workspace-store'
import { Button, EmptyState } from '../../ui/primitives'
import layoutStyles from './NotebookLayout.module.css'
import type { QuickNotePreset } from './notebook-types'

const cx = createModuleCx(layoutStyles)

interface NotebookEmptyStateProps {
  courseName: string
  creating: boolean
  readOnly: boolean
  onCreateQuickNote: (preset: QuickNotePreset) => void
}

export function NotebookEmptyState({
  courseName,
  creating,
  readOnly,
  onCreateQuickNote
}: NotebookEmptyStateProps): JSX.Element {
  const platform = useWorkspaceStore((state) => state.data?.appInfo.platform)
  return (
    <div className={cx('nb-empty-stage')} data-testid="nb-empty-stage">
      <EmptyState
        icon={<NotebookPen size={20} />}
        title={`还没有「${courseName}」的学习笔记`}
        description={`在课程空间内直接记录课堂笔记、整理作业草稿与教师批语，或一键生成按章节排列的备考复习清单。所有笔记保存在本机 SQLite，并支持 Markdown 导出与 ${formatShortcutLabel('Ctrl+K', platform)} 全局检索。`}
        action={
          readOnly ? undefined : (
            <div className={cx('nb-empty-actions')}>
              <Button
                variant="primary"
                size="sm"
                disabled={creating}
                onClick={() => onCreateQuickNote('lecture')}
              >
                <Plus size={13} /> 新建课堂笔记
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={creating}
                onClick={() => onCreateQuickNote('review')}
              >
                <Sparkles size={13} /> 生成复习提纲
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={creating}
                onClick={() => onCreateQuickNote('draft')}
              >
                <FileText size={13} /> 新建作业草稿
              </Button>
            </div>
          )
        }
      />
    </div>
  )
}
