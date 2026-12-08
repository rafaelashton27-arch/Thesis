import { useEffect, useRef } from 'react'

// Pop-up window that holds a form. Closes with the X button or Esc, not by clicking outside,
// so typed input is not lost by accident.
export default function FormModal({ title, onClose, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal form-modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={() => !ref.current?.open && onClose()}
    >
      <div className="form-modal-head">
        <h2>{title}</h2>
        <button type="button" className="form-modal-x" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  )
}
