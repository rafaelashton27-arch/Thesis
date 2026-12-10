// 1-5 star rating. Pass onChange to make it clickable; otherwise it is read-only.
export default function Stars({ value, onChange }) {
  return (
    <span className="stars" role={onChange ? 'radiogroup' : 'img'} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          className={n <= value ? 'on' : ''}
          disabled={!onChange}
          onClick={() => onChange && onChange(n)}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          aria-pressed={onChange ? n === value : undefined}
          tabIndex={onChange ? 0 : -1}
        >
          ★
        </button>
      ))}
    </span>
  )
}
