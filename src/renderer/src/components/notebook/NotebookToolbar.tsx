import type { JSX } from 'react'
import { Bold, CheckSquare, Code2, FileCode2, Heading2, Quote, Table2 } from 'lucide-react'
import type { NoteDraft } from '../../lib/note-drafts'
import { createModuleCx } from '../../lib/css-modules'
import { formatShortcutLabel } from '../../lib/platform'
import { useWorkspaceStore } from '../../stores/workspace-store'
import editorStyles from './NotebookEditor.module.css'

const cx = createModuleCx(editorStyles)

interface NotebookToolbarProps {
  draft: NoteDraft
  activeChecklist: { checked: number; total: number }
  onInsertSnippet: (prefix: string, suffix?: string, placeholder?: string) => void
  onInsertCourseContext: () => void
}

export function NotebookToolbar({
  draft,
  activeChecklist,
  onInsertSnippet,
  onInsertCourseContext
}: NotebookToolbarProps): JSX.Element {
  const platform = useWorkspaceStore((state) => state.data?.appInfo.platform)
  return (
    <div
      className={cx('nb-toolbar')}
      role="toolbar"
      aria-label="Markdown 快捷格式"
      data-testid="nb-toolbar"
    >
      <button
        type="button"
        className={cx('nb-tool-btn')}
        title="二级标题"
        onClick={() => onInsertSnippet('\n## ', '', '小节标题')}
      >
        <Heading2 size={13} />
      </button>
      <button
        type="button"
        className={cx('nb-tool-btn')}
        title={`加粗 (${formatShortcutLabel('Ctrl+B', platform)})`}
        onClick={() => onInsertSnippet('**', '**', '重点内容')}
      >
        <Bold size={13} />
      </button>
      <button
        type="button"
        className={cx('nb-tool-btn')}
        title="待办清单项"
        onClick={() => onInsertSnippet('\n- [ ] ', '', '复习项')}
      >
        <CheckSquare size={13} />
      </button>
      <button
        type="button"
        className={cx('nb-tool-btn')}
        title="引用块"
        onClick={() => onInsertSnippet('\n> ', '', '关键结论或公式说明')}
      >
        <Quote size={13} />
      </button>
      <button
        type="button"
        className={cx('nb-tool-btn')}
        title="代码块"
        onClick={() => onInsertSnippet('\n```\n', '\n```\n', '// 代码或推导步骤')}
      >
        <Code2 size={13} />
      </button>
      <button
        type="button"
        className={cx('nb-tool-btn')}
        title="对比表格"
        onClick={() =>
          onInsertSnippet(
            '\n| 概念 | 特点 | 易错点 |\n| --- | --- | --- |\n| ',
            ' |  |  |\n',
            '条目'
          )
        }
      >
        <Table2 size={13} />
      </button>
      <span className={cx('nb-toolbar-sep')} aria-hidden="true" />
      <button
        type="button"
        className={cx('nb-tool-text-btn')}
        title="将当前关联章节、作业或课程目录插入正文"
        onClick={onInsertCourseContext}
      >
        <FileCode2 size={12} /> 插入课程上下文
      </button>
      <span className={cx('nb-toolbar-spacer')} />
      {activeChecklist.total > 0 ? (
        <span className={cx('nb-toolbar-stat')} data-testid="nb-toolbar-stat">
          清单 {activeChecklist.checked}/{activeChecklist.total}
        </span>
      ) : null}
      <span className={cx('nb-toolbar-stat')} data-testid="nb-toolbar-stat">
        {draft.content.length} 字
      </span>
    </div>
  )
}
