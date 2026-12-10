import { useStore } from '../store'
import { fmtDateTime } from '../utils'
import { Empty, PageHeader, Stat } from '../components/ui'
import Stars from '../components/Stars'

export default function Feedback() {
  const { state } = useStore()
  const rows = state.feedback
  const avg = rows.length ? rows.reduce((n, f) => n + f.rating, 0) / rows.length : 0

  const orderOf = (id) => state.orders.find((o) => o.id === id)

  return (
    <>
      <PageHeader title="Customer Feedback" subtitle="What customers said after their orders were delivered." />

      <div className="stats">
        <Stat label="Feedback received" value={rows.length} />
        <Stat label="Average rating" value={rows.length ? `${avg.toFixed(1)} / 5` : '-'} />
      </div>

      {rows.length === 0 ? (
        <Empty>No feedback yet.</Empty>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Type</th>
                <th>Rating</th>
                <th>Comment</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => {
                const o = orderOf(f.orderId)
                return (
                  <tr key={f.id}>
                    <td>{f.orderId}</td>
                    <td>{o ? o.customerName : '-'}</td>
                    <td>{o ? (o.fulfillment === 'delivery' ? 'Delivery' : 'Pickup') : '-'}</td>
                    <td>
                      <Stars value={f.rating} />
                    </td>
                    <td style={{ maxWidth: 320 }}>{f.comment || <span className="muted">No comment</span>}</td>
                    <td>{fmtDateTime(f.createdAt)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
