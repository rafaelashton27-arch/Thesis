import { useState } from 'react'
import { useStore } from '../store'
import { uid } from '../utils'
import { PageHeader } from '../components/ui'

const BLANK = { name: '', email: '', password: '', role: 'staff' }

export default function Users() {
  const { state, dispatch, user: me } = useStore()
  const [form, setForm] = useState(BLANK)
  const [error, setError] = useState('')

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const add = (e) => {
    e.preventDefault()
    const email = form.email.trim().toLowerCase()
    if (!form.name.trim() || !email || form.password.length < 6)
      return setError('Fill in all fields. Password must be at least 6 characters.')
    if (state.users.some((u) => u.email.toLowerCase() === email)) return setError('Email already in use.')
    dispatch({
      type: 'SAVE_USER',
      user: { id: uid('u-'), name: form.name.trim(), email, password: form.password, role: form.role },
    })
    setForm(BLANK)
    setError('')
  }

  return (
    <>
      <PageHeader title="User Management" subtitle="Create staff and admin accounts, or remove users." />

      <form className="card form" onSubmit={add}>
        <h2>Add user</h2>
        <div className="row">
          <label>
            Name
            <input value={form.name} onChange={(e) => set('name', e.target.value)} />
          </label>
          <label>
            Email
            <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </label>
        </div>
        <div className="row">
          <label>
            Temporary password
            <input value={form.password} onChange={(e) => set('password', e.target.value)} />
          </label>
          <label>
            Role
            <select value={form.role} onChange={(e) => set('role', e.target.value)}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
              <option value="customer">Customer</option>
            </select>
          </label>
        </div>
        {error && <div className="alert bad">{error}</div>}
        <button className="btn primary" type="submit">
          Add user
        </button>
      </form>

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th></th>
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
                  {u.id !== me.id && (
                    <button
                      className="btn small danger"
                      onClick={() => confirm(`Remove ${u.name}?`) && dispatch({ type: 'DELETE_USER', id: u.id })}
                    >
                      Remove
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
