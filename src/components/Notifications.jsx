import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { fmtDate, fmtTime, fmtDateTime, peso, stockStatus } from '../utils'

const ICON = { appointment: '📅', order: '📦', stock: '⚠️', refund: '💸' }
const isCancelled = (n) => /cancelled/i.test(n.title)
const isReady = (n) => /ready for pickup/i.test(n.title)
const byClinic = (x) => x.status === 'Cancelled' && (x.cancelledBy === 'staff' || x.cancelledBy === 'admin')

// Customers: build "cancelled by the clinic" notices from their own orders and appointments,
// so they show even if the database notification is missing. Read state is kept in this browser.
const seenKey = (userId) => `vetcare-seen-cancels-${userId}`
const loadSeen = (userId) => {
  try {
    return new Set(JSON.parse(localStorage.getItem(seenKey(userId)) || '[]'))
  } catch {
    return new Set()
  }
}

// notices built in the browser cannot be deleted in the database, so removed ones are remembered here
const hiddenKey = (userId) => `vetcare-removed-notices-${userId}`
const loadHidden = (userId) => {
  try {
    return new Set(JSON.parse(localStorage.getItem(hiddenKey(userId)) || '[]'))
  } catch {
    return new Set()
  }
}

// Bell in the top bar. goTo(kind) opens the page related to a notification.
export default function Notifications({ goTo }) {
  const { state, dispatch, user } = useStore()
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  const [seen, setSeen] = useState(() => loadSeen(user.id))
  const markSeen = (ids) =>
    setSeen((old) => {
      const next = new Set([...old, ...ids])
      localStorage.setItem(seenKey(user.id), JSON.stringify([...next]))
      return next
    })

  const [hidden, setHidden] = useState(() => loadHidden(user.id))

  const remove = (n) => {
    if (!n.local) return dispatch({ type: 'REMOVE_NOTIFICATION', id: n.id })
    setHidden((old) => {
      const next = new Set([...old, n.id])
      localStorage.setItem(hiddenKey(user.id), JSON.stringify([...next]))
      return next
    })
  }

  const cancels =
    user.role === 'customer'
      ? [
          ...state.appointments
            .filter((a) => a.customerId === user.id && byClinic(a))
            .map((a) => ({
              id: 'cancel-' + a.id,
              kind: 'appointment',
              title: 'Appointment cancelled',
              message: `The clinic ${a.cancelledBy} cancelled your ${a.service} appointment for ${a.petName} on ${fmtDate(a.date)} at ${fmtTime(a.time)}.`,
            })),
          ...state.orders
            .filter((o) => o.customerId === user.id && byClinic(o))
            .map((o) => ({
              id: 'cancel-' + o.id,
              kind: 'order',
              title: 'Order cancelled',
              message: `The clinic ${o.cancelledBy} cancelled your order ${o.id} (${peso(o.total)}).`,
            })),
        ].map((c) => ({ ...c, read: seen.has(c.id), local: true }))
      : []

  // refunds: customers hear the clinic's decision, staff and the admin hear about new requests.
  // The id includes the status, so a decision shows as new even after the request was seen.
  const refundNotices = state.refunds
    .filter((r) => (user.role === 'customer' ? r.customerId === user.id && r.status !== 'Pending' : r.status === 'Pending'))
    .map((r) => ({
      id: `refund-${r.id}-${r.status}`,
      kind: 'refund',
      title: user.role === 'customer' ? `Refund ${r.status.toLowerCase()}` : 'Refund requested',
      message:
        user.role === 'customer'
          ? `Your refund request for order ${r.orderId} (${peso(r.amount)}) was ${r.status.toLowerCase()}.${r.staffNote ? ` "${r.staffNote}"` : ''}`
          : `${r.customerName} asked for a refund of ${peso(r.amount)} on order ${r.orderId}.`,
      createdAt: r.resolvedAt || r.createdAt,
      read: seen.has(`refund-${r.id}-${r.status}`),
      local: true,
    }))
    .filter((n) => !hidden.has(n.id))

  // the built notices replace the database's cancellation messages, so nothing shows twice
  const list = [...refundNotices, ...cancels.filter((c) => !hidden.has(c.id)), ...state.notifications.filter((n) => !(cancels.length && n.title.endsWith(' cancelled')))]
  const unread = list.filter((n) => !n.read).length
  // admins and staff both track stock
  const low = user.role !== 'customer' ? state.products.filter((p) => stockStatus(p) !== 'in') : []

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
              <button
                type="button"
                className="link"
                onClick={() => {
                  markSeen([...cancels, ...refundNotices].map((c) => c.id))
                  if (state.notifications.some((n) => !n.read)) dispatch({ type: 'READ_NOTIFICATIONS' })
                }}
              >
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

          {list.length === 0 ? (
            <p className="empty">No notifications yet.</p>
          ) : (
            list.map((n) => (
              <div className="notif-row" key={n.id}>
                <button
                  type="button"
                  className={`notif-item ${n.read ? '' : 'unread'} ${isCancelled(n) ? 'cancelled' : ''}`}
                  onClick={() => {
                    if (n.local) markSeen([n.id])
                    else if (!n.read) dispatch({ type: 'READ_NOTIFICATIONS', id: n.id })
                    visit(n.kind)
                  }}
                >
                  <span aria-hidden="true">{n.title === 'Refund rejected' ? '❌' : isCancelled(n) ? '❌' : isReady(n) ? '🛍️' : ICON[n.kind]}</span>
                  <span>
                    <strong>{n.title}</strong>
                    <span>{n.message}</span>
                    {n.createdAt && <small className="muted">{fmtDateTime(n.createdAt)}</small>}
                  </span>
                </button>
                <button
                  type="button"
                  className="notif-remove"
                  aria-label={`Remove notification: ${n.title}`}
                  title="Remove"
                  onClick={() => remove(n)}
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
