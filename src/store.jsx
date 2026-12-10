import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isConfigured } from './supabaseClient'

// ---- map database rows (snake_case) to the shapes the pages use (camelCase) ----
const mapUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role })
const mapProduct = (p) => ({
  id: p.id,
  name: p.name,
  category: p.category,
  price: Number(p.price),
  stock: p.stock,
  reorderLevel: p.reorder_level,
})
const mapAppointment = (a) => ({
  id: a.id,
  customerId: a.customer_id,
  customerName: a.customer_name,
  petName: a.pet_name,
  petType: a.pet_type,
  service: a.service,
  vet: a.vet,
  date: a.appt_date,
  time: a.appt_time,
  notes: a.notes,
  status: a.status,
  createdAt: a.created_at,
})
const mapOrder = (o) => ({
  id: o.id,
  customerId: o.customer_id,
  customerName: o.customer_name,
  fulfillment: o.fulfillment,
  address: o.address,
  contact: o.contact,
  payment: o.payment,
  subtotal: Number(o.subtotal),
  fee: Number(o.fee),
  total: Number(o.total),
  status: o.status,
  createdAt: o.created_at,
  items: (o.order_items || []).map((i) => ({
    productId: i.product_id || i.id,
    name: i.name,
    price: Number(i.price),
    qty: i.qty,
  })),
})

const mapVet = (v) => ({
  id: v.id,
  name: v.name,
  specialty: v.specialty,
  schedule: v.schedule,
  bio: v.bio,
  active: v.active,
})
const mapFeedback = (f) => ({
  id: f.id,
  orderId: f.order_id,
  customerId: f.customer_id,
  rating: f.rating,
  comment: f.comment,
  createdAt: f.created_at,
})
const mapRefund = (r) => ({
  id: r.id,
  orderId: r.order_id,
  customerId: r.customer_id,
  customerName: r.customer_name,
  reason: r.reason,
  amount: Number(r.amount),
  status: r.status,
  staffNote: r.staff_note,
  createdAt: r.created_at,
  resolvedAt: r.resolved_at,
})

const EMPTY = { users: [], products: [], appointments: [], orders: [], vets: [], feedback: [], refunds: [] }

// Actions whose pages show their own error message (no top banner needed).
const HANDLED_BY_PAGE = new Set([
  'BOOK',
  'PLACE_ORDER',
  'SAVE_PRODUCT',
  'SAVE_VET',
  'SUBMIT_FEEDBACK',
  'REQUEST_REFUND',
])

const rpc = async (fn, args) => {
  const { data, error } = await supabase.rpc(fn, args)
  return error ? { error: error.message } : { id: data }
}

const StoreContext = createContext(null)

export function StoreProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(isConfigured)
  const [error, setError] = useState('')
  const timer = useRef(null)

  // ---------- load everything the current user is allowed to see ----------
  const refetch = useCallback(async () => {
    const [p, a, o, u, v, f, r] = await Promise.all([
      supabase.from('products').select('*').order('name'),
      supabase.from('appointments').select('*').order('created_at', { ascending: false }),
      supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at'),
      supabase.from('vets').select('*').order('name'),
      supabase.from('order_feedback').select('*').order('created_at', { ascending: false }),
      supabase.from('refund_requests').select('*').order('created_at', { ascending: false }),
    ])
    const err = p.error || a.error || o.error || u.error
    if (err) {
      setError(err.message)
      return
    }
    // The newer tables come from migration-2. If it has not been run yet, say so.
    if (v.error || f.error || r.error) {
      setError('Some new features need the latest SQL. Run supabase/migration-2-vets-feedback-refunds.sql in the Supabase SQL Editor.')
    }
    setData({
      products: p.data.map(mapProduct),
      appointments: a.data.map(mapAppointment),
      orders: o.data.map(mapOrder),
      users: u.data.map(mapUser),
      vets: v.error ? [] : v.data.map(mapVet),
      feedback: f.error ? [] : f.data.map(mapFeedback),
      refunds: r.error ? [] : r.data.map(mapRefund),
    })
  }, [])

  // ---------- auth session ----------
  useEffect(() => {
    if (!isConfigured) return
    let active = true
    supabase.auth.getSession().then(({ data: d }) => {
      if (!active) return
      setSession(d.session)
      if (!d.session) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      if (!s) {
        setProfile(null)
        setData(EMPTY)
        setLoading(false)
      }
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  // ---------- once logged in: load profile + data ----------
  const userId = session?.user?.id
  useEffect(() => {
    if (!userId) return
    let active = true
    setLoading(true)
    ;(async () => {
      const { data: prof, error: e } = await supabase.from('profiles').select('*').eq('id', userId).single()
      if (!active) return
      if (e) {
        setError('Could not load your profile: ' + e.message)
        setLoading(false)
        return
      }
      setProfile(mapUser(prof))
      await refetch()
      if (active) setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [userId, refetch])

  // ---------- real-time: any change in the database refreshes the screen ----------
  useEffect(() => {
    if (!userId) return
    const schedule = () => {
      clearTimeout(timer.current)
      timer.current = setTimeout(refetch, 250)
    }
    const channel = supabase.channel('vetcare-live')
    for (const table of [
      'products',
      'appointments',
      'orders',
      'order_items',
      'profiles',
      'vets',
      'order_feedback',
      'refund_requests',
    ]) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule)
    }
    channel.subscribe()
    return () => {
      clearTimeout(timer.current)
      supabase.removeChannel(channel)
    }
  }, [userId, refetch])

  // keep our own profile in sync (e.g. admin changed my role)
  useEffect(() => {
    if (!profile) return
    const me = data.users.find((u) => u.id === profile.id)
    if (me && (me.role !== profile.role || me.name !== profile.name)) setProfile(me)
  }, [data.users, profile])

  // ---------- actions ----------
  const perform = useCallback(
    async (a) => {
      switch (a.type) {
        case 'BOOK': {
          const b = a.appointment
          const { data: row, error: e } = await supabase
            .from('appointments')
            .insert({
              customer_id: profile.id,
              customer_name: profile.name,
              pet_name: b.petName,
              pet_type: b.petType,
              service: b.service,
              vet: b.vet,
              appt_date: b.date,
              appt_time: b.time,
              notes: b.notes,
            })
            .select('id')
            .single()
          if (e) {
            return { error: e.code === '23505' ? 'That slot was just taken. Pick another time.' : e.message }
          }
          return { id: row.id }
        }
        case 'SET_APPT_STATUS':
          return rpc('set_appointment_status', { p_id: a.id, p_status: a.status })
        case 'PLACE_ORDER': {
          const o = a.order
          return rpc('place_order', {
            p_items: o.items.map((i) => ({ product_id: i.productId, qty: i.qty })),
            p_fulfillment: o.fulfillment,
            p_address: o.address,
            p_contact: o.contact,
            p_payment: o.payment,
          })
        }
        case 'SET_ORDER_STATUS':
          return rpc('set_order_status', { p_id: a.id, p_status: a.status })
        case 'ADJUST_STOCK':
          return rpc('adjust_stock', { p_id: a.id, p_delta: a.delta })
        case 'SAVE_PRODUCT': {
          const p = a.product
          const row = {
            name: p.name,
            category: p.category,
            price: p.price,
            stock: p.stock,
            reorder_level: p.reorderLevel,
          }
          const { error: e } = p.id
            ? await supabase.from('products').update(row).eq('id', p.id)
            : await supabase.from('products').insert(row)
          return e ? { error: e.message } : {}
        }
        case 'DELETE_PRODUCT': {
          const { error: e } = await supabase.from('products').delete().eq('id', a.id)
          return e ? { error: e.message } : {}
        }
        case 'SAVE_VET': {
          const v = a.vet
          const row = {
            name: v.name,
            specialty: v.specialty,
            schedule: v.schedule,
            bio: v.bio,
            active: v.active,
          }
          const { error: e } = v.id
            ? await supabase.from('vets').update(row).eq('id', v.id)
            : await supabase.from('vets').insert(row)
          if (e) return { error: e.code === '23505' ? 'A vet with that name already exists.' : e.message }
          return {}
        }
        case 'DELETE_VET': {
          const { error: e } = await supabase.from('vets').delete().eq('id', a.id)
          return e ? { error: e.message } : {}
        }
        case 'SUBMIT_FEEDBACK':
          return rpc('submit_feedback', { p_order_id: a.orderId, p_rating: a.rating, p_comment: a.comment })
        case 'REQUEST_REFUND':
          return rpc('request_refund', { p_order_id: a.orderId, p_reason: a.reason })
        case 'RESOLVE_REFUND':
          return rpc('resolve_refund', { p_id: a.id, p_status: a.status, p_note: a.note })
        case 'SET_USER_ROLE': {
          const { error: e } = await supabase.from('profiles').update({ role: a.role }).eq('id', a.id)
          return e ? { error: e.message } : {}
        }
        default:
          return { error: 'Unknown action: ' + a.type }
      }
    },
    [profile]
  )

  // dispatch(action) -> Promise<{ error?, id? }>. Refreshes data after every change.
  const dispatch = useCallback(
    async (a) => {
      setError('')
      const res = (await perform(a)) || {}
      if (res.error && !HANDLED_BY_PAGE.has(a.type)) setError(res.error)
      await refetch()
      return res
    },
    [perform, refetch]
  )

  const signIn = useCallback(async (email, password) => {
    const { error: e } = await supabase.auth.signInWithPassword({ email, password })
    return { error: e?.message }
  }, [])

  const signUp = useCallback(async (name, email, password) => {
    const { data: d, error: e } = await supabase.auth.signUp({ email, password, options: { data: { name } } })
    if (e) return { error: e.message }
    return { needsConfirm: !d.session }
  }, [])

  const signOut = useCallback(() => supabase.auth.signOut(), [])
  const clearError = useCallback(() => setError(''), [])

  const value = useMemo(
    () => ({
      state: { ...data, currentUserId: profile?.id || null },
      dispatch,
      user: profile,
      loading,
      error,
      clearError,
      signIn,
      signUp,
      signOut,
      isConfigured,
    }),
    [data, profile, dispatch, loading, error, clearError, signIn, signUp, signOut]
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export const useStore = () => useContext(StoreContext)
