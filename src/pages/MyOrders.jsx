import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader, FieldError } from '../components/ui'
import Stars from '../components/Stars'

const COMMENT_MAX = 300
const REASON_MIN = 5
const REASON_MAX = 300
const ISSUE_TYPES = ['Damaged', 'Missing item', 'Wrong item', 'Expired', 'Other']

// Rate a completed order (delivered or picked up). Once sent it shows read-only.
function FeedbackBox({ order, feedback }) {
  const { dispatch } = useStore()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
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

  const submit = async (e) => {
    e.preventDefault()
    if (rating < 1) return setError('Choose a star rating.')
    if (comment.trim().length > COMMENT_MAX) return setError(`Keep the comment under ${COMMENT_MAX} characters.`)
    setError('')
    setBusy(true)
    const res = await dispatch({ type: 'SUBMIT_FEEDBACK', orderId: order.id, rating, comment: comment.trim() })
    setBusy(false)
    if (res.error) setError(res.error)
  }

  return (
    <form className="order-extra form" onSubmit={submit} noValidate>
      <div className="label-text">
        {order.fulfillment === 'delivery' ? 'Your order was delivered. How did we do?' : 'How was your order?'}
      </div>
      <Stars
        value={rating}
        onChange={(n) => {
          setRating(n)
          setError('')
        }}
      />
      <textarea
        rows={2}
        maxLength={COMMENT_MAX}
        aria-label="Feedback comment"
        placeholder="Tell us about the products and the delivery (optional)"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <FieldError>{error}</FieldError>
      <div>
        <button className="btn primary small" type="submit" disabled={busy}>
          {busy ? 'Sending...' : 'Send feedback'}
        </button>
      </div>
    </form>
  )
}

// Ask for a refund on a completed order. Staff approve or reject it on the Refunds page.
function RefundBox({ order, refund }) {
  const { dispatch } = useStore()
  const ask = useConfirm()
  const [open, setOpen] = useState(false)
  const [issue, setIssue] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (refund) {
    return (
      <div className="order-extra">
        <div className="label-text">
          Refund request <StatusBadge status={refund.status} />
        </div>
        <div className="small muted">
          {refund.issueType}: {refund.reason}
        </div>
        {refund.status === 'Pending' && (
          <div className="small muted">
            {refund.verification
              ? `Checked by the clinic (${refund.verification.toLowerCase()}). Waiting for the final decision.`
              : 'The clinic will check the item or your proof before deciding. Keep the item and any photos ready.'}
          </div>
        )}
        {refund.staffNote && <div className="note">Clinic reply: {refund.staffNote}</div>}
      </div>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    const r = reason.trim()
    if (!issue) return setError('Choose what was wrong with the order.')
    if (r.length < REASON_MIN) return setError('Explain why you want a refund (at least 5 characters).')
    if (r.length > REASON_MAX) return setError(`Keep the reason under ${REASON_MAX} characters.`)
    setError('')
    const ok = await ask({
      message: `Request a refund of ${peso(order.total)} for order ${order.id}? The clinic will ask to see the item or proof of the problem before approving it.`,
      yes: 'Request refund',
      no: 'Keep editing',
    })
    if (!ok) return
    setBusy(true)
    const res = await dispatch({ type: 'REQUEST_REFUND', orderId: order.id, issue, reason: r })
    setBusy(false)
    if (res.error) setError(res.error)
  }

  if (!open) {
    return (
      <div className="order-extra">
        <button className="btn small danger" onClick={() => setOpen(true)}>
          Request refund
        </button>
      </div>
    )
  }

  return (
    <form className="order-extra form" onSubmit={submit} noValidate>
      <label>
        What was wrong?
        <select
          value={issue}
          onChange={(e) => {
            setIssue(e.target.value)
            setError('')
          }}
        >
          <option value="">Choose one</option>
          {ISSUE_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        Describe the problem ({peso(order.total)})
        <textarea
          rows={2}
          autoFocus
          maxLength={REASON_MAX}
          placeholder="Example: the bag was torn and food spilled; I have photos"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            setError('')
          }}
        />
        <FieldError>{error}</FieldError>
      </label>
      <div className="row">
        <button className="btn danger small" type="submit" disabled={busy}>
          {busy ? 'Sending...' : 'Submit refund request'}
        </button>
        <button
          className="btn small"
          type="button"
          disabled={busy}
          onClick={() => {
            setOpen(false)
            setIssue('')
            setError('')
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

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
      <PageHeader
        title="My Orders"
        subtitle="Track your pet supply orders. Once an order is completed you can rate it or request a refund."
      >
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
              {(o.status === 'Completed' || state.feedback.some((f) => f.orderId === o.id)) && (
                <FeedbackBox order={o} feedback={state.feedback.find((f) => f.orderId === o.id)} />
              )}
              {(o.status === 'Completed' || state.refunds.some((r) => r.orderId === o.id)) && (
                <RefundBox order={o} refund={state.refunds.find((r) => r.orderId === o.id)} />
              )}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
