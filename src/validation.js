// All input rules in one place. Each function returns an error message, or '' when the value is valid.
// The database enforces the same rules (supabase/validations.sql). Change both together.
import { PET_TYPES, CANCEL_HOURS_BEFORE } from './data/seed'
import { todayISO, dateISO } from './utils'

export const LIMITS = {
  nameMin: 2,
  nameMax: 60,
  passwordMin: 8,
  passwordMax: 72,
  petNameMax: 30,
  petTypeOtherMax: 30,
  categoryMax: 30,
  notesMax: 300,
  bookingDaysAhead: 60,
  addressMin: 10,
  addressMax: 200,
  productNameMax: 80,
  priceMax: 100000,
  stockMax: 100000,
}

// trim and collapse repeated spaces
export const clean = (s) => String(s ?? '').trim().replace(/\s+/g, ' ')

// true when an object of { field: message } has no messages
export const isValid = (errors) => !Object.values(errors).some(Boolean)

const NAME_RE = /^\p{L}[\p{L}\p{M} .'’-]*$/u

export const nameError = (value) => {
  const v = clean(value)
  if (!v) return 'Enter your full name.'
  if (v.length < LIMITS.nameMin || v.length > LIMITS.nameMax)
    return `Name must be ${LIMITS.nameMin} to ${LIMITS.nameMax} characters.`
  if (!NAME_RE.test(v)) return "Use letters, spaces, periods, apostrophes and hyphens only."
  return ''
}

export const emailError = (value) => {
  const v = String(value ?? '').trim()
  if (!v) return 'Enter your email.'
  if (v.length > 254 || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(v)) return 'Enter a valid email address.'
  return ''
}

// Strict rules apply to new passwords only, so existing accounts can still log in.
export const newPasswordError = (v) => {
  if (!v) return 'Enter a password.'
  if (v.length < LIMITS.passwordMin) return `Password must be at least ${LIMITS.passwordMin} characters.`
  if (v.length > LIMITS.passwordMax) return `Password must be at most ${LIMITS.passwordMax} characters.`
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return 'Password needs at least one letter and one number.'
  return ''
}

export const petNameError = (value) => {
  const v = clean(value)
  if (!v) return "Enter your pet's name."
  if (v.length > LIMITS.petNameMax) return `Pet name must be at most ${LIMITS.petNameMax} characters.`
  if (!/^[\p{L}\p{M}\p{N} .'’-]+$/u.test(v) || !/\p{L}/u.test(v))
    return 'Pet name needs a letter and cannot contain symbols.'
  return ''
}

export const petTypeOtherError = (value) => {
  const v = clean(value)
  if (!v) return 'Type what kind of pet it is.'
  if (v.length < 2 || v.length > LIMITS.petTypeOtherMax)
    return `Pet type must be 2 to ${LIMITS.petTypeOtherMax} characters.`
  if (!/^\p{L}[\p{L} -]*$/u.test(v)) return 'Use letters, spaces and hyphens only.'
  return ''
}

// Last moment a customer may cancel: CANCEL_HOURS_BEFORE hours before the appointment starts.
export const cancelDeadline = (a) => {
  const d = new Date(`${a.date}T${a.time}:00`)
  d.setHours(d.getHours() - CANCEL_HOURS_BEFORE)
  return d
}
export const canCustomerCancel = (a, now = new Date()) =>
  (a.status === 'Pending' || a.status === 'Confirmed') && now < cancelDeadline(a)

// A slot on today's date is closed once its start time has passed.
export const slotPassed = (date, time, now = new Date()) => new Date(`${date}T${time}:00`) <= now

export const dateError = (date) => {
  if (!date) return 'Choose a date.'
  if (date < todayISO()) return 'Choose today or a future date.'
  if (date > dateISO(LIMITS.bookingDaysAhead))
    return `You can book up to ${LIMITS.bookingDaysAhead} days ahead.`
  return ''
}

// lists = { services: [{ name, price }], vets: [names], slots: ['09:00', ...] } (managed by the admin)
export const bookingErrors = (f, lists) => ({
  petName: petNameError(f.petName),
  petType: PET_TYPES.includes(f.petType) ? '' : 'Choose a pet type.',
  petTypeOther: f.petType === 'Other' ? petTypeOtherError(f.petTypeOther) : '',
  service: lists.services.some((s) => s.name === f.service) ? '' : 'Choose a service.',
  vet: lists.vets.includes(f.vet) ? '' : 'Choose a veterinarian.',
  date: dateError(f.date),
  time: !lists.slots.includes(f.time)
    ? 'Choose a time slot.'
    : !dateError(f.date) && slotPassed(f.date, f.time)
      ? 'That time has already passed.'
      : '',
  notes: clean(f.notes).length > LIMITS.notesMax ? `Notes must be at most ${LIMITS.notesMax} characters.` : '',
})

// Returns the 09XXXXXXXXX form (also converts a pasted +63 number).
export const normalizeContact = (v) =>
  String(v ?? '')
    .replace(/[\s()-]/g, '')
    .replace(/^\+?63(?=9)/, '0')

// Spaces the number as it is typed: 0917 123 4567. Starting with 9 or +63 also becomes 09...
export const formatContact = (v) => {
  let d = normalizeContact(v).replace(/\D/g, '')
  if (d.startsWith('9')) d = '0' + d
  d = d.slice(0, 11)
  return [d.slice(0, 4), d.slice(4, 7), d.slice(7)].filter(Boolean).join(' ')
}

export const contactError = (v) => {
  if (!String(v ?? '').trim()) return 'Enter a contact number.'
  if (!/^09\d{9}$/.test(normalizeContact(v))) return 'Enter 11 digits starting with 09 (09XX XXX XXXX).'
  return ''
}

export const addressError = (value) => {
  const v = clean(value)
  if (!v) return 'Enter a delivery address.'
  if (v.length < LIMITS.addressMin) return 'Enter a complete address (house no., street, barangay, city).'
  if (v.length > LIMITS.addressMax) return `Address must be at most ${LIMITS.addressMax} characters.`
  if (!/\p{L}/u.test(v)) return 'Address must include a street or place name.'
  return ''
}

const wholeNumberError = (value, label) => {
  const v = String(value ?? '').trim()
  if (!v) return `Enter the ${label}.`
  if (!/^\d+$/.test(v)) return `The ${label} must be a whole number, 0 or more.`
  if (Number(v) > LIMITS.stockMax) return `The ${label} cannot exceed ${LIMITS.stockMax.toLocaleString()}.`
  return ''
}

export const categoryError = (value, categories) => {
  const v = clean(value)
  if (v.length < 2 || v.length > LIMITS.categoryMax) return `Category must be 2 to ${LIMITS.categoryMax} characters.`
  if (!/^\p{L}[\p{L}\p{N} &'-]*$/u.test(v)) return 'Start with a letter; use letters, numbers, spaces, & or -.'
  if (categories.some((c) => c.toLowerCase() === v.toLowerCase())) return 'That category already exists.'
  return ''
}

export const productErrors = (p, products, categories) => {
  const name = clean(p.name)
  const price = String(p.price ?? '').trim()
  const duplicate = products.some((x) => x.id !== p.id && clean(x.name).toLowerCase() === name.toLowerCase())
  return {
    name:
      name.length < 2 || name.length > LIMITS.productNameMax
        ? `Name must be 2 to ${LIMITS.productNameMax} characters.`
        : duplicate
          ? 'A product with this name already exists.'
          : '',
    category: categories.includes(p.category) ? '' : 'Choose a category.',
    price:
      !/^\d+(\.\d{1,2})?$/.test(price) || !(Number(price) > 0)
        ? 'Enter a price above 0, with up to 2 decimals.'
        : Number(price) > LIMITS.priceMax
          ? `Price cannot exceed ${LIMITS.priceMax.toLocaleString()}.`
          : '',
    stock: wholeNumberError(p.stock, 'stock'),
    reorderLevel: wholeNumberError(p.reorderLevel, 'reorder level'),
  }
}

// ---- status steps: only these moves are allowed ----
export const APPT_NEXT = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
}

// each booking slot is one hour (the admin keeps slots at least an hour apart)
export const SLOT_MINUTES = 60
const apptStart = (a) => new Date(`${a.date}T${a.time}:00`)
// completion is allowed only once the appointment's time has started
export const apptStarted = (a, now = new Date()) => apptStart(a) <= now
// inside its one-hour slot right now
export const apptOngoing = (a, now = new Date()) =>
  apptStarted(a, now) && now < new Date(apptStart(a).getTime() + SLOT_MINUTES * 60000)

export const nextApptStatuses = (a, now = new Date()) =>
  APPT_NEXT[a.status].filter(
    (s) => !(s === 'Completed' && !apptStarted(a, now)) && !(s === 'Confirmed' && a.date < todayISO())
  )

export const nextOrderStatuses = (o) => {
  const handover = o.fulfillment === 'delivery' ? 'Out for Delivery' : 'Ready for Pickup'
  const next = { Pending: 'Preparing', Preparing: handover, [handover]: 'Completed' }[o.status]
  return next ? [next, 'Cancelled'] : []
}
