import { useEffect, useRef } from 'react'

// Pop-up notification. type is 'ok' (success) or 'bad' (error).
// Closes with the OK button, the Esc key, or a click outside the box.
export default function Modal({ type = 'ok', onClose, action, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal() // blocks the page behind and keeps keyboard focus inside
    return () => dialog.close()
  }, [])

  const title = type === 'ok' ? 'Success' : 'Something went wrong'

  return (
    <dialog
      ref={ref}
      className={`modal ${type}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={() => !ref.current?.open && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-box">
        <div className="modal-icon" aria-hidden="true">
          {type === 'ok' ? '✓' : '!'}
        </div>
        <h2>{title}</h2>
        <p>{children}</p>
        <div className="modal-actions">
          {action && (
            <button type="button" className="btn" onClick={action.onClick}>
              {action.label}
            </button>
          )}
          <button type="button" className="btn primary" onClick={onClose} autoFocus>
            OK
          </button>
        </div>
      </div>
    </dialog>
  )
}
