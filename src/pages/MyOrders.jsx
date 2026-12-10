import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'
<<<<<<< HEAD
import Stars from '../components/Stars'

// Feedback after the order is delivered (or picked up).
function FeedbackBox({ order, feedback }) {
  const { dispatch } = useStore()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  if (feedback) {
    return (
      <div className="order-extra">
        <div className="label-text">Your feedback</div>
        <Stars value={feedback.rating} />
        {feedback.comment && <div className="note">{feedback.comment}</div>}
      </div>
    )
  }
  if (order.status !== 'Completed') return null

  const submit = async () => {
    setMsg(null)
    if (rating < 1) return setMsg('Please choose a star rating.')
    setBusy(true)
    const res = await dispatch({
      type: 'SUBMIT_FEEDBACK',
      orderId: order.id,
      rating,
      comment: comment.trim(),
    })
    setBusy(false)
    if (res.error) setMsg(res.error)
  }

  return (
    <div className="order-extra form">
      <div className="label-text">
        {order.fulfillment === 'delivery' ? 'Your order was delivered. How did we do?' : 'How was your order?'}
      </div>
      <Stars value={rating} onChange={setRating} />
      <textarea
        rows={2}
        placeholder="Tell us about the products and the delivery (optional)"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {msg && <div className="alert bad">{msg}</div>}
      <div>
        <button className="btn primary small" onClick={submit} disabled={busy}>
          {busy ? 'Sending...' : 'Send feedback'}
        </button>
      </div>
    </div>
  )
}

// Refund request for a delivered order.
function RefundBox({ order, refund }) {
  const { dispatch } = useStore()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  if (refund) {
    return (
      <div className="order-extra">
        <div className="label-text">
          Refund request <StatusBadge status={refund.status} />
        </div>
        <div className="small muted">Reason: {refund.reason}</div>
        {refund.staffNote && <div className="note">Clinic reply: {refund.staffNote}</div>}
      </div>
    )
  }
  if (order.status !== 'Completed') return null

  const submit = async () => {
    setMsg(null)
    if (reason.trim().length < 5) return setMsg('Please explain why you want a refund.')
    setBusy(true)
    const res = await dispatch({ type: 'REQUEST_REFUND', orderId: order.id, reason: reason.trim() })
    setBusy(false)
    if (res.error) setMsg(res.error)
  }

  return (
    <div className="order-extra form">
      {!open ? (
        <div>
          <button className="btn small danger" onClick={() => setOpen(true)}>
            Request refund
          </button>
        </div>
      ) : (
        <>
          <div className="label-text">Why do you want a refund? ({peso(order.total)})</div>
          <textarea
            rows={2}
            placeholder="Example: item arrived damaged, wrong item, missing item"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {msg && <div className="alert bad">{msg}</div>}
          <div className="row">
            <button className="btn danger small" onClick={submit} disabled={busy}>
              {busy ? 'Sending...' : 'Submit refund request'}
            </button>
            <button className="btn small" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  )
}
=======
>>>>>>> parent of d3991d7 (asa)

export default function MyOrders() {
  const { state, dispatch, user } = useStore()
  const ask = useConfirm()
  const mine = state.orders.filter((o) => o.customerId === user.id)
  const [search, setSearch] = useState('')
  // matches the order number, its status, or any item in it
  const query = search.trim().toLowerCase().replace(/^#/, '')
  const shown = mine.filter(
    (o) =>
      !query ||
      o.id.toLowerCase().includes(query) ||
      o.status.toLowerCase().includes(query) ||
      o.items.some((i) => i.name.toLowerCase().includes(query))
  )

  return (
    <>
      <PageHeader title="My Orders" subtitle="Track your pet supply orders.">
        {mine.length > 0 && (
          <input
            type="search"
            className="table-search"
            aria-label="Search my orders"
            placeholder="Search order, item or status..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        )}
      </PageHeader>
      {mine.length === 0 ? (
        <Empty>You have not placed any orders yet.</Empty>
      ) : shown.length === 0 ? (
        <Empty>No orders match "{search.trim()}".</Empty>
      ) : (
        <div className="stack">
          {shown.map((o) => (
            <div className="card" key={o.id}>
              <div className="card-head">
                <div>
                  <strong>#{o.id}</strong>
                  <span className="muted small"> · {fmtDateTime(o.createdAt)}</span>
                </div>
                <div className="right">
                  <StatusBadge status={o.status} />
                  {o.status === 'Cancelled' && (o.cancelledBy === 'staff' || o.cancelledBy === 'admin') && (
                    <div className="small muted">by the clinic</div>
                  )}
                </div>
              </div>
              <ul className="items">
                {o.items.map((i) => (
                  <li key={i.productId}>
                    {i.qty} × {i.name} <span className="muted">{peso(i.price * i.qty)}</span>
                  </li>
                ))}
              </ul>
              <div className="small muted">
                {o.fulfillment === 'delivery' ? `Delivery to: ${o.address}` : 'Store pickup'} · {o.payment}
              </div>
              <div className="card-foot">
                <strong>Total {peso(o.total)}</strong>
                {o.status === 'Pending' && (
                  <button
                    className="btn small danger"
                    onClick={async () =>
                      (await ask({ message: `Cancel order ${o.id}?`, yes: 'Yes, cancel', no: 'No, keep it' })) &&
                      dispatch({ type: 'SET_ORDER_STATUS', id: o.id, status: 'Cancelled' })
                    }
                  >
                    Cancel order
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
