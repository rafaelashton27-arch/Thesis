import { useState } from 'react'
import { useStore } from '../store'
import { PET_TYPES } from '../data/seed'
import { clean, LIMITS } from '../validation'
import { fmtDate, todayISO } from '../utils'
import { FieldError, NumberInput } from './ui'
import FormModal from './FormModal'

const KINDS = ['Vaccine', 'Check-up', 'Treatment', 'Deworming', 'Grooming', 'Other']
const TITLE_HINT = {
  Vaccine: 'e.g. Anti-rabies, 5-in-1',
  'Check-up': 'e.g. Routine check-up',
  Treatment: 'e.g. Wound cleaning',
  Deworming: 'e.g. Deworming tablet',
  Grooming: 'e.g. Bath and trim',
  Other: 'What was done',
}

// Customer: add a pet or edit the details on its card. The name stays as it is once the card exists.
export function PetFormModal({ pet, onClose, onSaved }) {
  const { dispatch } = useStore()
  const editing = !!pet
  const [f, setF] = useState({
    name: pet?.name || '',
    species: pet?.species || PET_TYPES[0],
    speciesOther: pet?.speciesOther || '',
    breed: pet?.breed || '',
    sex: pet?.sex || 'Unknown',
    color: pet?.color || '',
    birthDate: pet?.birthDate || '',
    weight: pet?.weight == null ? '' : String(pet.weight),
    microchip: pet?.microchip || '',
    allergies: pet?.allergies || '',
    conditions: pet?.conditions || '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => {
    setF((x) => ({ ...x, [k]: v }))
    setError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const name = clean(f.name)
    if (!name) return setError('Enter your pet’s name.')
    if (f.species === 'Other' && clean(f.speciesOther).length < 2) return setError('Type your pet type (at least 2 letters).')
    if (f.weight !== '' && (Number(f.weight) <= 0 || Number(f.weight) > 200)) return setError('Enter a weight between 0.1 and 200 kg.')
    setBusy(true)
    const res = await dispatch({
      type: 'SAVE_PET',
      pet: {
        id: pet?.id,
        name,
        species: f.species,
        speciesOther: f.species === 'Other' ? clean(f.speciesOther) : '',
        breed: clean(f.breed),
        sex: f.sex,
        color: clean(f.color),
        birthDate: f.birthDate,
        weight: f.weight,
        microchip: clean(f.microchip),
        allergies: clean(f.allergies),
        conditions: clean(f.conditions),
      },
    })
    setBusy(false)
    if (res.error) return setError(res.error)
    onSaved?.(res.id)
    onClose()
  }

  return (
    <FormModal title={editing ? `Edit ${pet.name}'s details` : 'Add a pet'} onClose={() => !busy && onClose()}>
      <form className="form pet-form" onSubmit={submit} noValidate>
        <div className="row">
          <label>
            Pet name
            <input value={f.name} maxLength={LIMITS.petNameMax} disabled={editing} autoFocus={!editing} onChange={(e) => set('name', e.target.value)} />
          </label>
          <label>
            Type
            <select value={f.species} onChange={(e) => set('species', e.target.value)}>
              {PET_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
        {f.species === 'Other' && (
          <label>
            Specify pet type
            <input placeholder="e.g. Hamster, Turtle" value={f.speciesOther} maxLength={LIMITS.petTypeOtherMax} onChange={(e) => set('speciesOther', e.target.value)} />
          </label>
        )}
        <div className="row">
          <label>
            Breed
            <input value={f.breed} maxLength={40} onChange={(e) => set('breed', e.target.value)} />
          </label>
          <label>
            Gender
            <select value={f.sex} onChange={(e) => set('sex', e.target.value)}>
              {['Male', 'Female', 'Unknown'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="row">
          <label>
            Color
            <input value={f.color} maxLength={30} onChange={(e) => set('color', e.target.value)} />
          </label>
          <label>
            Date of birth
            <input type="date" max={todayISO()} value={f.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
          </label>
        </div>
        <div className="row">
          <label>
            Weight (kg)
            <NumberInput value={f.weight} decimals={2} max={200} onChange={(v) => set('weight', v)} />
          </label>
          <label>
            Microchip no. (optional)
            <input value={f.microchip} maxLength={20} onChange={(e) => set('microchip', e.target.value)} />
          </label>
        </div>
        <label>
          Allergies
          <input value={f.allergies} maxLength={200} placeholder="None" onChange={(e) => set('allergies', e.target.value)} />
        </label>
        <label>
          Existing conditions
          <input value={f.conditions} maxLength={200} placeholder="None" onChange={(e) => set('conditions', e.target.value)} />
        </label>
        <FieldError>{error}</FieldError>
        <div className="form-modal-actions">
          <button className="btn" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </FormModal>
  )
}

// Staff: record a vaccine, check-up or treatment on the pet's card, optionally for one appointment.
export function RecordFormModal({ pet, visits, appointmentId, onClose }) {
  const { dispatch } = useStore()
  const first = visits.find((v) => v.id === appointmentId)
  const today = todayISO()
  const [f, setF] = useState({
    appointmentId: first ? first.id : '',
    kind: 'Vaccine',
    title: '',
    givenOn: first && first.date <= today ? first.date : today,
    validUntil: '',
    weight: '',
    notes: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => {
    setF((x) => ({ ...x, [k]: v }))
    setError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const title = clean(f.title)
    if (title.length < 2) return setError('Enter what was done, for example "Anti-rabies".')
    if (!f.givenOn || f.givenOn > today) return setError('Choose the date it was done (not in the future).')
    if (f.validUntil && f.validUntil < f.givenOn) return setError('The valid-until date cannot be before the date it was given.')
    if (f.weight !== '' && (Number(f.weight) <= 0 || Number(f.weight) > 200)) return setError('Enter a weight between 0.1 and 200 kg.')
    setBusy(true)
    const res = await dispatch({
      type: 'ADD_PET_RECORD',
      record: {
        petId: pet.id,
        appointmentId: f.appointmentId || null,
        kind: f.kind,
        title,
        givenOn: f.givenOn,
        validUntil: f.validUntil,
        weight: f.weight,
        notes: clean(f.notes),
      },
    })
    setBusy(false)
    if (res.error) return setError(res.error)
    onClose()
  }

  return (
    <FormModal title={`Add record for ${pet.name}`} onClose={() => !busy && onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <label>
          Appointment
          <select value={f.appointmentId} onChange={(e) => set('appointmentId', e.target.value)}>
            <option value="">Not tied to an appointment</option>
            {visits.map((v) => (
              <option key={v.id} value={v.id}>
                {fmtDate(v.date)} · {v.service} (#{v.id})
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <label>
            Kind
            <select value={f.kind} onChange={(e) => set('kind', e.target.value)}>
              {KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Date done
            <input type="date" max={today} value={f.givenOn} onChange={(e) => set('givenOn', e.target.value)} />
          </label>
        </div>
        <label>
          What was done
          <input autoFocus maxLength={60} placeholder={TITLE_HINT[f.kind]} value={f.title} onChange={(e) => set('title', e.target.value)} />
        </label>
        <div className="row">
          <label>
            Valid until (optional)
            <input type="date" min={f.givenOn} value={f.validUntil} onChange={(e) => set('validUntil', e.target.value)} />
          </label>
          <label>
            Weight (kg, optional)
            <NumberInput value={f.weight} decimals={2} max={200} onChange={(v) => set('weight', v)} />
          </label>
        </div>
        <label>
          Notes (optional)
          <textarea rows={2} maxLength={300} value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        </label>
        <FieldError>{error}</FieldError>
        <div className="form-modal-actions">
          <button className="btn" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Saving...' : 'Save record'}
          </button>
        </div>
      </form>
    </FormModal>
  )
}
