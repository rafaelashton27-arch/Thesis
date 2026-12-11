import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isConfigured, createSignupClient } from './supabaseClient'
import { CATEGORIES, SERVICES, VETS, SLOTS } from './data/seed'

// ---- map database rows (snake_case) to the shapes the pages use (camelCase) ----
// active is missing until supabase/updates.sql has been run, so treat that as active
const mapUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active !== false })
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
  petTypeOther: a.pet_type_other || '',
  service: a.service,
  vet: a.vet,
  date: a.appt_date,
  time: a.appt_time,
  notes: a.notes,
  status: a.status,
  cancelledBy: a.cancelled_by || '',
  petId: a.pet_id || null, // the pet's vet card (supabase/migration-4-pet-vet-cards.sql)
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
  cancelledBy: o.cancelled_by || '',
  createdAt: o.created_at,
  archivedAt: o.archived_at || null,
  items: (o.order_items || []).map((i) => ({
    productId: i.product_id || i.id,
    name: i.name,
    price: Number(i.price),
    qty: i.qty,
  })),
})

const mapFeedback = (f) => ({
  id: f.id,
  orderId: f.order_id,
  customerId: f.customer_id,
  rating: f.rating,
  comment: f.comment || '',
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
  staffNote: r.staff_note || '',
  // what went wrong, and how staff checked it (supabase/migration-3-refund-checks-order-steps.sql)
  issueType: r.issue_type || 'Other',
  verification: r.verification || null,
  verificationNote: r.verification_note || '',
  verifiedAt: r.verified_at || null,
  verifiedBy: r.verified_by || '',
  createdAt: r.created_at,
  resolvedAt: r.resolved_at,
})
// pet vet cards and what the vet recorded on them (supabase/migration-4-pet-vet-cards.sql)
const mapPet = (p) => ({
  id: p.id,
  customerId: p.customer_id,
  name: p.name,
  species: p.species,
  speciesOther: p.species_other || '',
  breed: p.breed || '',
  sex: p.sex || 'Unknown',
  color: p.color || '',
  birthDate: p.birth_date || '',
  weight: p.weight_kg == null ? null : Number(p.weight_kg),
  microchip: p.microchip_no || '',
  allergies: p.allergies || '',
  conditions: p.conditions || '',
  createdAt: p.created_at,
})
const mapPetRecord = (r) => ({
  id: r.id,
  petId: r.pet_id,
  appointmentId: r.appointment_id || null,
  kind: r.kind,
  title: r.title,
  givenOn: r.given_on,
  validUntil: r.valid_until || '',
  weight: r.weight_kg == null ? null : Number(r.weight_kg),
  notes: r.notes || '',
  vet: r.vet || '',
  recordedBy: r.recorded_by || '',
  createdAt: r.created_at,
})
// specialty and bio come from supabase/migration-2-vets-feedback-refunds.sql; blank until it has been run
const mapVet = (v) => ({
  id: v.id,
  name: v.name,
  resigned: !!v.resigned_at,
  specialty: v.specialty || '',
  bio: v.bio || '',
})

const mapNotification = (n) => ({
  id: n.id,
  kind: n.kind,
  title: n.title,
  message: n.message,
  read: n.read,
  createdAt: n.created_at,
})

// vets, services and time slots fall back to the fixed lists until their tables exist (supabase/updates.sql)
const FALLBACK_VETS = VETS.map((name) => ({ id: null, name }))
const FALLBACK_SERVICES = SERVICES.map((s) => ({ id: null, ...s }))
const FALLBACK_SLOTS = SLOTS.map((time) => ({ id: null, time }))
const EMPTY = {
  users: [],
  products: [],
  appointments: [],
  orders: [],
  notifications: [],
  categories: CATEGORIES,
  vets: FALLBACK_VETS,
  services: FALLBACK_SERVICES,
  slots: FALLBACK_SLOTS,
  requests: [],
  feedback: [],
  refunds: [],
  pets: [],
  petRecords: [],
}

// Actions whose pages show their own error message (no top banner needed).
const HANDLED_BY_PAGE = new Set(['BOOK', 'PLACE_ORDER', 'SAVE_PRODUCT', 'ADD_USER', 'ADD_CATEGORY', 'RENAME_CATEGORY', 'DELETE_CATEGORY',
  'SAVE_VET', 'DELETE_VET', 'RESIGN_VET', 'REHIRE_VET', 'RESCHEDULE_APPT', 'REQUEST_RESCHEDULE', 'DECIDE_RESCHEDULE', 'SAVE_SERVICE', 'DELETE_SERVICE', 'SAVE_SLOT', 'DELETE_SLOT',
  'SUBMIT_FEEDBACK', 'REQUEST_REFUND', 'VERIFY_REFUND', 'RESOLVE_REFUND',
  'SAVE_PET', 'ADD_PET_RECORD', 'DELETE_PET_RECORD'])

const DEACTIVATED = 'Your account has been deactivated. Please contact the clinic.'
const EMAIL_TAKEN = 'That email is already registered.'
const NAME_TAKEN = 'An account with this name already exists.'
const ONE_ADMIN = 'There can only be one admin account.'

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
  // true while the tables are still arriving after login: the app shows each tab's skeleton meanwhile
  const [dataLoading, setDataLoading] = useState(isConfigured)
  const [error, setError] = useState('')
  const timer = useRef(null)
  const live = useRef(null)
  const [slotsVersion, setSlotsVersion] = useState(0)

  // ---------- load everything the current user is allowed to see ----------
  const refetch = useCallback(async () => {
    const [p, a, o, u, n, c, v, s, t, rq, fb, rf, pt, pr] = await Promise.all([
      supabase.from('products').select('*').order('name'),
      supabase.from('appointments').select('*').order('created_at', { ascending: false }),
      supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at'),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30),
      supabase.from('categories').select('name').order('name'),
      supabase.from('vets').select('*').order('name'),
      supabase.from('services').select('id, name, price').order('name'),
      supabase.from('time_slots').select('id, slot_time').order('slot_time'),
      supabase.from('reschedule_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('order_feedback').select('*').order('created_at', { ascending: false }),
      supabase.from('refund_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('pets').select('*').order('name'),
      supabase.from('pet_records').select('*').order('given_on', { ascending: false }),
    ])
    if (fb.error || rf.error)
      console.warn('Feedback / refunds not loaded (run supabase/migration-2-vets-feedback-refunds.sql):', (fb.error || rf.error).message)
    if (pt.error || pr.error)
      console.warn('Pet vet cards not loaded (run supabase/migration-4-pet-vet-cards.sql):', (pt.error || pr.error).message)
    if (n.error) console.warn('Notifications not loaded (run supabase/notifications.sql):', n.error.message)
    const err = p.error || a.error || o.error || u.error
    if (err) {
      setError(err.message)
      return
    }
    setData({
      products: p.data.map(mapProduct),
      appointments: a.data.map(mapAppointment),
      orders: o.data.map(mapOrder),
      users: u.data.map(mapUser),
      // empty until supabase/notifications.sql has been run
      notifications: (n.data || []).map(mapNotification),
      // fixed list until supabase/updates.sql has been run
      categories: c.data?.length ? c.data.map((x) => x.name) : CATEGORIES,
      vets: v.data?.length ? v.data.map(mapVet) : FALLBACK_VETS,
      services: s.data?.length ? s.data.map((x) => ({ ...x, price: Number(x.price) })) : FALLBACK_SERVICES,
      slots: t.data?.length ? t.data.map((x) => ({ id: x.id, time: x.slot_time })) : FALLBACK_SLOTS,
      // reschedule requests, newest first (customers see only their own)
      requests: (rq.data || []).map((x) => ({
        id: x.id,
        appointmentId: x.appointment_id,
        date: x.new_date,
        time: x.new_time,
        vet: x.new_vet,
        reason: x.reason,
        status: x.status,
        staffNote: x.staff_note,
        createdAt: x.created_at,
      })),
      // empty until supabase/migration-2-vets-feedback-refunds.sql has been run
      feedback: (fb.data || []).map(mapFeedback),
      refunds: (rf.data || []).map(mapRefund),
      // empty until supabase/migration-4-pet-vet-cards.sql has been run
      pets: (pt.data || []).map(mapPet),
      petRecords: (pr.data || []).map(mapPetRecord),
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
    setDataLoading(true)
    ;(async () => {
      const { data: prof, error: e } = await supabase.from('profiles').select('*').eq('id', userId).single()
      if (!active) return
      if (e) {
        setError('Could not load your profile: ' + e.message)
        setLoading(false)
        return
      }
      if (prof.active === false) {
        await supabase.auth.signOut()
        setError(DEACTIVATED)
        setLoading(false)
        return
      }
      setProfile(mapUser(prof))
      // the profile is enough to draw the top bar and menu; the page shows its skeleton until the data is in
      setLoading(false)
      await refetch()
      if (active) setDataLoading(false)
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
    for (const table of ['products', 'appointments', 'orders', 'order_items', 'profiles', 'categories', 'vets', 'services', 'time_slots', 'reschedule_requests', 'order_feedback', 'refund_requests', 'pets', 'pet_records']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule)
    }
    // customers cannot see each other's appointments, so a signal (no personal data) is sent instead
    channel.on('broadcast', { event: 'slots' }, () => setSlotsVersion((n) => n + 1))
    channel.subscribe()
    live.current = channel
    return () => {
      clearTimeout(timer.current)
      live.current = null
      supabase.removeChannel(channel)
    }
  }, [userId, refetch])

  // own channel, so the rest stays live even if notifications.sql has not been run yet
  useEffect(() => {
    if (!userId) return
    const channel = supabase
      .channel('vetcare-notifications')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => refetch())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId, refetch])

  // keep our own profile in sync (e.g. admin changed my role)
  useEffect(() => {
    if (!profile) return
    const me = data.users.find((u) => u.id === profile.id)
    // an admin deactivated this account while it was logged in
    if (me && !me.active) {
      supabase.auth.signOut()
      setError(DEACTIVATED)
      return
    }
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
              ...(b.petType === 'Other' ? { pet_type_other: b.petTypeOther } : {}),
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
        case 'REQUEST_RESCHEDULE':
          return rpc('request_reschedule', { p_appt: a.id, p_date: a.date, p_time: a.time, p_vet: a.vet, p_reason: a.reason || '' })
        case 'WITHDRAW_RESCHEDULE':
          return rpc('withdraw_reschedule_request', { p_id: a.id })
        case 'DECIDE_RESCHEDULE':
          return rpc('decide_reschedule_request', { p_id: a.id, p_approve: a.approve, p_note: a.note || '' })
        case 'RESCHEDULE_APPT':
          return rpc('reschedule_appointment', { p_id: a.id, p_date: a.date, p_time: a.time, p_vet: a.vet })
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
        case 'ARCHIVE_ORDER':
          return rpc('set_order_archived', { p_id: a.id, p_archived: a.archived })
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
        case 'ADD_CATEGORY': {
          const { error: e } = await supabase.from('categories').insert({ name: a.name })
          if (e) return { error: e.code === '23505' ? 'That category already exists.' : e.message }
          return {}
        }
        case 'RENAME_CATEGORY': {
          const { error: e } = await supabase.rpc('rename_category', { p_old: a.from, p_new: a.to })
          if (e) return { error: e.code === '23505' ? 'That category already exists.' : e.message }
          return {}
        }
        // veterinarians, services and time slots (admin only; supabase/updates.sql)
        case 'SAVE_VET': {
          const res = await rpc('save_vet', { p_id: a.id || null, p_name: a.name })
          if (res.error || a.specialty === undefined) return res
          // specialty shows on the vet cards (save_vet_details: supabase/migration-2-vets-feedback-refunds.sql)
          const extra = await rpc('save_vet_details', { p_name: a.name, p_specialty: a.specialty })
          if (extra.error && /save_vet_details|schema cache/i.test(extra.error))
            return { error: 'Name saved. To save the specialty, run supabase/migration-2-vets-feedback-refunds.sql in Supabase first.' }
          return extra
        }
        case 'RESIGN_VET': {
          // returns { moved, left, replacement }: how many upcoming appointments moved, and how many clashed
          const { data, error: e } = await supabase.rpc('resign_vet', { p_id: a.id, p_replacement: a.replacementId || null })
          return e ? { error: e.message } : { result: data }
        }
        case 'REHIRE_VET':
          return rpc('rehire_vet', { p_id: a.id })
        case 'DELETE_VET':
          return rpc('delete_vet', { p_id: a.id })
        case 'SAVE_SERVICE':
          return rpc('save_service', { p_id: a.id || null, p_name: a.name, p_price: a.price })
        case 'DELETE_SERVICE':
          return rpc('delete_service', { p_id: a.id })
        case 'SAVE_SLOT':
          return rpc('save_time_slot', { p_id: a.id || null, p_time: a.time })
        case 'DELETE_SLOT':
          return rpc('delete_time_slot', { p_id: a.id })
        case 'DELETE_CATEGORY':
          return rpc('delete_category', { p_name: a.name })
        case 'DELETE_PRODUCT': {
          const { error: e } = await supabase.from('products').delete().eq('id', a.id)
          return e ? { error: e.message } : {}
        }
        case 'SET_USER_ROLE': {
          const { error: e } = await supabase.from('profiles').update({ role: a.role }).eq('id', a.id)
          return e ? { error: e.message } : {}
        }
        case 'SET_USER_ACTIVE': {
          const { error: e } = await supabase.from('profiles').update({ active: a.active }).eq('id', a.id)
          // the column comes from supabase/updates.sql
          if (e && /'active' column|column .*active.* does not exist/i.test(e.message))
            return {
              error:
                'The database does not have the account status column yet. In Supabase > SQL Editor, run supabase/updates.sql, then try again.',
            }
          return e ? { error: e.message } : {}
        }
        case 'ADD_USER': {
          const u = a.newUser
          // check every account, including ones still waiting for email confirmation
          // (email_registered comes from supabase/validations.sql; skipped if not run yet)
          const { data: taken, error: checkError } = await supabase.rpc('email_registered', { p_email: u.email })
          if (taken) return { error: EMAIL_TAKEN, field: 'email' }
          if (checkError && !/email_registered|schema cache/i.test(checkError.message)) return { error: checkError.message }
          // same name, ignoring upper/lower case and extra spaces (name_registered, supabase/validations.sql)
          const { data: nameTaken, error: nameError } = await supabase.rpc('name_registered', { p_name: u.name })
          if (nameTaken) return { error: NAME_TAKEN, field: 'name' }
          if (nameError && !/name_registered|schema cache/i.test(nameError.message)) return { error: nameError.message }
          // only one admin: check before the account is created, not after (admin_exists, supabase/validations.sql)
          if (u.role === 'admin') {
            const { data: hasAdmin, error: adminError } = await supabase.rpc('admin_exists')
            if (hasAdmin) return { error: ONE_ADMIN, field: 'role' }
            if (adminError && !/admin_exists|schema cache/i.test(adminError.message)) return { error: adminError.message }
          }
          const { data: d, error: e } = await createSignupClient().auth.signUp({
            email: u.email,
            password: u.password,
            options: { data: { name: u.name } },
          })
          if (e) return /already registered/i.test(e.message) ? { error: EMAIL_TAKEN, field: 'email' } : { error: e.message }
          // with email confirmation on, Supabase hides "already registered" behind an empty identity list
          if (!d.user || d.user.identities?.length === 0) return { error: EMAIL_TAKEN, field: 'email' }
          if (u.role !== 'customer') {
            const { data: rows, error: roleError } = await supabase
              .from('profiles')
              .update({ role: u.role })
              .eq('id', d.user.id)
              .select('id')
            if (roleError || !rows?.length)
              return { error: `Account created as customer, but setting the ${u.role} role failed. Change it in the table.` }
          }
          return { needsConfirm: !d.session }
        }
        // feedback and refunds for completed orders (supabase/migration-2-vets-feedback-refunds.sql)
        case 'SUBMIT_FEEDBACK':
          return rpc('submit_feedback', { p_order_id: a.orderId, p_rating: a.rating, p_comment: a.comment || '' })
        case 'REQUEST_REFUND': {
          const res = await rpc('request_refund', { p_order_id: a.orderId, p_reason: a.reason, p_issue: a.issue })
          return /could not find the function|does not exist/i.test(res.error || '')
            ? { error: 'Refunds need an update first: run supabase/migration-3-refund-checks-order-steps.sql in Supabase.' }
            : res
        }
        case 'VERIFY_REFUND': {
          const res = await rpc('verify_refund', { p_id: a.id, p_method: a.method, p_note: a.note })
          return /could not find the function|does not exist/i.test(res.error || '')
            ? { error: 'Run supabase/migration-3-refund-checks-order-steps.sql in Supabase first.' }
            : res
        }
        case 'RESOLVE_REFUND':
          return rpc('resolve_refund', { p_id: a.id, p_status: a.status, p_note: a.note || '' })
        // pet vet cards: owners keep the pet details, staff record vaccines and visits (supabase/migration-4-pet-vet-cards.sql)
        case 'SAVE_PET':
        case 'ADD_PET_RECORD':
        case 'DELETE_PET_RECORD': {
          const p = a.pet || {}
          const r = a.record || {}
          const res =
            a.type === 'SAVE_PET'
              ? await rpc('save_pet', {
                  p_id: p.id || null,
                  p_name: p.name,
                  p_species: p.species,
                  p_species_other: p.speciesOther || '',
                  p_breed: p.breed || '',
                  p_sex: p.sex,
                  p_color: p.color || '',
                  p_birth: p.birthDate || null,
                  p_weight: p.weight === '' || p.weight == null ? null : Number(p.weight),
                  p_microchip: p.microchip || '',
                  p_allergies: p.allergies || '',
                  p_conditions: p.conditions || '',
                })
              : a.type === 'ADD_PET_RECORD'
                ? await rpc('add_pet_record', {
                    p_pet_id: r.petId,
                    p_appt_id: r.appointmentId || null,
                    p_kind: r.kind,
                    p_title: r.title,
                    p_given_on: r.givenOn,
                    p_valid_until: r.validUntil || null,
                    p_weight: r.weight === '' || r.weight == null ? null : Number(r.weight),
                    p_notes: r.notes || '',
                  })
                : await rpc('delete_pet_record', { p_id: a.id })
          return /could not find the function|does not exist|schema cache/i.test(res.error || '')
            ? { error: 'Pet vet cards need an update first: run supabase/migration-4-pet-vet-cards.sql in Supabase.' }
            : res
        }
        case 'REMOVE_NOTIFICATION': {
          const { error: e } = await supabase.from('notifications').delete().eq('id', a.id)
          if (!e) return {}
          return { error: e.code === '42501' ? 'Run supabase/notifications.sql again in Supabase, then retry.' : e.message }
        }
        case 'READ_NOTIFICATIONS': {
          let q = supabase.from('notifications').update({ read: true })
          q = a.id ? q.eq('id', a.id) : q.eq('read', false)
          const { error: e } = await q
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
      // deactivated while this tab missed the live update: log out instead of showing a page error
      if (res.error && /account has been deactivated/i.test(res.error)) {
        await supabase.auth.signOut()
        setError(DEACTIVATED)
        return res
      }
      if (res.error && !HANDLED_BY_PAGE.has(a.type)) setError(res.error)
      if (!res.error && (a.type === 'BOOK' || a.type === 'SET_APPT_STATUS' || a.type === 'RESCHEDULE_APPT' || a.type === 'DECIDE_RESCHEDULE')) {
        live.current?.send({ type: 'broadcast', event: 'slots', payload: {} })
      }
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
      slotsVersion,
      loading,
      dataLoading,
      error,
      clearError,
      signIn,
      signUp,
      signOut,
      isConfigured,
    }),
    [data, profile, slotsVersion, dispatch, loading, dataLoading, error, clearError, signIn, signUp, signOut]
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export const useStore = () => useContext(StoreContext)
