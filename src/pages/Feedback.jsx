import { useState } from 'react'
import { useStore } from '../store'
import { fmtDateTime } from '../utils'
import { Empty, PageHeader, Stat } from '../components/ui'
import Stars from '../components/Stars'

export default function Feedback() {
  const { state } = useStore()
  const [rating, setRating] = useState('All')
  const [search, setSearch] = useState('')
  const all = state.feedback
  const avg = all.length ? all.reduce((n, f) => n + f.rating, 0) / all.length : 0
  const orderOf = (id) => state.orders.find((o) => o.id === id)

  const query = search.trim().toLowerCase().replace(/^#/, '')
  const rows = all.filter((f) => {
    const o = orderOf(f.orderId)
    return (
      (rating === 'All' || f.rating === Number(rating)) &&
      (!query || [f.orderId, o?.customerName, f.comment].some((v) => (v || '').toLowerCase().includes(query)))
    )
  })

  return (
    <>
      <PageHeader title="Customer Feedback" subtitle="What customers said after their orders were delivered or picked up.">
        <div className="row">
          <input
            type="search"
            className="table-search"
            aria-label="Search feedback"
            placeholder="Search order, customer or comment..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select aria-label="Filter by rating" value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="All">All ratings</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} star{n > 1 ? 's' : ''}
              </option>
            ))}
          </select>
        </div>
      </PageHeader>

      <div className="stats">
        <Stat label="Feedback received" value={all.length} />
        <Stat label="Average rating" value={all.length ? `${avg.toFixed(1)} / 5` : '-'} />
        <Stat label="Low ratings (1-2 stars)" value={all.filter((f) => f.rating <= 2).length} tone={all.some((f) => f.rating <= 2) ? 'warn' : ''} />
      </div>

      {all.length === 0 ? (
        <Empty>No feedback yet.</Empty>
      ) : rows.length === 0 ? (
        <Empty>No feedback matches these filters.</Empty>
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
                    <td>#{f.orderId}</td>
                    <td>{o ? o.customerName : '-'}</td>
                    <td>{o ? (o.fulfillment === 'delivery' ? 'Delivery' : 'Pickup') : '-'}</td>
                    <td className="one-line">
                      <Stars value={f.rating} />
                    </td>
                    <td className="feedback-comment">
                      {f.comment ? (
                        <span className="two-lines" title={f.comment}>
                          {f.comment}
                        </span>
                      ) : (
                        <span className="muted">No comment</span>
                      )}
                    </td>
                    <td className="one-line">{fmtDateTime(f.createdAt)}</td>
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
