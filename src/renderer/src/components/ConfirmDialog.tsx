import { AlertTriangle } from 'lucide-react'
import { createModuleCx } from '../lib/css-modules'
import { Modal } from './Modal'
import styles from './ConfirmDialog.module.css'

interface ConfirmDialogProps {
  title: string
  message: string
  warning?: string
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

const cx = createModuleCx(styles)

export function ConfirmDialog({
  title,
  message,
  warning,
  confirmLabel,
  danger = false,
  busy = false,
  onCancel,
  onConfirm
}: ConfirmDialogProps) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className={danger ? 'btn danger' : 'btn primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? '处理中…' : confirmLabel}
          </button>
        </>
      }
    >
      <p className={cx('confirm-copy')}>{message}</p>
      {warning ? (
        <div className={cx('confirm-warning')}>
          <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          {warning}
        </div>
      ) : null}
    </Modal>
  )
}
