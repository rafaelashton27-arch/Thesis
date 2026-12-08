import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, stockStatus } from '../utils'
import { StockBadge, PageHeader, FieldError } from '../components/ui'
import Modal from '../components/Modal'
import FormModal from '../components/FormModal'
import { LIMITS, clean, isValid, productErrors, categoryError } from '../validation'

const EMPTY = { name: '', price: '', stock: '', reorderLevel: '5' }

export default function Stock() {
  const { state, dispatch, user } = useStore()
  const ask = useConfirm()
  const isAdmin = user.role === 'admin'
  const [editing, setEditing] = useState(null) // null | product-like object
  const [error, setError] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [newCategory, setNewCategory] = useState(null) // null = pop-up closed
  const [categoryMsg, setCategoryMsg] = useState('')
  const [done, setDone] = useState('')

  const addCategory = async (e) => {
    e.preventDefault()
    if (busy) return
    const problem = categoryError(newCategory, state.categories)
    setCategoryMsg(problem)
    if (problem) return
    setBusy(true)
    const res = await dispatch({ type: 'ADD_CATEGORY', name: clean(newCategory) })
    setBusy(false)
    if (res.error) return setCategoryMsg(res.error)
    setDone(`Category "${clean(newCategory)}" added.`)
    setNewCategory(null)
  }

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

  const rows = state.products.filter(
    (p) =>
      (!onlyLow || stockStatus(p) !== 'in') &&
      (category === 'All' || p.category === category) &&
      p.name.toLowerCase().includes(search.trim().toLowerCase())
  )

  const save = async (e) => {
    e.preventDefault()
    if (busy) return
    setError('')
    const found = productErrors(editing, state.products, state.categories)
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
            <button
              className="btn"
              onClick={() => {
                setNewCategory('')
                setCategoryMsg('')
              }}
            >
              + Add category
            </button>
          )}
          {isAdmin && (
            <button className="btn primary" onClick={() => openForm({ ...EMPTY, category: state.categories[0] })}>
              + Add product
            </button>
          )}
        </div>
      </PageHeader>

      {editing && (
        <FormModal title={editing.id ? 'Edit product' : 'Add product'} onClose={() => !busy && openForm(null)}>
        <form className="form" onSubmit={save} noValidate>
          <div className="row">
            <label>
              Name
              <input value={editing.name} maxLength={LIMITS.productNameMax} onChange={(e) => change('name', e.target.value)} />
              <FieldError>{errors.name}</FieldError>
            </label>
            <label>
              Category
              <select value={editing.category} onChange={(e) => change('category', e.target.value)}>
                {state.categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <FieldError>{errors.category}</FieldError>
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
          <div className="form-modal-actions">
            <button className="btn" type="button" disabled={busy} onClick={() => openForm(null)}>
              Cancel
            </button>
            <button className="btn primary" type="submit" disabled={busy}>
              Save
            </button>
          </div>
        </form>
        </FormModal>
      )}

      {newCategory !== null && (
        <FormModal title="Add category" onClose={() => !busy && setNewCategory(null)}>
          <form className="form" onSubmit={addCategory} noValidate>
            <label>
              Category name
              <input
                autoFocus
                maxLength={30}
                value={newCategory}
                onChange={(e) => {
                  setNewCategory(e.target.value)
                  setCategoryMsg('')
                }}
              />
              <FieldError>{categoryMsg}</FieldError>
            </label>
            <div className="form-modal-actions">
              <button className="btn" type="button" disabled={busy} onClick={() => setNewCategory(null)}>
                Cancel
              </button>
              <button className="btn primary" type="submit" disabled={busy}>
                Add category
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {/* after the forms, so messages pop up on top of them */}
      {error && (
        <Modal type="bad" onClose={() => setError('')}>
          {error}
        </Modal>
      )}
      {done && <Modal onClose={() => setDone('')}>{done}</Modal>}

      <div className="toolbar filters">
        <input aria-label="Search products" placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="chips">
          {['All', ...state.categories].map((c) => (
            <button key={c} type="button" className={category === c ? 'chip active' : 'chip'} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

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
            {rows.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} className="muted">
                  No products match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
