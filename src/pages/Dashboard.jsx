import { useStore } from '../store'
import { peso, todayISO, stockStatus, fmtDateTime } from '../utils'
import { Stat, StatusBadge, PageHeader } from '../components/ui'
import Stars from '../components/Stars'
import './Dashboard.css'

export default function Dashboard({ goTo }) {
  const { state } = useStore()
  const today = todayISO()

  const apptsToday = state.appointments.filter((a) => a.date === today && a.status !== 'Cancelled').length
  const apptsPending = state.appointments.filter((a) => a.status === 'Pending').length
  const ordersOpen = state.orders.filter((o) => !['Completed', 'Cancelled', 'Refunded'].includes(o.status)).length
  const revenue = state.orders.filter((o) => o.status === 'Completed').reduce((n, o) => n + o.total, 0)
  const lowStock = state.products.filter((p) => stockStatus(p) !== 'in')
  const customers = state.users.filter((u) => u.role === 'customer').length

  // feedback ratings from delivered / picked-up orders
  const ratings = state.feedback
  const ratingAvg = ratings.length ? ratings.reduce((n, f) => n + f.rating, 0) / ratings.length : 0
  const ratingCount = (star) => ratings.filter((f) => f.rating === star).length
  const latestComments = ratings.filter((f) => f.comment).slice(0, 3)

  return (
    <>
      <PageHeader title="Admin Dashboard" subtitle="Clinic and shop activity at a glance." />

      <div className="stats">
        <Stat label="Appointments today" value={apptsToday} />
        <Stat label="Awaiting confirmation" value={apptsPending} tone={apptsPending ? 'warn' : ''} />
        <Stat label="Open orders" value={ordersOpen} />
        <Stat label="Low / out of stock" value={lowStock.length} tone={lowStock.length ? 'bad' : ''} />
        <Stat label="Completed sales" value={peso(revenue)} />
        <Stat label="Registered customers" value={customers} />
      </div>

      <div className="card ratings-panel">
        <div className="card-head">
          <h2>Feedback ratings</h2>
          <button className="link" onClick={() => goTo('feedback')}>
            View feedback
          </button>
        </div>
        {ratings.length === 0 ? (
          <p className="empty">No feedback yet. Ratings appear here after customers review their orders.</p>
        ) : (
          <div className="ratings-body">
            <div className="ratings-score">
              <div className="ratings-avg">{ratingAvg.toFixed(1)}</div>
              <Stars value={Math.round(ratingAvg)} />
              <div className="small muted">
                {ratings.length} review{ratings.length === 1 ? '' : 's'}
              </div>
            </div>
            <div className="ratings-bars" aria-label="Ratings by number of stars">
              {[5, 4, 3, 2, 1].map((star) => (
                <div className="ratings-bar-row" key={star}>
                  <span className="small">{star} ★</span>
                  <div className="ratings-bar">
                    <div style={{ width: `${(ratingCount(star) / ratings.length) * 100}%` }} />
                  </div>
                  <span className="small muted">{ratingCount(star)}</span>
                </div>
              ))}
            </div>
            <div className="ratings-recent">
              <div className="small muted">Latest comments</div>
              {latestComments.length === 0 ? (
                <p className="small muted">No written comments yet.</p>
              ) : (
                latestComments.map((f) => (
                  <div className="ratings-comment" key={f.id}>
                    <Stars value={f.rating} />
                    <div className="two-lines" title={f.comment}>
                      {f.comment}
                    </div>
                    <div className="small muted">
                      #{f.orderId} · {fmtDateTime(f.createdAt)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      <div className="grid two">
        <div className="card">
          <div className="card-head">
            <h2>Needs restocking</h2>
            <button className="link" onClick={() => goTo('stock')}>
              Manage stock
            </button>
          </div>
          {lowStock.length === 0 ? (
            <p className="empty">All products are above their reorder level.</p>
          ) : (
            <div className="list">
              <div className="list-item restock-row list-head">
                <span>Product</span>
                <span>Left</span>
                <span>Reorder at</span>
              </div>
              {lowStock.map((p) => (
                <div className="list-item restock-row" key={p.id}>
                  <span>{p.name}</span>
                  <strong className={p.stock === 0 ? 'text-bad' : 'text-warn'}>{p.stock}</strong>
                  <span className="muted">{p.reorderLevel}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Recent orders</h2>
            <button className="link" onClick={() => goTo('orders')}>
              View all
            </button>
          </div>
          {state.orders.length === 0 ? (
            <p className="empty">No orders yet.</p>
          ) : (
            <div className="list">
              {state.orders.slice(0, 5).map((o) => (
                <div className="list-item order-row" key={o.id}>
                  <div>
                    <strong>{o.id}</strong>
                    <div className="small muted">
                      {o.customerName} · {o.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                    </div>
                  </div>
                  <strong className="order-total">{peso(o.total)}</strong>
                  <StatusBadge status={o.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
