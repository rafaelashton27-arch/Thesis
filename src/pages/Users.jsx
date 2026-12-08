import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import Modal from '../components/Modal'
import FormModal from '../components/FormModal'
import { PageHeader, FieldError } from '../components/ui'
import { LIMITS, clean, isValid, nameError, emailError, newPasswordError } from '../validation'

const EMPTY = { name: '', email: '', password: '', confirm: '', role: 'customer' }
const ONE_ADMIN = 'There can only be one admin account.'

export default function Users() {
  const { state, dispatch, user: me } = useStore()
  const ask = useConfirm()
  const [form, setForm] = useState(null) // null = form closed
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const rows = state.users.filter(
    (u) => (u.name || '').toLowerCase().includes(query) || (u.email || '').toLowerCase().includes(query)
  )
  // only one admin account is allowed (the database enforces it too)
  const adminTaken = state.users.some((u) => u.role === 'admin')

  const openForm = (value) => {
    setForm(value)
    setErrors({})
  }
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((x) => ({ ...x, [k]: '' }))
  }

  const addUser = async (e) => {
    e.preventDefault()
    if (busy) return
    const email = form.email.trim().toLowerCase()
    const found = {
      name:
        nameError(form.name) ||
        (state.users.some((u) => clean(u.name).toLowerCase() === clean(form.name).toLowerCase())
          ? 'An account with this name already exists.'
          : ''),
      email: emailError(email) || (state.users.some((u) => u.email?.toLowerCase() === email) ? 'That email is already registered.' : ''),
      password: newPasswordError(form.password),
      confirm: form.confirm === form.password ? '' : 'Passwords do not match.',
      role: form.role === 'admin' && adminTaken ? ONE_ADMIN : '',
    }
    setErrors(found)
    if (!isValid(found)) return
    const ok = await ask(
      form.role === 'admin'
        ? { message: `Give ${clean(form.name)} full admin access?`, yes: 'Add admin', no: 'Go back' }
        : { message: `Create a ${form.role} account for ${clean(form.name)} (${email})?`, yes: 'Create account', no: 'Go back' }
    )
    if (!ok) return

    setBusy(true)
    const res = await dispatch({
      type: 'ADD_USER',
      newUser: { name: clean(form.name), email, password: form.password, role: form.role },
    })
    setBusy(false)
    // already registered: show it under the email field, keep the form open
    if (res.field) return setErrors((x) => ({ ...x, [res.field]: res.error }))
    if (res.error) return setMsg({ type: 'bad', text: res.error })
    openForm(null)
    setMsg({
      type: 'ok',
      text: res.needsConfirm
        ? `Account created. ${email} must click the confirmation email before logging in.`
        : `Account created. ${email} can now log in.`,
    })
  }

  return (
    <>
      <PageHeader
        title="User Management"
        subtitle="Add accounts, change roles, or deactivate accounts that should no longer have access."
      >
        <div className="row">
          <input
            type="search"
            className="table-search"
            aria-label="Search users"
            placeholder="Search name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="btn primary" onClick={() => openForm({ ...EMPTY })}>
            + Add user
          </button>
        </div>
      </PageHeader>

      {form && (
        <FormModal title="Add user" onClose={() => !busy && openForm(null)}>
          <form className="form" onSubmit={addUser} noValidate>
            <label>
              Full name
              <input autoFocus maxLength={LIMITS.nameMax} value={form.name} onChange={(e) => set('name', e.target.value)} />
              <FieldError>{errors.name}</FieldError>
            </label>
            <label>
              Email
              <input type="email" autoComplete="off" value={form.email} onChange={(e) => set('email', e.target.value)} />
              <FieldError>{errors.email}</FieldError>
            </label>
            <label>
              Role
              <select value={form.role} onChange={(e) => set('role', e.target.value)}>
                <option value="customer">Customer</option>
                <option value="staff">Staff</option>
                <option value="admin" disabled={adminTaken}>
                  {adminTaken ? 'Admin (only one allowed)' : 'Admin'}
                </option>
              </select>
              <FieldError>{errors.role}</FieldError>
            </label>
            <label>
              Temporary password
              <input type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} />
              <FieldError>{errors.password}</FieldError>
            </label>
            <label>
              Confirm password
              <input type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} />
              <FieldError>{errors.confirm}</FieldError>
            </label>
            <div className="form-modal-actions">
              <button className="btn" type="button" disabled={busy} onClick={() => openForm(null)}>
                Cancel
              </button>
              <button className="btn primary" type="submit" disabled={busy}>
                {busy ? 'Creating...' : 'Create account'}
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {/* after the form, so the result pops up on top of it */}
      {msg && (
        <Modal type={msg.type} onClose={() => setMsg(null)}>
          {msg.text}
        </Modal>
      )}

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Change role</th>
              <th>Status</th>
              <th>Account</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="empty">
                  {query ? `No users match "${search.trim()}".` : 'No users yet.'}
                </td>
              </tr>
            )}
            {rows.map((u) => (
              <tr key={u.id} className={u.active ? '' : 'inactive'}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>
                  <span className={`role role-${u.role}`}>{u.role}</span>
                </td>
                <td>
                  {u.id === me.id ? (
                    <span className="muted small">This is you</span>
                  ) : (
                    <select
                      value={u.role}
                      onChange={async (e) => {
                        const role = e.target.value
                        if (await ask({ message: `Change ${u.name}'s role to ${role}?`, yes: 'Change role', no: 'Keep role' }))
                          dispatch({ type: 'SET_USER_ROLE', id: u.id, role })
                      }}
                    >
                      <option value="customer">Customer</option>
                      <option value="staff">Staff</option>
                      <option value="admin" disabled={adminTaken && u.role !== 'admin'}>
                        {adminTaken && u.role !== 'admin' ? 'Admin (only one allowed)' : 'Admin'}
                      </option>
                    </select>
                  )}
                </td>
                <td>
                  <span className={`badge ${u.active ? 'ok' : 'bad'}`}>{u.active ? 'Active' : 'Deactivated'}</span>
                </td>
                <td>
                  {u.id === me.id ? (
                    <span className="muted small">This is you</span>
                  ) : u.role === 'admin' && u.active ? (
                    <span className="muted small">Admin cannot be deactivated</span>
                  ) : u.active ? (
                    <button
                      className="btn small danger"
                      onClick={async () =>
                        (await ask({
                          message: `Deactivate ${u.name}'s account? They will be logged out and cannot log in until you activate it again.`,
                          yes: 'Deactivate',
                          no: 'Keep active',
                        })) && dispatch({ type: 'SET_USER_ACTIVE', id: u.id, active: false })
                      }
                    >
                      Deactivate
                    </button>
                  ) : (
                    <button
                      className="btn small"
                      onClick={async () =>
                        (await ask({ message: `Activate ${u.name}'s account again?`, yes: 'Activate', no: 'Cancel' })) &&
                        dispatch({ type: 'SET_USER_ACTIVE', id: u.id, active: true })
                      }
                    >
                      Activate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
