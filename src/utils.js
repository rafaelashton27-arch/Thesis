export const uid = (prefix = '') =>
  prefix + Date.now().toString(36).slice(-5).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase()

export const peso = (n) =>
  '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Local (not UTC) date as YYYY-MM-DD
export const dateISO = (offsetDays = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}
export const todayISO = () => dateISO(0)

export const fmtDate = (iso) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })

// '13:00' -> '1:00 PM' (the database keeps the 24-hour value)
export const fmtTime = (hhmm) => {
  const [h, m] = hhmm.split(':')
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`
}

// shows what was typed when the pet type is "Other"
export const petLabel = (a) => (a.petType === 'Other' && a.petTypeOther ? a.petTypeOther : a.petType)

export const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export const stockStatus = (p) => (p.stock === 0 ? 'out' : p.stock <= p.reorderLevel ? 'low' : 'in')
