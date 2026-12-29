import { useRef, useState, type JSX } from 'react'
import { Download, FolderOpen, Import } from 'lucide-react'
import type { ImportResult, SnapshotImportResult } from '@shared/types'
import type { ToastKind } from '../../components/ToastStack'
import { createModuleCx } from '../../lib/css-modules'
import { errorMessage } from '../../lib/format'
import { getStudyNextApi } from '@renderer/api/client'
import controlStyles from './SettingsControls.module.css'
import controlDisplayStyles from './SettingsControlsDisplay.module.css'
import layoutStyles from './SettingsLayout.module.css'
import extrasStyles from './SettingsExtras.module.css'

import {
  READ_ONLY_WORKSPACE_HINT,
  type WorkspaceCapabilities
} from '../../lib/workspace-capabilities'

const layoutCx = createModuleCx(layoutStyles)
const controlsCx = createModuleCx(controlStyles, controlDisplayStyles)
const extrasCx = createModuleCx(extrasStyles)

export interface ImportSectionProps {
  capabilities?: WorkspaceCapabilities
  onImported: () => Promise<void>
  notify: (kind: ToastKind, message: string) => void
}

/** 「手动导入」分区：CSV/ICS 任务文件与 JSON 学习快照。 */
export function ImportSection({
  onImported,
  notify,
  capabilities
}: ImportSectionProps): JSX.Element {
  const canImport = capabilities?.canImport ?? true
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [snapshotImporting, setSnapshotImporting] = useState(false)
  const [snapshotResult, setSnapshotResult] = useState<SnapshotImportResult | null>(null)
  const refreshImported = async (): Promise<void> => {
    try {
      await onImported()
    } catch {
      notify('error', '导入已成功入库，但刷新列表失败，请重试刷新')
    }
  }
  const fileInput = useRef<HTMLInputElement | null>(null)
  const snapshotInput = useRef<HTMLInputElement | null>(null)

  const handleImport = async (file: File): Promise<void> => {
    if (!canImport || importing) return
    setImporting(true)
    setImportResult(null)
    try {
      const content = await file.text()
      const result = await getStudyNextApi().imports.csvIcs({ fileName: file.name, content })
      setImportResult(result)
      notify(
        result.state === 'failure' ? 'error' : result.state === 'partial' ? 'info' : 'success',
        result.message
      )
      if (result.state !== 'failure') await refreshImported()
    } catch (error) {
      const message = errorMessage(error)
      setImportResult({
        state: 'failure',
        importedCourses: 0,
        importedTasks: 0,
        skipped: 0,
        warnings: [],
        message
      })
      notify('error', message)
    } finally {
      setImporting(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const handleSnapshotImport = async (file: File): Promise<void> => {
    if (!canImport || snapshotImporting) return
    setSnapshotImporting(true)
    setSnapshotResult(null)
    try {
      const content = await file.text()
      const result = await getStudyNextApi().imports.snapshot({ fileName: file.name, content })
      setSnapshotResult(result)
      notify(
        result.state === 'failure' ? 'error' : result.state === 'partial' ? 'info' : 'success',
        result.message
      )
      if (result.state !== 'failure') await refreshImported()
    } catch (error) {
      const message = errorMessage(error)
      notify('error', message)
    } finally {
      setSnapshotImporting(false)
      if (snapshotInput.current) snapshotInput.current.value = ''
    }
  }

  return (
    <section
      className={`settings-section ${layoutCx('settings-section')}`}
      id="settings-import"
      aria-labelledby="settings-import-title"
      data-testid="settings-section"
    >
      <div className={`settings-section-head ${layoutCx('settings-section-head')}`}>
        <h2 id="settings-import-title">手动导入</h2>
        {!canImport ? <p role="status">{READ_ONLY_WORKSPACE_HINT}</p> : null}
        <p>
          不依赖学习通账号的稳定数据入口，支持 CSV、ICS 日历文件，以及从其他工具导出的 JSON
          学习快照。
        </p>
      </div>
      <div className={`settings-rows ${layoutCx('settings-rows')}`}>
        <div className={`import-zone ${controlsCx('import-zone')}`}>
          <Import />
          <div className={extrasCx('import-copy')}>
            <div className={extrasCx('import-title')}>导入任务文件</div>
            <div className={extrasCx('import-desc')}>
              CSV 字段：标题、截止时间、课程、备注、优先级、类型、提醒。ICS 会读取 VEVENT
              的截止时间与描述。 文件只在本机解析，不会上传。
            </div>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,.ics,text/csv,text/calendar"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void handleImport(file)
            }}
          />
          <button
            type="button"
            className="btn small primary"
            onClick={() => fileInput.current?.click()}
            disabled={importing || !canImport}
          >
            <Download size={13} /> {importing ? '导入中…' : '选择文件'}
          </button>
        </div>
        {importResult ? (
          <div
            className={`import-result ${controlsCx('import-result')} ${
              importResult.state === 'failure'
                ? `failure ${controlsCx('import-result-failure')}`
                : importResult.state === 'partial'
                  ? ''
                  : `success ${controlsCx('import-result-success')}`
            }`}
            data-testid="import-result"
          >
            <div>{importResult.message}</div>
            <div style={{ marginTop: 4 }}>
              新增课程 {importResult.importedCourses} · 新增任务 {importResult.importedTasks} · 跳过{' '}
              {importResult.skipped}
            </div>
            {importResult.warnings.length > 0 ? (
              <div className={extrasCx('import-warning')}>
                {importResult.warnings.slice(0, 5).join('；')}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className={`import-zone ${controlsCx('import-zone')}`}>
          <FolderOpen />
          <div className={extrasCx('import-copy')}>
            <div className={extrasCx('import-title')}>导入学习快照（JSON）</div>
            <div className={extrasCx('import-desc')}>
              合并课程、章节、学习点和截止任务；以外部 ID 去重。数据只在本机解析，不会访问学习通。
            </div>
          </div>
          <input
            ref={snapshotInput}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void handleSnapshotImport(file)
            }}
          />
          <button
            type="button"
            className="btn small ghost"
            onClick={() => snapshotInput.current?.click()}
            disabled={snapshotImporting || !canImport}
          >
            <Download size={13} /> {snapshotImporting ? '导入中…' : '选择 JSON'}
          </button>
        </div>
        {snapshotResult ? (
          <div
            className={`import-result ${controlsCx('import-result')} ${
              snapshotResult.state === 'failure'
                ? `failure ${controlsCx('import-result-failure')}`
                : snapshotResult.state === 'partial'
                  ? ''
                  : `success ${controlsCx('import-result-success')}`
            }`}
            data-testid="import-result"
          >
            <div>{snapshotResult.message}</div>
            <div style={{ marginTop: 4 }}>
              新增课程 {snapshotResult.importedCourses} · 更新课程 {snapshotResult.updatedCourses} ·
              章节 {snapshotResult.importedChapters} · 学习点 {snapshotResult.importedPoints} ·
              新增任务 {snapshotResult.importedTasks} · 更新任务 {snapshotResult.updatedTasks}
            </div>
            {snapshotResult.deadlineChanges > 0 || snapshotResult.conflicts > 0 ? (
              <div style={{ marginTop: 4 }}>
                截止时间变化 {snapshotResult.deadlineChanges} · 保留本地修改{' '}
                {snapshotResult.conflicts}
              </div>
            ) : null}
            {snapshotResult.warnings.length > 0 ? (
              <div className={extrasCx('import-warning')}>
                {snapshotResult.warnings.slice(0, 5).join('；')}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className={`info-grid ${controlsCx('info-grid')}`} style={{ marginTop: 12 }}>
          <div className={`info-box ${controlsCx('info-box')}`}>
            <span>CSV</span>
            <strong>UTF-8 编码，首行为字段名；标题和截止时间必填。</strong>
          </div>
          <div className={`info-box ${controlsCx('info-box')}`}>
            <span>ICS</span>
            <strong>支持本地时间、UTC Z 时间与 TZID；重复事件暂按单次处理。</strong>
          </div>
          <div className={`info-box ${controlsCx('info-box')}`}>
            <span>JSON 快照</span>
            <strong>需包含 courses，可选 chapters/points/homeworks/exams；最大 2 MB。</strong>
          </div>
        </div>
      </div>
    </section>
  )
}
