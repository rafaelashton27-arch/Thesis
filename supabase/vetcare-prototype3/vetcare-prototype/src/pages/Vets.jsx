import { useState } from 'react'
import { useStore } from '../store'
import { PageHeader } from '../components/ui'
import VetCard from '../components/VetCard'

const BLANK = {
  name: '',
  specialty: 'General Practice',
  schedule: 'Mon-Sat, 9:00 AM - 5:00 PM',
  bio: '',
  active: true,
}

export default function Vets() {
  const { state, dispatch } = useStore()
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k, v) => setEditing((e) => ({ ...e, [k]: v }))

  const save = async (e) => {
    e.preventDefault()
    if (!editing.name.trim()) return setError('Enter the veterinarian name.')
    setBusy(true)
    const res = await dispatch({
      type: 'SAVE_VET',
      vet: {
        id: editing.id,
        name: editing.name.trim(),
        specialty: editing.specialty.trim() || 'General Practice',
        schedule: editing.schedule.trim() || 'Mon-Sat, 9:00 AM - 5:00 PM',
        bio: editing.bio.trim(),
        active: editing.active,
      },
    })
    setBusy(false)
    if (res.error) return setError(res.error)
    setEditing(null)
    setError('')
  }

  return (
    <>
      <PageHeader title="Veterinarians" subtitle="These cards appear on the customer booking page. Hide a vet to stop new bookings.">
        <button className="btn primary" onClick={() => setEditing({ ...BLANK })}>
          + Add veterinarian
        </button>
      </PageHeader>

      {editing && (
        <form className="card form" onSubmit={save}>
          <h2>{editing.id ? 'Edit veterinarian' : 'New veterinarian'}</h2>
          <div className="row">
            <label>
              Name (example: Dr. Cruz)
              <input value={editing.name} onChange={(e) => set('name', e.target.value)} />
            </label>
            <label>
              Specialty
              <input value={editing.specialty} onChange={(e) => set('specialty', e.target.value)} />
            </label>
          </div>
          <label>
            Schedule
            <input value={editing.schedule} onChange={(e) => set('schedule', e.target.value)} />
          </label>
          <label>
            Short description
            <textarea rows={2} value={editing.bio} onChange={(e) => set('bio', e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={editing.active} onChange={(e) => set('active', e.target.checked)} />
            Available for booking
          </label>
          {error && <div className="alert bad">{error}</div>}
          <div className="row">
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? 'Saving...' : 'Save'}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setEditing(null)
                setError('')
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Preview</th>
              <th>Status</th>
              <th>Manage</th>
            </tr>
          </thead>
          <tbody>
            {state.vets.map((v) => (
              <tr key={v.id}>
                <td style={{ minWidth: 280 }}>
                  <VetCard vet={v} />
                </td>
                <td>
                  <span className={`badge ${v.active ? 'ok' : ''}`}>{v.active ? 'Available' : 'Hidden'}</span>
                </td>
                <td>
                  <div className="row">
                    <button className="btn small" onClick={() => setEditing({ ...v })}>
                      Edit
                    </button>
                    <button
                      className="btn small danger"
                      onClick={() =>
                        confirm(`Delete ${v.name}? Past appointments keep the name. Hide the vet instead to keep them.`) &&
                        dispatch({ type: 'DELETE_VET', id: v.id })
                      }
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {state.vets.length === 0 && (
              <tr>
                <td colSpan={3} className="muted">
                  No veterinarians yet. Click "Add veterinarian".
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
