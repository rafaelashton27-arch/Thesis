import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'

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
