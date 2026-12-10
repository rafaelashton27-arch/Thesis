import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader, FieldError } from '../components/ui'

const NOTE_MAX = 200
const CHECK_MIN = 10
const FILTERS = ['All', 'To check', 'Checked', 'Approved', 'Rejected']
// how staff confirm the claim before money goes back
const CHECK_METHODS = [
  { value: 'Item received', hint: 'The customer returned the item and you have it.' },
  { value: 'Proof checked', hint: 'You saw photos, a video or a courier report showing the problem.' },
]

const stage = (r) => (r.status !== 'Pending' ? r.status : r.verification ? 'Checked' : 'To check')

function CheckInfo({ refund }) {
  if (!refund.verification) return null
  return (
    <div className="small refund-check">
      <strong>✓ {refund.verification}</strong>
      {refund.verifiedBy && <span className="muted"> by {refund.verifiedBy}</span>}
      <div className="muted two-lines" title={refund.verificationNote}>
        {refund.verificationNote}
      </div>
    </div>
  )
}

function RefundRow({ refund, canManage }) {
  const { dispatch } = useStore()
  const ask = useConfirm()
  const [method, setMethod] = useState('')
  const [checkNote, setCheckNote] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const checked = !!refund.verification

  const run = async (action) => {
    setBusy(true)
    const res = await dispatch(action)
    setBusy(false)
    if (res.error) setError(res.error)
  }

  // step 1: record that the item came back, or that proof of the problem was seen
  const confirmCheck = async () => {
    const n = checkNote.trim()
    if (!method) return setError('Choose how you checked the claim.')
    if (n.length < CHECK_MIN) return setError(`Describe what you checked (at least ${CHECK_MIN} characters).`)
    if (n.length > NOTE_MAX) return setError(`Keep the note under ${NOTE_MAX} characters.`)
    setError('')
    const ok = await ask({
      message: `Confirm "${method}" for order ${refund.orderId}? This is saved with the request and cannot be changed.`,
      yes: 'Confirm check',
      no: 'Go back',
    })
    if (ok) run({ type: 'VERIFY_REFUND', id: refund.id, method, note: n })
  }

  // step 2: approve (only after the check) or reject (any time, with a reason)
  const resolve = async (status) => {
    const n = note.trim()
    if (status === 'Approved' && !checked) return setError('Check the item or proof first.')
    if (status === 'Rejected' && n.length < 5) return setError('Give the customer a reason (at least 5 characters).')
    if (n.length > NOTE_MAX) return setError(`Keep the reply under ${NOTE_MAX} characters.`)
    setError('')
    const ok = await ask(
      status === 'Approved'
        ? { message: `Approve a refund of ${peso(refund.amount)} for order ${refund.orderId}? The order will be marked Refunded.`, yes: 'Approve', no: 'Cancel' }
        : { message: `Reject the refund request for order ${refund.orderId}?`, yes: 'Reject', no: 'Cancel' }
    )
    if (ok) run({ type: 'RESOLVE_REFUND', id: refund.id, status, note: n })
  }

  const clear = () => setError('')

  return (
    <tr>
      <td>
        <strong>{refund.id}</strong>
        <div className="small muted one-line">{fmtDateTime(refund.createdAt)}</div>
      </td>
      <td>#{refund.orderId}</td>
      <td>{refund.customerName}</td>
      <td className="refund-reason">
        <div className="small">
          <strong>{refund.issueType}</strong>
        </div>
        <span className="two-lines" title={refund.reason}>
          {refund.reason}
        </span>
      </td>
      <td className="one-line">{peso(refund.amount)}</td>
      <td>
        <StatusBadge status={refund.status} />
        {refund.status === 'Pending' && <div className="small muted one-line">{checked ? 'Checked' : 'Needs check'}</div>}
      </td>
      <td className="refund-action">
        {refund.status === 'Pending' && canManage ? (
          <div className="form">
            {!checked ? (
              <>
                <div className="small muted">Step 1 of 2: check before refunding</div>
                <select
                  aria-label={`How the claim for order ${refund.orderId} was checked`}
                  value={method}
                  onChange={(e) => {
                    setMethod(e.target.value)
                    clear()
                  }}
                >
                  <option value="">How did you check it?</option>
                  {CHECK_METHODS.map((m) => (
                    <option key={m.value} value={m.value} title={m.hint}>
                      {m.value}
                    </option>
                  ))}
                </select>
                {method && <div className="small muted">{CHECK_METHODS.find((m) => m.value === method).hint}</div>}
                <input
                  aria-label="What you checked"
                  placeholder="What you checked, e.g. torn bag, 2 photos"
                  maxLength={NOTE_MAX}
                  value={checkNote}
                  onChange={(e) => {
                    setCheckNote(e.target.value)
                    clear()
                  }}
                />
              </>
            ) : (
              <>
                <CheckInfo refund={refund} />
                <div className="small muted">Step 2 of 2: decide</div>
              </>
            )}
            <input
              aria-label={`Reply to ${refund.customerName}`}
              placeholder={checked ? 'Reply to the customer' : 'Reason, if rejecting'}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(e) => {
                setNote(e.target.value)
                clear()
              }}
            />
            <FieldError>{error}</FieldError>
            <div className="row">
              {checked ? (
                <button className="btn small primary" disabled={busy} onClick={() => resolve('Approved')}>
                  Approve refund
                </button>
              ) : (
                <button className="btn small primary" disabled={busy} onClick={confirmCheck}>
                  Confirm check
                </button>
              )}
              <button className="btn small danger" disabled={busy} onClick={() => resolve('Rejected')}>
                Reject
              </button>
            </div>
          </div>
        ) : (
          <>
            <CheckInfo refund={refund} />
            {refund.status === 'Pending' ? (
              <span className="small muted">{checked ? 'Waiting for a decision' : 'Waiting for staff to check'}</span>
            ) : (
              <span className="small muted two-lines">{refund.staffNote || 'No reply'}</span>
            )}
          </>
        )}
      </td>
    </tr>
  )
}

export default function Refunds() {
  const { state, user } = useStore()
  // like orders: staff decide, the admin can only view
  const canManage = user.role === 'staff'
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase().replace(/^#/, '')
  const rows = state.refunds.filter(
    (r) =>
      (filter === 'All' || stage(r) === filter) &&
      (!query || [r.id, r.orderId, r.customerName, r.reason].some((v) => (v || '').toLowerCase().includes(query)))
  )
  const toCheck = state.refunds.filter((r) => stage(r) === 'To check').length

  return (
    <>
      <PageHeader
        title="Refund Requests"
        subtitle={
          canManage
            ? 'Check that you received the item back or saw proof of the problem, then approve. Approving marks the order as Refunded.'
            : 'View refund requests and their outcome. Refunds are approved or rejected by staff.'
        }
      >
        <div className="row">
          <input
            type="search"
            className="table-search"
            aria-label="Search refund requests"
            placeholder="Search request, order or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)}>
            {FILTERS.map((f) => (
              <option key={f} value={f}>
                {f === 'To check' && toCheck ? `To check (${toCheck})` : f}
              </option>
            ))}
          </select>
        </div>
      </PageHeader>
      {state.refunds.length === 0 ? (
        <Empty>No refund requests yet.</Empty>
      ) : rows.length === 0 ? (
        <Empty>{query ? `No refund requests match "${search.trim()}".` : `No refund requests under "${filter}".`}</Empty>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Request</th>
                <th>Order</th>
                <th>Customer</th>
                <th>Reason</th>
                <th>Amount</th>
                <th>Status</th>
                <th>{canManage ? 'Action' : 'Clinic reply'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <RefundRow key={r.id} refund={r} canManage={canManage} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
