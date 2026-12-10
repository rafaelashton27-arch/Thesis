-- =====================================================================
-- VetCare: Supabase schema
-- Paste this whole file into Supabase > SQL Editor > New query > Run.
-- Run it ONCE on a fresh project.
-- =====================================================================

-- ---------- TABLES ----------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text,
  role text not null default 'customer' check (role in ('admin', 'staff', 'customer')),
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  price numeric(10,2) not null check (price > 0),
  stock integer not null default 0 check (stock >= 0),
  reorder_level integer not null default 5 check (reorder_level >= 0),
  created_at timestamptz not null default now()
);

create table public.appointments (
  id text primary key default ('A-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6))),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null,
  pet_name text not null,
  pet_type text not null,
  service text not null,
  vet text not null,
  appt_date date not null,
  appt_time text not null,
  notes text not null default '',
  status text not null default 'Pending'
    check (status in ('Pending', 'Confirmed', 'Completed', 'Cancelled')),
  created_at timestamptz not null default now()
);

-- A vet cannot be double-booked at the same date and time (cancelled bookings free the slot).
create unique index appointments_one_per_slot
  on public.appointments (vet, appt_date, appt_time)
  where status <> 'Cancelled';

create table public.orders (
  id text primary key default ('O-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6))),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null,
  fulfillment text not null check (fulfillment in ('pickup', 'delivery')),
  address text not null default '',
  contact text not null,
  payment text not null,
  subtotal numeric(10,2) not null default 0,
  fee numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  status text not null default 'Pending'
    check (status in ('Pending', 'Preparing', 'Ready for Pickup', 'Out for Delivery', 'Completed', 'Cancelled')),
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  price numeric(10,2) not null,
  qty integer not null check (qty > 0)
);
create index order_items_order_id_idx on public.order_items (order_id);

-- ---------- AUTO-CREATE A PROFILE WHEN SOMEONE SIGNS UP ----------------
-- Everyone who signs up starts as a customer. Only an admin can promote them.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)),
    new.email,
    'customer'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Returns the role of the logged-in user (used by the security rules below).
create or replace function public.app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

-- ---------- ROW LEVEL SECURITY (who can see / change what) --------------

alter table public.profiles     enable row level security;
alter table public.products     enable row level security;
alter table public.appointments enable row level security;
alter table public.orders       enable row level security;
alter table public.order_items  enable row level security;

-- profiles: you see yourself; admin sees everyone and can change roles
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.app_role() = 'admin');

create policy "profiles: admin update" on public.profiles
  for update to authenticated
  using (public.app_role() = 'admin')
  with check (public.app_role() = 'admin');

-- products: any logged-in user can view; only admin can add / edit / delete
-- (staff adjust quantities through the adjust_stock function below)
create policy "products: read" on public.products
  for select to authenticated using (true);

create policy "products: admin insert" on public.products
  for insert to authenticated with check (public.app_role() = 'admin');

create policy "products: admin update" on public.products
  for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

create policy "products: admin delete" on public.products
  for delete to authenticated using (public.app_role() = 'admin');

-- appointments: customers see and create their own; staff/admin see all
-- (status changes go through set_appointment_status below)
create policy "appointments: read" on public.appointments
  for select to authenticated
  using (customer_id = auth.uid() or public.app_role() in ('admin', 'staff'));

create policy "appointments: customer insert" on public.appointments
  for insert to authenticated
  with check (customer_id = auth.uid() and status = 'Pending');

-- orders and items: read only; orders are created/changed through functions below
create policy "orders: read" on public.orders
  for select to authenticated
  using (customer_id = auth.uid() or public.app_role() in ('admin', 'staff'));

create policy "order_items: read" on public.order_items
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and (o.customer_id = auth.uid() or public.app_role() in ('admin', 'staff'))
  ));

-- ---------- TABLE PERMISSIONS ------------------------------------------
-- Newer Supabase projects do not give logged-in users access to new tables
-- automatically. These grants open the doors; the policies above still decide
-- which ROWS each person may see or change.

grant usage on schema public to authenticated;
grant select on public.profiles, public.products, public.appointments,
                public.orders, public.order_items to authenticated;
grant update on public.profiles to authenticated;
grant insert on public.appointments to authenticated;
grant insert, update, delete on public.products to authenticated;
grant execute on function public.app_role() to authenticated;

-- ---------- FUNCTIONS (the "backend logic") -----------------------------

-- Place an order. Prices come from the database, stock is checked and deducted
-- in one transaction, so two customers can never buy the last item together.
create or replace function public.place_order(
  p_items jsonb,
  p_fulfillment text,
  p_address text,
  p_contact text,
  p_payment text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_order_id text;
  v_item jsonb;
  v_prod public.products;
  v_qty integer;
  v_subtotal numeric := 0;
  v_fee numeric := 0;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;

  select name into v_name from public.profiles where id = v_uid;
  if v_name is null then raise exception 'Profile not found.'; end if;

  if p_fulfillment not in ('pickup', 'delivery') then
    raise exception 'Choose pickup or delivery.';
  end if;
  if p_fulfillment = 'delivery' and coalesce(trim(p_address), '') = '' then
    raise exception 'A delivery address is required.';
  end if;
  if coalesce(trim(p_contact), '') = '' then
    raise exception 'A contact number is required.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty.';
  end if;

  if p_fulfillment = 'delivery' then v_fee := 50; end if;

  insert into public.orders (customer_id, customer_name, fulfillment, address, contact, payment, fee)
  values (
    v_uid, v_name, p_fulfillment,
    case when p_fulfillment = 'delivery' then trim(p_address) else '' end,
    trim(p_contact), p_payment, v_fee
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::integer;
    if v_qty is null or v_qty <= 0 then raise exception 'Invalid quantity.'; end if;

    select * into v_prod
    from public.products
    where id = (v_item->>'product_id')::uuid
    for update;

    if not found then raise exception 'A product in your cart no longer exists.'; end if;
    if v_prod.stock < v_qty then
      raise exception 'Not enough stock for "%" (only % left).', v_prod.name, v_prod.stock;
    end if;

    update public.products set stock = stock - v_qty where id = v_prod.id;

    insert into public.order_items (order_id, product_id, name, price, qty)
    values (v_order_id, v_prod.id, v_prod.name, v_prod.price, v_qty);

    v_subtotal := v_subtotal + v_prod.price * v_qty;
  end loop;

  update public.orders
  set subtotal = v_subtotal, total = v_subtotal + v_fee
  where id = v_order_id;

  return v_order_id;
end;
$$;

-- Change an order's status. Cancelling puts the items back into stock.
-- Staff/admin can set any status; a customer can only cancel their own Pending order.
create or replace function public.set_order_status(p_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders;
  r text := public.app_role();
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;

  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Order not found.'; end if;

  if r in ('admin', 'staff') then
    null;
  elsif o.customer_id = auth.uid() and o.status = 'Pending' and p_status = 'Cancelled' then
    null;
  else
    raise exception 'You are not allowed to do that.';
  end if;

  if o.status = 'Cancelled' then raise exception 'A cancelled order cannot be changed.'; end if;

  if p_status not in ('Pending', 'Preparing', 'Ready for Pickup', 'Out for Delivery', 'Completed', 'Cancelled') then
    raise exception 'Invalid status.';
  end if;

  if p_status = 'Cancelled' then
    update public.products p
    set stock = p.stock + i.qty
    from public.order_items i
    where i.order_id = o.id and i.product_id = p.id;
  end if;

  update public.orders set status = p_status where id = p_id;
end;
$$;

-- Change an appointment's status.
-- Staff/admin can set any status; a customer can only cancel their own booking.
create or replace function public.set_appointment_status(p_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.appointments;
  r text := public.app_role();
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;

  select * into a from public.appointments where id = p_id;
  if not found then raise exception 'Appointment not found.'; end if;

  if r in ('admin', 'staff') then
    null;
  elsif a.customer_id = auth.uid() and p_status = 'Cancelled' and a.status in ('Pending', 'Confirmed') then
    null;
  else
    raise exception 'You are not allowed to do that.';
  end if;

  update public.appointments set status = p_status where id = p_id;
end;
$$;

-- Staff/admin stock adjustment (+/- quantity, never below zero).
create or replace function public.adjust_stock(p_id uuid, p_delta integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(public.app_role(), '') not in ('admin', 'staff') then
    raise exception 'You are not allowed to do that.';
  end if;
  update public.products set stock = greatest(0, stock + p_delta) where id = p_id;
end;
$$;

-- Only logged-in users may call these functions.
revoke all on function public.place_order(jsonb, text, text, text, text) from public, anon;
revoke all on function public.set_order_status(text, text)               from public, anon;
revoke all on function public.set_appointment_status(text, text)         from public, anon;
revoke all on function public.adjust_stock(uuid, integer)                from public, anon;
grant execute on function public.place_order(jsonb, text, text, text, text) to authenticated;
grant execute on function public.set_order_status(text, text)               to authenticated;
grant execute on function public.set_appointment_status(text, text)         to authenticated;
grant execute on function public.adjust_stock(uuid, integer)                to authenticated;

-- ---------- REAL-TIME ---------------------------------------------------
-- Lets the app receive live changes (this is the "real-time stock checking").

alter publication supabase_realtime add table
  public.products, public.appointments, public.orders, public.order_items, public.profiles;

-- ---------- SAMPLE PRODUCTS ----------------------------------------------

insert into public.products (name, category, price, stock, reorder_level) values
  ('Premium Dog Food 5kg',      'Food',        1250, 24, 8),
  ('Cat Dry Food 2kg',          'Food',         680,  5, 8),
  ('Puppy Starter Kibble 1kg',  'Food',         420,  0, 5),
  ('Chicken Jerky Treats',      'Treats',       120, 40, 10),
  ('Dental Chew Sticks',        'Treats',       180, 15, 10),
  ('Flea & Tick Drops',         'Health',       350, 12, 6),
  ('Multivitamin Syrup 60ml',   'Health',       290,  9, 6),
  ('Oatmeal Pet Shampoo',       'Grooming',     260, 18, 6),
  ('Adjustable Dog Collar',     'Accessories',  150, 30, 8),
  ('Cat Scratching Post',       'Accessories',  890,  3, 4);

-- =====================================================================
-- AFTER RUNNING THIS FILE:
-- 1. Sign up in the app with the email you want as admin.
-- 2. Come back here and run (change the email):
--      update public.profiles set role = 'admin' where email = 'your-email@example.com';
-- 3. Log in again. You can now promote other users to staff from the Users page.
-- =====================================================================
