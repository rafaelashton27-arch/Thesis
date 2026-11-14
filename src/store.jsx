import { createContext, useContext, useEffect, useMemo, useReducer } from 'react'
import { seed } from './data/seed'

const DB_KEY = 'vetcare-db-v1'
const SESSION_KEY = 'vetcare-session-v1'
const DB_FIELDS = ['users', 'products', 'appointments', 'orders']

const pickDb = (s) => ({
  users: s.users,
  products: s.products,
  appointments: s.appointments,
  orders: s.orders,
})

const loadDb = () => {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (DB_FIELDS.every((k) => Array.isArray(parsed[k]))) return parsed
    }
  } catch {
    /* fall through to seed */
  }
  return seed
}

const loadSession = () => {
  try {
    return sessionStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

const init = () => ({ ...loadDb(), currentUserId: loadSession() })

function reducer(state, a) {
  switch (a.type) {
    // --- sync / session ---
    case 'SYNC':
      return { ...state, ...a.db }
    case 'LOGIN':
      return { ...state, currentUserId: a.userId }
    case 'LOGOUT':
      return { ...state, currentUserId: null }
    case 'RESET':
      return { ...seed, currentUserId: null }
    case 'REGISTER':
      return { ...state, users: [...state.users, a.user], currentUserId: a.user.id }

    // --- appointments ---
    case 'BOOK':
      return { ...state, appointments: [a.appointment, ...state.appointments] }
    case 'SET_APPT_STATUS':
      return {
        ...state,
        appointments: state.appointments.map((x) => (x.id === a.id ? { ...x, status: a.status } : x)),
      }

    // --- orders (stock is deducted on placement, restored on cancellation) ---
    case 'PLACE_ORDER': {
      const enough = a.order.items.every((i) => {
        const p = state.products.find((p) => p.id === i.productId)
        return p && p.stock >= i.qty
      })
      if (!enough) return state
      const products = state.products.map((p) => {
        const it = a.order.items.find((i) => i.productId === p.id)
        return it ? { ...p, stock: p.stock - it.qty } : p
      })
      return { ...state, products, orders: [a.order, ...state.orders] }
    }
    case 'SET_ORDER_STATUS': {
      const order = state.orders.find((o) => o.id === a.id)
      if (!order) return state
      let products = state.products
      if (a.status === 'Cancelled' && order.status !== 'Cancelled') {
        products = products.map((p) => {
          const it = order.items.find((i) => i.productId === p.id)
          return it ? { ...p, stock: p.stock + it.qty } : p
        })
      }
      return {
        ...state,
        products,
        orders: state.orders.map((o) => (o.id === a.id ? { ...o, status: a.status } : o)),
      }
    }

    // --- products / stock ---
    case 'ADJUST_STOCK':
      return {
        ...state,
        products: state.products.map((p) =>
          p.id === a.id ? { ...p, stock: Math.max(0, p.stock + a.delta) } : p
        ),
      }
    case 'SAVE_PRODUCT': {
      const exists = state.products.some((p) => p.id === a.product.id)
      return {
        ...state,
        products: exists
          ? state.products.map((p) => (p.id === a.product.id ? a.product : p))
          : [...state.products, a.product],
      }
    }
    case 'DELETE_PRODUCT':
      return { ...state, products: state.products.filter((p) => p.id !== a.id) }

    // --- users ---
    case 'SAVE_USER': {
      const exists = state.users.some((u) => u.id === a.user.id)
      return {
        ...state,
        users: exists
          ? state.users.map((u) => (u.id === a.user.id ? a.user : u))
          : [...state.users, a.user],
      }
    }
    case 'DELETE_USER':
      return { ...state, users: state.users.filter((u) => u.id !== a.id) }

    default:
      return state
  }
}

const StoreContext = createContext(null)

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, init)

  // Persist shared data (localStorage) so every browser tab sees the same stock.
  useEffect(() => {
    const json = JSON.stringify(pickDb(state))
    try {
      if (localStorage.getItem(DB_KEY) !== json) localStorage.setItem(DB_KEY, json)
    } catch {
      /* storage full / blocked: prototype keeps working in memory */
    }
  }, [state.users, state.products, state.appointments, state.orders])

  // Session is per-tab, so you can be admin in one tab and customer in another.
  useEffect(() => {
    try {
      if (state.currentUserId) sessionStorage.setItem(SESSION_KEY, state.currentUserId)
      else sessionStorage.removeItem(SESSION_KEY)
    } catch {
      /* ignore */
    }
  }, [state.currentUserId])

  // "Real-time" stock: when another tab changes the data, pull it in right away.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === DB_KEY && e.newValue) {
        try {
          dispatch({ type: 'SYNC', db: JSON.parse(e.newValue) })
        } catch {
          /* ignore bad data */
        }
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const user = state.users.find((u) => u.id === state.currentUserId) || null
  const value = useMemo(() => ({ state, dispatch, user }), [state, user])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export const useStore = () => useContext(StoreContext)
