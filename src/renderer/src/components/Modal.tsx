import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { registerModal } from './modal-focus'
import { createModuleCx } from '../lib/css-modules'
import styles from './Modal.module.css'

const cx = createModuleCx(styles)

interface ModalProps {
  title: string
  subtitle?: string
  wide?: boolean
  frameless?: boolean
  className?: string
  bodyClassName?: string
  footerClassName?: string
  closeOnEscape?: boolean
  dismissible?: boolean
  initialFocus?: RefObject<HTMLElement | null>
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export function Modal({
  title,
  subtitle,
  wide = false,
  frameless = false,
  className,
  bodyClassName,
  footerClassName,
  closeOnEscape = true,
  dismissible = true,
  initialFocus,
  onClose,
  children,
  footer
}: ModalProps) {
  const id = useId()
  const titleId = `${id}-title`
  const subtitleId = `${id}-subtitle`
  // Capture before React's autoFocus moves focus into the dialog. This keeps
  // the trigger element available for restoration when the dialog closes.
  const [restoreTarget] = useState<HTMLElement | null>(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  )
  const sectionRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  const closeOnEscapeRef = useRef(closeOnEscape)
  const initialFocusRef = useRef(initialFocus)
  onCloseRef.current = onClose
  closeOnEscapeRef.current = closeOnEscape && dismissible
  initialFocusRef.current = initialFocus

  useEffect(() => {
    const element = sectionRef.current
    if (!element) return
    return registerModal({
      id,
      element,
      onClose: () => onCloseRef.current(),
      closeOnEscape: () => closeOnEscapeRef.current,
      initialFocus: initialFocusRef.current?.current ?? null,
      restoreTarget
    })
  }, [id, restoreTarget])

  return createPortal(
    <div
      className={cx('modal-backdrop', 'c3-modal-backdrop', frameless && 'framelessBackdrop')}
      data-modal-backdrop="true"
      data-testid="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={sectionRef}
        className={[
          cx('modal', wide && 'wide', 'c3-modal', frameless && 'framelessModal'),
          className
        ]
          .filter(Boolean)
          .join(' ')}
        data-testid="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
      >
        <header className={cx('modal-header', frameless && 'framelessHeader')}>
          <div>
            <h2 className={cx('modal-title')} id={titleId}>
              {title}
            </h2>
            {subtitle ? (
              <p className={cx('modal-subtitle')} id={subtitleId}>
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className={cx('modal-close', frameless && 'framelessClose')}
            data-testid="modal-close"
            onClick={onClose}
            disabled={!dismissible}
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        </header>
        <div
          className={[cx('modal-body', frameless && 'framelessBody'), bodyClassName]
            .filter(Boolean)
            .join(' ')}
          data-testid="modal-body"
        >
          {children}
        </div>
        {footer ? (
          <footer
            className={[cx('modal-footer'), footerClassName].filter(Boolean).join(' ')}
            data-testid="modal-footer"
          >
            {footer}
          </footer>
        ) : null}
      </section>
    </div>,
    document.body
  )
}
