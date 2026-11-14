import { useState } from 'react'
import { useStore } from '../store'
import { uid } from '../utils'

const DEMO = [
  { label: 'Admin', email: 'admin@vetcare.ph', password: 'admin123' },
  { label: 'Staff', email: 'staff@vetcare.ph', password: 'staff123' },
  { label: 'Customer', email: 'customer@vetcare.ph', password: 'customer123' },
]

export default function Login() {
  const { state, dispatch } = useStore()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = (e) => {
    e.preventDefault()
    setError('')
    const email = form.email.trim().toLowerCase()

    if (mode === 'login') {
      const u = state.users.find((u) => u.email.toLowerCase() === email && u.password === form.password)
      if (!u) return setError('Incorrect email or password.')
      dispatch({ type: 'LOGIN', userId: u.id })
    } else {
      if (!form.name.trim() || !email || form.password.length < 6)
        return setError('Fill in all fields. Password must be at least 6 characters.')
      if (state.users.some((u) => u.email.toLowerCase() === email))
        return setError('That email is already registered.')
      dispatch({
        type: 'REGISTER',
        user: { id: uid('u-'), name: form.name.trim(), email, password: form.password, role: 'customer' },
      })
    }
  }

  const fillDemo = (d) => {
    setMode('login')
    setForm((f) => ({ ...f, email: d.email, password: d.password }))
    setError('')
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-brand">🐾 VetCare</div>
        <p className="muted center">
          Veterinary appointments, pet supplies and live stock in one place.
        </p>

        <div className="tabs">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')} type="button">
            Log in
          </button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')} type="button">
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="form">
          {mode === 'register' && (
            <label>
              Full name
              <input value={form.name} onChange={(e) => set('name', e.target.value)} />
            </label>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </label>
          <label>
            Password
            <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} />
          </label>
          {error && <div className="alert bad">{error}</div>}
          <button className="btn primary" type="submit">
            {mode === 'login' ? 'Log in' : 'Create customer account'}
          </button>
        </form>

        <div className="demo">
          <span className="muted small">Demo accounts (click to fill):</span>
          <div className="row">
            {DEMO.map((d) => (
              <button key={d.label} className="btn small" type="button" onClick={() => fillDemo(d)}>
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
