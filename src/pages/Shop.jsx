import { useState } from 'react'
import { useStore } from '../store'
import { CATEGORIES, DELIVERY_FEE } from '../data/seed'
import { peso, uid } from '../utils'
import { StockBadge, PageHeader } from '../components/ui'

export default function Shop({ cart, setCart, goToOrders }) {
  const { state, dispatch, user } = useStore()
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [checkout, setCheckout] = useState({ fulfillment: 'pickup', address: '', contact: '', payment: 'Pay at store' })
  const [msg, setMsg] = useState(null)

  const setC = (k, v) => setCheckout((c) => ({ ...c, [k]: v }))

  const products = state.products.filter(
    (p) =>
      (category === 'All' || p.category === category) && p.name.toLowerCase().includes(search.trim().toLowerCase())
  )

  const inCart = (id) => cart.find((i) => i.productId === id)?.qty || 0

  const add = (p) => {
    setMsg(null)
    if (inCart(p.id) >= p.stock) return
    setCart((c) =>
      c.some((i) => i.productId === p.id)
        ? c.map((i) => (i.productId === p.id ? { ...i, qty: i.qty + 1 } : i))
        : [...c, { productId: p.id, name: p.name, price: p.price, qty: 1 }]
    )
  }

  const change = (id, delta) => {
    const p = state.products.find((p) => p.id === id)
    setCart((c) =>
      c
        .map((i) => (i.productId === id ? { ...i, qty: Math.min(i.qty + delta, p ? p.stock : i.qty) } : i))
        .filter((i) => i.qty > 0)
    )
  }

  const subtotal = cart.reduce((n, i) => n + i.price * i.qty, 0)
  const fee = checkout.fulfillment === 'delivery' && cart.length ? DELIVERY_FEE : 0
  const total = subtotal + fee

  const placeOrder = async () => {
    setMsg(null)
    if (cart.length === 0) return setMsg({ type: 'bad', text: 'Your cart is empty.' })
    if (!checkout.contact.trim()) return setMsg({ type: 'bad', text: 'Please enter a contact number.' })
    if (checkout.fulfillment === 'delivery' && !checkout.address.trim())
      return setMsg({ type: 'bad', text: 'Please enter a delivery address.' })

    // Re-check live stock right before ordering (it may have changed in another tab).
    const short = cart.find((i) => {
      const p = state.products.find((p) => p.id === i.productId)
      return !p || p.stock < i.qty
    })
    if (short) {
      const p = state.products.find((p) => p.id === short.productId)
      return setMsg({
        type: 'bad',
        text: `Not enough stock for "${short.name}" (only ${p ? p.stock : 0} left). Please adjust your cart.`,
      })
    }

    // The database re-checks stock and prices and deducts stock in one safe step.
    const res = await dispatch({
      type: 'PLACE_ORDER',
      order: {
        items: cart,
        fulfillment: checkout.fulfillment,
        address: checkout.fulfillment === 'delivery' ? checkout.address.trim() : '',
        contact: checkout.contact.trim(),
        payment: checkout.payment,
      },
    })
    if (res.error) return setMsg({ type: 'bad', text: res.error })
    setCart([])
    setCheckout({ fulfillment: 'pickup', address: '', contact: '', payment: 'Pay at store' })
    setMsg({ type: 'ok', text: `Order ${res.id} placed! Track it under My Orders.` })
  }

  return (
    <>
      <PageHeader title="Pet Shop" subtitle="Stock shown here is live. Items are reserved as soon as you place an order." />

      <div className="grid shop">
        <div>
          <div className="toolbar">
            <input
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="chips">
              {['All', ...CATEGORIES].map((c) => (
                <button key={c} className={category === c ? 'chip active' : 'chip'} onClick={() => setCategory(c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="products">
            {products.map((p) => {
              const left = p.stock - inCart(p.id)
              return (
                <div className="product" key={p.id}>
                  <div className="product-img">🐶</div>
                  <div className="product-name">{p.name}</div>
                  <div className="muted small">{p.category}</div>
                  <div className="product-row">
                    <strong>{peso(p.price)}</strong>
                    <StockBadge product={p} />
                  </div>
                  <div className="small muted">{p.stock} available</div>
                  <button className="btn primary small" disabled={left <= 0} onClick={() => add(p)}>
                    {p.stock === 0 ? 'Out of stock' : left <= 0 ? 'Max in cart' : 'Add to cart'}
                  </button>
                </div>
              )
            })}
            {products.length === 0 && <p className="empty">No products match your search.</p>}
          </div>
        </div>

        <aside className="card cart">
          <h2>Your cart</h2>
          {cart.length === 0 ? (
            <p className="empty">Cart is empty.</p>
          ) : (
            <div className="list">
              {cart.map((i) => (
                <div className="list-item" key={i.productId}>
                  <div>
                    <div>{i.name}</div>
                    <div className="small muted">{peso(i.price)} each</div>
                  </div>
                  <div className="qty">
                    <button onClick={() => change(i.productId, -1)}>−</button>
                    <span>{i.qty}</span>
                    <button onClick={() => change(i.productId, 1)}>+</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="form">
            <div className="label-text">Receive your order by</div>
            <div className="segmented">
              <button
                type="button"
                className={checkout.fulfillment === 'pickup' ? 'active' : ''}
                onClick={() => setCheckout((c) => ({ ...c, fulfillment: 'pickup', payment: 'Pay at store' }))}
              >
                Store pickup
              </button>
              <button
                type="button"
                className={checkout.fulfillment === 'delivery' ? 'active' : ''}
                onClick={() => setCheckout((c) => ({ ...c, fulfillment: 'delivery', payment: 'Cash on delivery' }))}
              >
                Delivery
              </button>
            </div>

            {checkout.fulfillment === 'delivery' && (
              <label>
                Delivery address
                <textarea rows={2} value={checkout.address} onChange={(e) => setC('address', e.target.value)} />
              </label>
            )}
            <label>
              Contact number
              <input value={checkout.contact} onChange={(e) => setC('contact', e.target.value)} />
            </label>
            <label>
              Payment
              <select value={checkout.payment} onChange={(e) => setC('payment', e.target.value)}>
                {checkout.fulfillment === 'delivery' ? (
                  <option>Cash on delivery</option>
                ) : (
                  <option>Pay at store</option>
                )}
              </select>
            </label>

            <div className="totals">
              <div>
                <span>Subtotal</span>
                <span>{peso(subtotal)}</span>
              </div>
              <div>
                <span>Delivery fee</span>
                <span>{peso(fee)}</span>
              </div>
              <div className="grand">
                <span>Total</span>
                <span>{peso(total)}</span>
              </div>
            </div>

            {msg && (
              <div className={`alert ${msg.type}`}>
                {msg.text}{' '}
                {msg.type === 'ok' && (
                  <button className="link" onClick={goToOrders}>
                    View orders
                  </button>
                )}
              </div>
            )}
            <button className="btn primary" onClick={placeOrder}>
              Place order
            </button>
          </div>
        </aside>
      </div>
    </>
  )
}
