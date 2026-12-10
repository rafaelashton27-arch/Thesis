import { useEffect, useState } from 'react'
import { useStore } from './store'
import Login from './components/Login'
import Booking from './pages/Booking'
import Shop from './pages/Shop'
import MyOrders from './pages/MyOrders'
import ManageAppointments from './pages/ManageAppointments'
import ManageOrders from './pages/ManageOrders'
import Refunds from './pages/Refunds'
import Feedback from './pages/Feedback'
import Stock from './pages/Stock'
import Dashboard from './pages/Dashboard'
import Vets from './pages/Vets'
import Users from './pages/Users'
import Notifications from './components/Notifications'

const NAV = {
  customer: [
    ['book', 'Book Appointment'],
    ['shop', 'Pet Shop'],
    ['myorders', 'My Orders'],
  ],
  staff: [
    ['appointments', 'Appointments'],
    ['orders', 'Orders'],
    ['refunds', 'Refunds'],
    ['feedback', 'Feedback'],
    ['stock', 'Stock'],
  ],
  admin: [
    ['dashboard', 'Dashboard'],
    ['appointments', 'Appointments'],
    ['orders', 'Orders'],
    ['refunds', 'Refunds'],
    ['feedback', 'Feedback'],
    ['stock', 'Products & Stock'],
    ['vets', 'Veterinarians'],
    ['users', 'Users'],
  ],
}

function SetupNeeded() {
  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-brand">🐾 VetCare</div>
        <div className="alert bad">Supabase is not connected yet.</div>
        <ol className="small" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
          <li>
            Open the <code>.env</code> file in the project folder.
          </li>
          <li>
            Replace <code>PASTE_YOUR_ANON_KEY_HERE</code> with your Supabase anon / publishable key.
          </li>
          <li>Stop the dev server and run <code>npm run dev</code> again.</li>
        </ol>
      </div>
    </div>
  )
}

export default function App() {
  const { state, user, loading, error, clearError, signOut, isConfigured } = useStore()
  const [page, setPage] = useState(null)
  const [cart, setCart] = useState([])

  // Land on the first page of the role whenever someone logs in or their role changes.
  useEffect(() => {
    setPage(user ? NAV[user.role][0][0] : null)
  }, [user?.id, user?.role])

  if (!isConfigured) return <SetupNeeded />
  if (loading)
    return (
      <div className="login-wrap">
        <p className="muted">Loading...</p>
      </div>
    )
  if (!user) return <Login />

  const logout = () => {
    setCart([])
    signOut()
  }

  const nav = NAV[user.role]
  const current = nav.some(([key]) => key === page) ? page : nav[0][0]
  const pendingRefunds = state.refunds.filter((r) => r.status === 'Pending').length

  const renderPage = () => {
    switch (current) {
      case 'book':
        return <Booking />
      case 'shop':
        return <Shop cart={cart} setCart={setCart} goToOrders={() => setPage('myorders')} />
      case 'myorders':
        return <MyOrders />
      case 'appointments':
        return <ManageAppointments />
      case 'orders':
        return <ManageOrders />
      case 'refunds':
        return <Refunds />
      case 'feedback':
        return <Feedback />
      case 'stock':
        return <Stock />
      case 'dashboard':
        return <Dashboard goTo={setPage} />
      case 'vets':
        return <Vets />
      case 'users':
        return <Users />
      default:
        return null
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">🐾 VetCare</div>
        <div className="topbar-right">
          <Notifications user={user} state={state} goTo={setPage} />
          <span className="live" title="Stock updates instantly for everyone">
            <i /> Live stock
          </span>
          <span className="user">
            {user.name} <span className={`role role-${user.role}`}>{user.role}</span>
          </span>
          <button className="btn small" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <div className="body">
        <nav className="sidebar">
          {nav.map(([key, label]) => (
            <button key={key} className={current === key ? 'active' : ''} onClick={() => setPage(key)}>
              {label}
              {key === 'shop' && cart.length > 0 && (
                <span className="count">{cart.reduce((n, i) => n + i.qty, 0)}</span>
              )}
              {key === 'refunds' && pendingRefunds > 0 && <span className="count">{pendingRefunds}</span>}
            </button>
          ))}
        </nav>
        <main className="content">
          {error && (
            <div className="alert bad" style={{ marginBottom: 16 }}>
              {error}{' '}
              <button className="link" onClick={clearError}>
                Dismiss
              </button>
            </div>
          )}
          {renderPage()}
        </main>
      </div>
    </div>
  )
}
