import { useState } from 'react'
import { useStore } from '../store'
import { SERVICES, VETS, SLOTS, PET_TYPES } from '../data/seed'
import { todayISO, fmtDate, uid, peso } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'

export default function Booking() {
  const { state, dispatch, user } = useStore()
  const [form, setForm] = useState({
    petName: '',
    petType: PET_TYPES[0],
    service: SERVICES[0].name,
    vet: VETS[0],
    date: todayISO(),
    time: '',
    notes: '',
  })
  const [msg, setMsg] = useState(null)

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v, ...(k === 'date' || k === 'vet' ? { time: '' } : {}) }))

  const isTaken = (time) =>
    state.appointments.some(
      (a) => a.date === form.date && a.time === time && a.vet === form.vet && a.status !== 'Cancelled'
    )

  const price = SERVICES.find((s) => s.name === form.service)?.price

  const submit = (e) => {
    e.preventDefault()
    setMsg(null)
    if (!form.petName.trim()) return setMsg({ type: 'bad', text: "Please enter your pet's name." })
    if (!form.time) return setMsg({ type: 'bad', text: 'Please choose a time slot.' })
    if (form.date < todayISO()) return setMsg({ type: 'bad', text: 'Please choose today or a future date.' })
    if (isTaken(form.time)) return setMsg({ type: 'bad', text: 'That slot was just taken. Pick another time.' })

    const id = uid('A-')
    dispatch({
      type: 'BOOK',
      appointment: {
        id,
        customerId: user.id,
        customerName: user.name,
        petName: form.petName.trim(),
        petType: form.petType,
        service: form.service,
        vet: form.vet,
        date: form.date,
        time: form.time,
        notes: form.notes.trim(),
        status: 'Pending',
        createdAt: new Date().toISOString(),
      },
    })
    setMsg({ type: 'ok', text: `Appointment ${id} submitted. Clinic staff will confirm it shortly.` })
    setForm((f) => ({ ...f, petName: '', notes: '', time: '' }))
  }

  const mine = state.appointments.filter((a) => a.customerId === user.id)

  return (
    <>
      <PageHeader title="Book a Vet Appointment" subtitle="Pick a service, a veterinarian and an open time slot." />

      <div className="grid two">
        <form className="card form" onSubmit={submit}>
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

          <div className="row">
            <label>
              Veterinarian
              <select value={form.vet} onChange={(e) => set('vet', e.target.value)}>
                {VETS.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input type="date" min={todayISO()} value={form.date} onChange={(e) => set('date', e.target.value)} />
            </label>
          </div>

          <div>
            <div className="label-text">Time slot</div>
            <div className="slots">
              {SLOTS.map((t) => {
                const taken = isTaken(t)
                return (
                  <button
                    type="button"
                    key={t}
                    disabled={taken}
                    className={`slot ${form.time === t ? 'selected' : ''}`}
                    onClick={() => set('time', t)}
                  >
                    {t}
                    {taken && <small>booked</small>}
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
          <button className="btn primary" type="submit">
            Book appointment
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
