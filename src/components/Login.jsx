import { useState } from 'react'
import { useStore } from '../store'
import { Brand, FieldError, Paw, PasswordInput } from './ui'
import Modal from './Modal'
import { LIMITS, clean, isValid, nameError, emailError, newPasswordError } from '../validation'

export default function Login({ initialMode = 'login', onBack }) {
  const { signIn, signUp, error: storeError, clearError } = useStore()
  const [mode, setMode] = useState(initialMode)
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((x) => ({ ...x, [k]: '' }))
  }

  const switchMode = (m) => {
    setMode(m)
    setErrors({})
    setError('')
    setInfo('')
    setForm((f) => ({ ...f, password: '', confirm: '' }))
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    const email = form.email.trim().toLowerCase()
    const found =
      mode === 'login'
        ? { email: emailError(email), password: form.password ? '' : 'Enter your password.' }
        : {
            name: nameError(form.name),
            email: emailError(email),
            password: newPasswordError(form.password),
            confirm: form.confirm === form.password ? '' : 'Passwords do not match.',
          }
    setErrors(found)
    if (!isValid(found)) return

    setBusy(true)
    if (mode === 'login') {
      const res = await signIn(email, form.password)
      if (res.error) setError(res.error)
    } else {
      const res = await signUp(clean(form.name), email, form.password)
      if (res.error) setError(res.error)
      else if (res.needsConfirm) {
        switchMode('login')
        setInfo('Account created! Check your email to confirm it, then log in.')
      }
    }
    setBusy(false)
  }

  return (
    <div className="auth-page">
      <aside className="auth-side" aria-hidden="true">
        <Brand className="on-dark" />
        <div className="auth-side-text">
          <h2>
            Good care for every <em>wag</em>, <em className="coral">purr</em> and chirp.
          </h2>
          <ul>
            <li>Book a vet visit in a few taps</li>
            <li>Order supplies for pickup or delivery</li>
            <li>See live stock before you buy</li>
          </ul>
        </div>
        <Paw className="auth-side-paw" />
        <Paw className="auth-side-paw small" />
      </aside>

      <main className="auth-main">
      <div className="login-card">
        {onBack && (
          <button type="button" className="link login-back" onClick={onBack}>
            ← Back to home
          </button>
        )}
        <div className="auth-head">
          <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p className="muted">
            {mode === 'login'
              ? 'Log in to book visits, shop and track your orders.'
              : 'It takes a minute. New accounts are customer accounts.'}
          </p>
        </div>

        <div className="tabs">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')} type="button">
            Log in
          </button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => switchMode('register')} type="button">
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="form" noValidate>
          {mode === 'register' && (
            <label>
              Full name
              <input value={form.name} maxLength={LIMITS.nameMax} onChange={(e) => set('name', e.target.value)} />
              <FieldError>{errors.name}</FieldError>
            </label>
          )}
          <label>
            Email
            <input type="email" value={form.email} maxLength={254} onChange={(e) => set('email', e.target.value)} />
            <FieldError>{errors.email}</FieldError>
          </label>
          <label>
            Password
            <PasswordInput value={form.password} onChange={(e) => set('password', e.target.value)} />
            <FieldError>{errors.password}</FieldError>
          </label>
          {mode === 'register' && (
            <label>
              Confirm password
              <PasswordInput value={form.confirm} onChange={(e) => set('confirm', e.target.value)} />
              <FieldError>{errors.confirm}</FieldError>
            </label>
          )}
          {(error || storeError) && (
            <Modal
              type="bad"
              onClose={() => {
                setError('')
                clearError()
              }}
            >
              {error || storeError}
            </Modal>
          )}
          {info && <Modal onClose={() => setInfo('')}>{info}</Modal>}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create customer account'}
          </button>
        </form>

        <p className="muted small center">
          New accounts are customers. An admin can promote an account to staff or admin.
        </p>
      </div>
      </main>
    </div>
  )
}
