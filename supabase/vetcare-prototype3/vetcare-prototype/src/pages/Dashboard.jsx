import { useStore } from '../store'
import { peso, todayISO, stockStatus } from '../utils'
import { Stat, StatusBadge, PageHeader } from '../components/ui'

export default function Dashboard({ goTo }) {
  const { state } = useStore()
  const today = todayISO()

  const apptsToday = state.appointments.filter((a) => a.date === today && a.status !== 'Cancelled').length
  const apptsPending = state.appointments.filter((a) => a.status === 'Pending').length
  const ordersOpen = state.orders.filter((o) => !['Completed', 'Cancelled'].includes(o.status)).length
  const revenue = state.orders.filter((o) => o.status === 'Completed').reduce((n, o) => n + o.total, 0)
  const lowStock = state.products.filter((p) => stockStatus(p) !== 'in')
  const customers = state.users.filter((u) => u.role === 'customer').length
  const refundsPending = state.refunds.filter((r) => r.status === 'Pending').length
  const avgRating = state.feedback.length
    ? (state.feedback.reduce((n, f) => n + f.rating, 0) / state.feedback.length).toFixed(1)
    : '-'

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
        <Stat label="Refund requests pending" value={refundsPending} tone={refundsPending ? 'warn' : ''} />
        <Stat label="Average order rating" value={avgRating} />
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
              {lowStock.map((p) => (
                <div className="list-item" key={p.id}>
                  <span>{p.name}</span>
                  <span>
                    <strong>{p.stock}</strong> left <span className="muted small">(reorder at {p.reorderLevel})</span>
                  </span>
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
                <div className="list-item" key={o.id}>
                  <div>
                    <strong>{o.id}</strong> <span className="muted small">{o.customerName}</span>
                    <div className="small muted">
                      {o.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'} · {peso(o.total)}
                    </div>
                  </div>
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
