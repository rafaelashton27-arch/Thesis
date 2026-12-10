// Loading placeholders, one per tab. Each one is laid out with the same classes as its page
// (page header, cards, tables, lists), so nothing jumps when the real content arrives.
// Text that never changes (titles, labels, column names) is shown as it is; data is drawn as grey bars.
import { PageHeader } from './ui'
import { CANCEL_HOURS_BEFORE, SLOTS } from '../data/seed'

const range = (n) => Array.from({ length: n }, (_, i) => i)

// one grey bar; width and height accept any CSS length
export function Sk({ w = '100%', h = 12, r, className = '', style }) {
  return <span className={`sk ${className}`} style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden="true" />
}

// wraps a skeleton so screen readers hear "Loading" once instead of the grey bars
function Loading({ label, children }) {
  return (
    <div className="sk-page" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading {label}…</span>
      {children}
    </div>
  )
}

// the search box + filter controls in a page header
function HeaderControls({ search = true, selects = 1, buttons = [] }) {
  return (
    <div className="row">
      {search && <Sk className="sk-input" w={260} h={38} />}
      {range(selects).map((i) => (
        <Sk key={i} className="sk-input" w={140} h={38} />
      ))}
      {buttons.map((w, i) => (
        <Sk key={i} w={w} h={36} r={8} />
      ))}
    </div>
  )
}

// a table with the page's real column names and grey bars for the rows
function SkTable({ columns, rows = 6, cells }) {
  return (
    <div className="card table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {range(rows).map((r) => (
            <tr key={r}>
              {columns.map((c, i) => (
                <td key={c}>{cells[i](r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// cell shapes reused across tables
const text = (w) => () => <Sk w={w} h={13} />
const twoLines = (w1, w2) => () => (
  <>
    <Sk w={w1} h={13} />
    <Sk w={w2} h={10} style={{ marginTop: 6 }} />
  </>
)
const badge = () => <Sk w={74} h={22} r={999} />
const button = (w) => () => <Sk w={w} h={30} r={8} />
const buttons = (...ws) => () => (
  <div className="row">
    {ws.map((w, i) => (
      <Sk key={i} w={w} h={30} r={8} />
    ))}
  </div>
)
// slight width changes per row, so the table does not look like a grid of identical bars
const vary = (base) => (r) => <Sk w={`${base - ((r * 13) % 25)}%`} h={13} />

// ---------- admin ----------
export function DashboardSkeleton() {
  return (
    <Loading label="dashboard">
      <PageHeader title="Admin Dashboard" subtitle="Clinic and shop activity at a glance." />
      <div className="stats">
        {['Appointments today', 'Awaiting confirmation', 'Open orders', 'Low / out of stock', 'Completed sales', 'Registered customers'].map(
          (label) => (
            <div className="stat" key={label}>
              <div className="stat-label">{label}</div>
              <Sk w="45%" h={26} />
            </div>
          )
        )}
      </div>
      <div className="grid two">
        {[
          ['Needs restocking', 'Manage stock'],
          ['Recent orders', 'View all'],
        ].map(([title, link], card) => (
          <div className="card" key={title}>
            <div className="card-head">
              <h2>{title}</h2>
              <span className="link">{link}</span>
            </div>
            <div className="list">
              {card === 0 && (
                <div className="list-item restock-row list-head">
                  <span>Product</span>
                  <span>Left</span>
                  <span>Reorder at</span>
                </div>
              )}
              {range(5).map((i) => (
                <div className={`list-item ${card === 0 ? 'restock-row' : 'order-row'}`} key={i}>
                  <div>
                    <Sk w={`${70 - ((i * 11) % 30)}%`} h={13} />
                    {card === 1 && <Sk w="40%" h={10} style={{ marginTop: 6 }} />}
                  </div>
                  <Sk w={card === 0 ? 28 : 74} h={card === 0 ? 13 : 22} r={card === 0 ? undefined : 999} style={{ justifySelf: 'end' }} />
                  <Sk w={card === 0 ? 28 : 70} h={13} style={{ justifySelf: 'end' }} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Loading>
  )
}

export function UsersSkeleton() {
  return (
    <Loading label="users">
      <PageHeader
        title="User Management"
        subtitle="Add accounts, change roles, or deactivate accounts that should no longer have access."
      >
        <HeaderControls selects={0} buttons={[110]} />
      </PageHeader>
      <SkTable
        columns={['Name', 'Email', 'Role', 'Change role', 'Status', 'Account']}
        cells={[vary(80), vary(90), badge, button(120), badge, button(96)]}
      />
    </Loading>
  )
}

// ---------- admin + staff ----------
export function AppointmentsSkeleton({ canManage }) {
  const columns = ['ID', 'Customer', 'Pet', 'Service', 'Vet', 'Schedule', 'Status']
  const cells = [text(64), vary(80), twoLines('70%', '45%'), vary(85), vary(80), twoLines(86, 56), badge]
  if (canManage) {
    columns.push('Update')
    cells.push(button(130))
  }
  return (
    <Loading label="appointments">
      <PageHeader
        title="Appointments"
        subtitle={
          canManage
            ? 'Confirm, complete or cancel customer bookings.'
            : 'Track customer appointments. Appointment status is updated by staff.'
        }
      >
        <HeaderControls />
      </PageHeader>
      <SkTable columns={columns} cells={cells} />
    </Loading>
  )
}

export function OrdersSkeleton({ canManage, canArchive }) {
  const columns = ['Order', 'Customer', 'Items', 'Type', 'Total', 'Status']
  const cells = [twoLines(70, 96), twoLines('75%', '55%'), twoLines('85%', '60%'), twoLines(60, '70%'), text(70), badge]
  if (canManage) {
    columns.push('Update')
    cells.push(button(140))
  } else if (canArchive) {
    columns.push('Archive')
    cells.push(button(76))
  }
  return (
    <Loading label="orders">
      <PageHeader
        title="Orders"
        subtitle={
          canManage
            ? 'Prepare orders and update delivery or pickup progress. Cancelling restores stock.'
            : 'View all orders and their progress. Order status is updated by staff.'
        }
      >
        <HeaderControls />
      </PageHeader>
      {canArchive && (
        <div className="tabs view-tabs" aria-hidden="true">
          <button type="button" className="active" tabIndex={-1}>
            Active <Sk w={22} h={16} r={999} className="sk-on-primary" />
          </button>
          <button type="button" tabIndex={-1}>
            Archived <Sk w={22} h={16} r={999} />
          </button>
        </div>
      )}
      <SkTable columns={columns} cells={cells} />
    </Loading>
  )
}

export function StockSkeleton({ isAdmin }) {
  const columns = ['Product', 'Category', 'Price', 'In stock', 'Reorder at', 'Status', 'Adjust']
  const cells = [vary(85), vary(70), text(64), text(28), text(22), badge, buttons(34, 34, 40)]
  if (isAdmin) {
    columns.push('Manage')
    cells.push(buttons(48, 60))
  }
  return (
    <Loading label="stock">
      <PageHeader
        title={isAdmin ? 'Products & Stock' : 'Stock Monitoring'}
        subtitle="Quantities update immediately when customers order or staff adjust stock."
      >
        <div className="row">
          <Sk className="sk-input" w={260} h={38} />
          <Sk className="sk-input" w={150} h={38} />
          <Sk w={120} h={18} />
          {isAdmin && (
            <>
              <Sk w={104} h={36} r={8} />
              <Sk w={120} h={36} r={8} />
            </>
          )}
        </div>
      </PageHeader>
      <SkTable columns={columns} rows={8} cells={cells} />
    </Loading>
  )
}

// ---------- customer ----------
export function BookingSkeleton() {
  const field = (label, h = 38) => (
    <label key={label}>
      {label}
      <Sk className="sk-input" h={h} />
    </label>
  )
  return (
    <Loading label="booking">
      <PageHeader
        title="Book a Vet Appointment"
        subtitle={`Pick a service, a veterinarian and an open time slot. You can cancel up to ${CANCEL_HOURS_BEFORE} hours before your appointment.`}
      />
      <div className="grid two">
        <div className="card form">
          <div className="row">
            {field('Pet name')}
            {field('Pet type')}
          </div>
          {field('Service')}
          <div className="row">
            {field('Veterinarian')}
            {field('Date')}
          </div>
          <div>
            <div className="label-text">Time slot</div>
            <div className="slots">
              {SLOTS.map((t) => (
                <Sk key={t} w={84} h={38} r={8} />
              ))}
            </div>
          </div>
          {field('Notes (optional)', 60)}
          <Sk w="100%" h={40} r={8} />
        </div>
        <div className="card">
          <div className="card-head">
            <h2>My appointments</h2>
            <Sk className="sk-input" w={220} h={32} />
          </div>
          <div className="list">
            {range(4).map((i) => (
              <div className="list-item" key={i}>
                <div style={{ flex: 1 }}>
                  <Sk w={`${55 - ((i * 9) % 20)}%`} h={14} />
                  <Sk w="65%" h={11} style={{ marginTop: 6 }} />
                  <Sk w="45%" h={10} style={{ marginTop: 6 }} />
                </div>
                <Sk w={74} h={22} r={999} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Loading>
  )
}

export function ShopSkeleton() {
  return (
    <Loading label="pet shop">
      <div className="grid shop">
        <div>
          <PageHeader title="Pet Shop" subtitle="Stock updates as you add to cart. Items are reserved once you place the order." />
          <div className="toolbar">
            <Sk className="sk-input" h={38} />
            <div className="chips">
              {[34, 52, 60, 58, 72, 90].map((w, i) => (
                <Sk key={i} w={w} h={30} r={16} />
              ))}
            </div>
          </div>
          <div className="products">
            {range(8).map((i) => (
              <div className="product" key={i}>
                <Sk className="product-img" h={70} r={8} />
                <Sk w={`${80 - ((i * 13) % 30)}%`} h={14} />
                <Sk w="45%" h={11} />
                <div className="product-row">
                  <Sk w={64} h={14} />
                  <Sk w={60} h={20} r={999} />
                </div>
                <Sk w="50%" h={10} />
                <Sk w="100%" h={30} r={8} />
              </div>
            ))}
          </div>
        </div>
        <aside className="card cart">
          <div className="cart-head">
            <h2>Your cart</h2>
          </div>
          <div className="cart-items">
            {range(2).map((i) => (
              <div className="list-item" key={i}>
                <div style={{ flex: 1 }}>
                  <Sk w="70%" h={13} />
                  <Sk w="40%" h={10} style={{ marginTop: 6 }} />
                </div>
                <Sk w={90} h={30} r={8} />
              </div>
            ))}
          </div>
          <div className="form cart-checkout">
            <Sk w="45%" h={12} />
            <Sk w="100%" h={36} r={8} />
            <Sk w="100%" h={36} r={8} />
            <Sk w="60%" h={12} />
          </div>
          <div className="cart-footer">
            <div className="totals">
              {range(3).map((i) => (
                <div className="row" key={i} style={{ justifyContent: 'space-between' }}>
                  <Sk w={70} h={12} />
                  <Sk w={60} h={12} />
                </div>
              ))}
            </div>
            <Sk w="100%" h={40} r={8} />
          </div>
        </aside>
      </div>
    </Loading>
  )
}

export function MyOrdersSkeleton() {
  return (
    <Loading label="your orders">
      <PageHeader title="My Orders" subtitle="Track your pet supply orders. Once an order is completed you can rate it or request a refund.">
        <Sk className="sk-input" w={260} h={38} />
      </PageHeader>
      <div className="stack">
        {range(3).map((i) => (
          <div className="card" key={i}>
            <div className="card-head">
              <Sk w={200} h={14} />
              <Sk w={84} h={22} r={999} />
            </div>
            <div className="list" style={{ marginBottom: 10 }}>
              {range(2).map((j) => (
                <div key={j} style={{ padding: '6px 0' }}>
                  <Sk w={`${50 - ((i + j) * 7) % 20}%`} h={13} />
                </div>
              ))}
            </div>
            <Sk w="40%" h={11} />
          </div>
        ))}
      </div>
    </Loading>
  )
}

// picks the skeleton for a tab key from App's NAV
// Refunds and Feedback tables
function SimpleTableSkeleton({ title, columns, label }) {
  return (
    <Loading label={label}>
      <PageHeader title={title}>
        <HeaderControls />
      </PageHeader>
      <SkTable columns={columns} cells={columns.map(() => () => <Sk w="70%" h={13} />)} />
    </Loading>
  )
}

export function PageSkeleton({ page, role }) {
  switch (page) {
    case 'dashboard':
      return <DashboardSkeleton />
    case 'users':
      return <UsersSkeleton />
    case 'appointments':
      return <AppointmentsSkeleton canManage={role === 'staff'} />
    case 'orders':
      return <OrdersSkeleton canManage={role === 'staff'} canArchive={role === 'admin'} />
    case 'stock':
      return <StockSkeleton isAdmin={role === 'admin'} />
    case 'book':
      return <BookingSkeleton />
    case 'shop':
      return <ShopSkeleton />
    case 'myorders':
      return <MyOrdersSkeleton />
    case 'refunds':
      return (
        <SimpleTableSkeleton
          title="Refund Requests"
          label="refund requests"
          columns={['Request', 'Order', 'Customer', 'Reason', 'Amount', 'Status', role === 'staff' ? 'Action' : 'Clinic reply']}
        />
      )
    case 'feedback':
      return (
        <SimpleTableSkeleton
          title="Customer Feedback"
          label="feedback"
          columns={['Order', 'Customer', 'Type', 'Rating', 'Comment', 'Date']}
        />
      )
    default:
      return null
  }
}
