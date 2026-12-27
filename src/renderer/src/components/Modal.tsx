import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { registerModal } from './modal-focus'
import styles from './Modal.module.css'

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
      className={
        frameless
          ? 'modal-backdrop c3-modal-backdrop ' + styles.framelessBackdrop
          : 'modal-backdrop c3-modal-backdrop'
      }
      role="presentation"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={sectionRef}
        className={[
          wide ? 'modal wide c3-modal' : 'modal c3-modal',
          frameless ? styles.framelessModal : null,
          className ?? null
        ]
          .filter(Boolean)
          .join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
      >
        <header className={frameless ? 'modal-header ' + styles.framelessHeader : 'modal-header'}>
          <div>
            <h2 className="modal-title" id={titleId}>
              {title}
            </h2>
            {subtitle ? (
              <p className="modal-subtitle" id={subtitleId}>
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className={frameless ? 'modal-close ' + styles.framelessClose : 'modal-close'}
            onClick={onClose}
            disabled={!dismissible}
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        </header>
        <div
          className={['modal-body', frameless ? styles.framelessBody : null, bodyClassName ?? null]
            .filter(Boolean)
            .join(' ')}
        >
          {children}
        </div>
        {footer ? (
          <footer className={['modal-footer', footerClassName ?? null].filter(Boolean).join(' ')}>
            {footer}
          </footer>
        ) : null}
      </section>
    </div>,
    document.body
  )
}
