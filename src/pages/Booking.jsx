import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { PET_TYPES, CANCEL_HOURS_BEFORE } from '../data/seed'
import { todayISO, dateISO, fmtDate, fmtTime, fmtDateTime, peso } from '../utils'
import { StatusBadge, Empty, PageHeader, FieldError } from '../components/ui'
import Modal from '../components/Modal'
import RescheduleModal from '../components/Reschedule'
import VetCard, { slotRange } from '../components/VetCard'
import { supabase } from '../supabaseClient'
import { LIMITS, clean, isValid, bookingErrors, slotPassed, canCustomerCancel, cancelDeadline, apptStarted } from '../validation'

export default function Booking() {
  const { state, dispatch, user, slotsVersion } = useStore()
  // the admin manages these on the Appointments page
  const services = state.services
  // resigned veterinarians cannot be booked
  const vetList = state.vets.filter((v) => !v.resigned)
  const vets = vetList.map((v) => v.name)
  const hours = slotRange(state.slots)
  const timeSlots = state.slots.map((s) => s.time)
  const ask = useConfirm()
  const [form, setForm] = useState(() => ({
    petName: '',
    petType: PET_TYPES[0],
    petTypeOther: '',
    service: state.services[0]?.name || '',
    vet: state.vets.find((v) => !v.resigned)?.name || '',
    date: todayISO(),
    time: '',
    notes: '',
  }))
  // if the admin renames or removes the chosen service, vet or time while this form is open, fall back
  useEffect(() => {
    setForm((f) => ({
      ...f,
      service: services.some((s) => s.name === f.service) ? f.service : services[0]?.name || '',
      vet: vets.includes(f.vet) ? f.vet : vets[0] || '',
      time: timeSlots.includes(f.time) ? f.time : '',
    }))
  }, [services.map((s) => s.name).join('|'), vets.join('|'), timeSlots.join('|')])
  const [msg, setMsg] = useState(null)

  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [apptSearch, setApptSearch] = useState('')
  const [moving, setMoving] = useState(null) // the appointment being rescheduled
  const [slots, setSlots] = useState({ key: '', times: [] }) // times taken by any customer
  const [tick, setTick] = useState(0)
  const slotKey = `${form.vet}|${form.date}`
  const booked = slots.key === slotKey ? slots.times : []

  // backup refresh every 10 seconds, in case a live signal is missed
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 10000)
    return () => clearInterval(id)
  }, [])

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v, ...(k === 'date' || k === 'vet' ? { time: '' } : {}) }))
    setErrors((x) => ({ ...x, [k]: '' }))
  }

  useEffect(() => {
    let active = true
    if (!form.date) return
    supabase.rpc('booked_slots', { p_vet: form.vet, p_date: form.date }).then(({ data }) => {
      if (active && data) setSlots({ key: `${form.vet}|${form.date}`, times: data })
    })
    return () => {
      active = false
    }
  }, [form.vet, form.date, state.appointments, slotsVersion, tick])

  const isTaken = (time) =>
    booked.includes(time) ||
    state.appointments.some(
      (a) => a.date === form.date && a.time === time && a.vet === form.vet && a.status !== 'Cancelled'
    )

  // someone else booked the time the customer had selected
  useEffect(() => {
    if (busy || !form.time || !booked.includes(form.time)) return
    setMsg({ type: 'bad', text: `${fmtTime(form.time)} was just booked. Please pick another time.` })
    setForm((f) => ({ ...f, time: '' }))
  }, [booked, form.time, busy])

  const price = services.find((s) => s.name === form.service)?.price

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setMsg(null)
    const found = bookingErrors(form, { services, vets, slots: timeSlots })
    if (!found.time && isTaken(form.time)) found.time = 'That slot was just taken. Pick another time.'
    setErrors(found)
    if (!isValid(found)) return
    const ok = await ask({
      message: `Book ${form.service} for ${clean(form.petName)} with ${form.vet} on ${fmtDate(form.date)} at ${fmtTime(form.time)}?`,
      yes: 'Book appointment',
      no: 'Go back',
    })
    if (!ok) return

    setBusy(true)

    const res = await dispatch({
      type: 'BOOK',
      appointment: {
        petName: clean(form.petName),
        petType: form.petType,
        petTypeOther: form.petType === 'Other' ? clean(form.petTypeOther) : '',
        service: form.service,
        vet: form.vet,
        date: form.date,
        time: form.time,
        notes: clean(form.notes),
      },
    })
    setBusy(false)
    if (res.error) return setMsg({ type: 'bad', text: res.error })
    setMsg({ type: 'ok', text: `Appointment ${res.id} submitted. Clinic staff will confirm it shortly.` })
    setForm((f) => ({ ...f, petName: '', petTypeOther: '', notes: '', time: '' }))
  }

  const mine = state.appointments.filter((a) => a.customerId === user.id)
  // matches the pet, service, vet, status or appointment number
  const query = apptSearch.trim().toLowerCase()
  const shownAppts = mine.filter(
    (a) => !query || [a.id, a.petName, a.service, a.vet, a.status].some((v) => (v || '').toLowerCase().includes(query))
  )

  return (
    <>
      <PageHeader
        title="Book a Vet Appointment"
        subtitle={`Pick a service, a veterinarian and an open time slot. You can cancel up to ${CANCEL_HOURS_BEFORE} hours before your appointment, or ask the clinic to reschedule it.`}
      />

      <div className="grid two">
        <form className="card form" onSubmit={submit} noValidate>
          <div className="row">
            <label>
              Pet name
              <input
                value={form.petName}
                maxLength={LIMITS.petNameMax}
                onChange={(e) => set('petName', e.target.value)}
              />
              <FieldError>{errors.petName}</FieldError>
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

          {form.petType === 'Other' && (
            <label>
              Specify pet type
              <input
                autoFocus
                placeholder="e.g. Hamster, Turtle"
                value={form.petTypeOther}
                maxLength={LIMITS.petTypeOtherMax}
                onChange={(e) => set('petTypeOther', e.target.value)}
              />
              <FieldError>{errors.petTypeOther}</FieldError>
            </label>
          )}

          <label>
            Service
            <select value={form.service} onChange={(e) => set('service', e.target.value)}>
              {services.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </select>
            <span className="muted small">Estimated fee: {peso(price)}</span>
          </label>

          <div role="group" aria-labelledby="vet-label">
            <div className="label-text" id="vet-label">
              Veterinarian
            </div>
            <div className="vets">
              {vetList.map((v) => (
                <VetCard key={v.name} vet={v} hours={hours} selected={form.vet === v.name} onSelect={() => set('vet', v.name)} />
              ))}
            </div>
            <FieldError>{errors.vet}</FieldError>
          </div>

          <div className="row">
            <label>
              Date
              <input
                type="date"
                min={todayISO()}
                max={dateISO(LIMITS.bookingDaysAhead)}
                value={form.date}
                onChange={(e) => set('date', e.target.value)}
              />
              <FieldError>{errors.date}</FieldError>
            </label>
          </div>

          <div>
            <div className="label-text">Time slot</div>
            <div className="slots">
              {timeSlots.map((t) => {
                const taken = isTaken(t)
                const passed = form.date ? slotPassed(form.date, t) : false
                return (
                  <button
                    type="button"
                    key={t}
                    disabled={taken || passed}
                    className={`slot ${form.time === t ? 'selected' : ''}`}
                    onClick={() => set('time', t)}
                  >
                    {fmtTime(t)}
                    {taken ? <small>booked</small> : passed && <small>passed</small>}
                  </button>
                )
              })}
            </div>
            <FieldError>{errors.time}</FieldError>
          </div>

          <label>
            Notes (optional)
            <textarea
              rows={2}
              value={form.notes}
              maxLength={LIMITS.notesMax}
              onChange={(e) => set('notes', e.target.value)}
            />
            <span className="muted small">
              {form.notes.length}/{LIMITS.notesMax}
            </span>
            <FieldError>{errors.notes}</FieldError>
          </label>

          {msg && (
            <Modal type={msg.type} onClose={() => setMsg(null)}>
              {msg.text}
            </Modal>
          )}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Booking...' : 'Book appointment'}
          </button>
        </form>

        {/* outside the booking form: the pop-up has a form of its own */}
        {moving && (
          <RescheduleModal
            appt={moving}
            request
            onClose={() => setMoving(null)}
            onDone={(text) => {
              setMoving(null)
              setMsg({ type: 'ok', text })
            }}
          />
        )}

        <div className="card">
          <div className="card-head">
            <h2>My appointments</h2>
            {mine.length > 0 && (
              <input
                type="search"
                className="card-search"
                aria-label="Search my appointments"
                placeholder="Search pet, service or vet..."
                value={apptSearch}
                onChange={(e) => setApptSearch(e.target.value)}
              />
            )}
          </div>
          {mine.length === 0 ? (
            <Empty>No appointments yet.</Empty>
          ) : shownAppts.length === 0 ? (
            <Empty>No appointments match "{apptSearch.trim()}".</Empty>
          ) : (
            <div className="list">
              {shownAppts.map((a) => {
                // newest reschedule request for this appointment, if any
                const req = state.requests.find((r) => r.appointmentId === a.id)
                const open = (a.status === 'Pending' || a.status === 'Confirmed') && !apptStarted(a)
                return (
                <div className="list-item" key={a.id}>
                  <div>
                    <strong>
                      {a.petName} <span className="muted">({a.petTypeOther || a.petType})</span>
                    </strong>
                    <div className="small">
                      {a.service} · {a.vet}
                    </div>
                    <div className="small muted">
                      {fmtDate(a.date)} at {fmtTime(a.time)} · #{a.id}
                    </div>
                    {open && req?.status === 'Pending' && (
                      <div className="request-note">
                        Reschedule requested: {fmtDate(req.date)} at {fmtTime(req.time)} with {req.vet}. Waiting for the clinic.
                      </div>
                    )}
                    {open && req?.status === 'Declined' && (
                      <div className="request-note declined">
                        Your last reschedule request was declined.{req.staffNote && ` Note: ${req.staffNote}`}
                      </div>
                    )}
                  </div>
                  <div className="right">
                    <StatusBadge status={a.status} />
                    {a.status === 'Cancelled' && (a.cancelledBy === 'staff' || a.cancelledBy === 'admin') && (
                      <div className="small muted">by the clinic</div>
                    )}
                    {(a.status === 'Pending' || a.status === 'Confirmed') && !canCustomerCancel(a) && (
                      <div
                        className="small muted"
                        title={`Cancelling closes ${CANCEL_HOURS_BEFORE} hours before the schedule`}
                      >
                        Cancellation closed
                      </div>
                    )}
                    {open &&
                      (req?.status === 'Pending' ? (
                        <button
                          className="btn small"
                          onClick={async () =>
                            (await ask({
                              message: `Withdraw your request to move the appointment for ${a.petName}? It stays on ${fmtDate(a.date)} at ${fmtTime(a.time)}.`,
                              yes: 'Withdraw request',
                              no: 'Keep it',
                            })) && dispatch({ type: 'WITHDRAW_RESCHEDULE', id: req.id })
                          }
                        >
                          Withdraw request
                        </button>
                      ) : (
                        <button className="btn small" onClick={() => setMoving(a)}>
                          Request reschedule
                        </button>
                      ))}
                    {canCustomerCancel(a) && (
                      <button
                        className="btn small danger"
                        onClick={async () =>
                          (await ask({
                            message: `Cancel the appointment for ${a.petName}? You can cancel until ${fmtDateTime(cancelDeadline(a))}.`,
                            yes: 'Yes, cancel',
                            no: 'No, keep it',
                          })) && dispatch({ type: 'SET_APPT_STATUS', id: a.id, status: 'Cancelled' })
                        }
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
