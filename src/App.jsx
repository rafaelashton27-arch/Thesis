import { useEffect, useState } from 'react'
import { useStore } from './store'
import Login from './components/Login'
import Booking from './pages/Booking'
import Shop from './pages/Shop'
import MyOrders from './pages/MyOrders'
import ManageAppointments from './pages/ManageAppointments'
import ManageOrders from './pages/ManageOrders'
import Stock from './pages/Stock'
import Dashboard from './pages/Dashboard'
import Users from './pages/Users'

const NAV = {
  customer: [
    ['book', 'Book Appointment'],
    ['shop', 'Pet Shop'],
    ['myorders', 'My Orders'],
  ],
  staff: [
    ['appointments', 'Appointments'],
    ['orders', 'Orders'],
    ['stock', 'Stock'],
  ],
  admin: [
    ['dashboard', 'Dashboard'],
    ['appointments', 'Appointments'],
    ['orders', 'Orders'],
    ['stock', 'Products & Stock'],
    ['users', 'Users'],
  ],
}

export default function App() {
  const { user, dispatch } = useStore()
  const [page, setPage] = useState(null)
  const [cart, setCart] = useState([])

  // Land on the first page of the role whenever someone logs in.
  useEffect(() => {
    setPage(user ? NAV[user.role][0][0] : null)
  }, [user?.id])

  if (!user) return <Login />

  const logout = () => {
    setCart([])
    dispatch({ type: 'LOGOUT' })
  }

  const current = page || NAV[user.role][0][0]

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
      case 'stock':
        return <Stock />
      case 'dashboard':
        return <Dashboard goTo={setPage} />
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
          <span className="live" title="Stock updates instantly across open tabs">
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
          {NAV[user.role].map(([key, label]) => (
            <button key={key} className={current === key ? 'active' : ''} onClick={() => setPage(key)}>
              {label}
              {key === 'shop' && cart.length > 0 && (
                <span className="count">{cart.reduce((n, i) => n + i.qty, 0)}</span>
              )}
            </button>
          ))}
          {user.role === 'admin' && (
            <button
              className="reset"
              onClick={() => {
                if (confirm('Reset all demo data back to the starting sample data?')) dispatch({ type: 'RESET' })
              }}
            >
              Reset demo data
            </button>
          )}
        </nav>
        <main className="content">{renderPage()}</main>
      </div>
    </div>
  )
}
