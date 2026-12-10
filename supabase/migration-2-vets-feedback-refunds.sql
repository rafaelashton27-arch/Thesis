-- =====================================================================
-- VetCare: Migration 2  (vets, delivery feedback, refund requests)
-- Paste in Supabase > SQL Editor > New query > Run.
-- Safe to run more than once: it skips anything that already exists.
-- Run it AFTER schema.sql, updates.sql and validations.sql.
-- Already ran an older copy? Run this one again: it puts back the order rules
-- (admins view orders only, deactivated accounts blocked) that the older copy replaced.
-- =====================================================================

-- ---------- VETS (shown as cards on the booking page) ------------------

create table if not exists public.vets (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  specialty text not null default 'General Practice',
  schedule text not null default 'Mon-Sat, 9:00 AM - 5:00 PM',
  bio text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- If a vets table already existed with fewer columns, add what the app needs.
-- Existing rows are kept.
alter table public.vets add column if not exists specialty text not null default 'General Practice';
alter table public.vets add column if not exists schedule text not null default 'Mon-Sat, 9:00 AM - 5:00 PM';
alter table public.vets add column if not exists bio text not null default '';
alter table public.vets add column if not exists active boolean not null default true;
alter table public.vets alter column id set default gen_random_uuid();
create unique index if not exists vets_name_unique on public.vets (name);

alter table public.vets enable row level security;

drop policy if exists "vets: read" on public.vets;
drop policy if exists "vets: admin insert" on public.vets;
drop policy if exists "vets: admin update" on public.vets;
drop policy if exists "vets: admin delete" on public.vets;

create policy "vets: read" on public.vets
  for select to authenticated using (true);
create policy "vets: admin insert" on public.vets
  for insert to authenticated with check (public.app_role() = 'admin');
create policy "vets: admin update" on public.vets
  for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');
create policy "vets: admin delete" on public.vets
  for delete to authenticated using (public.app_role() = 'admin');

grant select, insert, update, delete on public.vets to authenticated;

-- vets are added and renamed through save_vet (updates.sql); this only fills in the two starting vets' cards
update public.vets set specialty = 'General Practice & Vaccination',
  bio = 'Handles check-ups, vaccinations, deworming and everyday pet care.'
where lower(name) = 'dr. santos' and bio = '';
update public.vets set specialty = 'Surgery & Dental Care',
  bio = 'Handles dental cleaning, minor surgery consults and special cases.'
where lower(name) = 'dr. reyes' and bio = '';

-- Admin sets the specialty shown on a vet's card (called right after save_vet).
create or replace function public.save_vet_details(p_name text, p_specialty text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_spec text := trim(regexp_replace(coalesce(p_specialty, ''), '\s+', ' ', 'g'));
begin
  perform public.require_admin();
  if char_length(v_spec) > 60 then raise exception 'Specialty can be at most 60 characters.'; end if;
  update public.vets
  set specialty = case when v_spec = '' then 'General Practice' else v_spec end
  where lower(name) = lower(trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')));
  if not found then raise exception 'That veterinarian no longer exists.'; end if;
end;
$$;
revoke all on function public.save_vet_details(text, text) from public, anon;
grant execute on function public.save_vet_details(text, text) to authenticated;

-- ---------- FEEDBACK (customer rates an order after it is delivered) -----

create table if not exists public.order_feedback (
  id uuid primary key default gen_random_uuid(),
  order_id text not null unique references public.orders(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);

alter table public.order_feedback enable row level security;

drop policy if exists "feedback: read" on public.order_feedback;
create policy "feedback: read" on public.order_feedback
  for select to authenticated
  using (customer_id = auth.uid() or public.app_role() in ('admin', 'staff'));

grant select on public.order_feedback to authenticated;

-- ---------- REFUND REQUESTS (for delivered orders) ----------------------

create table if not exists public.refund_requests (
  id text primary key default ('R-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6))),
  order_id text not null unique references public.orders(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null,
  reason text not null,
  amount numeric(10,2) not null,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  staff_note text not null default '',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

alter table public.refund_requests enable row level security;

drop policy if exists "refunds: read" on public.refund_requests;
create policy "refunds: read" on public.refund_requests
  for select to authenticated
  using (customer_id = auth.uid() or public.app_role() in ('admin', 'staff'));

grant select on public.refund_requests to authenticated;

-- An approved refund marks the order as "Refunded".
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('Pending', 'Preparing', 'Ready for Pickup', 'Out for Delivery', 'Completed', 'Cancelled', 'Refunded'));

-- ---------- FUNCTIONS ----------------------------------------------------

-- Customer leaves feedback on their own completed (delivered / picked up) order.
create or replace function public.submit_feedback(p_order_id text, p_rating integer, p_comment text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders;
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Please choose a rating from 1 to 5 stars.';
  end if;

  select * into o from public.orders where id = p_order_id;
  if not found or o.customer_id <> auth.uid() then raise exception 'Order not found.'; end if;
  if o.status <> 'Completed' then
    raise exception 'You can leave feedback once the order is delivered.';
  end if;

  insert into public.order_feedback (order_id, customer_id, rating, comment)
  values (p_order_id, auth.uid(), p_rating, coalesce(trim(p_comment), ''));
exception
  when unique_violation then
    raise exception 'You already left feedback for this order.';
end;
$$;

-- Customer asks for a refund on their own delivered order.
create or replace function public.request_refund(p_order_id text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders;
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then
    raise exception 'Please explain the reason for the refund.';
  end if;

  select * into o from public.orders where id = p_order_id;
  if not found or o.customer_id <> auth.uid() then raise exception 'Order not found.'; end if;
  if o.status <> 'Completed' then
    raise exception 'Refunds can only be requested after the order is completed.';
  end if;

  insert into public.refund_requests (order_id, customer_id, customer_name, reason, amount)
  values (p_order_id, auth.uid(), o.customer_name, trim(p_reason), o.total);
exception
  when unique_violation then
    raise exception 'A refund was already requested for this order.';
end;
$$;

-- Staff / admin approve or reject a refund request.
create or replace function public.resolve_refund(p_id text, p_status text, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  rr public.refund_requests;
begin
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if public.app_role() = 'admin' then
    raise exception 'Admins can view refunds only. Refunds are approved or rejected by staff.';
  end if;
  if coalesce(public.app_role(), '') <> 'staff' then
    raise exception 'You are not allowed to do that.';
  end if;
  if p_status not in ('Approved', 'Rejected') then raise exception 'Invalid status.'; end if;
  if p_status = 'Rejected' and coalesce(length(trim(p_note)), 0) < 5 then
    raise exception 'Give the customer a reason for the rejection.';
  end if;

  select * into rr from public.refund_requests where id = p_id for update;
  if not found then raise exception 'Refund request not found.'; end if;
  if rr.status <> 'Pending' then raise exception 'This request was already resolved.'; end if;

  update public.refund_requests
  set status = p_status, staff_note = coalesce(trim(p_note), ''), resolved_at = now()
  where id = p_id;

  if p_status = 'Approved' then
    update public.orders set status = 'Refunded' where id = rr.order_id;
  end if;
end;
$$;

-- Which time slots are already booked for a vet on a date (any customer).
-- Customers cannot read other people's appointments, so this lets the
-- booking screen grey out slots that are taken.
create or replace function public.taken_slots(p_vet text, p_date date)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(appt_time), '{}')
  from public.appointments
  where vet = p_vet and appt_date = p_date and status <> 'Cancelled'
$$;

-- The order status rules from updates.sql (admins view only, deactivated accounts blocked,
-- who cancelled is recorded), plus: a refunded order can no longer be changed.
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
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;

  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Order not found.'; end if;

  if r = 'admin' then
    raise exception 'Admins can view orders only. Order status is managed by staff.';
  elsif r = 'staff' then
    null;
  elsif o.customer_id = auth.uid() and o.status = 'Pending' and p_status = 'Cancelled' then
    null;
  else
    raise exception 'You are not allowed to do that.';
  end if;

  if o.status in ('Cancelled', 'Refunded') then
    raise exception 'A % order cannot be changed.', lower(o.status);
  end if;

  if p_status not in ('Pending', 'Preparing', 'Ready for Pickup', 'Out for Delivery', 'Completed', 'Cancelled') then
    raise exception 'Invalid status.';
  end if;

  if p_status = 'Cancelled' then
    update public.products p
    set stock = p.stock + i.qty
    from public.order_items i
    where i.order_id = o.id and i.product_id = p.id;
  end if;

  update public.orders
  set status = p_status,
      cancelled_by = case when p_status = 'Cancelled' then coalesce(r, 'customer') else cancelled_by end
  where id = p_id;
end;
$$;

revoke all on function public.submit_feedback(text, integer, text) from public, anon;
revoke all on function public.request_refund(text, text)           from public, anon;
revoke all on function public.resolve_refund(text, text, text)     from public, anon;
revoke all on function public.taken_slots(text, date)              from public, anon;
revoke all on function public.set_order_status(text, text)         from public, anon;
grant execute on function public.submit_feedback(text, integer, text) to authenticated;
grant execute on function public.request_refund(text, text)           to authenticated;
grant execute on function public.resolve_refund(text, text, text)     to authenticated;
grant execute on function public.taken_slots(text, date)              to authenticated;
grant execute on function public.set_order_status(text, text)         to authenticated;

-- ---------- REAL-TIME -----------------------------------------------------
-- Skips tables that are already in the realtime publication.

do $$
declare
  t text;
begin
  foreach t in array array['vets', 'order_feedback', 'refund_requests'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
    end;
  end loop;
end
$$;
