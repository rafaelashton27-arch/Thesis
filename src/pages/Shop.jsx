import { useState } from 'react'
import { useStore } from '../store'
import { DELIVERY_FEE } from '../data/seed'
import { peso } from '../utils'
import { StockBadge, PageHeader, FieldError } from '../components/ui'
import Modal from '../components/Modal'
import { useConfirm } from '../components/Confirm'
import { LIMITS, clean, isValid, contactError, addressError, normalizeContact, formatContact } from '../validation'

export default function Shop({ cart, setCart, goToOrders }) {
  const { state, dispatch, user } = useStore()
  const ask = useConfirm()
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [checkout, setCheckout] = useState({ fulfillment: 'pickup', address: '', contact: '', payment: 'Pay at store' })
  const [msg, setMsg] = useState(null)

  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const setC = (k, v) => {
    setCheckout((c) => ({ ...c, [k]: v }))
    setErrors((x) => ({ ...x, [k]: '' }))
  }

  // format while typing, keeping the cursor after the same digit
  const typeContact = (e) => {
    const input = e.target
    const raw = input.value
    const caret = input.selectionStart
    const value = formatContact(raw)

    // block anything that does not start with 09
    if (value && value !== '0' && !value.startsWith('09')) {
      input.value = checkout.contact
      const pos = Math.max(caret - (raw.length - checkout.contact.length), 0)
      input.setSelectionRange(pos, pos)
      setErrors((x) => ({ ...x, contact: 'The number must start with 09.' }))
      return
    }

    if (caret < raw.length) {
      let digits = raw.slice(0, caret).replace(/\D/g, '').length
      let pos = 0
      while (pos < value.length && digits > 0) if (/\d/.test(value[pos++])) digits--
      input.value = value
      input.setSelectionRange(pos, pos)
    }
    setC('contact', value)
  }

  // use the live price, in case the admin changed it after the item was added
  const priceOf = (i) => state.products.find((p) => p.id === i.productId)?.price ?? i.price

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

  const subtotal = cart.reduce((n, i) => n + priceOf(i) * i.qty, 0)
  const itemCount = cart.reduce((n, i) => n + i.qty, 0)
  const fee = checkout.fulfillment === 'delivery' && cart.length ? DELIVERY_FEE : 0
  const total = subtotal + fee

  const placeOrder = async () => {
    if (busy) return
    setMsg(null)
    if (cart.length === 0) return setMsg({ type: 'bad', text: 'Your cart is empty.' })
    const found = {
      contact: contactError(checkout.contact),
      address: checkout.fulfillment === 'delivery' ? addressError(checkout.address) : '',
    }
    setErrors(found)
    if (!isValid(found)) return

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

    const ok = await ask({
      message: `Place this order for ${peso(total)} (${itemCount} item${itemCount === 1 ? '' : 's'}, ${
        checkout.fulfillment === 'delivery' ? 'delivery' : 'store pickup'
      })?`,
      yes: 'Place order',
      no: 'Go back',
    })
    if (!ok) return

    // The database re-checks stock and prices and deducts stock in one safe step.
    setBusy(true)
    const res = await dispatch({
      type: 'PLACE_ORDER',
      order: {
        items: cart,
        fulfillment: checkout.fulfillment,
        address: checkout.fulfillment === 'delivery' ? clean(checkout.address) : '',
        contact: normalizeContact(checkout.contact),
        payment: checkout.payment,
      },
    })
    setBusy(false)
    if (res.error) return setMsg({ type: 'bad', text: res.error })
    setCart([])
    setCheckout({ fulfillment: 'pickup', address: '', contact: '', payment: 'Pay at store' })
    setMsg({ type: 'ok', text: `Order ${res.id} placed! Track it under My Orders.` })
  }

  return (
    <>
      {/* the heading sits in the product column, so the cart can start at the top of the page */}
      <div className="grid shop">
        <div>
          <PageHeader title="Pet Shop" subtitle="Stock updates as you add to cart. Items are reserved once you place the order." />
          <div className="toolbar">
            <input
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="chips">
              {['All', ...state.categories].map((c) => (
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
                    <StockBadge product={{ ...p, stock: Math.max(left, 0) }} />
                  </div>
                  <div className="small muted">{Math.max(left, 0)} available</div>
                  <button className="btn primary small" disabled={left <= 0} onClick={() => add(p)}>
                    {p.stock === 0 ? 'Out of stock' : left <= 0 ? 'All in your cart' : 'Add to cart'}
                  </button>
                </div>
              )
            })}
            {products.length === 0 && <p className="empty">No products match your search.</p>}
          </div>
        </div>

        <aside className="card cart">
          <div className="cart-head">
            <h2>Your cart</h2>
            {cart.length > 0 && (
              <span className="muted small">
                {itemCount} item{itemCount === 1 ? '' : 's'}
              </span>
            )}
          </div>
          {/* only this part scrolls; the cart itself keeps the same size */}
          <div className="cart-items">
            {cart.length === 0 ? (
              <p className="empty">Cart is empty.</p>
            ) : (
              <div className="list">
                {cart.map((i) => (
                  <div className="list-item" key={i.productId}>
                    <div>
                      <div>{i.name}</div>
                      <div className="small muted">{peso(priceOf(i))} each</div>
                    </div>
                    <div className="qty">
                      <button onClick={() => change(i.productId, -1)}>−</button>
                      <span>{i.qty}</span>
                      <button
                        onClick={() => change(i.productId, 1)}
                        disabled={i.qty >= (state.products.find((p) => p.id === i.productId)?.stock ?? 0)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="form cart-checkout">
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
                <textarea
                  rows={2}
                  value={checkout.address}
                  maxLength={LIMITS.addressMax}
                  placeholder="House no., street, barangay, city"
                  onChange={(e) => setC('address', e.target.value)}
                />
                <FieldError>{errors.address}</FieldError>
              </label>
            )}
            <label>
              <span className="label-row">
                Contact number
                <span className="muted small">{normalizeContact(checkout.contact).length}/11 digits</span>
              </span>
              <input
                type="tel"
                inputMode="numeric"
                placeholder="09XX XXX XXXX"
                value={checkout.contact}
                onChange={typeContact}
              />
              <FieldError>{errors.contact}</FieldError>
            </label>
            <div className="pay-row">
              <span className="label-text">Payment</span>
              <span>{checkout.payment}</span>
            </div>
          </div>

          {/* always visible: the total and the Place order button */}
          <div className="cart-footer">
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
              <Modal
                type={msg.type}
                onClose={() => setMsg(null)}
                action={msg.type === 'ok' ? { label: 'View orders', onClick: goToOrders } : undefined}
              >
                {msg.text}
              </Modal>
            )}
            <button className="btn primary" onClick={placeOrder} disabled={busy || cart.length === 0}>
              {busy ? 'Placing order...' : 'Place order'}
            </button>
          </div>
        </aside>
      </div>
    </>
  )
}
