import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

// A pop-up window for adding or changing one thing. Nothing is saved until
// its Save button is pressed; Cancel, the close button or Esc leave it as it was.
export default function Modal({ title, subtitle, onClose, footer, wide, children }) {
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = before
    }
  }, [])

  // Drawn on top of the whole page, whichever section opened it.
  return createPortal(
    <div className="dialog-backdrop">
      <div className={`dialog modal${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <div className="cell-sub">{subtitle}</div>}
          </div>
          <button type="button" className="icon-button icon-button-quiet" onClick={onClose} aria-label="Close">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// The usual Cancel + Save pair for a modal's footer.
export function ModalButtons({ onCancel, onSave, saveLabel = 'Save', disabled }) {
  return (
    <>
      <button type="button" className="btn" onClick={onCancel}>
        Cancel
      </button>
      <button type="button" className="btn btn-primary" onClick={onSave} disabled={disabled}>
        {saveLabel}
      </button>
    </>
  )
}
