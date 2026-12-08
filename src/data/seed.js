// Fixed lists used by the forms. Products, users, appointments and orders
// now live in Supabase (see supabase/schema.sql).

export const SERVICES = [
  { name: 'General Check-up', price: 350 },
  { name: 'Vaccination', price: 500 },
  { name: 'Deworming', price: 250 },
  { name: 'Grooming', price: 450 },
  { name: 'Dental Cleaning', price: 1200 },
  { name: 'Minor Surgery Consult', price: 600 },
]

export const VETS = ['Dr. Santos', 'Dr. Reyes']
export const SLOTS = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00']
export const PET_TYPES = ['Dog', 'Cat', 'Bird', 'Rabbit', 'Other']
// starting categories; the admin can add more (saved in the categories table)
export const CATEGORIES = ['Food', 'Treats', 'Health', 'Grooming', 'Accessories']
export const DELIVERY_FEE = 50 // must match the fee inside place_order() in schema.sql
// customers can cancel an appointment until this many hours before it starts.
// must match v_cancel_hours in set_appointment_status() in supabase/updates.sql
export const CANCEL_HOURS_BEFORE = 24
