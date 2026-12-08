import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { fmtDateTime, stockStatus } from '../utils'

const ICON = { appointment: '📅', order: '📦', stock: '⚠️' }

// Bell in the top bar. goTo(kind) opens the page related to a notification.
export default function Notifications({ goTo }) {
  const { state, dispatch, user } = useStore()
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  const list = state.notifications
  const unread = list.filter((n) => !n.read).length
  const low = user.role === 'admin' ? state.products.filter((p) => stockStatus(p) !== 'in') : []

  // close when clicking elsewhere or pressing Esc
  useEffect(() => {
    if (!open) return
    const outside = (e) => !box.current.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const visit = (kind) => {
    setOpen(false)
    goTo(kind)
  }

  return (
    <div className="notif" ref={box}>
      <button
        type="button"
        className="notif-bell"
        aria-label={`Notifications, ${unread} unread`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && <span className="notif-count">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel">
          <div className="notif-head">
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="link" onClick={() => dispatch({ type: 'READ_NOTIFICATIONS' })}>
                Mark all as read
              </button>
            )}
          </div>

          {low.length > 0 && (
            <button type="button" className="notif-low" onClick={() => visit('stock')}>
              <strong>Low stock now ({low.length})</strong>
              {low.map((p) => (
                <span key={p.id}>
                  {p.name}: {p.stock} left
                </span>
              ))}
            </button>
          )}

          {state.notificationsError ? (
            <p className="empty">
              Notifications are not set up yet. Run supabase/notifications.sql in Supabase.
              <br />
              <small>{state.notificationsError}</small>
            </p>
          ) : list.length === 0 ? (
            <p className="empty">No notifications yet.</p>
          ) : (
            list.map((n) => (
              <button
                type="button"
                key={n.id}
                className={`notif-item ${n.read ? '' : 'unread'}`}
                onClick={() => {
                  if (!n.read) dispatch({ type: 'READ_NOTIFICATIONS', id: n.id })
                  visit(n.kind)
                }}
              >
                <span aria-hidden="true">{ICON[n.kind]}</span>
                <span>
                  <strong>{n.title}</strong>
                  <span>{n.message}</span>
                  <small className="muted">{fmtDateTime(n.createdAt)}</small>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
