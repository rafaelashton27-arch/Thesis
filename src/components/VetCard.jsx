import { fmtTime } from '../utils'

// "9:00 AM - 4:00 PM" from the clinic's time slots (the same ones customers book)
export const slotRange = (slots) => {
  const times = slots.map((s) => s.time).sort()
  return times.length ? `${fmtTime(times[0])} - ${fmtTime(times[times.length - 1])}` : ''
}

// A veterinarian card. Pass onSelect to make it clickable (the booking page uses it to pick a vet).
export default function VetCard({ vet, hours, selected, onSelect }) {
  const initials = vet.name
    .replace(/^dr\.?\s*/i, '')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <button
      type="button"
      className={`vet-card ${selected ? 'selected' : ''}`}
      onClick={onSelect}
      disabled={!onSelect}
      aria-pressed={onSelect ? !!selected : undefined}
    >
      <div className="vet-top">
        <div className="vet-avatar" aria-hidden="true">
          {initials || '🩺'}
        </div>
        <div>
          <div className="vet-name">{vet.name}</div>
          <div className="small muted">{vet.specialty || 'General Practice'}</div>
        </div>
      </div>
      {vet.bio && <div className="small">{vet.bio}</div>}
      {hours && <div className="small muted">🕘 {hours}</div>}
      {selected && <span className="badge ok vet-picked">✓ Selected</span>}
    </button>
  )
}
