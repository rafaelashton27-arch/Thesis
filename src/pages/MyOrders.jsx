import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, fmtDateTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'

export default function MyOrders() {
  const { state, dispatch, user } = useStore()
  const ask = useConfirm()
  const mine = state.orders.filter((o) => o.customerId === user.id)

  return (
    <>
      <PageHeader title="My Orders" subtitle="Track your pet supply orders." />
      {mine.length === 0 ? (
        <Empty>You have not placed any orders yet.</Empty>
      ) : (
        <div className="stack">
          {mine.map((o) => (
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
