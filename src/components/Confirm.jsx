import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

// Usage: const ask = useConfirm();  if (await ask({ message: 'Delete this?', yes: 'Delete' })) ...
const ConfirmContext = createContext(null)
export const useConfirm = () => useContext(ConfirmContext)

function ConfirmDialog({ message, yes = 'Yes', no = 'No', onAnswer }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal bad"
      aria-label="Please confirm"
      onCancel={(e) => {
        e.preventDefault()
        onAnswer(false)
      }}
      onClose={() => !ref.current?.open && onAnswer(false)}
      onClick={(e) => e.target === e.currentTarget && onAnswer(false)}
    >
      <div className="modal-box">
        <div className="modal-icon" aria-hidden="true">
          ?
        </div>
        <h2>Please confirm</h2>
        <p>{message}</p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => onAnswer(false)} autoFocus>
            {no}
          </button>
          <button type="button" className="btn primary" onClick={() => onAnswer(true)}>
            {yes}
          </button>
        </div>
      </div>
    </dialog>
  )
}

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null)

  const ask = useCallback((options) => new Promise((resolve) => setRequest({ ...options, resolve })), [])

  const answer = (value) => {
    request.resolve(value)
    setRequest(null)
  }

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {request && <ConfirmDialog {...request} onAnswer={answer} />}
    </ConfirmContext.Provider>
  )
}
