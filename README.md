# VetCare: Integrated Online System Prototype

A React (Vite) prototype for **An Integrated Online System for Veterinary Appointment Booking, Pet Supplies Ordering with Delivery or Pickup Option, and Real-Time Stock Checking**.

## Run it in VS Code

1. Install [Node.js](https://nodejs.org) (v18 or newer).
2. Open this folder in VS Code, then open the terminal (`Ctrl + ~`).
3. Run:

```bash
npm install
npm run dev
```

4. Open the local address shown in the terminal (usually http://localhost:5173).

## Demo accounts

| Role     | Email                 | Password     |
| -------- | --------------------- | ------------ |
| Admin    | admin@vetcare.ph      | admin123     |
| Staff    | staff@vetcare.ph      | staff123     |
| Customer | customer@vetcare.ph   | customer123  |

New customers can also sign up from the login screen.

## What each role can do

**Customer**
- Book a vet appointment (service, veterinarian, date, time slot). Slots already booked for that vet are disabled.
- Browse the pet shop with live stock, add to cart, and check out with **Store pickup** or **Delivery** (delivery needs an address and adds a flat fee).
- Track and cancel their own orders and appointments.

**Staff**
- Confirm, complete or cancel appointments.
- Process orders (status choices differ for pickup vs delivery).
- Monitor stock and adjust quantities (-1, +1, +10).

**Admin**
- Dashboard: today's appointments, pending items, open orders, low-stock count, completed sales.
- Everything staff can do, plus add/edit/delete products and manage user accounts.

## How "real-time stock" works in this prototype

- Stock is deducted the moment an order is placed, and restored if the order is cancelled.
- Checkout re-checks stock right before confirming, so nobody can order more than what is left.
- Data is saved in the browser (`localStorage`) and synced between tabs instantly. Try it: log in as a customer in one tab and as staff in another, place an order, and watch the stock change in the staff tab.
- Use **Reset demo data** (admin sidebar) to restore the sample data.

## Project structure

```
src/
  main.jsx            entry point
  App.jsx             layout, role-based navigation
  store.jsx           app state (reducer + localStorage sync)
  utils.js            helpers (currency, dates, stock status)
  data/seed.js        sample users, products, appointments, orders
  components/         Login, shared UI pieces
  pages/              Booking, Shop, MyOrders, ManageAppointments,
                      ManageOrders, Stock, Dashboard, Users
```

## Prototype limits (and next steps for the full system)

- No real backend or database: data lives in the browser. For the final system, replace `store.jsx` with API calls (for example Node/Express + MySQL or Firebase) and add real-time updates with WebSockets.
- Passwords are stored in plain text for demo purposes only. Use hashed passwords and proper authentication in the real build.
- No online payment, email/SMS notifications, or reports yet.
