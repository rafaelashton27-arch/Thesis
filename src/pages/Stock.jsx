import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { peso, stockStatus } from '../utils'
import { StockBadge, PageHeader, FieldError, NumberInput } from '../components/ui'
import Modal from '../components/Modal'
import FormModal from '../components/FormModal'
import { LIMITS, clean, isValid, productErrors, categoryError } from '../validation'

const EMPTY = { name: '', category: '', price: '', stock: '', reorderLevel: '5' }

export default function Stock() {
  const { state, dispatch, user } = useStore()
  const ask = useConfirm()
  const isAdmin = user.role === 'admin'
  const categories = state.categories
  const [editing, setEditing] = useState(null) // null | product-like object
  const [error, setError] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [newCategory, setNewCategory] = useState(null) // null = categories pop-up closed
  const [categoryErr, setCategoryErr] = useState('')
  const [renaming, setRenaming] = useState(null) // null | { from, value }
  const [renameErr, setRenameErr] = useState('')
  const [msg, setMsg] = useState(null)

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

  const query = search.trim().toLowerCase()
  const rows = state.products.filter(
    (p) =>
      (!onlyLow || stockStatus(p) !== 'in') &&
      (category === 'All' || p.category === category) &&
      p.name.toLowerCase().includes(query)
  )

  const save = async (e) => {
    e.preventDefault()
    if (busy) return
    setError('')
    const found = productErrors(editing, state.products, categories)
    setErrors(found)
    if (!isValid(found)) return
    const name = clean(editing.name)
    const ok = await ask(
      editing.id
        ? { message: `Save changes to "${name}"? Customers see the new details right away.`, yes: 'Save changes', no: 'Keep editing' }
        : { message: `Add "${name}" to the shop?`, yes: 'Add product', no: 'Keep editing' }
    )
    if (!ok) return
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

  // stock never goes below zero (the database clamps it too)
  const adjust = async (p, delta) => {
    const next = Math.max(0, p.stock + delta)
    const ok = await ask({
      message: `${delta > 0 ? 'Add' : 'Remove'} ${Math.abs(delta)} ${p.name}? Stock goes from ${p.stock} to ${next}.`,
      yes: delta > 0 ? `Add ${delta}` : `Remove ${-delta}`,
      no: 'Cancel',
    })
    if (ok) dispatch({ type: 'ADJUST_STOCK', id: p.id, delta })
  }

  const openCategoryForm = (value) => {
    setNewCategory(value)
    setCategoryErr('')
    setRenaming(null)
    setRenameErr('')
  }

  const productCount = (name) => state.products.filter((p) => p.category === name).length

  const startRename = (name) => {
    setRenaming({ from: name, value: name })
    setRenameErr('')
  }

  const renameCategory = async (e) => {
    e.preventDefault()
    if (busy || !renaming) return
    const { from } = renaming
    const to = clean(renaming.value)
    if (to === from) return setRenaming(null)
    const found = categoryError(to, categories.filter((c) => c !== from))
    setRenameErr(found)
    if (found) return
    const n = productCount(from)
    const moved = n ? ` Its ${n} product${n === 1 ? '' : 's'} will move with it.` : ''
    if (!(await ask({ message: `Rename "${from}" to "${to}"?${moved}`, yes: 'Rename', no: 'Keep editing' }))) return
    setBusy(true)
    const res = await dispatch({ type: 'RENAME_CATEGORY', from, to })
    setBusy(false)
    if (res.error) return setRenameErr(res.error)
    setRenaming(null)
    if (category === from) setCategory(to)
    setMsg({ type: 'ok', text: `Category "${from}" renamed to "${to}".` })
  }

  const deleteCategory = async (name) => {
    if (busy) return
    if (!(await ask({ message: `Delete the category "${name}"? This cannot be undone.`, yes: 'Delete', no: 'Keep it' }))) return
    setBusy(true)
    const res = await dispatch({ type: 'DELETE_CATEGORY', name })
    setBusy(false)
    if (res.error) return setCategoryErr(res.error)
    if (category === name) setCategory('All')
    setMsg({ type: 'ok', text: `Category "${name}" deleted.` })
  }

  const addCategory = async (e) => {
    e.preventDefault()
    if (busy) return
    const name = clean(newCategory)
    const found = categoryError(name, categories)
    setCategoryErr(found)
    if (found) return
    if (!(await ask({ message: `Add the category "${name}"?`, yes: 'Add category', no: 'Keep editing' }))) return
    setBusy(true)
    const res = await dispatch({ type: 'ADD_CATEGORY', name })
    setBusy(false)
    if (res.error) return setCategoryErr(res.error)
    openCategoryForm(null)
    setMsg({ type: 'ok', text: `Category "${name}" added.` })
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Products & Stock' : 'Stock Monitoring'}
        subtitle="Quantities update immediately when customers order or staff adjust stock."
      >
        <div className="row">
          <input
            type="search"
            className="table-search"
            aria-label="Search products"
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="All">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <label className="check">
            <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Low / out only
          </label>
          {isAdmin && (
            <>
              <button className="btn" onClick={() => openCategoryForm('')}>
                Categories
              </button>
              <button className="btn primary" onClick={() => openForm({ ...EMPTY, category: categories[0] || '' })}>
                + Add product
              </button>
            </>
          )}
        </div>
      </PageHeader>

      {editing && (
        <FormModal title={editing.id ? 'Edit product' : 'Add product'} onClose={() => !busy && openForm(null)}>
          <form className="form" onSubmit={save} noValidate>
            <label>
              Name
              <input
                autoFocus
                value={editing.name}
                maxLength={LIMITS.productNameMax}
                onChange={(e) => change('name', e.target.value)}
              />
              <FieldError>{errors.name}</FieldError>
            </label>
            <label>
              Category
              <select value={editing.category} onChange={(e) => change('category', e.target.value)}>
                {/* keep an old category visible when editing a product that still uses it */}
                {!categories.includes(editing.category) && editing.category && <option>{editing.category}</option>}
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <FieldError>{errors.category}</FieldError>
            </label>
            <div className="row">
              <label>
                Price (₱)
                <NumberInput decimals={2} max={LIMITS.priceMax} placeholder="0.00" value={editing.price} onChange={(v) => change('price', v)} />
                <FieldError>{errors.price}</FieldError>
              </label>
              <label>
                Stock
                <NumberInput max={LIMITS.stockMax} placeholder="0" value={editing.stock} onChange={(v) => change('stock', v)} />
                <FieldError>{errors.stock}</FieldError>
              </label>
            </div>
            <label>
              Reorder level
              <NumberInput max={LIMITS.stockMax} placeholder="0" value={editing.reorderLevel} onChange={(v) => change('reorderLevel', v)} />
              <FieldError>{errors.reorderLevel}</FieldError>
            </label>
            <div className="form-modal-actions">
              <button className="btn" type="button" disabled={busy} onClick={() => openForm(null)}>
                Cancel
              </button>
              <button className="btn primary" type="submit" disabled={busy}>
                {busy ? 'Saving...' : editing.id ? 'Save changes' : 'Add product'}
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {newCategory !== null && (
        <FormModal title="Categories" onClose={() => !busy && openCategoryForm(null)}>
          <form className="form" onSubmit={addCategory} noValidate>
            <label>
              New category
              <div className="cat-add">
                <input
                  autoFocus
                  placeholder="e.g. Toys"
                  value={newCategory}
                  maxLength={LIMITS.categoryMax}
                  onChange={(e) => {
                    setNewCategory(e.target.value)
                    setCategoryErr('')
                  }}
                />
                <button className="btn primary" type="submit" disabled={busy}>
                  Add
                </button>
              </div>
              <FieldError>{categoryErr}</FieldError>
            </label>
          </form>

          <ul className="cat-list">
            {categories.map((c) => {
              const n = productCount(c)
              if (renaming?.from === c) {
                return (
                  <li key={c}>
                    <form className="cat-edit" onSubmit={renameCategory} noValidate>
                      <input
                        autoFocus
                        aria-label={`New name for ${c}`}
                        value={renaming.value}
                        maxLength={LIMITS.categoryMax}
                        onChange={(e) => {
                          setRenaming({ from: c, value: e.target.value })
                          setRenameErr('')
                        }}
                      />
                      <div className="row">
                        <button className="btn small primary" type="submit" disabled={busy}>
                          Save
                        </button>
                        <button className="btn small" type="button" disabled={busy} onClick={() => setRenaming(null)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                    <FieldError>{renameErr}</FieldError>
                  </li>
                )
              }
              return (
                <li key={c}>
                  <div className="cat-row">
                    <div>
                      <strong>{c}</strong>
                      <div className="small muted">
                        {n} product{n === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="row">
                      <button className="btn small" disabled={busy} onClick={() => startRename(c)}>
                        Edit
                      </button>
                      <button
                        className="btn small danger"
                        disabled={busy || n > 0}
                        title={n > 0 ? 'Move or delete its products first' : undefined}
                        onClick={() => deleteCategory(c)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="small muted">A category can be deleted once no product uses it.</div>
          <div className="form-modal-actions">
            <button className="btn" type="button" disabled={busy} onClick={() => openCategoryForm(null)}>
              Done
            </button>
          </div>
        </FormModal>
      )}

      {/* after the forms, so the result pops up on top of them */}
      {error && (
        <Modal type="bad" onClose={() => setError('')}>
          {error}
        </Modal>
      )}
      {msg && (
        <Modal type={msg.type} onClose={() => setMsg(null)}>
          {msg.text}
        </Modal>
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
            {rows.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} className="empty">
                  {query ? `No products match "${search.trim()}".` : 'No products match this filter.'}
                </td>
              </tr>
            )}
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
                    <button disabled={p.stock === 0} onClick={() => adjust(p, -1)}>−1</button>
                    <button onClick={() => adjust(p, 1)}>+1</button>
                    <button onClick={() => adjust(p, 10)}>+10</button>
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
