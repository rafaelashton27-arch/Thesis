// Move an upcoming appointment to another date, time or veterinarian.
// Used by staff (Appointments page) and by customers (My appointments). The database checks it again.
import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from './Confirm'
import { FieldError } from './ui'
import FormModal from './FormModal'
import { supabase } from '../supabaseClient'
import { LIMITS, dateError, slotPassed } from '../validation'
import { todayISO, dateISO, fmtDate, fmtTime } from '../utils'

export default function RescheduleModal({ appt, onClose, onDone }) {
  const { state, dispatch, slotsVersion } = useStore()
  const ask = useConfirm()
  // resigned veterinarians cannot be booked
  const vets = state.vets.filter((v) => !v.resigned).map((v) => v.name)
  const timeSlots = state.slots.map((s) => s.time)
  const [form, setForm] = useState(() => ({
    vet: vets.includes(appt.vet) ? appt.vet : vets[0] || '',
    date: appt.date < todayISO() ? todayISO() : appt.date,
    time: '',
  }))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [taken, setTaken] = useState({ key: '', times: [] })
  const key = `${form.vet}|${form.date}`

  // times other bookings already hold for this vet and day
  useEffect(() => {
    let active = true
    if (!form.vet || !form.date) return
    supabase.rpc('booked_slots', { p_vet: form.vet, p_date: form.date }).then(({ data }) => {
      if (active && data) setTaken({ key: `${form.vet}|${form.date}`, times: data })
    })
    return () => {
      active = false
    }
  }, [form.vet, form.date, state.appointments, slotsVersion])

  const isCurrent = (t) => form.vet === appt.vet && form.date === appt.date && t === appt.time
  const isTaken = (t) =>
    !isCurrent(t) &&
    ((taken.key === key && taken.times.includes(t)) ||
      state.appointments.some(
        (a) => a.id !== appt.id && a.vet === form.vet && a.date === form.date && a.time === t && a.status !== 'Cancelled'
      ))

  // drop the chosen time if someone else just took it
  useEffect(() => {
    if (form.time && isTaken(form.time)) {
      setForm((f) => ({ ...f, time: '' }))
      setErr('That time was just taken. Pick another one.')
    }
  })

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v, ...(k === 'time' ? {} : { time: '' }) }))
    setErr('')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const found = !vets.includes(form.vet)
      ? 'Choose a veterinarian.'
      : dateError(form.date) || (!form.time ? 'Choose a new time.' : '')
    setErr(found)
    if (found) return
    const vetPart = form.vet !== appt.vet ? ` with ${form.vet}` : ''
    if (
      !(await ask({
        message: `Move the appointment for ${appt.petName} from ${fmtDate(appt.date)} at ${fmtTime(appt.time)} to ${fmtDate(form.date)} at ${fmtTime(form.time)}${vetPart}?`,
        yes: 'Reschedule',
        no: 'Go back',
      }))
    )
      return
    setBusy(true)
    const res = await dispatch({ type: 'RESCHEDULE_APPT', id: appt.id, ...form })
    setBusy(false)
    if (res.error) return setErr(res.error)
    onDone(`Appointment ${appt.id} moved to ${fmtDate(form.date)} at ${fmtTime(form.time)}${vetPart}.`)
  }

  return (
    <FormModal title={`Reschedule ${appt.id}`} onClose={() => !busy && onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="small muted">
          {appt.petName} · {appt.service} · now {fmtDate(appt.date)} at {fmtTime(appt.time)} with {appt.vet}
        </div>
        <div className="row">
          <label>
            Veterinarian
            <select value={form.vet} onChange={(e) => set('vet', e.target.value)}>
              {vets.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input
              type="date"
              min={todayISO()}
              max={dateISO(LIMITS.bookingDaysAhead)}
              value={form.date}
              onChange={(e) => set('date', e.target.value)}
            />
          </label>
        </div>
        <div>
          <div className="label-text">New time</div>
          <div className="slots">
            {timeSlots.map((t) => {
              const current = isCurrent(t)
              const busySlot = isTaken(t)
              const passed = form.date ? slotPassed(form.date, t) : false
              return (
                <button
                  type="button"
                  key={t}
                  disabled={current || busySlot || passed}
                  className={`slot ${form.time === t ? 'selected' : ''}`}
                  onClick={() => set('time', t)}
                >
                  {fmtTime(t)}
                  {current ? <small>current</small> : busySlot ? <small>booked</small> : passed && <small>passed</small>}
                </button>
              )
            })}
          </div>
        </div>
        <FieldError>{err}</FieldError>
        <div className="form-modal-actions">
          <button className="btn" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Saving...' : 'Reschedule'}
          </button>
        </div>
      </form>
    </FormModal>
  )
}
