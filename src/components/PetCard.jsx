import { useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from './Confirm'
import { dateISO, fmtDate, todayISO } from '../utils'
import { Paw, StatusBadge } from './ui'
import { RecordFormModal } from './PetForms'
import Modal from './Modal'
import './PetCard.css'

const EMOJI = { Dog: '🐶', Cat: '🐱', Bird: '🐦', Rabbit: '🐰' }

export const speciesLabel = (p) => (p.species === 'Other' ? p.speciesOther || 'Other' : p.species)

// "2 yrs 3 mos" from a YYYY-MM-DD birth date
export const petAge = (birth) => {
  if (!birth) return ''
  const [y, m, d] = birth.split('-').map(Number)
  const now = new Date()
  const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m) - (now.getDate() < d ? 1 : 0)
  if (months < 1) return 'Under 1 month'
  if (months < 24) return `${months} month${months === 1 ? '' : 's'}`
  const yrs = Math.floor(months / 12)
  const rest = months % 12
  return `${yrs} yrs${rest ? ` ${rest} mos` : ''}`
}

// Latest shot of each vaccine, with whether it is still valid (like the vaccination card)
export const vaccineStatus = (records) => {
  const latest = new Map()
  for (const r of records) {
    if (r.kind !== 'Vaccine') continue
    const key = r.title.toLowerCase()
    const cur = latest.get(key)
    if (!cur || r.givenOn > cur.givenOn) latest.set(key, r)
  }
  const today = todayISO()
  const soon = dateISO(30)
  return [...latest.values()]
    .map((r) => ({
      record: r,
      state: !r.validUntil ? 'none' : r.validUntil < today ? 'bad' : r.validUntil <= soon ? 'warn' : 'ok',
    }))
    .sort((a, b) => a.record.title.localeCompare(b.record.title))
}

const STATE_LABEL = { ok: 'Valid', warn: 'Due soon', bad: 'Expired', none: 'Given' }

// One pet's vet card. canRecord = staff can add and remove records. focusAppt highlights one visit.
export default function PetCard({ pet, canRecord = false, focusAppt = null }) {
  const { state, dispatch, user } = useStore()
  const ask = useConfirm()
  const [adding, setAdding] = useState(null) // { appointmentId } while the record pop-up is open
  const [msg, setMsg] = useState(null)

  const visits = state.appointments
    .filter((a) => a.petId === pet.id)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
  const records = state.petRecords
    .filter((r) => r.petId === pet.id)
    .sort((a, b) => b.givenOn.localeCompare(a.givenOn) || b.createdAt.localeCompare(a.createdAt))
  const owner = user.role === 'customer' ? user.name : visits[0]?.customerName || '-'
  const vaccines = vaccineStatus(records)
  const verifiedBy = records.find((r) => r.kind === 'Vaccine' && r.recordedBy)?.recordedBy
  const loose = records.filter((r) => !r.appointmentId || !visits.some((v) => v.id === r.appointmentId))

  const remove = async (r) => {
    const ok = await ask({ message: `Remove the record "${r.title}" from ${pet.name}'s card?`, yes: 'Remove', no: 'Keep it' })
    if (!ok) return
    const res = await dispatch({ type: 'DELETE_PET_RECORD', id: r.id })
    if (res.error) setMsg(res.error)
  }

  const recordList = (list) => (
    <ul className="pc-records">
      {list.map((r) => (
        <li key={r.id}>
          <div>
            <span className="pc-kind">{r.kind}</span>
            <strong>{r.title}</strong>
            <div className="small muted">
              {fmtDate(r.givenOn)}
              {r.validUntil && ` · valid until ${fmtDate(r.validUntil)}`}
              {r.weight != null && ` · ${r.weight} kg`}
              {r.vet && ` · ${r.vet}`}
            </div>
            {r.notes && <div className="small">{r.notes}</div>}
          </div>
          {canRecord && (
            <button className="pc-link" onClick={() => remove(r)}>
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  )

  return (
    <article className="petcard">
      <header className="pc-head">
        <div>
          <div className="pc-clinic">VetCare Clinic</div>
          <h2>Pet Health Record</h2>
        </div>
        <div className="pc-id">
          Card no.
          <strong>P-{pet.id.slice(0, 6).toUpperCase()}</strong>
        </div>
      </header>

      <section className="pc-section">
        <h3 className="pc-title">Pet information</h3>
        <div className="pc-info">
          <div className="pc-avatar" aria-hidden="true">
            {EMOJI[pet.species] || <Paw />}
          </div>
          <dl className="pc-grid">
            <div className="wide">
              <dt>Pet name</dt>
              <dd className="pc-pet-name">{pet.name}</dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>{speciesLabel(pet)}</dd>
            </div>
            <div>
              <dt>Breed</dt>
              <dd>{pet.breed || '-'}</dd>
            </div>
            <div>
              <dt>Gender</dt>
              <dd>{pet.sex}</dd>
            </div>
            <div>
              <dt>Color</dt>
              <dd>{pet.color || '-'}</dd>
            </div>
            <div>
              <dt>Date of birth</dt>
              <dd>{pet.birthDate ? `${fmtDate(pet.birthDate)} (${petAge(pet.birthDate)})` : '-'}</dd>
            </div>
            <div>
              <dt>Weight</dt>
              <dd>{pet.weight != null ? `${pet.weight} kg` : '-'}</dd>
            </div>
            <div>
              <dt>Microchip no.</dt>
              <dd>{pet.microchip || '-'}</dd>
            </div>
            <div>
              <dt>Owner</dt>
              <dd>{owner}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="pc-section">
        <h3 className="pc-title">Health concerns</h3>
        <dl className="pc-grid">
          <div>
            <dt>Allergies</dt>
            <dd>{pet.allergies || 'None recorded'}</dd>
          </div>
          <div>
            <dt>Existing conditions</dt>
            <dd>{pet.conditions || 'None recorded'}</dd>
          </div>
        </dl>
      </section>

      <section className="pc-section">
        <h3 className="pc-title">Vaccination card</h3>
        {vaccines.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            No vaccines recorded yet. The clinic adds them during appointments.
          </p>
        ) : (
          <>
            <div className="pc-vaccines">
              {vaccines.map(({ record: r, state: st }) => (
                <div key={r.id} className={`pc-vaccine ${st}`}>
                  <div>
                    <strong>{r.title}</strong>
                    <span className="small muted">
                      Given {fmtDate(r.givenOn)}
                      {r.validUntil && ` · valid until ${fmtDate(r.validUntil)}`}
                    </span>
                  </div>
                  <span className={`badge ${st === 'none' ? '' : st}`}>{STATE_LABEL[st]}</span>
                </div>
              ))}
            </div>
            {verifiedBy && <p className="pc-verified">✓ Vet verified · recorded by {verifiedBy}</p>}
          </>
        )}
      </section>

      <section className="pc-section">
        <div className="pc-title">
          <span>Appointments and records</span>
          <span className="pc-actions">
            {canRecord && (
              <button className="btn small primary" onClick={() => setAdding({ appointmentId: focusAppt })}>
                Add record
              </button>
            )}
            <button className="btn small" onClick={() => window.print()}>
              Print
            </button>
          </span>
        </div>
        {visits.length === 0 && loose.length === 0 && <p className="muted small" style={{ margin: 0 }}>No appointments yet.</p>}
        {visits.map((a) => {
          const list = records.filter((r) => r.appointmentId === a.id)
          return (
            <div key={a.id} className={`pc-visit ${focusAppt === a.id ? 'focus' : ''}`}>
              <div className="pc-visit-head">
                <div>
                  <strong>{a.service}</strong>
                  <div className="small muted">
                    {fmtDate(a.date)} · {a.vet} · #{a.id}
                  </div>
                  {a.notes && <div className="small">Booking note: {a.notes}</div>}
                </div>
                <div className="pc-actions">
                  <StatusBadge status={a.status} />
                  {canRecord && a.status !== 'Cancelled' && (
                    <button className="btn small" onClick={() => setAdding({ appointmentId: a.id })}>
                      Add record
                    </button>
                  )}
                </div>
              </div>
              {list.length > 0 ? recordList(list) : <div className="small muted" style={{ marginTop: 6 }}>Nothing recorded for this visit yet.</div>}
            </div>
          )
        })}
        {loose.length > 0 && (
          <div className="pc-visit">
            <strong>Other records</strong>
            {recordList(loose)}
          </div>
        )}
      </section>

      {adding && (
        <RecordFormModal
          pet={pet}
          visits={visits.filter((v) => v.status !== 'Cancelled')}
          appointmentId={adding.appointmentId}
          onClose={() => setAdding(null)}
        />
      )}
      {msg && (
        <Modal type="bad" onClose={() => setMsg(null)}>
          {msg}
        </Modal>
      )}
    </article>
  )
}
