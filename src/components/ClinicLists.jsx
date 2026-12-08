// Admin pop-ups for the lists customers book from: veterinarians, services and time slots.
// Built like the Categories pop-up on the Products page. The database checks every change again.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { useConfirm } from './Confirm'
import { FieldError } from './ui'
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
    hint: 'Renaming a veterinarian also updates their booked appointments.',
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
    hint: 'Slots run from 7:00 AM to 8:00 PM, at least 1 hour apart.',
  },
}

const BLANK = { id: null, name: '', price: '', time: '' }

// the item's label, as customers see it
const labelOf = (kind, item) => (kind === 'slots' ? fmtTime(item.time) : item.name)

// quick checks before asking the database; it returns the full message for anything else
const formError = (kind, f, list) => {
  if (kind === 'slots') {
    if (!/^\d{2}:\d{2}$/.test(f.time)) return 'Choose a time.'
    if (list.some((s) => s.id !== f.id && s.time === f.time)) return 'That time slot already exists.'
    return ''
  }
  const name = clean(f.name)
  if (name.length < 2) return 'Enter a name of at least 2 characters.'
  if (list.some((x) => x.id !== f.id && x.name.toLowerCase() === name.toLowerCase()))
    return `That ${KINDS[kind].noun} already exists.`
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

  const payload = (f) =>
    kind === 'slots'
      ? { id: f.id, time: f.time }
      : kind === 'services'
        ? { id: f.id, name: clean(f.name), price: Number(f.price) }
        : { id: f.id, name: clean(f.name) }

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
    setEditing({ ...BLANK, ...item, price: item.price ?? '' })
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
        : clean(editing.name) === old.name && (kind !== 'services' || Number(editing.price) === old.price)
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
        <input
          type="time"
          autoFocus={autoFocus}
          aria-label={`${labelPrefix} time`}
          min="07:00"
          max="20:00"
          step="60"
          value={f.time}
          onChange={(e) => {
            set({ ...f, time: e.target.value })
            clearErr('')
          }}
        />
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
      {kind === 'services' && (
        <input
          className="cat-price"
          type="number"
          inputMode="decimal"
          min="1"
          max={LIMITS.priceMax}
          step="0.01"
          aria-label={`${labelPrefix} price`}
          placeholder="Price"
          value={f.price}
          onChange={(e) => {
            set({ ...f, price: e.target.value })
            clearErr('')
          }}
        />
      )}
    </>
  )

  const sorted = kind === 'slots' ? list.slice().sort((a, b) => a.time.localeCompare(b.time)) : list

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
      <div className="small muted">{cfg.hint} Items with upcoming appointments cannot be deleted.</div>
      <div className="form-modal-actions">
        <button className="btn" type="button" disabled={busy} onClick={onClose}>
          Done
        </button>
      </div>
    </FormModal>
  )
}
