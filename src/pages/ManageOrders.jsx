import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'
import FormModal from '../components/FormModal'
import { nextOrderStatuses, formatContact } from '../validation'

// rows stay the same height: only this many items show in the table, the rest open in a pop-up
const ITEMS_SHOWN = 2

export default function ManageOrders() {
  const { state, dispatch, user } = useStore()
  // admins can only view orders; staff update them
  const canManage = user.role === 'staff'
  const ask = useConfirm()
  const [filter, setFilter] = useState('All')
  const [viewing, setViewing] = useState(null) // order whose full item list is open

  const rows = state.orders.filter((o) => filter === 'All' || o.fulfillment === filter)

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle={
          canManage
            ? 'Prepare orders and update delivery or pickup progress. Cancelling restores stock.'
            : 'View all orders and their progress. Order status is updated by staff.'
        }
      >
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
                {canManage && <th>Update</th>}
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
                    <div className="small muted">{formatContact(o.contact)}</div>
                  </td>
                  <td className="order-items-cell">
                    {o.items.slice(0, ITEMS_SHOWN).map((i) => (
                      <div key={i.productId} className="small one-line" title={`${i.qty} × ${i.name}`}>
                        {i.qty} × {i.name}
                      </div>
                    ))}
                    {o.items.length > ITEMS_SHOWN && (
                      <button type="button" className="link-btn small" onClick={() => setViewing(o)}>
                        +{o.items.length - ITEMS_SHOWN} more item{o.items.length - ITEMS_SHOWN === 1 ? '' : 's'}
                      </button>
                    )}
                  </td>
                  <td className="order-type-cell">
                    {o.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                    {o.address && (
                      <div className="small muted two-lines" title={o.address}>
                        {o.address}
                      </div>
                    )}
                  </td>
                  <td>{peso(o.total)}</td>
                  <td>
                    <StatusBadge status={o.status} />
                  </td>
                  {canManage && (
                    <td>
                      <select
                        value={o.status}
                        disabled={nextOrderStatuses(o).length === 0}
                        onChange={async (e) => {
                          const status = e.target.value
                          const ok = await ask(
                            status === 'Cancelled'
                              ? { message: `Cancel order ${o.id}?`, yes: 'Yes, cancel', no: 'No, keep it' }
                              : {
                                  message: `Move order ${o.id} to "${status}"? The customer will be notified.`,
                                  yes: 'Update status',
                                  no: 'Go back',
                                }
                          )
                          if (!ok) return
                          dispatch({ type: 'SET_ORDER_STATUS', id: o.id, status })
                        }}
                      >
                        {[o.status, ...nextOrderStatuses(o)].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewing && (
        <FormModal title={`Order ${viewing.id}`} onClose={() => setViewing(null)}>
          <div className="small muted">
            {viewing.customerName} · {fmtDateTime(viewing.createdAt)}
          </div>
          <ul className="order-items-list">
            {viewing.items.map((i) => (
              <li key={i.productId}>
                <span>
                  {i.qty} × {i.name}
                </span>
                <span>{peso(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="order-items-total">
            <strong>Total</strong>
            <strong>{peso(viewing.total)}</strong>
          </div>
          <div className="form-modal-actions">
            <button className="btn" type="button" onClick={() => setViewing(null)}>
              Close
            </button>
          </div>
        </FormModal>
      )}
    </>
  )
}
