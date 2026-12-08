import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { fmtDate, fmtTime, todayISO } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'
import { nextApptStatuses, apptStarted, apptOngoing } from '../validation'
import Modal from '../components/Modal'
import ClinicListModal from '../components/ClinicLists'
import RescheduleModal from '../components/Reschedule'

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

  // matches the appointment number, customer, pet, service or vet
  const query = search.trim().toLowerCase()
  const matches = (a) =>
    !query || [a.id, a.customerName, a.petName, a.service, a.vet].some((v) => (v || '').toLowerCase().includes(query))
  const rows = state.appointments
    .filter((a) => (filter === 'All' || a.status === filter) && matches(a))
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
      {managing && <ClinicListModal kind={managing} onClose={() => setManaging(null)} onDone={setMsg} />}
      {msg && (
        <Modal type="ok" onClose={() => setMsg('')}>
          {msg}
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
