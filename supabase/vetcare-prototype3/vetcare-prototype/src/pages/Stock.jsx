import { useState } from 'react'
import { useStore } from '../store'
import { CATEGORIES } from '../data/seed'
import { peso, uid, stockStatus } from '../utils'
import { StockBadge, PageHeader } from '../components/ui'

const EMPTY = { name: '', category: CATEGORIES[0], price: '', stock: '', reorderLevel: '5' }

export default function Stock() {
  const { state, dispatch, user } = useStore()
  const isAdmin = user.role === 'admin'
  const [editing, setEditing] = useState(null) // null | product-like object
  const [error, setError] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)

  const rows = state.products.filter((p) => !onlyLow || stockStatus(p) !== 'in')

  const save = async (e) => {
    e.preventDefault()
    const price = Number(editing.price)
    const stock = Number(editing.stock)
    const reorderLevel = Number(editing.reorderLevel)
    if (!editing.name.trim() || !(price > 0) || !(stock >= 0) || !(reorderLevel >= 0))
      return setError('Enter a name, a price above 0, and valid stock numbers.')
    const res = await dispatch({
      type: 'SAVE_PRODUCT',
      product: {
        id: editing.id,
        name: editing.name.trim(),
        category: editing.category,
        price,
        stock: Math.floor(stock),
        reorderLevel: Math.floor(reorderLevel),
      },
    })
    if (res.error) return setError(res.error)
    setEditing(null)
    setError('')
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
            <button className="btn primary" onClick={() => setEditing({ ...EMPTY })}>
              + Add product
            </button>
          )}
        </div>
      </PageHeader>

      {editing && (
        <form className="card form" onSubmit={save}>
          <h2>{editing.id ? 'Edit product' : 'New product'}</h2>
          <div className="row">
            <label>
              Name
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </label>
            <label>
              Category
              <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label>
              Price (₱)
              <input type="number" min="0" value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} />
            </label>
            <label>
              Stock
              <input type="number" min="0" value={editing.stock} onChange={(e) => setEditing({ ...editing, stock: e.target.value })} />
            </label>
            <label>
              Reorder level
              <input type="number" min="0" value={editing.reorderLevel} onChange={(e) => setEditing({ ...editing, reorderLevel: e.target.value })} />
            </label>
          </div>
          {error && <div className="alert bad">{error}</div>}
          <div className="row">
            <button className="btn primary" type="submit">
              Save
            </button>
            <button className="btn" type="button" onClick={() => { setEditing(null); setError('') }}>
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
                    <button onClick={() => dispatch({ type: 'ADJUST_STOCK', id: p.id, delta: -1 })}>−1</button>
                    <button onClick={() => dispatch({ type: 'ADJUST_STOCK', id: p.id, delta: 1 })}>+1</button>
                    <button onClick={() => dispatch({ type: 'ADJUST_STOCK', id: p.id, delta: 10 })}>+10</button>
                  </div>
                </td>
                {isAdmin && (
                  <td>
                    <div className="row">
                      <button className="btn small" onClick={() => setEditing({ ...p })}>
                        Edit
                      </button>
                      <button
                        className="btn small danger"
                        onClick={() => confirm(`Delete "${p.name}"?`) && dispatch({ type: 'DELETE_PRODUCT', id: p.id })}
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
