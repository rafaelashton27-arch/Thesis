import { useState } from 'react'
import { stockStatus } from '../utils'

const STATUS_CLASS = {
  Pending: 'warn',
  Confirmed: 'info',
  Preparing: 'info',
  'Ready for Pickup': 'info',
  'Out for Delivery': 'info',
  Completed: 'ok',
  Cancelled: 'bad',
  Refunded: 'bad',
  Approved: 'ok',
  Rejected: 'bad',
}

export function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_CLASS[status] || ''}`}>{status}</span>
}

export function StockBadge({ product }) {
  const s = stockStatus(product)
  const label = s === 'out' ? 'Out of stock' : s === 'low' ? 'Low stock' : 'In stock'
  const cls = s === 'out' ? 'bad' : s === 'low' ? 'warn' : 'ok'
  return <span className={`badge ${cls}`}>{label}</span>
}

export function Stat({ label, value, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

export function FieldError({ children }) {
  return children ? (
    <span className="field-error" role="alert">
      {children}
    </span>
  ) : null
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

// Sidebar icons (24px line icons, drawn in the text colour)
const NAV_PATHS = {
  dashboard: ['M3 3h7v9H3z', 'M14 3h7v5h-7z', 'M14 12h7v9h-7z', 'M3 16h7v5H3z'],
  appointments: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
  book: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M12 14v4', 'M10 16h4', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
  orders: ['M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2', 'M9 3h6v4H9z', 'M9 12h6', 'M9 16h4'],
  myorders: ['M21 8 12 3 3 8v8l9 5 9-5z', 'M3 8l9 5 9-5', 'M12 13v8'],
  shop: ['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
  stock: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M3 14h7v7H3z', 'M14 14h7v7h-7z'],
  refunds: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5', 'M12 7v10', 'M15 9.5c0-1-1.3-1.8-3-1.8s-3 .8-3 1.8 1.3 1.6 3 2 3 1 3 2-1.3 1.8-3 1.8-3-.8-3-1.8'],
  pets: ['M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z'],
  feedback: ['M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
}

export function NavIcon({ name }) {
  return (
    <svg
      className="nav-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {(NAV_PATHS[name] || []).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

// Password box with its own Show/Hide button. It stays visible after the box loses focus
// (Edge's built-in eye button disappears then, so it is hidden in index.css).
export function PasswordInput(props) {
  const [shown, setShown] = useState(false)
  return (
    <div className="password-field">
      <input {...props} type={shown ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        aria-label={shown ? 'Hide password' : 'Show password'}
        aria-pressed={shown}
        title={shown ? 'Hide password' : 'Show password'}
        onClick={() => setShown((s) => !s)}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  )
}

// A box for amounts and quantities. Letters, minus signs and extra decimals are refused as they are
// typed or pasted, so only plain numbers (with up to `decimals` decimal places) ever get in.
export function NumberInput({ value, onChange, decimals = 0, max, ...props }) {
  const pattern = decimals > 0 ? new RegExp(String.raw`^\d*(\.\d{0,${decimals}})?$`) : /^\d*$/
  return (
    <input
      {...props}
      type="text"
      inputMode={decimals > 0 ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={value}
      onChange={(e) => {
        const next = e.target.value.replace(/\s/g, '')
        if (!pattern.test(next)) return // a letter, sign or extra decimal: keep the old value
        if (max != null && next !== '' && Number(next) > max) return
        onChange(next)
      }}
    />
  )
}

// Filled paw print: the VetCare mark (logo badge, landing page, login screen)
export function Paw({ className, style }) {
  return (
    <svg className={className} style={style} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
      <ellipse cx="14" cy="26" rx="6" ry="8" transform="rotate(-20 14 26)" />
      <ellipse cx="25" cy="14" rx="6" ry="8.5" transform="rotate(-8 25 14)" />
      <ellipse cx="39" cy="14" rx="6" ry="8.5" transform="rotate(8 39 14)" />
      <ellipse cx="50" cy="26" rx="6" ry="8" transform="rotate(20 50 26)" />
      <path d="M32 30c-7 0-15 9-15 17 0 5 4 8 9 7 2.5-.4 4-1.5 6-1.5s3.5 1.1 6 1.5c5 1 9-2 9-7 0-8-8-17-15-17z" />
    </svg>
  )
}

// VetCare wordmark: paw in a teal circle + name
export function Brand({ className = '' }) {
  return (
    <div className={`brand ${className}`}>
      <span className="brand-badge"><Paw className="brand-paw" /></span>
      VetCare
    </div>
  )
}
