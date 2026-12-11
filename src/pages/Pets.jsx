import { useState } from 'react'
import { useStore } from '../store'
import { Empty, PageHeader } from '../components/ui'
import PetCard from '../components/PetCard'
import { PetFormModal } from '../components/PetForms'

// Customer: the vet card of each of their pets. A pet gets its card when it is first booked,
// or the owner can add it here. Staff fill in vaccines and visits during appointments.
export default function Pets() {
  const { state, user } = useStore()
  const mine = state.pets.filter((p) => p.customerId === user.id)
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState(null) // 'new' or the pet being edited
  const current = mine.find((p) => p.id === selected) || mine[0]

  return (
    <>
      <PageHeader title="My Pets" subtitle="Your pets' vet cards: details, vaccines and what the vet recorded at each appointment.">
        <button className="btn primary" onClick={() => setForm('new')}>
          Add a pet
        </button>
      </PageHeader>

      {form && (
        <PetFormModal pet={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={(id) => form === 'new' && id && setSelected(id)} />
      )}

      {mine.length === 0 ? (
        <Empty>No pets yet. A pet's card appears here after its first booking, or you can add one now.</Empty>
      ) : (
        <>
          <div className="pet-tabs" role="tablist" aria-label="My pets">
            {mine.map((p) => (
              <button
                key={p.id}
                role="tab"
                aria-selected={current.id === p.id}
                className={`pet-tab ${current.id === p.id ? 'active' : ''}`}
                onClick={() => setSelected(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="row" style={{ marginBottom: 12 }}>
            <button className="btn small" onClick={() => setForm(current)}>
              Edit {current.name}'s details
            </button>
          </div>
          <PetCard key={current.id} pet={current} />
        </>
      )}
    </>
  )
}
