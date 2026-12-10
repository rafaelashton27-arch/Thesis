import { useEffect, useMemo, useRef, useState } from 'react'
import { fmtDate } from '../utils'

// "Seen" notifications are remembered in this browser only.
const seenKey = (uid) => `vetcare-seen-${uid}`
const loadSeen = (uid) => {
  try {
    return new Set(JSON.parse(localStorage.getItem(seenKey(uid)) || '[]'))
  } catch {
    return new Set()
  }
}
const saveSeen = (uid, set) => {
  try {
    localStorage.setItem(seenKey(uid), JSON.stringify([...set].slice(-500)))
  } catch {
    /* storage blocked: bell still works for this visit */
  }
}

// Notifications are worked out from the live data, so they update in real time.
// Each one has a key that changes when its status changes, so a new status shows up as new.
function buildNotifications(user, state) {
  const out = []
  const add = (key, icon, text, page) => out.push({ key, icon, text, page })

  if (user.role === 'customer') {
    state.refunds
      .filter((r) => r.customerId === user.id && r.status !== 'Pending')
      .forEach((r) =>
        add(
          `r:${r.id}:${r.status}`,
          r.status === 'Approved' ? '💸' : '❌',
          `Your refund request for order #${r.orderId} was ${r.status.toLowerCase()}.${r.staffNote ? ` "${r.staffNote}"` : ''}`,
          'myorders'
        )
      )

    state.orders
      .filter((o) => o.customerId === user.id)
      .forEach((o) => {
        const k = `o:${o.id}:${o.status}`
        if (o.status === 'Preparing') add(k, '📦', `Your order #${o.id} is being prepared.`, 'myorders')
        if (o.status === 'Ready for Pickup') add(k, '🛍️', `Your order #${o.id} is ready for pickup.`, 'myorders')
        if (o.status === 'Out for Delivery') add(k, '🚚', `Your order #${o.id} is out for delivery.`, 'myorders')
        if (o.status === 'Completed')
          add(
            k,
            '🎉',
            `Your order #${o.id} is ${o.fulfillment === 'delivery' ? 'delivered' : 'completed'}. Tell us how it went!`,
            'myorders'
          )
        if (o.status === 'Cancelled') add(k, '🚫', `Your order #${o.id} was cancelled.`, 'myorders')
      })

    state.appointments
      .filter((a) => a.customerId === user.id)
      .forEach((a) => {
        const k = `a:${a.id}:${a.status}`
        const when = `${fmtDate(a.date)} at ${a.time}`
        if (a.status === 'Confirmed')
          add(k, '✅', `Your appointment for ${a.petName} with ${a.vet} on ${when} is confirmed.`, 'book')
        if (a.status === 'Completed')
          add(k, '🐾', `Your appointment for ${a.petName} on ${when} is completed.`, 'book')
        if (a.status === 'Cancelled')
          add(k, '🚫', `Your appointment for ${a.petName} on ${when} was cancelled.`, 'book')
      })
  } else {
    // staff and admin
    state.appointments
      .filter((a) => a.status === 'Pending')
      .forEach((a) =>
        add(
          `a:${a.id}:Pending`,
          '📅',
          `New appointment request: ${a.petName} (${a.service}) with ${a.vet} on ${fmtDate(a.date)} at ${a.time}.`,
          'appointments'
        )
      )
    state.orders
      .filter((o) => o.status === 'Pending')
      .forEach((o) =>
        add(
          `o:${o.id}:Pending`,
          '🛒',
          `New ${o.fulfillment === 'delivery' ? 'delivery' : 'pickup'} order #${o.id} from ${o.customerName}.`,
          'orders'
        )
      )
    state.refunds
      .filter((r) => r.status === 'Pending')
      .forEach((r) =>
        add(
          `r:${r.id}:Pending`,
          '💸',
          `Refund request from ${r.customerName} for order #${r.orderId}.`,
          'refunds'
        )
      )
    state.products
      .filter((p) => p.stock <= p.reorderLevel)
      .forEach((p) =>
        add(
          `s:${p.id}:${p.stock}`,
          p.stock === 0 ? '⛔' : '⚠️',
          p.stock === 0 ? `${p.name} is out of stock.` : `${p.name} is low on stock (${p.stock} left).`,
          'stock'
        )
      )
    state.feedback.forEach((f) => {
      const o = state.orders.find((o) => o.id === f.orderId)
      add(
        `f:${f.id}`,
        '⭐',
        `${o ? o.customerName : 'A customer'} rated order #${f.orderId}: ${f.rating}/5.`,
        'feedback'
      )
    })
  }
  return out
}

export default function Notifications({ user, state, goTo }) {
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(() => loadSeen(user.id))
  const box = useRef(null)

  useEffect(() => {
    setSeen(loadSeen(user.id))
  }, [user.id])

  const items = useMemo(() => buildNotifications(user, state), [user, state])
  const fresh = items.filter((i) => !seen.has(i.key))
  const list = [...fresh, ...items.filter((i) => seen.has(i.key))].slice(0, 40)

  // close when clicking outside the panel
  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const markRead = (keys) => {
    const next = new Set(seen)
    keys.forEach((k) => next.add(k))
    setSeen(next)
    saveSeen(user.id, next)
  }

  return (
    <div className="bell-wrap" ref={box}>
      <button className="bell" onClick={() => setOpen((o) => !o)} aria-label="Notifications" title="Notifications">
        🔔
        {fresh.length > 0 && <span className="bell-count">{fresh.length > 99 ? '99+' : fresh.length}</span>}
      </button>

      {open && (
        <div className="notif-panel">
          <div className="notif-head">
            <strong>Notifications</strong>
            {fresh.length > 0 && (
              <button className="link small" onClick={() => markRead(items.map((i) => i.key))}>
                Mark all as read
              </button>
            )}
          </div>
          {list.length === 0 ? (
            <p className="empty">You're all caught up.</p>
          ) : (
            list.map((n) => (
              <button
                key={n.key}
                className={`notif-item ${seen.has(n.key) ? '' : 'unread'}`}
                onClick={() => {
                  markRead([n.key])
                  setOpen(false)
                  goTo(n.page)
                }}
              >
                <span className="notif-icon">{n.icon}</span>
                <span>{n.text}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
