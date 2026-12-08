-- =====================================================================
-- VetCare: validation rules enforced by the database.
-- Run AFTER schema.sql in Supabase > SQL Editor. Safe to run again.
-- Categories are stored in the categories table. Keep the other lists and limits the same as src/data/seed.js and src/validation.js.
-- Existing rows are not re-checked; rules apply to new changes.
-- =====================================================================

-- ---------- PROFILES --------------------------------------------------
-- Tidy the name on sign-up (never blocks account creation).
create or replace function public.tidy_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  new.name := left(trim(regexp_replace(new.name, '\s+', ' ', 'g')), 60);
  if new.name = '' then new.name := 'Customer'; end if;
  return new;
end;
$$;

drop trigger if exists tidy_profile on public.profiles;
create trigger tidy_profile before insert on public.profiles
  for each row execute function public.tidy_profile();

-- An admin cannot change their own role (so there is always an admin left).
create or replace function public.check_role_change()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role and old.id = auth.uid() then
    raise exception 'You cannot change your own role.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_role_change on public.profiles;
create trigger check_role_change before update on public.profiles
  for each row execute function public.check_role_change();

-- ---------- CATEGORIES ------------------------------------------------
create table if not exists public.categories (
  name text primary key,
  created_at timestamptz not null default now()
);

-- the name check is switched off while filling the list, so this file can be run again
drop trigger if exists check_category on public.categories;

insert into public.categories (name)
  select unnest(array['Food', 'Treats', 'Health', 'Grooming', 'Accessories'])
  union select category from public.products
on conflict do nothing;

-- everyone logged in can read; only an admin can add
alter table public.categories enable row level security;
grant select, insert on public.categories to authenticated;
drop policy if exists "categories: read" on public.categories;
create policy "categories: read" on public.categories for select to authenticated using (true);
drop policy if exists "categories: admin insert" on public.categories;
create policy "categories: admin insert" on public.categories
  for insert to authenticated with check (public.app_role() = 'admin');

create or replace function public.check_category()
returns trigger language plpgsql set search_path = public as $$
begin
  new.name := trim(regexp_replace(new.name, '\s+', ' ', 'g'));
  if char_length(new.name) not between 2 and 30 or new.name !~ '^[[:alpha:]][[:alpha:] &-]*$' then
    raise exception 'Category must be 2 to 30 letters.';
  end if;
  if lower(new.name) = 'all' or exists (select 1 from public.categories c where lower(c.name) = lower(new.name)) then
    raise exception 'That category already exists.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_category on public.categories;
create trigger check_category before insert on public.categories
  for each row execute function public.check_category();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'categories'
  ) then
    alter publication supabase_realtime add table public.categories;
  end if;
end $$;

-- ---------- APPOINTMENTS ----------------------------------------------
-- what kind of animal, when the pet type is "Other"
alter table public.appointments add column if not exists pet_type_other text not null default '';

create or replace function public.check_new_appointment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_now timestamp := now() at time zone 'Asia/Manila';
begin
  new.pet_name := trim(regexp_replace(new.pet_name, '\s+', ' ', 'g'));
  new.notes := trim(new.notes);
  new.status := 'Pending';
  new.created_at := now();
  select name into new.customer_name from public.profiles where id = new.customer_id;

  if char_length(new.pet_name) not between 1 and 30
     or new.pet_name !~ '[[:alpha:]]'
     or new.pet_name ~ '[<>{}\[\]@#$%^*=+|\\/~`_!?;:",()&]' then
    raise exception 'Enter a valid pet name (up to 30 characters).';
  end if;
  if new.pet_type not in ('Dog', 'Cat', 'Bird', 'Rabbit', 'Other') then
    raise exception 'Choose a valid pet type.';
  end if;
  if new.pet_type = 'Other' then
    new.pet_type_other := trim(regexp_replace(new.pet_type_other, '\s+', ' ', 'g'));
    if char_length(new.pet_type_other) not between 2 and 30
       or new.pet_type_other !~ '^[[:alpha:]][[:alpha:] -]*$' then
      raise exception 'Please specify the type of pet (2 to 30 letters).';
    end if;
  else
    new.pet_type_other := '';
  end if;
  if new.service not in ('General Check-up', 'Vaccination', 'Deworming', 'Grooming',
                         'Dental Cleaning', 'Minor Surgery Consult') then
    raise exception 'Choose a valid service.';
  end if;
  if new.vet not in ('Dr. Santos', 'Dr. Reyes') then
    raise exception 'Choose a valid veterinarian.';
  end if;
  if new.appt_time not in ('09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00') then
    raise exception 'Choose a valid time slot.';
  end if;
  if new.appt_date + new.appt_time::time <= v_now then
    raise exception 'That date and time has already passed.';
  end if;
  if new.appt_date > v_now::date + 60 then
    raise exception 'You can book up to 60 days ahead.';
  end if;
  if char_length(new.notes) > 300 then
    raise exception 'Notes must be at most 300 characters.';
  end if;
  if exists (
    select 1 from public.appointments a
    where a.customer_id = new.customer_id and lower(a.pet_name) = lower(new.pet_name)
      and a.appt_date = new.appt_date and a.appt_time = new.appt_time and a.status <> 'Cancelled'
  ) then
    raise exception 'This pet already has an appointment at that time.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_new_appointment on public.appointments;
create trigger check_new_appointment before insert on public.appointments
  for each row execute function public.check_new_appointment();

create or replace function public.check_appointment_status()
returns trigger language plpgsql set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Manila')::date;
begin
  if new.status = old.status then return new; end if;
  if not ((old.status = 'Pending' and new.status in ('Confirmed', 'Cancelled'))
       or (old.status = 'Confirmed' and new.status in ('Completed', 'Cancelled'))) then
    raise exception 'An appointment cannot go from % to %.', old.status, new.status;
  end if;
  -- customers can cancel only up to 24 hours before; staff and admin can cancel any time
  if new.status = 'Cancelled' and public.app_role() = 'customer'
     and old.appt_date + old.appt_time::time - interval '24 hours' < now() at time zone 'Asia/Manila' then
    raise exception 'Appointments can only be cancelled at least 24 hours before the schedule. Please contact the clinic.';
  end if;
  if new.status = 'Confirmed' and old.appt_date < v_today then
    raise exception 'A past appointment cannot be confirmed.';
  end if;
  if new.status = 'Completed' and old.appt_date > v_today then
    raise exception 'A future appointment cannot be marked completed.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_appointment_status on public.appointments;
create trigger check_appointment_status before update on public.appointments
  for each row execute function public.check_appointment_status();

-- Customers cannot read other people's appointments, so this returns ONLY the taken times.
create or replace function public.booked_slots(p_vet text, p_date date)
returns setof text language sql stable security definer set search_path = public as $$
  select appt_time from public.appointments
  where vet = p_vet and appt_date = p_date and status <> 'Cancelled'
$$;
revoke all on function public.booked_slots(text, date) from public, anon;
grant execute on function public.booked_slots(text, date) to authenticated;

-- ---------- ORDERS ----------------------------------------------------
create or replace function public.check_new_order()
returns trigger language plpgsql set search_path = public as $$
begin
  new.contact := regexp_replace(regexp_replace(new.contact, '[\s()-]', '', 'g'), '^\+?63(?=9)', '0');
  if new.contact !~ '^09[0-9]{9}$' then
    raise exception 'Enter a valid PH mobile number, e.g. 0917 123 4567.';
  end if;
  if new.fulfillment = 'delivery' then
    new.address := trim(regexp_replace(new.address, '\s+', ' ', 'g'));
    if char_length(new.address) not between 10 and 200 or new.address !~ '[[:alpha:]]' then
      raise exception 'Enter a complete delivery address (10 to 200 characters).';
    end if;
  end if;
  if new.payment is distinct from
     (case new.fulfillment when 'delivery' then 'Cash on delivery' else 'Pay at store' end) then
    raise exception 'Choose a valid payment method.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_new_order on public.orders;
create trigger check_new_order before insert on public.orders
  for each row execute function public.check_new_order();

create or replace function public.check_order_status()
returns trigger language plpgsql set search_path = public as $$
declare
  v_handover text := case old.fulfillment when 'delivery' then 'Out for Delivery' else 'Ready for Pickup' end;
begin
  if new.status = old.status then return new; end if;
  if old.status in ('Completed', 'Cancelled') then
    raise exception 'A % order cannot be changed.', lower(old.status);
  end if;
  if not (new.status = 'Cancelled'
       or (old.status = 'Pending' and new.status = 'Preparing')
       or (old.status = 'Preparing' and new.status = v_handover)
       or (old.status = v_handover and new.status = 'Completed')) then
    raise exception 'An order cannot go from % to %.', old.status, new.status;
  end if;
  return new;
end;
$$;

drop trigger if exists check_order_status on public.orders;
create trigger check_order_status before update on public.orders
  for each row execute function public.check_order_status();

-- ---------- PRODUCTS --------------------------------------------------
create or replace function public.check_product()
returns trigger language plpgsql set search_path = public as $$
begin
  new.name := trim(regexp_replace(new.name, '\s+', ' ', 'g'));
  if char_length(new.name) not between 2 and 80 then
    raise exception 'Product name must be 2 to 80 characters.';
  end if;
  if not exists (select 1 from public.categories c where c.name = new.category) then
    raise exception 'Choose a valid category.';
  end if;
  if new.price > 100000 then raise exception 'Price cannot exceed 100,000.'; end if;
  if new.stock > 100000 or new.reorder_level > 100000 then
    raise exception 'Stock numbers cannot exceed 100,000.';
  end if;
  if exists (select 1 from public.products p where p.id <> new.id and lower(p.name) = lower(new.name)) then
    raise exception 'A product with this name already exists.';
  end if;
  return new;
end;
$$;

-- Only on add/edit, so ordering and stock adjustment are never blocked by old data.
drop trigger if exists check_product on public.products;
create trigger check_product before insert or update of name, category, price on public.products
  for each row execute function public.check_product();

-- A product that is part of an unfinished order cannot be deleted.
create or replace function public.check_product_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.order_items i join public.orders o on o.id = i.order_id
    where i.product_id = old.id and o.status not in ('Completed', 'Cancelled')
  ) then
    raise exception 'This product is in an open order. Complete or cancel the order first.';
  end if;
  return old;
end;
$$;

drop trigger if exists check_product_delete on public.products;
create trigger check_product_delete before delete on public.products
  for each row execute function public.check_product_delete();
