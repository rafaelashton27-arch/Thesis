import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from '../components/Confirm'
import { fmtDate, fmtTime } from '../utils'
import { StatusBadge, Empty, PageHeader } from '../components/ui'
import { nextApptStatuses } from '../validation'

const STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled']

export default function ManageAppointments() {
  const { state, dispatch } = useStore()
  const ask = useConfirm()
  const [filter, setFilter] = useState('All')

  const rows = state.appointments
    .filter((a) => filter === 'All' || a.status === filter)
    .slice()
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))

  return (
    <>
      <PageHeader title="Appointments" subtitle="Confirm, complete or cancel customer bookings.">
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option>All</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </PageHeader>

      {rows.length === 0 ? (
        <Empty>No appointments found.</Empty>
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
                <th>Update</th>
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
                  <td>{a.vet}</td>
                  <td>
                    {fmtDate(a.date)}
                    <div className="small muted">{fmtTime(a.time)}</div>
                  </td>
                  <td>
                    <StatusBadge status={a.status} />
                  </td>
                  <td>
                    <select
                      value={a.status}
                      disabled={nextApptStatuses(a).length === 0}
                      onChange={async (e) => {
                        const status = e.target.value
                        const ok = await ask(
                          status === 'Cancelled'
                            ? { message: `Cancel appointment ${a.id}?`, yes: 'Yes, cancel', no: 'No, keep it' }
                            : {
                                message: `Mark appointment ${a.id} (${a.petName}) as ${status}? The customer will be notified.`,
                                yes: `Mark ${status.toLowerCase()}`,
                                no: 'Go back',
                              }
                        )
                        if (!ok) return
                        dispatch({ type: 'SET_APPT_STATUS', id: a.id, status })
                      }}
                    >
                      {[a.status, ...nextApptStatuses(a)].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
