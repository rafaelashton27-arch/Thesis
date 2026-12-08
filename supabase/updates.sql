-- =====================================================================
-- VetCare: product categories, "Other" pet type, cancellation rules,
-- staff-only order handling, activate/deactivate accounts.
-- Run AFTER schema.sql and BEFORE validations.sql / notifications.sql.
-- Safe to run again.
-- Keep CANCEL_HOURS_BEFORE in src/data/seed.js equal to v_cancel_hours below.
-- =====================================================================

-- ---------- NEW COLUMNS ------------------------------------------------
-- the pet type typed by the customer when "Other" is chosen
alter table public.appointments add column if not exists pet_type_other text not null default '';
-- who cancelled: 'customer', 'staff' or 'admin' (empty while not cancelled)
alter table public.appointments add column if not exists cancelled_by text not null default '';
alter table public.orders       add column if not exists cancelled_by text not null default '';
-- deactivated accounts cannot use the system until an admin activates them again
alter table public.profiles     add column if not exists active boolean not null default true;

-- Role of the logged-in user, or null when the account is deactivated
-- (so every staff/admin permission is closed for deactivated accounts).
create or replace function public.app_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_active()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select active from public.profiles where id = auth.uid()), false)
$$;
revoke all on function public.is_active() from public, anon;
grant execute on function public.is_active() to authenticated;

-- deactivated customers cannot book
drop policy if exists "appointments: customer insert" on public.appointments;
create policy "appointments: customer insert" on public.appointments
  for insert to authenticated
  with check (customer_id = auth.uid() and status = 'Pending' and public.is_active());

-- ---------- PRODUCT CATEGORIES ------------------------------------------
create table if not exists public.categories (
  name text primary key,
  created_at timestamptz not null default now()
);
-- names are unique regardless of upper/lower case
create unique index if not exists categories_name_lower_idx on public.categories (lower(name));

insert into public.categories (name)
select c from unnest(array['Food', 'Treats', 'Health', 'Grooming', 'Accessories']) as c
where not exists (select 1 from public.categories where lower(name) = lower(c));

-- keep categories that products already use
insert into public.categories (name)
select distinct p.category from public.products p
where not exists (select 1 from public.categories c where lower(c.name) = lower(p.category));

alter table public.categories enable row level security;
-- newer Supabase projects do not give the API access to new tables automatically
grant select, insert on public.categories to authenticated;

drop policy if exists "categories: read" on public.categories;
create policy "categories: read" on public.categories
  for select to authenticated using (true);

drop policy if exists "categories: admin insert" on public.categories;
create policy "categories: admin insert" on public.categories
  for insert to authenticated with check (public.app_role() = 'admin');

create or replace function public.check_category()
returns trigger language plpgsql set search_path = public as $$
begin
  new.name := trim(regexp_replace(new.name, '\s+', ' ', 'g'));
  if char_length(new.name) not between 2 and 30 or new.name !~ '^[[:alpha:]][[:alpha:][:digit:] &''-]*$' then
    raise exception 'Category name must be 2 to 30 letters, numbers, spaces, & or -.';
  end if;
  if exists (select 1 from public.categories c where lower(c.name) = lower(new.name)) then
    raise exception 'That category already exists.';
  end if;
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists check_category on public.categories;
create trigger check_category before insert on public.categories
  for each row execute function public.check_category();

-- Admins can rename a category (its products move with it) or delete an unused one.
create or replace function public.rename_category(p_old text, p_new text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_new text := trim(regexp_replace(coalesce(p_new, ''), '\s+', ' ', 'g'));
  v_old text;
begin
  if public.app_role() is distinct from 'admin' then
    raise exception 'Only admins can rename categories.';
  end if;
  select name into v_old from public.categories where name = p_old for update;
  if v_old is null then
    raise exception 'That category no longer exists.';
  end if;
  if char_length(v_new) not between 2 and 30 or v_new !~ '^[[:alpha:]][[:alpha:][:digit:] &''-]*$' then
    raise exception 'Category name must be 2 to 30 letters, numbers, spaces, & or -.';
  end if;
  if exists (select 1 from public.categories c where lower(c.name) = lower(v_new) and c.name <> v_old) then
    raise exception 'That category already exists.';
  end if;
  if v_new = v_old then
    return v_new;
  end if;
  update public.categories set name = v_new where name = v_old;
  update public.products set category = v_new where category = v_old;
  return v_new;
end;
$$;

create or replace function public.delete_category(p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if public.app_role() is distinct from 'admin' then
    raise exception 'Only admins can delete categories.';
  end if;
  select count(*) into v_count from public.products where category = p_name;
  if v_count > 0 then
    raise exception 'This category still has % product(s). Move them to another category first.', v_count;
  end if;
  delete from public.categories where name = p_name;
  if not found then
    raise exception 'That category no longer exists.';
  end if;
end;
$$;

revoke all on function public.rename_category(text, text) from public, anon;
revoke all on function public.delete_category(text) from public, anon;
grant execute on function public.rename_category(text, text) to authenticated;
grant execute on function public.delete_category(text) to authenticated;

-- ---------- STATUS CHANGES ---------------------------------------------
-- Change an order's status. Cancelling puts the items back into stock and records who cancelled.
-- Only staff manage orders (admin can view them only); a customer can only cancel their own Pending order.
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

  update public.orders
  set status = p_status,
      cancelled_by = case when p_status = 'Cancelled' then coalesce(r, 'customer') else cancelled_by end
  where id = p_id;
end;
$$;

-- Change an appointment's status and record who cancelled.
-- Staff/admin can set any status. A customer can cancel their own booking only until
-- v_cancel_hours before the appointment starts.
create or replace function public.set_appointment_status(p_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.appointments;
  r text := public.app_role();
  v_cancel_hours integer := 24;
  v_now timestamp := now() at time zone 'Asia/Manila';
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;

  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;

  select * into a from public.appointments where id = p_id;
  if not found then raise exception 'Appointment not found.'; end if;

  -- staff handle appointments; admins can only view them
  if r = 'staff' then
    null;
  elsif r = 'admin' then
    raise exception 'Admins can view appointments only. Appointment status is managed by staff.';
  elsif a.customer_id = auth.uid() and p_status = 'Cancelled' and a.status in ('Pending', 'Confirmed') then
    if a.appt_date + a.appt_time::time - make_interval(hours => v_cancel_hours) <= v_now then
      raise exception 'Appointments can only be cancelled up to % hours before the schedule. Please contact the clinic.', v_cancel_hours;
    end if;
  else
    raise exception 'You are not allowed to do that.';
  end if;

  update public.appointments
  set status = p_status,
      cancelled_by = case when p_status = 'Cancelled' then coalesce(r, 'customer') else cancelled_by end
  where id = p_id;
end;
$$;

revoke all on function public.set_order_status(text, text)       from public, anon;
revoke all on function public.set_appointment_status(text, text) from public, anon;
grant execute on function public.set_order_status(text, text)       to authenticated;
grant execute on function public.set_appointment_status(text, text) to authenticated;

-- ---------- ORDER ARCHIVE -----------------------------------------------
-- Only the admin archives finished orders (completed or cancelled) to keep the Orders tab tidy.
-- Staff can still see the archived list.
-- Archiving only hides the order from the main list; customers still see it in My Orders.
alter table public.orders add column if not exists archived_at timestamptz;

create or replace function public.set_order_archived(p_id text, p_archived boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if public.app_role() is distinct from 'admin' then
    raise exception 'Only the admin can archive orders.';
  end if;
  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if p_archived and o.status not in ('Completed', 'Cancelled') then
    raise exception 'Only completed or cancelled orders can be archived.';
  end if;
  update public.orders set archived_at = case when p_archived then now() else null end where id = p_id;
end;
$$;

revoke all on function public.set_order_archived(text, boolean) from public, anon;
grant execute on function public.set_order_archived(text, boolean) to authenticated;

-- Archived orders are the admin's: staff only see orders that are not archived.
-- Customers always see their own orders; the admin sees everything.
drop policy if exists "orders: read" on public.orders;
create policy "orders: read" on public.orders
  for select to authenticated
  using (
    customer_id = auth.uid()
    or public.app_role() = 'admin'
    or (public.app_role() = 'staff' and archived_at is null)
  );

drop policy if exists "order_items: read" on public.order_items;
create policy "order_items: read" on public.order_items
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and (o.customer_id = auth.uid()
           or public.app_role() = 'admin'
           or (public.app_role() = 'staff' and o.archived_at is null))
  ));

-- ---------- REAL-TIME ---------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'categories'
  ) then
    alter publication supabase_realtime add table public.categories;
  end if;
end $$;

-- ---------- REFRESH THE API ---------------------------------------------
-- Makes Supabase's API see the new columns right away
-- (fixes "Could not find the 'active' column of 'profiles' in the schema cache").
notify pgrst, 'reload schema';
