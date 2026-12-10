import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'
import { useStore } from '../store'
import { SERVICES, SLOTS, PET_TYPES } from '../data/seed'
import { todayISO, fmtDate, peso } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'
import VetCard from '../components/VetCard'

export default function Booking() {
  const { state, dispatch } = useStore()
  const vets = state.vets.filter((v) => v.active)

  const [form, setForm] = useState({
    petName: '',
    petType: PET_TYPES[0],
    service: SERVICES[0].name,
    vet: '',
    date: todayISO(),
    time: '',
    notes: '',
  })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [taken, setTaken] = useState([])

  // The vet who is selected (the first active vet until the customer picks one).
  const vet = vets.some((v) => v.name === form.vet) ? form.vet : vets[0]?.name || ''

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v, ...(k === 'date' || k === 'vet' ? { time: '' } : {}) }))

  // Ask the database which slots are booked for this vet and date (by anyone).
  // Re-runs whenever appointments change, so slots update live.
  useEffect(() => {
    if (!vet || !form.date) return
    let active = true
    supabase.rpc('taken_slots', { p_vet: vet, p_date: form.date }).then(({ data, error }) => {
      if (active) setTaken(error || !data ? [] : data)
    })
    return () => {
      active = false
    }
  }, [vet, form.date, state.appointments])

  const isTaken = (time) =>
    taken.includes(time) ||
    state.appointments.some(
      (a) => a.date === form.date && a.time === time && a.vet === vet && a.status !== 'Cancelled'
    )

  const price = SERVICES.find((s) => s.name === form.service)?.price

  const submit = async (e) => {
    e.preventDefault()
    setMsg(null)
    if (!vet) return setMsg({ type: 'bad', text: 'No veterinarian is available right now.' })
    if (!form.petName.trim()) return setMsg({ type: 'bad', text: "Please enter your pet's name." })
    if (!form.time) return setMsg({ type: 'bad', text: 'Please choose a time slot.' })
    if (form.date < todayISO()) return setMsg({ type: 'bad', text: 'Please choose today or a future date.' })
    if (isTaken(form.time)) return setMsg({ type: 'bad', text: 'That slot is taken. Pick another time.' })

    setBusy(true)
    const res = await dispatch({
      type: 'BOOK',
      appointment: {
        petName: form.petName.trim(),
        petType: form.petType,
        service: form.service,
        vet,
        date: form.date,
        time: form.time,
        notes: form.notes.trim(),
      },
    })
    setBusy(false)
    if (res.error) return setMsg({ type: 'bad', text: res.error })
    setMsg({ type: 'ok', text: `Appointment ${res.id} submitted. Clinic staff will confirm it shortly.` })
    setForm((f) => ({ ...f, petName: '', notes: '', time: '' }))
  }

  const mine = state.appointments.filter((a) => a.customerId === state.currentUserId)

  return (
    <>
      <PageHeader title="Book a Vet Appointment" subtitle="Choose your veterinarian, a service and an open time slot." />

      <h2>1. Choose your veterinarian</h2>
      {vets.length === 0 ? (
        <Empty>No veterinarians are available right now.</Empty>
      ) : (
        <div className="vets">
          {vets.map((v) => (
            <VetCard key={v.id} vet={v} selected={v.name === vet} onSelect={() => set('vet', v.name)} />
          ))}
        </div>
      )}

      <div className="grid two">
        <form className="card form" onSubmit={submit}>
          <h2>2. Appointment details {vet && <span className="muted small">with {vet}</span>}</h2>
          <div className="row">
            <label>
              Pet name
              <input value={form.petName} onChange={(e) => set('petName', e.target.value)} />
            </label>
            <label>
              Pet type
              <select value={form.petType} onChange={(e) => set('petType', e.target.value)}>
                {PET_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Service
            <select value={form.service} onChange={(e) => set('service', e.target.value)}>
              {SERVICES.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </select>
            <span className="muted small">Estimated fee: {peso(price)}</span>
          </label>

          <label>
            Date
            <input type="date" min={todayISO()} value={form.date} onChange={(e) => set('date', e.target.value)} />
          </label>

          <div>
            <div className="label-text">Time slot</div>
            <div className="slots">
              {SLOTS.map((t) => {
                const isBooked = isTaken(t)
                return (
                  <button
                    type="button"
                    key={t}
                    disabled={isBooked}
                    className={`slot ${form.time === t ? 'selected' : ''}`}
                    onClick={() => set('time', t)}
                  >
                    {t}
                    {isBooked && <small>booked</small>}
                  </button>
                )
              })}
            </div>
          </div>

          <label>
            Notes (optional)
            <textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </label>

          {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Booking...' : 'Book appointment'}
          </button>
        </form>

        <div className="card">
          <h2>My appointments</h2>
          {mine.length === 0 ? (
            <Empty>No appointments yet.</Empty>
          ) : (
            <div className="list">
              {mine.map((a) => (
                <div className="list-item" key={a.id}>
                  <div>
                    <strong>
                      {a.petName} <span className="muted">({a.petType})</span>
                    </strong>
                    <div className="small">
                      {a.service} · {a.vet}
                    </div>
                    <div className="small muted">
                      {fmtDate(a.date)} at {a.time} · #{a.id}
                    </div>
                  </div>
                  <div className="right">
                    <StatusBadge status={a.status} />
                    {(a.status === 'Pending' || a.status === 'Confirmed') && (
                      <button
                        className="btn small danger"
                        onClick={() => dispatch({ type: 'SET_APPT_STATUS', id: a.id, status: 'Cancelled' })}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
