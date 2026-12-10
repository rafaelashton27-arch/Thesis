// A veterinarian card. Pass onSelect to make it clickable (used on the booking page).
export default function VetCard({ vet, selected, onSelect }) {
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
    >
      <div className="vet-top">
        <div className="avatar">{initials || '🩺'}</div>
        <div>
          <div className="vet-name">{vet.name}</div>
          <div className="small muted">{vet.specialty}</div>
        </div>
      </div>
      {vet.bio && <div className="small">{vet.bio}</div>}
      <div className="small muted">🕘 {vet.schedule}</div>
      {selected && <span className="badge ok vet-picked">✓ Selected</span>}
    </button>
  )
}
