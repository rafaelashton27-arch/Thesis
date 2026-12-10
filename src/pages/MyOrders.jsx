import { useState } from 'react'
import { useStore } from '../store'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'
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
  if (order.fulfillment !== 'delivery' || order.status !== 'Completed') return null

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

export default function MyOrders() {
  const { state, dispatch, user } = useStore()
  const mine = state.orders.filter((o) => o.customerId === user.id)

  return (
    <>
      <PageHeader title="My Orders" subtitle="Track your pet supply orders, leave feedback and request refunds." />
      {mine.length === 0 ? (
        <Empty>You have not placed any orders yet.</Empty>
      ) : (
        <div className="stack">
          {mine.map((o) => (
            <div className="card" key={o.id}>
              <div className="card-head">
                <div>
                  <strong>#{o.id}</strong>
                  <span className="muted small"> · {fmtDateTime(o.createdAt)}</span>
                </div>
                <StatusBadge status={o.status} />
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
                    onClick={() => dispatch({ type: 'SET_ORDER_STATUS', id: o.id, status: 'Cancelled' })}
                  >
                    Cancel order
                  </button>
                )}
              </div>
              <FeedbackBox order={o} feedback={state.feedback.find((f) => f.orderId === o.id)} />
              <RefundBox order={o} refund={state.refunds.find((r) => r.orderId === o.id)} />
            </div>
          ))}
        </div>
      )}
    </>
  )
}
