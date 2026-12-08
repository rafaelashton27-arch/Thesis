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

-- ---------- VETERINARIANS, SERVICES AND TIME SLOTS -----------------------
-- Managed by the admin from the Appointments page (functions below).
-- Bookings store the vet / service names as text: renaming updates them, and an item
-- cannot be deleted while upcoming Pending/Confirmed appointments still use it.
create table if not exists public.vets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists vets_name_lower_idx on public.vets (lower(name));

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price numeric(10,2) not null check (price > 0 and price <= 100000),
  created_at timestamptz not null default now()
);
create unique index if not exists services_name_lower_idx on public.services (lower(name));

create table if not exists public.time_slots (
  id uuid primary key default gen_random_uuid(),
  slot_time text not null unique check (slot_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  created_at timestamptz not null default now()
);

-- starting lists (the ones the app used before)
insert into public.vets (name)
select v from unnest(array['Dr. Santos', 'Dr. Reyes']) v
where not exists (select 1 from public.vets x where lower(x.name) = lower(v));
insert into public.services (name, price)
select s.n, s.p from (values ('General Check-up', 350), ('Vaccination', 500), ('Deworming', 250),
  ('Grooming', 450), ('Dental Cleaning', 1200), ('Minor Surgery Consult', 600)) s(n, p)
where not exists (select 1 from public.services x where lower(x.name) = lower(s.n));
insert into public.time_slots (slot_time)
select t from unnest(array['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00']) t
where not exists (select 1 from public.time_slots x where x.slot_time = t);

alter table public.vets enable row level security;
alter table public.services enable row level security;
alter table public.time_slots enable row level security;
grant select on public.vets, public.services, public.time_slots to authenticated;
drop policy if exists "vets: read" on public.vets;
create policy "vets: read" on public.vets for select to authenticated using (true);
drop policy if exists "services: read" on public.services;
create policy "services: read" on public.services for select to authenticated using (true);
drop policy if exists "time_slots: read" on public.time_slots;
create policy "time_slots: read" on public.time_slots for select to authenticated using (true);

-- upcoming bookings that still need the vet / service / time
create or replace function public.upcoming_bookings(p_vet text, p_service text, p_time text)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.appointments a
  where a.status in ('Pending', 'Confirmed')
    and a.appt_date + a.appt_time::time > (now() at time zone 'Asia/Manila')
    and (p_vet is null or a.vet = p_vet)
    and (p_service is null or a.service = p_service)
    and (p_time is null or a.appt_time = p_time)
$$;
revoke all on function public.upcoming_bookings(text, text, text) from public, anon, authenticated;

create or replace function public.require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if public.app_role() is distinct from 'admin' then
    raise exception 'Only the admin can change veterinarians, services and schedules.';
  end if;
end;
$$;
revoke all on function public.require_admin() from public, anon, authenticated;

-- veterinarians: add (p_id null) or rename; a rename also updates existing bookings
create or replace function public.save_vet(p_id uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_old text;
begin
  perform public.require_admin();
  if char_length(v_name) not between 2 and 40 or v_name !~ '^[[:alpha:]][[:alpha:] .''-]*$' then
    raise exception 'Veterinarian name must be 2 to 40 letters, spaces, periods, '' or -.';
  end if;
  if exists (select 1 from public.vets where lower(name) = lower(v_name) and id is distinct from p_id) then
    raise exception 'That veterinarian already exists.';
  end if;
  if p_id is null then
    insert into public.vets (name) values (v_name);
  else
    select name into v_old from public.vets where id = p_id for update;
    if v_old is null then raise exception 'That veterinarian no longer exists.'; end if;
    update public.vets set name = v_name where id = p_id;
    update public.appointments set vet = v_name where vet = v_old;
  end if;
end;
$$;

create or replace function public.delete_vet(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_count int;
begin
  perform public.require_admin();
  select name into v_name from public.vets where id = p_id for update;
  if v_name is null then raise exception 'That veterinarian no longer exists.'; end if;
  if (select count(*) from public.vets) <= 1 then raise exception 'Keep at least one veterinarian.'; end if;
  v_count := public.upcoming_bookings(v_name, null, null);
  if v_count > 0 then
    raise exception '% has % upcoming appointment(s). Cancel or complete them first.', v_name, v_count;
  end if;
  delete from public.vets where id = p_id;
end;
$$;

-- services: add or edit (name and price); a rename also updates existing bookings
create or replace function public.save_service(p_id uuid, p_name text, p_price numeric)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_old text;
begin
  perform public.require_admin();
  if char_length(v_name) not between 2 and 50 or v_name !~ '^[[:alpha:]][[:alpha:][:digit:] &/''()-]*$' then
    raise exception 'Service name must be 2 to 50 letters, numbers, spaces, &, /, '', ( ) or -.';
  end if;
  if p_price is null or p_price <= 0 or p_price > 100000 then
    raise exception 'Price must be more than 0 and at most 100,000.';
  end if;
  if exists (select 1 from public.services where lower(name) = lower(v_name) and id is distinct from p_id) then
    raise exception 'That service already exists.';
  end if;
  if p_id is null then
    insert into public.services (name, price) values (v_name, round(p_price, 2));
  else
    select name into v_old from public.services where id = p_id for update;
    if v_old is null then raise exception 'That service no longer exists.'; end if;
    update public.services set name = v_name, price = round(p_price, 2) where id = p_id;
    update public.appointments set service = v_name where service = v_old;
  end if;
end;
$$;

create or replace function public.delete_service(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_count int;
begin
  perform public.require_admin();
  select name into v_name from public.services where id = p_id for update;
  if v_name is null then raise exception 'That service no longer exists.'; end if;
  if (select count(*) from public.services) <= 1 then raise exception 'Keep at least one service.'; end if;
  v_count := public.upcoming_bookings(null, v_name, null);
  if v_count > 0 then
    raise exception '"%" has % upcoming appointment(s). Cancel or complete them first.', v_name, v_count;
  end if;
  delete from public.services where id = p_id;
end;
$$;

-- time slots (each appointment lasts one hour, so slots are at least an hour apart)
create or replace function public.save_time_slot(p_id uuid, p_time text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_old text;
  v_count int;
  v_clash text;
begin
  perform public.require_admin();
  if p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Enter a time like 09:00.';
  end if;
  if p_time < '07:00' or p_time > '20:00' then
    raise exception 'Time slots must be between 7:00 AM and 8:00 PM.';
  end if;
  select slot_time into v_clash from public.time_slots
  where id is distinct from p_id
    and abs(extract(epoch from (slot_time::time - p_time::time))) < 3600
  limit 1;
  if v_clash is not null then
    raise exception 'Slots must be at least 1 hour apart (% is too close).', v_clash;
  end if;
  if p_id is null then
    insert into public.time_slots (slot_time) values (p_time);
  else
    select slot_time into v_old from public.time_slots where id = p_id for update;
    if v_old is null then raise exception 'That time slot no longer exists.'; end if;
    if v_old <> p_time then
      v_count := public.upcoming_bookings(null, null, v_old);
      if v_count > 0 then
        raise exception 'The % slot has % upcoming appointment(s). Cancel or complete them first.', v_old, v_count;
      end if;
    end if;
    update public.time_slots set slot_time = p_time where id = p_id;
  end if;
end;
$$;

create or replace function public.delete_time_slot(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_time text;
  v_count int;
begin
  perform public.require_admin();
  select slot_time into v_time from public.time_slots where id = p_id for update;
  if v_time is null then raise exception 'That time slot no longer exists.'; end if;
  if (select count(*) from public.time_slots) <= 1 then raise exception 'Keep at least one time slot.'; end if;
  v_count := public.upcoming_bookings(null, null, v_time);
  if v_count > 0 then
    raise exception 'The % slot has % upcoming appointment(s). Cancel or complete them first.', v_time, v_count;
  end if;
  delete from public.time_slots where id = p_id;
end;
$$;

revoke all on function public.save_vet(uuid, text) from public, anon;
revoke all on function public.delete_vet(uuid) from public, anon;
revoke all on function public.save_service(uuid, text, numeric) from public, anon;
revoke all on function public.delete_service(uuid) from public, anon;
revoke all on function public.save_time_slot(uuid, text) from public, anon;
revoke all on function public.delete_time_slot(uuid) from public, anon;
grant execute on function public.save_vet(uuid, text) to authenticated;
grant execute on function public.delete_vet(uuid) to authenticated;
grant execute on function public.save_service(uuid, text, numeric) to authenticated;
grant execute on function public.delete_service(uuid) to authenticated;
grant execute on function public.save_time_slot(uuid, text) to authenticated;
grant execute on function public.delete_time_slot(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['vets', 'services', 'time_slots'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- RESIGNED VETERINARIANS ---------------------------------------
-- A vet who leaves is marked resigned instead of deleted: they disappear from booking, and past
-- appointments keep their name. Their upcoming appointments move to a replacement vet (customers
-- are notified); any that clash with the replacement's own bookings stay listed for staff to handle.
alter table public.vets add column if not exists resigned_at timestamptz;

create or replace function public.resign_vet(p_id uuid, p_replacement uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_resigned timestamptz;
  v_new text;
  v_moved int := 0;
  v_left int := 0;
  r record;
begin
  perform public.require_admin();
  select name, resigned_at into v_name, v_resigned from public.vets where id = p_id for update;
  if v_name is null then raise exception 'That veterinarian no longer exists.'; end if;
  if v_resigned is not null then raise exception '% is already marked as resigned.', v_name; end if;
  if not exists (select 1 from public.vets where id <> p_id and resigned_at is null) then
    raise exception 'Keep at least one active veterinarian.';
  end if;

  if public.upcoming_bookings(v_name, null, null) > 0 then
    if p_replacement is null then
      raise exception 'Choose who takes over the upcoming appointments of %.', v_name;
    end if;
    select name into v_new from public.vets where id = p_replacement and id <> p_id and resigned_at is null;
    if v_new is null then raise exception 'Choose an active veterinarian to take over.'; end if;

    for r in
      select a.id, a.customer_id, a.service, a.pet_name, a.appt_date, a.appt_time from public.appointments a
      where a.vet = v_name and a.status in ('Pending', 'Confirmed')
        and a.appt_date + a.appt_time::time > (now() at time zone 'Asia/Manila')
      order by a.appt_date, a.appt_time
      for update
    loop
      if exists (select 1 from public.appointments b where b.vet = v_new and b.appt_date = r.appt_date
                 and b.appt_time = r.appt_time and b.status <> 'Cancelled') then
        v_left := v_left + 1; -- the replacement is busy then: staff reschedule or cancel it
      else
        update public.appointments set vet = v_new where id = r.id;
        insert into public.notifications (user_id, kind, title, message)
        values (r.customer_id, 'appointment', 'New veterinarian for your appointment',
          format('%s is no longer with the clinic. Your %s appointment for %s on %s at %s is now with %s.',
            v_name, r.service, r.pet_name, to_char(r.appt_date, 'Mon FMDD, YYYY'),
            to_char(r.appt_time::time, 'FMHH12:MI AM'), v_new));
        v_moved := v_moved + 1;
      end if;
    end loop;
  end if;

  update public.vets set resigned_at = now() where id = p_id;
  return json_build_object('moved', v_moved, 'left', v_left, 'replacement', v_new);
end;
$$;

-- bring a resigned vet back to the booking list
create or replace function public.rehire_vet(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.vets set resigned_at = null where id = p_id;
  if not found then raise exception 'That veterinarian no longer exists.'; end if;
end;
$$;

-- deleting is only for a vet with no appointment records at all (e.g. added by mistake)
create or replace function public.delete_vet(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_count int;
begin
  perform public.require_admin();
  select name into v_name from public.vets where id = p_id for update;
  if v_name is null then raise exception 'That veterinarian no longer exists.'; end if;
  if not exists (select 1 from public.vets where id <> p_id and resigned_at is null) then
    raise exception 'Keep at least one active veterinarian.';
  end if;
  select count(*) into v_count from public.appointments where vet = v_name;
  if v_count > 0 then
    raise exception '% has % appointment record(s). Mark them as resigned instead.', v_name, v_count;
  end if;
  delete from public.vets where id = p_id;
end;
$$;

revoke all on function public.resign_vet(uuid, uuid) from public, anon;
revoke all on function public.rehire_vet(uuid) from public, anon;
grant execute on function public.resign_vet(uuid, uuid) to authenticated;
grant execute on function public.rehire_vet(uuid) to authenticated;

-- ---------- RESCHEDULE APPOINTMENTS ---------------------------------------
-- Staff can move any upcoming Pending/Confirmed appointment to another date, time or vet (the customer
-- is notified). A customer can move their own until 24 hours before it starts (same cut-off as
-- cancelling); the admin and staff are notified. Admins only view appointments.
create or replace function public.reschedule_appointment(p_id text, p_date date, p_time text, p_vet text)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
  r text := public.app_role();
  v_cancel_hours integer := 24;
  v_now timestamp := now() at time zone 'Asia/Manila';
  v_when text;
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;

  select * into a from public.appointments where id = p_id for update;
  if not found then raise exception 'Appointment not found.'; end if;

  if r = 'admin' then
    raise exception 'Admins can view appointments only. Appointments are rescheduled by staff.';
  elsif r is distinct from 'staff' and a.customer_id is distinct from auth.uid() then
    raise exception 'You are not allowed to do that.';
  end if;
  if a.status not in ('Pending', 'Confirmed') then
    raise exception 'Only pending or confirmed appointments can be rescheduled.';
  end if;
  if a.appt_date + a.appt_time::time <= v_now then
    raise exception 'This appointment has already started.';
  end if;
  if r is distinct from 'staff'
     and a.appt_date + a.appt_time::time - make_interval(hours => v_cancel_hours) <= v_now then
    raise exception 'Appointments can only be rescheduled up to % hours before the schedule. Please contact the clinic.', v_cancel_hours;
  end if;

  if p_date = a.appt_date and p_time = a.appt_time and p_vet = a.vet then
    raise exception 'Choose a different date, time or veterinarian.';
  end if;
  if not exists (select 1 from public.vets where name = p_vet and resigned_at is null) then
    raise exception 'Choose a valid veterinarian.';
  end if;
  if not exists (select 1 from public.time_slots where slot_time = p_time) then
    raise exception 'Choose a valid time slot.';
  end if;
  if p_date + p_time::time <= v_now then raise exception 'That date and time has already passed.'; end if;
  if p_date > v_now::date + 60 then raise exception 'You can book up to 60 days ahead.'; end if;
  if exists (select 1 from public.appointments b where b.id <> a.id and b.vet = p_vet and b.appt_date = p_date
             and b.appt_time = p_time and b.status <> 'Cancelled') then
    raise exception 'That slot was just taken. Pick another time.';
  end if;
  if exists (select 1 from public.appointments b where b.id <> a.id and b.customer_id = a.customer_id
             and lower(b.pet_name) = lower(a.pet_name) and b.appt_date = p_date and b.appt_time = p_time
             and b.status <> 'Cancelled') then
    raise exception 'This pet already has an appointment at that time.';
  end if;

  update public.appointments set appt_date = p_date, appt_time = p_time, vet = p_vet where id = a.id;

  v_when := to_char(p_date, 'Mon FMDD, YYYY') || ' at ' || to_char(p_time::time, 'FMHH12:MI AM');
  if r = 'staff' then
    insert into public.notifications (user_id, kind, title, message)
    values (a.customer_id, 'appointment', 'Appointment rescheduled',
      format('The clinic moved your %s appointment for %s to %s with %s.', a.service, a.pet_name, v_when, p_vet));
  else
    insert into public.notifications (user_id, kind, title, message)
    select id, 'appointment', 'Appointment rescheduled',
      format('%s moved the %s appointment for %s to %s with %s.', a.customer_name, a.service, a.pet_name, v_when, p_vet)
    from public.profiles where role in ('admin', 'staff') and active;
  end if;
exception
  when unique_violation then raise exception 'That slot was just taken. Pick another time.';
end;
$$;
revoke all on function public.reschedule_appointment(text, date, text, text) from public, anon;
grant execute on function public.reschedule_appointment(text, date, text, text) to authenticated;

-- ---------- RESCHEDULE REQUESTS ---------------------------------------------
-- Customers do not move appointments themselves: they ask for a new date, time or vet, and staff
-- approve (the appointment moves) or decline it. One open request per appointment.
create table if not exists public.reschedule_requests (
  id uuid primary key default gen_random_uuid(),
  appointment_id text not null references public.appointments(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  new_date date not null,
  new_time text not null,
  new_vet text not null,
  reason text not null default '' check (char_length(reason) <= 300),
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Declined', 'Withdrawn', 'Closed')),
  staff_note text not null default '' check (char_length(staff_note) <= 300),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists reschedule_requests_one_open
  on public.reschedule_requests (appointment_id) where status = 'Pending';

alter table public.reschedule_requests enable row level security;
grant select on public.reschedule_requests to authenticated;
drop policy if exists "reschedule_requests: read" on public.reschedule_requests;
create policy "reschedule_requests: read" on public.reschedule_requests for select to authenticated
  using (customer_id = auth.uid() or public.app_role() in ('admin', 'staff'));

-- the new date, time and vet must be bookable (shared by the request and the approval)
create or replace function public.check_reschedule_target(a public.appointments, p_date date, p_time text, p_vet text)
returns void language plpgsql stable security definer set search_path = public as $$
declare
  v_now timestamp := now() at time zone 'Asia/Manila';
begin
  if a.status not in ('Pending', 'Confirmed') then
    raise exception 'Only pending or confirmed appointments can be rescheduled.';
  end if;
  if a.appt_date + a.appt_time::time <= v_now then raise exception 'This appointment has already started.'; end if;
  if p_date = a.appt_date and p_time = a.appt_time and p_vet = a.vet then
    raise exception 'Choose a different date, time or veterinarian.';
  end if;
  if not exists (select 1 from public.vets where name = p_vet and resigned_at is null) then
    raise exception 'Choose a valid veterinarian.';
  end if;
  if not exists (select 1 from public.time_slots where slot_time = p_time) then
    raise exception 'Choose a valid time slot.';
  end if;
  if p_date + p_time::time <= v_now then raise exception 'That date and time has already passed.'; end if;
  if p_date > v_now::date + 60 then raise exception 'You can book up to 60 days ahead.'; end if;
  if exists (select 1 from public.appointments b where b.id <> a.id and b.vet = p_vet and b.appt_date = p_date
             and b.appt_time = p_time and b.status <> 'Cancelled') then
    raise exception 'That slot is already taken. Pick another time.';
  end if;
  if exists (select 1 from public.appointments b where b.id <> a.id and b.customer_id = a.customer_id
             and lower(b.pet_name) = lower(a.pet_name) and b.appt_date = p_date and b.appt_time = p_time
             and b.status <> 'Cancelled') then
    raise exception 'This pet already has an appointment at that time.';
  end if;
end;
$$;
revoke all on function public.check_reschedule_target(public.appointments, date, text, text) from public, anon, authenticated;

-- staff move an appointment (directly, or by approving a request); customers send a request instead
create or replace function public.reschedule_appointment(p_id text, p_date date, p_time text, p_vet text)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
  r text := public.app_role();
  v_when text;
  v_request boolean := coalesce(current_setting('app.approving_request', true), '') = '1';
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if r = 'admin' then
    raise exception 'Admins can view appointments only. Appointments are rescheduled by staff.';
  elsif r is distinct from 'staff' then
    raise exception 'Send a reschedule request instead. The clinic staff will approve or decline it.';
  end if;

  select * into a from public.appointments where id = p_id for update;
  if not found then raise exception 'Appointment not found.'; end if;
  perform public.check_reschedule_target(a, p_date, p_time, p_vet);

  update public.appointments set appt_date = p_date, appt_time = p_time, vet = p_vet where id = a.id;
  -- any other open request for this appointment no longer applies
  update public.reschedule_requests set status = 'Closed', decided_at = now()
  where appointment_id = a.id and status = 'Pending';

  v_when := to_char(p_date, 'Mon FMDD, YYYY') || ' at ' || to_char(p_time::time, 'FMHH12:MI AM');
  insert into public.notifications (user_id, kind, title, message)
  values (a.customer_id, 'appointment',
    case when v_request then 'Reschedule request approved' else 'Appointment rescheduled' end,
    case when v_request
      then format('Your %s appointment for %s is now on %s with %s.', a.service, a.pet_name, v_when, p_vet)
      else format('The clinic moved your %s appointment for %s to %s with %s.', a.service, a.pet_name, v_when, p_vet) end);
exception
  when unique_violation then raise exception 'That slot was just taken. Pick another time.';
end;
$$;

-- a customer asks for a new date, time or vet
create or replace function public.request_reschedule(p_appt text, p_date date, p_time text, p_vet text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
  v_reason text := trim(coalesce(p_reason, ''));
  v_when text;
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  select * into a from public.appointments where id = p_appt for update;
  if not found or a.customer_id is distinct from auth.uid() then raise exception 'Appointment not found.'; end if;
  if char_length(v_reason) > 300 then raise exception 'Reason must be at most 300 characters.'; end if;
  if exists (select 1 from public.reschedule_requests where appointment_id = a.id and status = 'Pending') then
    raise exception 'You already have a reschedule request for this appointment. Withdraw it first to send a new one.';
  end if;
  perform public.check_reschedule_target(a, p_date, p_time, p_vet);

  insert into public.reschedule_requests (appointment_id, customer_id, new_date, new_time, new_vet, reason)
  values (a.id, a.customer_id, p_date, p_time, p_vet, v_reason);

  v_when := to_char(p_date, 'Mon FMDD, YYYY') || ' at ' || to_char(p_time::time, 'FMHH12:MI AM');
  insert into public.notifications (user_id, kind, title, message)
  select id, 'appointment', 'Reschedule requested',
    format('%s asked to move appointment %s (%s for %s) to %s with %s.', a.customer_name, a.id, a.service, a.pet_name, v_when, p_vet)
  from public.profiles where role in ('admin', 'staff') and active;
end;
$$;

-- the customer takes their open request back
create or replace function public.withdraw_reschedule_request(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  update public.reschedule_requests set status = 'Withdrawn', decided_at = now()
  where id = p_id and customer_id = auth.uid() and status = 'Pending';
  if not found then raise exception 'That request is no longer open.'; end if;
end;
$$;

-- staff approve (the appointment moves) or decline (with an optional note for the customer)
create or replace function public.decide_reschedule_request(p_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  q public.reschedule_requests;
  a public.appointments;
  v_note text := trim(coalesce(p_note, ''));
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if public.app_role() is distinct from 'staff' then
    raise exception 'Reschedule requests are handled by staff.';
  end if;
  if char_length(v_note) > 300 then raise exception 'Note must be at most 300 characters.'; end if;
  select * into q from public.reschedule_requests where id = p_id for update;
  if not found or q.status <> 'Pending' then raise exception 'That request is no longer open.'; end if;
  select * into a from public.appointments where id = q.appointment_id;

  update public.reschedule_requests
  set status = case when p_approve then 'Approved' else 'Declined' end,
      staff_note = v_note, decided_by = auth.uid(), decided_at = now()
  where id = p_id;

  if p_approve then
    perform set_config('app.approving_request', '1', true);
    perform public.reschedule_appointment(q.appointment_id, q.new_date, q.new_time, q.new_vet);
    perform set_config('app.approving_request', '', true);
  else
    insert into public.notifications (user_id, kind, title, message)
    values (q.customer_id, 'appointment', 'Reschedule request declined',
      format('Your request to move the %s appointment for %s was declined. It stays on %s at %s with %s.%s',
        a.service, a.pet_name, to_char(a.appt_date, 'Mon FMDD, YYYY'), to_char(a.appt_time::time, 'FMHH12:MI AM'),
        a.vet, case when v_note <> '' then ' Note from the clinic: ' || v_note else '' end));
  end if;
end;
$$;

-- an appointment that is cancelled or completed closes its open request
create or replace function public.close_reschedule_requests()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('Cancelled', 'Completed') and new.status <> old.status then
    update public.reschedule_requests set status = 'Closed', decided_at = now()
    where appointment_id = new.id and status = 'Pending';
  end if;
  return new;
end;
$$;
drop trigger if exists close_reschedule_requests on public.appointments;
create trigger close_reschedule_requests after update of status on public.appointments
  for each row execute function public.close_reschedule_requests();

revoke all on function public.request_reschedule(text, date, text, text, text) from public, anon;
revoke all on function public.withdraw_reschedule_request(uuid) from public, anon;
revoke all on function public.decide_reschedule_request(uuid, boolean, text) from public, anon;
grant execute on function public.request_reschedule(text, date, text, text, text) to authenticated;
grant execute on function public.withdraw_reschedule_request(uuid) to authenticated;
grant execute on function public.decide_reschedule_request(uuid, boolean, text) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reschedule_requests') then
    alter publication supabase_realtime add table public.reschedule_requests;
  end if;
end $$;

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
