import { dateISO } from '../utils'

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
export const CATEGORIES = ['Food', 'Treats', 'Health', 'Grooming', 'Accessories']
export const DELIVERY_FEE = 50

export const seed = {
  users: [
    { id: 'u-admin', name: 'Admin User', email: 'admin@vetcare.ph', password: 'admin123', role: 'admin' },
    { id: 'u-staff', name: 'Maria Staff', email: 'staff@vetcare.ph', password: 'staff123', role: 'staff' },
    { id: 'u-cust', name: 'Juan Dela Cruz', email: 'customer@vetcare.ph', password: 'customer123', role: 'customer' },
  ],
  products: [
    { id: 'p1', name: 'Premium Dog Food 5kg', category: 'Food', price: 1250, stock: 24, reorderLevel: 8 },
    { id: 'p2', name: 'Cat Dry Food 2kg', category: 'Food', price: 680, stock: 5, reorderLevel: 8 },
    { id: 'p3', name: 'Puppy Starter Kibble 1kg', category: 'Food', price: 420, stock: 0, reorderLevel: 5 },
    { id: 'p4', name: 'Chicken Jerky Treats', category: 'Treats', price: 120, stock: 40, reorderLevel: 10 },
    { id: 'p5', name: 'Dental Chew Sticks', category: 'Treats', price: 180, stock: 15, reorderLevel: 10 },
    { id: 'p6', name: 'Flea & Tick Drops', category: 'Health', price: 350, stock: 12, reorderLevel: 6 },
    { id: 'p7', name: 'Multivitamin Syrup 60ml', category: 'Health', price: 290, stock: 9, reorderLevel: 6 },
    { id: 'p8', name: 'Oatmeal Pet Shampoo', category: 'Grooming', price: 260, stock: 18, reorderLevel: 6 },
    { id: 'p9', name: 'Adjustable Dog Collar', category: 'Accessories', price: 150, stock: 30, reorderLevel: 8 },
    { id: 'p10', name: 'Cat Scratching Post', category: 'Accessories', price: 890, stock: 3, reorderLevel: 4 },
  ],
  appointments: [
    {
      id: 'A-1001', customerId: 'u-cust', customerName: 'Juan Dela Cruz', petName: 'Bantay', petType: 'Dog',
      service: 'Vaccination', vet: 'Dr. Santos', date: dateISO(1), time: '10:00', notes: 'Annual anti-rabies shot',
      status: 'Confirmed', createdAt: new Date().toISOString(),
    },
    {
      id: 'A-1002', customerId: 'u-cust', customerName: 'Juan Dela Cruz', petName: 'Mingming', petType: 'Cat',
      service: 'General Check-up', vet: 'Dr. Reyes', date: dateISO(2), time: '14:00', notes: '',
      status: 'Pending', createdAt: new Date().toISOString(),
    },
  ],
  orders: [
    {
      id: 'O-2001', customerId: 'u-cust', customerName: 'Juan Dela Cruz',
      items: [{ productId: 'p4', name: 'Chicken Jerky Treats', price: 120, qty: 2 }],
      fulfillment: 'pickup', address: '', contact: '09171234567', payment: 'Pay at store',
      subtotal: 240, fee: 0, total: 240, status: 'Ready for Pickup', createdAt: new Date().toISOString(),
    },
  ],
}
