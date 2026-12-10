import { useState } from 'react'
import { useStore } from '../store'

export default function Login() {
  const { signIn, signUp, error: storeError } = useStore()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    const email = form.email.trim().toLowerCase()
    if (!email || !form.password) return setError('Enter your email and password.')

    if (mode === 'register' && (!form.name.trim() || form.password.length < 6))
      return setError('Enter your name. Password must be at least 6 characters.')

    setBusy(true)
    if (mode === 'login') {
      const res = await signIn(email, form.password)
      if (res.error) setError(res.error)
    } else {
      const res = await signUp(form.name.trim(), email, form.password)
      if (res.error) setError(res.error)
      else if (res.needsConfirm) {
        setInfo('Account created! Check your email to confirm it, then log in.')
        setMode('login')
      }
    }
    setBusy(false)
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
          {(error || storeError) && <div className="alert bad">{error || storeError}</div>}
          {info && <div className="alert ok">{info}</div>}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create customer account'}
          </button>
        </form>

        <p className="muted small center">
          New accounts are customers. An admin can promote an account to staff or admin.
        </p>
      </div>
    </div>
  )
}
