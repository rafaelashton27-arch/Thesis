import { useState } from 'react'
import { useStore } from '../store'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'

const FLOW = {
  pickup: ['Pending', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'],
  delivery: ['Pending', 'Preparing', 'Out for Delivery', 'Completed', 'Cancelled'],
}

export default function ManageOrders() {
  const { state, dispatch } = useStore()
  const [filter, setFilter] = useState('All')

  const rows = state.orders.filter((o) => filter === 'All' || o.fulfillment === filter)

  return (
    <>
      <PageHeader title="Orders" subtitle="Prepare orders and update delivery or pickup progress. Cancelling restores stock.">
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="All">All orders</option>
          <option value="pickup">Pickup only</option>
          <option value="delivery">Delivery only</option>
        </select>
      </PageHeader>

      {rows.length === 0 ? (
        <Empty>No orders found.</Empty>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Type</th>
                <th>Total</th>
                <th>Status</th>
                <th>Update</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td>
                    {o.id}
                    <div className="small muted">{fmtDateTime(o.createdAt)}</div>
                  </td>
                  <td>
                    {o.customerName}
                    <div className="small muted">{o.contact}</div>
                  </td>
                  <td>
                    {o.items.map((i) => (
                      <div key={i.productId} className="small">
                        {i.qty} × {i.name}
                      </div>
                    ))}
                  </td>
                  <td>
                    {o.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                    {o.address && <div className="small muted">{o.address}</div>}
                  </td>
                  <td>{peso(o.total)}</td>
                  <td>
                    <StatusBadge status={o.status} />
                  </td>
                  <td>
                    {o.status === 'Refunded' ? (
                      <span className="small muted">Refunded (locked)</span>
                    ) : (
                      <select
                        value={o.status}
                        onChange={(e) => dispatch({ type: 'SET_ORDER_STATUS', id: o.id, status: e.target.value })}
                      >
                        {FLOW[o.fulfillment].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
