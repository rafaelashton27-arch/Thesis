import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { CATEGORIES } from '../data/seed'
import { peso, stockStatus } from '../utils'
import { StockBadge, PageHeader, FieldError } from '../components/ui'
import Modal from '../components/Modal'
import { LIMITS, clean, isValid, productErrors } from '../validation'

const EMPTY = { name: '', category: CATEGORIES[0], price: '', stock: '', reorderLevel: '5' }

export default function Stock() {
  const { state, dispatch, user } = useStore()
  const ask = useConfirm()
  const isAdmin = user.role === 'admin'
  const [editing, setEditing] = useState(null) // null | product-like object
  const [error, setError] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  // open (or close, with null) the form without old error messages
  const openForm = (product) => {
    setEditing(product)
    setErrors({})
    setError('')
  }
  const change = (k, v) => {
    setEditing((x) => ({ ...x, [k]: v }))
    setErrors((x) => ({ ...x, [k]: '' }))
  }

  const rows = state.products.filter((p) => !onlyLow || stockStatus(p) !== 'in')

  const save = async (e) => {
    e.preventDefault()
    if (busy) return
    setError('')
    const found = productErrors(editing, state.products)
    setErrors(found)
    if (!isValid(found)) return
    setBusy(true)
    const res = await dispatch({
      type: 'SAVE_PRODUCT',
      product: {
        id: editing.id,
        name: clean(editing.name),
        category: editing.category,
        price: Number(editing.price),
        stock: Number(editing.stock),
        reorderLevel: Number(editing.reorderLevel),
      },
    })
    setBusy(false)
    if (res.error) return setError(res.error)
    openForm(null)
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Products & Stock' : 'Stock Monitoring'}
        subtitle="Quantities update immediately when customers order or staff adjust stock."
      >
        <div className="row">
          <label className="check">
            <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Low / out only
          </label>
          {isAdmin && (
            <button className="btn primary" onClick={() => openForm({ ...EMPTY })}>
              + Add product
            </button>
          )}
        </div>
      </PageHeader>

      {editing && (
        <form className="card form" onSubmit={save} noValidate>
          <h2>{editing.id ? 'Edit product' : 'New product'}</h2>
          <div className="row">
            <label>
              Name
              <input value={editing.name} maxLength={LIMITS.productNameMax} onChange={(e) => change('name', e.target.value)} />
              <FieldError>{errors.name}</FieldError>
            </label>
            <label>
              Category
              <select value={editing.category} onChange={(e) => change('category', e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label>
              Price (₱)
              <input type="number" min="0.01" step="0.01" value={editing.price} onChange={(e) => change('price', e.target.value)} />
              <FieldError>{errors.price}</FieldError>
            </label>
            <label>
              Stock
              <input type="number" min="0" step="1" value={editing.stock} onChange={(e) => change('stock', e.target.value)} />
              <FieldError>{errors.stock}</FieldError>
            </label>
            <label>
              Reorder level
              <input type="number" min="0" step="1" value={editing.reorderLevel} onChange={(e) => change('reorderLevel', e.target.value)} />
              <FieldError>{errors.reorderLevel}</FieldError>
            </label>
          </div>
          {error && (
            <Modal type="bad" onClose={() => setError('')}>
              {error}
            </Modal>
          )}
          <div className="row">
            <button className="btn primary" type="submit" disabled={busy}>
              Save
            </button>
            <button className="btn" type="button" onClick={() => openForm(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>Price</th>
              <th>In stock</th>
              <th>Reorder at</th>
              <th>Status</th>
              <th>Adjust</th>
              {isAdmin && <th>Manage</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.category}</td>
                <td>{peso(p.price)}</td>
                <td>
                  <strong>{p.stock}</strong>
                </td>
                <td>{p.reorderLevel}</td>
                <td>
                  <StockBadge product={p} />
                </td>
                <td>
                  <div className="qty">
                    <button disabled={p.stock === 0} onClick={() => dispatch({ type: 'ADJUST_STOCK', id: p.id, delta: -1 })}>−1</button>
                    <button onClick={() => dispatch({ type: 'ADJUST_STOCK', id: p.id, delta: 1 })}>+1</button>
                    <button onClick={() => dispatch({ type: 'ADJUST_STOCK', id: p.id, delta: 10 })}>+10</button>
                  </div>
                </td>
                {isAdmin && (
                  <td>
                    <div className="row">
                      <button className="btn small" onClick={() => openForm({ ...p })}>
                        Edit
                      </button>
                      <button
                        className="btn small danger"
                        onClick={async () =>
                          (await ask({ message: `Delete "${p.name}"?`, yes: 'Delete', no: 'Keep it' })) &&
                          dispatch({ type: 'DELETE_PRODUCT', id: p.id })
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
