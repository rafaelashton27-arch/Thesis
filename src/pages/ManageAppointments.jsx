import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { fmtDate, fmtTime, todayISO } from '../utils'
import { StatusBadge, Empty, PageHeader, FieldError } from '../components/ui'
import FormModal from '../components/FormModal'
import { nextApptStatuses, apptStarted, apptOngoing } from '../validation'
import Modal from '../components/Modal'
import ClinicListModal from '../components/ClinicLists'
import RescheduleModal from '../components/Reschedule'
import PetCard from '../components/PetCard'

const STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled']

export default function ManageAppointments() {
  const { state, dispatch, user } = useStore()
  // admins can only view appointments; staff update them (the database enforces this too)
  const canManage = user.role === 'staff'
  // the admin keeps the lists customers book from: veterinarians, services and time slots
  const isAdmin = user.role === 'admin'
  const [managing, setManaging] = useState(null) // null | 'vets' | 'services' | 'slots'
  const [msg, setMsg] = useState('')
  const [moving, setMoving] = useState(null) // the appointment being rescheduled
  const [declining, setDeclining] = useState(null) // { req, appt, note, error } while the decline pop-up is open
  const [deciding, setDeciding] = useState(false)
  const [cardFor, setCardFor] = useState(null) // the appointment whose pet's vet card is open
  const ask = useConfirm()
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  // re-check every 30 seconds, so "Mark as completed" appears when an appointment starts
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(t)
  }, [])

  const update = async (a, status) => {
    const ok = await ask(
      status === 'Cancelled'
        ? { message: `Cancel appointment ${a.id}?`, yes: 'Yes, cancel', no: 'No, keep it' }
        : status === 'Completed'
          ? {
              message: `Mark appointment ${a.id} (${a.petName}) as completed? The customer will be notified.`,
              yes: 'Mark as completed',
              no: 'Go back',
            }
          : {
              message: `Mark appointment ${a.id} (${a.petName}) as ${status}? The customer will be notified.`,
              yes: `Mark ${status.toLowerCase()}`,
              no: 'Go back',
            }
    )
    if (ok) dispatch({ type: 'SET_APPT_STATUS', id: a.id, status })
  }

  // upcoming appointments still under a resigned vet need staff to reschedule or cancel them
  const resignedVets = new Set(state.vets.filter((v) => v.resigned).map((v) => v.name))
  const needsNewVet = (a) =>
    resignedVets.has(a.vet) && ['Pending', 'Confirmed'].includes(a.status) && !apptStarted(a, now)

  // open reschedule request a customer sent for this appointment
  const openRequest = (a) => state.requests.find((r) => r.appointmentId === a.id && r.status === 'Pending')
  const requestCount = state.appointments.filter((a) => openRequest(a)).length

  const approve = async (req, a) => {
    if (deciding) return
    const ok = await ask({
      message: `Move appointment ${a.id} (${a.petName}) to ${fmtDate(req.date)} at ${fmtTime(req.time)} with ${req.vet}? The customer will be notified.`,
      yes: 'Approve',
      no: 'Go back',
    })
    if (!ok) return
    setDeciding(true)
    const res = await dispatch({ type: 'DECIDE_RESCHEDULE', id: req.id, approve: true })
    setDeciding(false)
    if (res.error) return setMsg({ type: 'bad', text: res.error })
    setMsg(`Appointment ${a.id} moved to ${fmtDate(req.date)} at ${fmtTime(req.time)} with ${req.vet}.`)
  }

  const decline = async (e) => {
    e.preventDefault()
    if (deciding) return
    const note = declining.note.trim()
    if (note.length > 300) return setDeclining({ ...declining, error: 'Note must be at most 300 characters.' })
    setDeciding(true)
    const res = await dispatch({ type: 'DECIDE_RESCHEDULE', id: declining.req.id, approve: false, note })
    setDeciding(false)
    if (res.error) return setDeclining({ ...declining, error: res.error })
    setMsg(`Request for appointment ${declining.appt.id} declined. The customer was notified.`)
    setDeclining(null)
  }

  // matches the appointment number, customer, pet, service or vet
  const query = search.trim().toLowerCase()
  const matches = (a) =>
    !query || [a.id, a.customerName, a.petName, a.service, a.vet].some((v) => (v || '').toLowerCase().includes(query))
  const rows = state.appointments
    .filter((a) => (filter === 'All' || (filter === 'Requests' ? !!openRequest(a) : a.status === filter)) && matches(a))
    .slice()
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))

  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle={
          canManage
            ? 'Confirm, reschedule, complete or cancel customer bookings.'
            : 'Track appointments (staff update their status) and manage vets, services and schedules.'
        }
      >
        <div className="row">
          <input
            type="search"
            className="table-search"
            aria-label="Search appointments"
            placeholder="Search customer, pet or vet..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option>All</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
            <option value="Requests">Reschedule requests ({requestCount})</option>
          </select>
          {isAdmin && (
            <>
              <button className="btn" onClick={() => setManaging('vets')}>
                Veterinarians
              </button>
              <button className="btn" onClick={() => setManaging('services')}>
                Services
              </button>
              <button className="btn" onClick={() => setManaging('slots')}>
                Schedules
              </button>
            </>
          )}
        </div>
      </PageHeader>

      {declining && (
        <FormModal title="Decline reschedule request" onClose={() => !deciding && setDeclining(null)}>
          <form className="form" onSubmit={decline} noValidate>
            <div className="small muted">
              {declining.appt.petName} ({declining.appt.id}) stays on {fmtDate(declining.appt.date)} at{' '}
              {fmtTime(declining.appt.time)} with {declining.appt.vet}. The customer asked for{' '}
              {fmtDate(declining.req.date)} at {fmtTime(declining.req.time)} with {declining.req.vet}.
            </div>
            <label>
              Note for the customer (optional)
              <textarea
                rows={2}
                autoFocus
                maxLength={300}
                placeholder="e.g. That morning is fully booked. Please pick another day."
                value={declining.note}
                onChange={(e) => setDeclining({ ...declining, note: e.target.value, error: '' })}
              />
            </label>
            <FieldError>{declining.error}</FieldError>
            <div className="form-modal-actions">
              <button className="btn" type="button" disabled={deciding} onClick={() => setDeclining(null)}>
                Go back
              </button>
              <button className="btn danger" type="submit" disabled={deciding}>
                {deciding ? 'Declining...' : 'Decline request'}
              </button>
            </div>
          </form>
        </FormModal>
      )}
      {moving && (
        <RescheduleModal
          appt={moving}
          onClose={() => setMoving(null)}
          onDone={(text) => {
            setMoving(null)
            setMsg(text)
          }}
        />
      )}
      {cardFor && (() => {
        const pet = state.pets.find((p) => p.id === cardFor.petId)
        return pet ? (
          <FormModal title={`${pet.name}'s vet card`} onClose={() => setCardFor(null)}>
            <PetCard pet={pet} canRecord={canManage} focusAppt={cardFor.id} />
          </FormModal>
        ) : null
      })()}
      {managing && <ClinicListModal kind={managing} onClose={() => setManaging(null)} onDone={setMsg} />}
      {msg && (
        <Modal type={msg.type || 'ok'} onClose={() => setMsg('')}>
          {msg.text || msg}
        </Modal>
      )}

      {rows.length === 0 ? (
        <Empty>{query ? `No appointments match "${search.trim()}".` : 'No appointments found.'}</Empty>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Customer</th>
                <th>Pet</th>
                <th>Service</th>
                <th>Vet</th>
                <th>Schedule</th>
                <th>Status</th>
                {canManage && <th>Update</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{a.id}</td>
                  <td>{a.customerName}</td>
                  <td>
                    {a.petName} <span className="muted">({a.petTypeOther ? `Other: ${a.petTypeOther}` : a.petType})</span>
                    {a.notes && <div className="small muted">{a.notes}</div>}
                    {state.pets.some((p) => p.id === a.petId) && (
                      <div>
                        <button className="btn small" onClick={() => setCardFor(a)}>
                          Vet card
                        </button>
                      </div>
                    )}
                  </td>
                  <td>{a.service}</td>
                  <td>
                    {a.vet}
                    {needsNewVet(a) && (
                      <div className="small">
                        <span className="badge bad" title="This veterinarian has resigned. Reschedule it with another veterinarian or cancel it.">
                          Vet resigned
                        </span>
                      </div>
                    )}
                  </td>
                  <td>
                    {fmtDate(a.date)}
                    <div className="small muted">{fmtTime(a.time)}</div>
                    {openRequest(a) && (
                      <div className="request-note">
                        Customer asks for {fmtDate(openRequest(a).date)} at {fmtTime(openRequest(a).time)} with{' '}
                        {openRequest(a).vet}
                        {openRequest(a).reason && <div className="small">"{openRequest(a).reason}"</div>}
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="status-cell">
                      <StatusBadge status={a.status} />
                      {a.status === 'Confirmed' && apptOngoing(a, now) && <span className="badge ongoing">Ongoing</span>}
                    </div>
                  </td>
                  {canManage && (
                    <td>
                      {(() => {
                        const next = nextApptStatuses(a, now)
                        const canComplete = next.includes('Completed')
                        const others = next.filter((s) => s !== 'Completed')
                        return (
                          <>
                            {openRequest(a) && (
                              <div className="row request-actions">
                                <button
                                  className="btn small primary"
                                  disabled={deciding}
                                  onClick={() => approve(openRequest(a), a)}
                                >
                                  Approve request
                                </button>
                                <button
                                  className="btn small"
                                  disabled={deciding}
                                  onClick={() => setDeclining({ req: openRequest(a), appt: a, note: '', error: '' })}
                                >
                                  Decline
                                </button>
                              </div>
                            )}
                            <div className="row">
                              {canComplete && (
                                <button className="btn small primary" onClick={() => update(a, 'Completed')}>
                                  Mark as completed
                                </button>
                              )}
                              {['Pending', 'Confirmed'].includes(a.status) && !apptStarted(a, now) && (
                                <button className="btn small" onClick={() => setMoving(a)}>
                                  Reschedule
                                </button>
                              )}
                              {others.length > 0 ? (
                                <select value={a.status} onChange={(e) => update(a, e.target.value)}>
                                  {[a.status, ...others].map((s) => (
                                    <option key={s}>{s}</option>
                                  ))}
                                </select>
                              ) : (
                                !canComplete && <span className="muted small">No further changes</span>
                              )}
                            </div>
                            {a.status === 'Confirmed' && !apptStarted(a, now) && (
                              <div className="small muted">
                                Can be completed from {fmtTime(a.time)}
                                {a.date !== todayISO() && ` on ${fmtDate(a.date)}`}
                              </div>
                            )}
                          </>
                        )
                      })()}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
