// Admin pop-ups for the lists customers book from: veterinarians, services and time slots.
// Built like the Categories pop-up on the Products page. The database checks every change again.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from './Confirm'
import { FieldError, NumberInput } from './ui'
import FormModal from './FormModal'
import { clean, LIMITS } from '../validation'
import { peso, fmtTime, todayISO } from '../utils'

const KINDS = {
  vets: {
    title: 'Veterinarians',
    noun: 'veterinarian',
    save: 'SAVE_VET',
    remove: 'DELETE_VET',
    field: 'vet',
    placeholder: 'e.g. Dr. Cruz',
    hint:
      'The specialty shows on the vet cards customers pick from. Renaming a veterinarian also updates their booked appointments. Resigned veterinarians cannot be booked, and past appointments keep their name. Delete is only for a veterinarian with no appointments at all.',
  },
  services: {
    title: 'Services',
    noun: 'service',
    save: 'SAVE_SERVICE',
    remove: 'DELETE_SERVICE',
    field: 'service',
    placeholder: 'e.g. Grooming',
    hint: 'Price changes apply to new bookings only.',
  },
  slots: {
    title: 'Schedules',
    noun: 'time slot',
    save: 'SAVE_SLOT',
    remove: 'DELETE_SLOT',
    field: 'time',
    hint: 'Slots run from 7:00 AM to 8:00 PM; times less than 1 hour from another slot are greyed out.',
  },
}

// slot times customers can be offered: every 30 minutes from 7:00 AM to 8:00 PM (the database allows the same range)
const OPEN_MIN = 7 * 60
const CLOSE_MIN = 20 * 60
const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const toHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const SLOT_CHOICES = Array.from({ length: (CLOSE_MIN - OPEN_MIN) / 30 + 1 }, (_, i) => toHHMM(OPEN_MIN + i * 30))

const BLANK = { id: null, name: '', price: '', time: '', specialty: '' }
const SPECIALTY_MAX = 60

// the item's label, as customers see it
const labelOf = (kind, item) => (kind === 'slots' ? fmtTime(item.time) : item.name)

// quick checks before asking the database; it returns the full message for anything else
const formError = (kind, f, list) => {
  if (kind === 'slots') {
    if (!/^\d{2}:\d{2}$/.test(f.time)) return 'Choose a time.'
    if (toMin(f.time) < OPEN_MIN || toMin(f.time) > CLOSE_MIN) return 'Time slots must be between 7:00 AM and 8:00 PM.'
    if (list.some((s) => s.id !== f.id && s.time === f.time)) return 'That time slot already exists.'
    return ''
  }
  const name = clean(f.name)
  if (name.length < 2) return 'Enter a name of at least 2 characters.'
  if (list.some((x) => x.id !== f.id && x.name.toLowerCase() === name.toLowerCase()))
    return `That ${KINDS[kind].noun} already exists.`
  if (kind === 'vets' && clean(f.specialty || '').length > SPECIALTY_MAX)
    return `Specialty can be at most ${SPECIALTY_MAX} characters.`
  if (kind === 'services') {
    const price = Number(f.price)
    if (String(f.price).trim() === '' || !Number.isFinite(price) || price <= 0 || price > LIMITS.priceMax)
      return `Price must be more than 0 and at most ${peso(LIMITS.priceMax)}.`
  }
  return ''
}

export default function ClinicListModal({ kind, onClose, onDone }) {
  const { state, dispatch } = useStore()
  const ask = useConfirm()
  const cfg = KINDS[kind]
  const list = state[kind]
  const [adding, setAdding] = useState(BLANK)
  const [addErr, setAddErr] = useState('')
  const [editing, setEditing] = useState(null)
  const [editErr, setEditErr] = useState('')
  const [listErr, setListErr] = useState('')
  const [busy, setBusy] = useState(false)
  // keep the edited row's error in sight inside the scrolling list
  const editRow = useRef(null)
  useEffect(() => {
    if (editErr) editRow.current?.scrollIntoView({ block: 'nearest' })
  }, [editErr])

  // pending or confirmed bookings from today on that use this item
  const today = todayISO()
  const upcoming = (item) =>
    state.appointments.filter(
      (a) =>
        ['Pending', 'Confirmed'].includes(a.status) &&
        a.date >= today &&
        a[cfg.field] === (kind === 'slots' ? item.time : item.name)
    ).length

  // every appointment (any status) that names this vet: a vet with records is resigned, not deleted
  const records = (item) => state.appointments.filter((a) => a.vet === item.name).length
  const activeVets = kind === 'vets' ? list.filter((v) => !v.resigned) : []

  // resigning: { id, replacementId } while the replacement picker is open
  const [resigning, setResigning] = useState(null)
  const upcomingOf = (item) =>
    state.appointments.filter((a) => ['Pending', 'Confirmed'].includes(a.status) && a.date >= today && a.vet === item.name)
  // upcoming appointments the replacement cannot take, because they already have a booking then
  const clashesWith = (item, replacementName) =>
    upcomingOf(item).filter((a) =>
      state.appointments.some(
        (b) => b.vet === replacementName && b.date === a.date && b.time === a.time && b.status !== 'Cancelled'
      )
    ).length

  const startResign = (item) => {
    const firstOther = activeVets.find((v) => v.id !== item.id)
    setResigning({ id: item.id, replacementId: firstOther?.id || '' })
    setEditing(null)
    setListErr('')
  }

  const resign = async (item) => {
    if (busy) return
    const n = upcoming(item)
    const replacement = activeVets.find((v) => v.id === resigning.replacementId)
    if (n > 0 && !replacement) return setListErr('Choose who takes over the upcoming appointments.')
    const clash = n > 0 ? clashesWith(item, replacement.name) : 0
    const moving = n - clash
    const message =
      n > 0
        ? `Mark ${item.name} as resigned? ${moving} upcoming appointment${moving === 1 ? '' : 's'} will move to ${replacement.name} and the customers will be notified.` +
          (clash ? ` ${clash} clash${clash === 1 ? 'es' : ''} with ${replacement.name}'s bookings and will stay for staff to reschedule or cancel.` : '')
        : `Mark ${item.name} as resigned? Customers will no longer be able to book them.`
    if (!(await ask({ message, yes: 'Mark as resigned', no: 'Go back' }))) return
    setBusy(true)
    const res = await dispatch({ type: 'RESIGN_VET', id: item.id, replacementId: n > 0 ? replacement.id : null })
    setBusy(false)
    if (res.error) return setListErr(res.error)
    setResigning(null)
    setListErr('')
    const r = res.result || {}
    let text = `${item.name} is marked as resigned.`
    if (r.moved) text += ` ${r.moved} upcoming appointment${r.moved === 1 ? '' : 's'} moved to ${r.replacement}; the customers were notified.`
    if (r.left)
      text += ` ${r.left} clashed with ${r.replacement}'s bookings and still need${r.left === 1 ? 's' : ''} staff to reschedule or cancel ${r.left === 1 ? 'it' : 'them'}.`
    onDone(text)
  }

  const rehire = async (item) => {
    if (busy) return
    if (!(await ask({ message: `Bring ${item.name} back? Customers will be able to book them again.`, yes: 'Bring back', no: 'Go back' })))
      return
    setBusy(true)
    const res = await dispatch({ type: 'REHIRE_VET', id: item.id })
    setBusy(false)
    if (res.error) return setListErr(res.error)
    setListErr('')
    onDone(`${item.name} can be booked again.`)
  }

  const payload = (f) =>
    kind === 'slots'
      ? { id: f.id, time: f.time }
      : kind === 'services'
        ? { id: f.id, name: clean(f.name), price: Number(f.price) }
        : { id: f.id, name: clean(f.name), specialty: clean(f.specialty || '') }

  const save = async (f, setErr, confirmText, yes) => {
    if (busy) return false
    const found = formError(kind, f, list)
    setErr(found)
    if (found) return false
    if (!(await ask({ message: confirmText, yes, no: 'Keep editing' }))) return false
    setBusy(true)
    const res = await dispatch({ type: cfg.save, ...payload(f) })
    setBusy(false)
    if (res.error) {
      setErr(res.error)
      return false
    }
    return true
  }

  const add = async (e) => {
    e.preventDefault()
    const label = kind === 'slots' ? fmtTime(adding.time) : clean(adding.name)
    const extra = kind === 'services' ? ` at ${peso(Number(adding.price) || 0)}` : ''
    if (await save(adding, setAddErr, `Add the ${cfg.noun} "${label}"${extra}?`, `Add ${cfg.noun}`)) {
      setAdding(BLANK)
      onDone(`${cfg.noun[0].toUpperCase()}${cfg.noun.slice(1)} "${label}" added.`)
    }
  }

  const startEdit = (item) => {
    setEditing({ ...BLANK, ...item, price: item.price ?? '', specialty: item.specialty || '' })
    setEditErr('')
    setListErr('')
  }

  const saveEdit = async (e) => {
    e.preventDefault()
    const old = list.find((x) => x.id === editing.id)
    if (!old) return setEditing(null)
    const unchanged =
      kind === 'slots'
        ? editing.time === old.time
        : clean(editing.name) === old.name &&
          (kind !== 'services' || Number(editing.price) === old.price) &&
          (kind !== 'vets' || clean(editing.specialty || '') === (old.specialty || ''))
    if (unchanged) return setEditing(null)
    const n = upcoming(old)
    const moved = kind === 'vets' && n ? ` Their ${n} upcoming appointment${n === 1 ? '' : 's'} will show the new name.` : ''
    const label = labelOf(kind, old)
    const question =
      kind === 'slots' ? `Move the ${label} slot to ${fmtTime(editing.time)}?` : `Save the changes to "${label}"?${moved}`
    if (await save(editing, setEditErr, question, 'Save changes')) {
      setEditing(null)
      onDone(`"${label}" updated.`)
    }
  }

  const remove = async (item) => {
    if (busy) return
    const label = labelOf(kind, item)
    if (!(await ask({ message: `Delete the ${cfg.noun} "${label}"? This cannot be undone.`, yes: 'Delete', no: 'Keep it' })))
      return
    setBusy(true)
    const res = await dispatch({ type: cfg.remove, id: item.id })
    setBusy(false)
    if (res.error) return setListErr(res.error)
    setListErr('')
    onDone(`"${label}" deleted.`)
  }

  // inputs shared by the add row and the edit row
  const fields = (f, set, clearErr, autoFocus, labelPrefix) => (
    <>
      {kind === 'slots' ? (
        <select
          autoFocus={autoFocus}
          aria-label={`${labelPrefix} time`}
          value={f.time}
          onChange={(e) => {
            set({ ...f, time: e.target.value })
            clearErr('')
          }}
        >
          <option value="" disabled>
            Choose a time
          </option>
          {/* an old slot off the 30-minute grid stays visible while it is edited */}
          {[...new Set([...SLOT_CHOICES, ...(f.time ? [f.time] : [])])].sort().map((t) => {
            const clash = list.find((x) => x.id !== f.id && Math.abs(toMin(x.time) - toMin(t)) < 60)
            return (
              <option key={t} value={t} disabled={!!clash}>
                {fmtTime(t)}
                {clash ? (clash.time === t ? ' (already a slot)' : ` (too close to ${fmtTime(clash.time)})`) : ''}
              </option>
            )
          })}
        </select>
      ) : (
        <input
          autoFocus={autoFocus}
          aria-label={`${labelPrefix} name`}
          placeholder={cfg.placeholder}
          maxLength={kind === 'vets' ? 40 : 50}
          value={f.name}
          onChange={(e) => {
            set({ ...f, name: e.target.value })
            clearErr('')
          }}
        />
      )}
      {kind === 'vets' && (
        <input
          className="cat-specialty"
          aria-label={`${labelPrefix} specialty`}
          placeholder="Specialty (e.g. Surgery)"
          maxLength={SPECIALTY_MAX}
          value={f.specialty || ''}
          onChange={(e) => {
            set({ ...f, specialty: e.target.value })
            clearErr('')
          }}
        />
      )}
      {kind === 'services' && (
        <NumberInput
          className="cat-price"
          decimals={2}
          max={LIMITS.priceMax}
          aria-label={`${labelPrefix} price`}
          placeholder="Price"
          value={f.price}
          onChange={(v) => {
            set({ ...f, price: v })
            clearErr('')
          }}
        />
      )}
    </>
  )

  const sorted =
    kind === 'slots'
      ? list.slice().sort((a, b) => a.time.localeCompare(b.time))
      : kind === 'vets'
        ? list.slice().sort((a, b) => Number(!!a.resigned) - Number(!!b.resigned)) // active first
        : list

  return (
    <FormModal title={cfg.title} onClose={() => !busy && onClose()}>
      <form className="form" onSubmit={add} noValidate>
        <label>
          New {cfg.noun}
          <div className="cat-add">
            {fields(adding, setAdding, setAddErr, true, 'New')}
            <button className="btn primary" type="submit" disabled={busy}>
              Add
            </button>
          </div>
          <FieldError>{addErr}</FieldError>
        </label>
      </form>

      <ul className="cat-list">
        {sorted.map((item) => {
          const label = labelOf(kind, item)
          const n = upcoming(item)
          if (editing?.id === item.id) {
            return (
              <li key={item.id} ref={editRow}>
                <form className="cat-edit" onSubmit={saveEdit} noValidate>
                  {fields(editing, setEditing, setEditErr, true, `New ${label}`)}
                  <div className="row">
                    <button className="btn small primary" type="submit" disabled={busy}>
                      Save
                    </button>
                    <button className="btn small" type="button" disabled={busy} onClick={() => setEditing(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
                <FieldError>{editErr}</FieldError>
              </li>
            )
          }
          if (kind === 'vets') {
            const rec = records(item)
            const othersActive = activeVets.some((v) => v.id !== item.id)
            const replacementName = activeVets.find((v) => v.id === resigning?.replacementId)?.name
            const clash = resigning?.id === item.id && n > 0 && replacementName ? clashesWith(item, replacementName) : 0
            return (
              <li key={item.id}>
                <div className="cat-row">
                  <div>
                    <strong>{label}</strong>
                    {item.resigned && <span className="badge bad">Resigned</span>}
                    {kind === 'vets' && item.specialty && <div className="small">{item.specialty}</div>}
                    <div className="small muted">
                      {item.resigned
                        ? n > 0
                          ? `${n} upcoming appointment${n === 1 ? '' : 's'} to reschedule or cancel`
                          : 'Cannot be booked'
                        : `${n} upcoming appointment${n === 1 ? '' : 's'}`}
                    </div>
                  </div>
                  <div className="row">
                    <button className="btn small" disabled={busy || !item.id} onClick={() => startEdit(item)}>
                      Edit
                    </button>
                    {item.resigned ? (
                      <button className="btn small" disabled={busy || !item.id} onClick={() => rehire(item)}>
                        Bring back
                      </button>
                    ) : (
                      <button
                        className="btn small"
                        disabled={busy || !item.id || !othersActive}
                        title={!othersActive ? 'Keep at least one active veterinarian' : undefined}
                        onClick={() => (resigning?.id === item.id ? setResigning(null) : startResign(item))}
                      >
                        Resign
                      </button>
                    )}
                    <button
                      className="btn small danger"
                      disabled={busy || !item.id || rec > 0 || (!item.resigned && !othersActive)}
                      title={
                        rec > 0
                          ? 'Has appointment records: mark as resigned instead'
                          : !item.resigned && !othersActive
                            ? 'Keep at least one active veterinarian'
                            : undefined
                      }
                      onClick={() => remove(item)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {resigning?.id === item.id && (
                  <div className="resign-panel">
                    {n > 0 ? (
                      <label>
                        Move {n} upcoming appointment{n === 1 ? '' : 's'} to
                        <select
                          value={resigning.replacementId}
                          onChange={(e) => setResigning({ ...resigning, replacementId: e.target.value })}
                        >
                          {activeVets
                            .filter((v) => v.id !== item.id)
                            .map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.name}
                              </option>
                            ))}
                        </select>
                      </label>
                    ) : (
                      <div className="small muted">No upcoming appointments to move.</div>
                    )}
                    {clash > 0 && (
                      <div className="small muted">
                        {clash} of them clash{clash === 1 ? 'es' : ''} with {replacementName}&apos;s bookings and will stay
                        listed for staff to reschedule or cancel.
                      </div>
                    )}
                    <div className="row">
                      <button className="btn small primary" disabled={busy} onClick={() => resign(item)}>
                        Mark as resigned
                      </button>
                      <button className="btn small" disabled={busy} onClick={() => setResigning(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          }
          return (
            <li key={item.id}>
              <div className="cat-row">
                <div>
                  <strong>{label}</strong>
                  <div className="small muted">
                    {kind === 'services' && `${peso(item.price)} · `}
                    {n} upcoming appointment{n === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="row">
                  <button className="btn small" disabled={busy || !item.id} onClick={() => startEdit(item)}>
                    Edit
                  </button>
                  <button
                    className="btn small danger"
                    disabled={busy || !item.id || n > 0 || list.length <= 1}
                    title={
                      n > 0
                        ? 'Cancel or complete its upcoming appointments first'
                        : list.length <= 1
                          ? `Keep at least one ${cfg.noun}`
                          : undefined
                    }
                    onClick={() => remove(item)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <FieldError>{listErr}</FieldError>
      <div className="small muted">
        {cfg.hint}
        {kind !== 'vets' && ' Items with upcoming appointments cannot be deleted.'}
      </div>
      <div className="form-modal-actions">
        <button className="btn" type="button" disabled={busy} onClick={onClose}>
          Done
        </button>
      </div>
    </FormModal>
  )
}
