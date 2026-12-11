import { lazy, Suspense, useEffect, useState } from 'react'
import { useStore } from './store'
import Login from './components/Login'
import Landing from './components/Landing'
import Modal from './components/Modal'
import Notifications from './components/Notifications'
import { useConfirm } from './components/Confirm'
import { Brand, NavIcon } from './components/ui'
import { PageSkeleton } from './components/Skeletons'

// each tab is its own file, downloaded the first time it is opened;
// its skeleton shows meanwhile (and while the data is still loading after login)
const Booking = lazy(() => import('./pages/Booking'))
const Shop = lazy(() => import('./pages/Shop'))
const MyOrders = lazy(() => import('./pages/MyOrders'))
const Pets = lazy(() => import('./pages/Pets'))
const ManageAppointments = lazy(() => import('./pages/ManageAppointments'))
const ManageOrders = lazy(() => import('./pages/ManageOrders'))
const Refunds = lazy(() => import('./pages/Refunds'))
const Feedback = lazy(() => import('./pages/Feedback'))
const Stock = lazy(() => import('./pages/Stock'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Users = lazy(() => import('./pages/Users'))

const NAV = {
  customer: [
    ['book', 'Book Appointment'],
    ['shop', 'Pet Shop'],
    ['myorders', 'My Orders'],
    ['pets', 'My Pets'],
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
    ['users', 'Users'],
  ],
}

const pageKey = (userId) => `vetcare-page-${userId}`

function SetupNeeded() {
  return (
    <div className="login-wrap">
      <div className="login-card">
        <Brand className="login-brand" />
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
  const { user, loading, dataLoading, error, clearError, signOut, isConfigured } = useStore()
  const [page, setPage] = useState(null)
  const [cart, setCart] = useState([])
  const [auth, setAuth] = useState(null) // null = landing page, 'login' / 'register' = login card
  const ask = useConfirm()

  // After a login, reload or role change: reopen the last page this user had open in this tab,
  // if their role can still see it; otherwise land on the role's first page.
  useEffect(() => {
    if (!user) return setPage(null)
    const saved = sessionStorage.getItem(pageKey(user.id))
    setPage(NAV[user.role].some(([key]) => key === saved) ? saved : NAV[user.role][0][0])
  }, [user?.id, user?.role])

  // remember the open page (per user, per browser tab) so a reload stays on it
  useEffect(() => {
    if (user && page) sessionStorage.setItem(pageKey(user.id), page)
  }, [user?.id, page])

  if (!isConfigured) return <SetupNeeded />
  if (loading) return <div className="login-wrap"><p className="muted">Loading...</p></div>
  if (!user) {
    return auth ? (
      <Login initialMode={auth} onBack={() => setAuth(null)} />
    ) : (
      <Landing onLogin={() => setAuth('login')} onSignup={() => setAuth('register')} />
    )
  }

  const logout = async () => {
    const items = cart.reduce((n, i) => n + i.qty, 0)
    const ok = await ask({
      message: items
        ? `Log out? The ${items} item${items === 1 ? '' : 's'} in your cart will be removed.`
        : 'Log out of VetCare?',
      yes: 'Log out',
      no: 'Stay logged in',
    })
    if (!ok) return
    setCart([])
    signOut()
  }

  const nav = NAV[user.role]
  const current = nav.some(([key]) => key === page) ? page : nav[0][0]

  // which page a notification opens, per role
  const openNotification = (kind) => {
    const pages =
      user.role === 'customer'
        ? { appointment: 'book', order: 'myorders', refund: 'myorders' }
        : { appointment: 'appointments', order: 'orders', stock: 'stock', refund: 'refunds' }
    if (pages[kind]) setPage(pages[kind])
  }

  const renderPage = () => {
    switch (current) {
      case 'book':
        return <Booking />
      case 'shop':
        return <Shop cart={cart} setCart={setCart} goToOrders={() => setPage('myorders')} />
      case 'myorders':
        return <MyOrders />
      case 'pets':
        return <Pets />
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
      case 'users':
        return <Users />
      default:
        return null
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <Brand />
        <div className="topbar-right">
          <Notifications goTo={openNotification} />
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
              <NavIcon name={key} />
              <span>{label}</span>
              {key === 'shop' && cart.length > 0 && (
                <span className="count">{cart.reduce((n, i) => n + i.qty, 0)}</span>
              )}
            </button>
          ))}
        </nav>
        <main className="content">
          {error && (
            <Modal type="bad" onClose={clearError}>
              {error}
            </Modal>
          )}
          {/* key: a tab opened for the first time shows its own skeleton, not the previous tab */}
          {dataLoading ? (
            <PageSkeleton page={current} role={user.role} />
          ) : (
            <Suspense key={current} fallback={<PageSkeleton page={current} role={user.role} />}>
              {renderPage()}
            </Suspense>
          )}
        </main>
      </div>
    </div>
  )
}
