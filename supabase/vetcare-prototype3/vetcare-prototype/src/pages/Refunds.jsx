import { useState } from 'react'
import { useStore } from '../store'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'

function RefundRow({ refund }) {
  const { dispatch } = useStore()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const resolve = async (status) => {
    if (status === 'Approved' && !confirm(`Approve a refund of ${peso(refund.amount)}? The order will be marked Refunded.`))
      return
    setBusy(true)
    await dispatch({ type: 'RESOLVE_REFUND', id: refund.id, status, note: note.trim() })
    setBusy(false)
  }

  return (
    <tr>
      <td>
        {refund.id}
        <div className="small muted">{fmtDateTime(refund.createdAt)}</div>
      </td>
      <td>{refund.orderId}</td>
      <td>{refund.customerName}</td>
      <td style={{ maxWidth: 260 }}>{refund.reason}</td>
      <td>{peso(refund.amount)}</td>
      <td>
        <StatusBadge status={refund.status} />
      </td>
      <td style={{ minWidth: 220 }}>
        {refund.status === 'Pending' ? (
          <div className="form">
            <input
              placeholder="Reply to the customer (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="row">
              <button className="btn small primary" disabled={busy} onClick={() => resolve('Approved')}>
                Approve
              </button>
              <button className="btn small danger" disabled={busy} onClick={() => resolve('Rejected')}>
                Reject
              </button>
            </div>
          </div>
        ) : (
          <span className="small muted">{refund.staffNote || 'No reply'}</span>
        )}
      </td>
    </tr>
  )
}

export default function Refunds() {
  const { state } = useStore()
  const rows = state.refunds

  return (
    <>
      <PageHeader
        title="Refund Requests"
        subtitle="Customers can request a refund once an order is Completed. Approving marks the order as Refunded."
      />
      {rows.length === 0 ? (
        <Empty>No refund requests yet.</Empty>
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
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <RefundRow key={r.id} refund={r} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
