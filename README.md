# VetCare: Integrated Online System (React + Supabase)

**An Integrated Online System for Veterinary Appointment Booking, Pet Supplies Ordering with Delivery or Pickup Option, and Real-Time Stock Checking**

Frontend: React (Vite). Backend: Supabase (PostgreSQL database, authentication, row level security, realtime).

## One-time Supabase setup

1. **Create the tables.** In Supabase open **SQL Editor → New query**, paste the whole file `supabase/schema.sql`, and click **Run**. Run it only once.
   Then run these, in this order, each in a new query (all are safe to run again). If you already ran `schema.sql` before, run only these four:
   1. `supabase/updates.sql` (product categories, the "Other" pet type field, appointment cancellation limit, who cancelled)
   2. `supabase/validations.sql`
   3. `supabase/notifications.sql`
   4. `supabase/migration-2-vets-feedback-refunds.sql` (vet cards, order feedback, refund requests)
   5. `supabase/migration-3-refund-checks-order-steps.sql` (staff check the item or proof before a refund; order status moves one step at a time)
2. **Turn off email confirmation (easier for demos).** Go to **Authentication → Sign In / Providers → Email** and switch **Confirm email** off. Otherwise every new account must click a link in an email first.
3. **Add your key.** Open **Project Settings → API Keys**, copy the **anon / publishable** key, and paste it into the `.env` file:

   ```
   VITE_SUPABASE_URL=https://uiixvnwznswbctdbqfnh.supabase.co
   VITE_SUPABASE_ANON_KEY=paste-your-key-here
   ```

   Never put the `service_role` key in this project. `.env` is already in `.gitignore`.

## Run it in VS Code

```bash
npm install
npm run dev
```

Open the address shown in the terminal (usually http://localhost:5173).

## Make your first admin

1. In the app, click **Sign up** and create an account with the email you want as admin.
2. In Supabase **SQL Editor**, run (change the email):

   ```sql
   update public.profiles set role = 'admin' where email = 'your-email@example.com';
   ```

3. Log out and log in again. The admin can now open **Users** and promote other accounts to **staff** or **admin**. Every new sign-up starts as a **customer**.

## What each role can do

**Customer:** book vet appointments (booked slots are disabled), shop with live stock, check out with store pickup or delivery, track and cancel their own pending orders and appointments.

**Staff:** confirm, complete or cancel appointments, process orders (pickup and delivery have different status steps), and adjust stock.

**Admin:** dashboard with low-stock alerts and sales, add / edit / delete products, manage user roles, plus everything staff can do.

## How the backend works

| Part | Where | What it does |
| --- | --- | --- |
| Tables | `supabase/schema.sql` | `profiles`, `products`, `appointments`, `orders`, `order_items` |
| Login | Supabase Auth | Email and password. A trigger creates a customer profile on sign-up. |
| Security | Row Level Security | Customers only see their own orders and appointments. Only admin edits products and roles. |
| Orders | `place_order()` function | Checks stock, takes prices from the database, deducts stock in one transaction. Two customers cannot buy the last item. |
| Cancel | `set_order_status()` function | Cancelling an order puts the items back in stock. |
| Double booking | unique index | A vet cannot have two active appointments at the same date and time. |
| Real-time stock | Supabase Realtime | Any change to products, orders or appointments refreshes every open screen. |

Test real-time: log in as a customer in one browser and staff in another, place an order, and watch the stock number change on the staff screen without refreshing.

## Project structure

```
supabase/schema.sql   database tables, security rules, functions, sample products
src/
  supabaseClient.js   connects to Supabase using .env
  store.jsx           login, loading data, actions, realtime updates
  App.jsx             layout and role-based navigation
  validation.js       input rules used by every form
  components/         Login, shared UI pieces
  pages/              Booking, Shop, MyOrders, ManageAppointments,
                      ManageOrders, Stock, Dashboard, Users
  data/seed.js        fixed lists (services, vets, time slots, categories)
```

## Ideas for the final version

- Deploy the frontend on Vercel or Netlify (add the two `VITE_` values as environment variables there).
- Email or SMS notifications, pet profiles with medical history, reports and printable receipts.
- Online payment (GCash / card) instead of pay at store and cash on delivery.
