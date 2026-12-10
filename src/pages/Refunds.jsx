import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader, FieldError } from '../components/ui'

const NOTE_MAX = 200
const FILTERS = ['All', 'Pending', 'Approved', 'Rejected']

function RefundRow({ refund, canManage }) {
  const { dispatch } = useStore()
  const ask = useConfirm()
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const resolve = async (status) => {
    const n = note.trim()
    // a rejection always tells the customer why
    if (status === 'Rejected' && n.length < 5) return setError('Give the customer a reason (at least 5 characters).')
    if (n.length > NOTE_MAX) return setError(`Keep the reply under ${NOTE_MAX} characters.`)
    setError('')
    const ok = await ask(
      status === 'Approved'
        ? { message: `Approve a refund of ${peso(refund.amount)} for order ${refund.orderId}? The order will be marked Refunded.`, yes: 'Approve', no: 'Cancel' }
        : { message: `Reject the refund request for order ${refund.orderId}?`, yes: 'Reject', no: 'Cancel' }
    )
    if (!ok) return
    setBusy(true)
    const res = await dispatch({ type: 'RESOLVE_REFUND', id: refund.id, status, note: n })
    setBusy(false)
    if (res.error) setError(res.error)
  }

  return (
    <tr>
      <td>
        <strong>{refund.id}</strong>
        <div className="small muted one-line">{fmtDateTime(refund.createdAt)}</div>
      </td>
      <td>#{refund.orderId}</td>
      <td>{refund.customerName}</td>
      <td className="refund-reason">
        <span className="two-lines" title={refund.reason}>
          {refund.reason}
        </span>
      </td>
      <td className="one-line">{peso(refund.amount)}</td>
      <td>
        <StatusBadge status={refund.status} />
      </td>
      <td className="refund-action">
        {refund.status === 'Pending' && canManage ? (
          <div className="form">
            <input
              aria-label={`Reply to ${refund.customerName}`}
              placeholder="Reply to the customer"
              maxLength={NOTE_MAX}
              value={note}
              onChange={(e) => {
                setNote(e.target.value)
                setError('')
              }}
            />
            <FieldError>{error}</FieldError>
            <div className="row">
              <button className="btn small primary" disabled={busy} onClick={() => resolve('Approved')}>
                Approve
              </button>
              <button className="btn small danger" disabled={busy} onClick={() => resolve('Rejected')}>
                Reject
              </button>
            </div>
          </div>
        ) : refund.status === 'Pending' ? (
          <span className="small muted">Waiting for staff</span>
        ) : (
          <span className="small muted two-lines">{refund.staffNote || 'No reply'}</span>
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
      (filter === 'All' || r.status === filter) &&
      (!query || [r.id, r.orderId, r.customerName, r.reason].some((v) => (v || '').toLowerCase().includes(query)))
  )
  const pending = state.refunds.filter((r) => r.status === 'Pending').length

  return (
    <>
      <PageHeader
        title="Refund Requests"
        subtitle={
          canManage
            ? 'Customers can request a refund once an order is completed. Approving marks the order as Refunded.'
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
                {f === 'Pending' && pending ? `Pending (${pending})` : f}
              </option>
            ))}
          </select>
        </div>
      </PageHeader>
      {state.refunds.length === 0 ? (
        <Empty>No refund requests yet.</Empty>
      ) : rows.length === 0 ? (
        <Empty>{query ? `No refund requests match "${search.trim()}".` : `No ${filter.toLowerCase()} refund requests.`}</Empty>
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
