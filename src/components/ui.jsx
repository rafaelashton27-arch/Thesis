import { stockStatus } from '../utils'

const STATUS_CLASS = {
  Pending: 'warn',
  Confirmed: 'info',
  Preparing: 'info',
  'Ready for Pickup': 'info',
  'Out for Delivery': 'info',
  Completed: 'ok',
  Cancelled: 'bad',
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
