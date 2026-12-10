import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'
import FormModal from '../components/FormModal'
import { nextOrderStatuses, formatContact } from '../validation'

const FLOW = {
  pickup: ['Pending', 'Preparing', 'Ready for Pickup', 'Completed'],
  delivery: ['Pending', 'Preparing', 'Out for Delivery', 'Completed'],
}

// One "Mark as" button for the next step only, so no step can be skipped.
// The database checks the same order (supabase/migration-3-refund-checks-order-steps.sql).
function OrderSteps({ order }) {
  const { dispatch } = useStore()
  const ask = useConfirm()
  const [busy, setBusy] = useState(false)
  const options = nextOrderStatuses(order)
  if (options.length === 0) return <span className="muted small">No further changes</span>
  const next = options.find((s) => s !== 'Cancelled')
  const flow = FLOW[order.fulfillment] || FLOW.pickup
  const step = flow.indexOf(order.status) + 1

  const move = async (status) => {
    const ok = await ask(
      status === 'Cancelled'
        ? { message: `Cancel order ${order.id}? Its stock goes back on the shelf.`, yes: 'Yes, cancel', no: 'No, keep it' }
        : {
            message: `Mark order ${order.id} as "${status}"? The customer will be notified.`,
            yes: `Mark as ${status}`,
            no: 'Go back',
          }
    )
    if (!ok) return
    setBusy(true)
    await dispatch({ type: 'SET_ORDER_STATUS', id: order.id, status })
    setBusy(false)
  }

  return (
    <div className="order-steps">
      <div className="small muted one-line">
        Step {step} of {flow.length}
      </div>
      <div className="row">
        {next && (
          <button className="btn small primary one-line" disabled={busy} onClick={() => move(next)}>
            Mark as {next}
          </button>
        )}
        <button className="btn small danger" disabled={busy} onClick={() => move('Cancelled')}>
          Cancel
        </button>
      </div>
    </div>
  )
}

// rows stay the same height: only this many items show in the table, the rest open in a pop-up
const ITEMS_SHOWN = 2

export default function ManageOrders() {
  const { state, dispatch, user } = useStore()
  // admins can only view orders; staff update them
  const canManage = user.role === 'staff'
  // archived orders belong to the admin: only the admin sees and manages them
  // (the database does not even send archived orders to staff)
  const canArchive = user.role === 'admin'
  const ask = useConfirm()
  const [filter, setFilter] = useState('All')
  const [viewing, setViewing] = useState(null) // order whose full item list is open
  const [search, setSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  // matches the order number, the customer's name, or any item in the order
  const query = search.trim().toLowerCase()
  const matches = (o) =>
    !query ||
    o.id.toLowerCase().includes(query) ||
    (o.customerName || '').toLowerCase().includes(query) ||
    o.items.some((i) => i.name.toLowerCase().includes(query))
  // finished orders can be archived; they move out of the main list but are never deleted
  const archived = state.orders.filter((o) => o.archivedAt)
  const active = state.orders.filter((o) => !o.archivedAt)
  const rows = (canArchive && showArchived ? archived : active).filter(
    (o) => (filter === 'All' || o.fulfillment === filter) && matches(o)
  )

  const setArchived = async (o, value) => {
    const ok = await ask(
      value
        ? {
            message: `Archive order ${o.id}? It moves to the Archived list. The customer still sees it.`,
            yes: 'Archive',
            no: 'Keep it',
          }
        : { message: `Restore order ${o.id} to the main list?`, yes: 'Restore', no: 'Cancel' }
    )
    if (ok) dispatch({ type: 'ARCHIVE_ORDER', id: o.id, archived: value })
  }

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
        <div className="row">
          <input
            type="search"
            className="table-search"
            aria-label="Search orders"
            placeholder="Search order, customer or item..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select aria-label="Filter by order type" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="All">All orders</option>
            <option value="pickup">Pickup only</option>
            <option value="delivery">Delivery only</option>
          </select>
        </div>
      </PageHeader>

      {canArchive && (
        <div className="tabs view-tabs" role="group" aria-label="Which orders">
          <button
            type="button"
            className={showArchived ? '' : 'active'}
            aria-pressed={!showArchived}
            onClick={() => setShowArchived(false)}
          >
            Active <span className="tab-count">{active.length}</span>
          </button>
          <button
            type="button"
            className={showArchived ? 'active' : ''}
            aria-pressed={showArchived}
            onClick={() => setShowArchived(true)}
          >
            Archived <span className="tab-count">{archived.length}</span>
          </button>
        </div>
      )}

      {rows.length === 0 ? (
        <Empty>{query ? `No orders match "${search.trim()}".` : showArchived ? 'No archived orders.' : 'No orders found.'}</Empty>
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
                {canManage ? <th>Next step</th> : canArchive && <th>Archive</th>}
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
                      <OrderSteps order={o} />
                    </td>
                  )}
                  {!canManage && canArchive && (
                    <td>
                      {o.archivedAt ? (
                        <button className="btn small" onClick={() => setArchived(o, false)}>
                          Restore
                        </button>
                      ) : nextOrderStatuses(o).length === 0 ? (
                        <button className="btn small" onClick={() => setArchived(o, true)}>
                          Archive
                        </button>
                      ) : (
                        <span className="muted small">When finished</span>
                      )}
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
