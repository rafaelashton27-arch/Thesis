import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import Modal from '../components/Modal'
import FormModal from '../components/FormModal'
import { PageHeader, FieldError } from '../components/ui'
import { LIMITS, clean, isValid, nameError, emailError, newPasswordError } from '../validation'

const EMPTY = { name: '', email: '', password: '', confirm: '', role: 'customer' }

export default function Users() {
  const { state, dispatch, user: me } = useStore()
  const ask = useConfirm()
  const [form, setForm] = useState(null) // null = form closed
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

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
      name: nameError(form.name),
      email: emailError(email) || (state.users.some((u) => u.email?.toLowerCase() === email) ? 'That email is already registered.' : ''),
      password: newPasswordError(form.password),
      confirm: form.confirm === form.password ? '' : 'Passwords do not match.',
    }
    setErrors(found)
    if (!isValid(found)) return
    if (form.role === 'admin' && !(await ask({ message: `Give ${clean(form.name)} full admin access?`, yes: 'Add admin', no: 'Go back' })))
      return

    setBusy(true)
    const res = await dispatch({
      type: 'ADD_USER',
      newUser: { name: clean(form.name), email, password: form.password, role: form.role },
    })
    setBusy(false)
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
        subtitle="Add accounts here, or promote existing ones to staff or admin."
      >
        <button className="btn primary" onClick={() => openForm({ ...EMPTY })}>
          + Add user
        </button>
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
                <option value="admin">Admin</option>
              </select>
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
            </tr>
          </thead>
          <tbody>
            {state.users.map((u) => (
              <tr key={u.id}>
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
                      <option value="admin">Admin</option>
                    </select>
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
