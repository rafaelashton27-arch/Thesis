-- =====================================================================
-- VetCare: validation rules enforced by the database.
-- Run AFTER schema.sql and updates.sql in Supabase > SQL Editor. Safe to run again.
-- Keep the lists and limits the same as src/data/seed.js and src/validation.js.
-- Existing rows are not re-checked; rules apply to new changes.
-- =====================================================================

-- Stop early, with a clear message, if supabase/updates.sql has not been run yet.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'active'
  ) then
    raise exception 'Run supabase/updates.sql first, then run this file again.';
  end if;
end $$;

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

-- An admin cannot change their own role or deactivate themselves, and an admin account can never be deactivated.
create or replace function public.check_role_change()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role and old.id = auth.uid() then
    raise exception 'You cannot change your own role.';
  end if;
  if new.active is distinct from old.active and old.id = auth.uid() then
    raise exception 'You cannot deactivate your own account.';
  end if;
  if new.active is false and old.active is true and (old.role = 'admin' or new.role = 'admin') then
    raise exception 'The admin account cannot be deactivated.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_role_change on public.profiles;
create trigger check_role_change before update on public.profiles
  for each row execute function public.check_role_change();

-- Only one admin account: nobody can become admin while another admin exists.
create or replace function public.check_single_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'admin' and (tg_op = 'INSERT' or old.role is distinct from 'admin') then
    -- one at a time, so two requests cannot both pass the check
    perform pg_advisory_xact_lock(hashtext('vetcare_single_admin'));
    if exists (select 1 from public.profiles where role = 'admin' and id <> new.id) then
      raise exception 'There can only be one admin account.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists check_single_admin on public.profiles;
create trigger check_single_admin before insert or update of role on public.profiles
  for each row execute function public.check_single_admin();

-- lets the Add user form check before creating the account
create or replace function public.admin_exists()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where role = 'admin');
$$;
revoke all on function public.admin_exists() from public, anon;
grant execute on function public.admin_exists() to authenticated;

-- Admin-only: is this email already used by any account (confirmed or not)?
-- The Add user form calls this before creating an account.
create or replace function public.email_registered(p_email text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.app_role(), '') <> 'admin' then
    raise exception 'You are not allowed to do that.';
  end if;
  return exists (select 1 from auth.users where lower(email) = lower(trim(p_email)))
      or exists (select 1 from public.profiles where lower(email) = lower(trim(p_email)));
end;
$$;
revoke all on function public.email_registered(text) from public, anon;
grant execute on function public.email_registered(text) to authenticated;

-- Admin-only: is this name already used by an account? Ignores upper/lower case and extra spaces.
-- The Add user form calls this too, so two accounts cannot be added with the same name.
create or replace function public.name_registered(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.app_role(), '') <> 'admin' then
    raise exception 'You are not allowed to do that.';
  end if;
  return exists (
    select 1 from public.profiles
    where lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = lower(regexp_replace(trim(p_name), '\s+', ' ', 'g'))
  );
end;
$$;
revoke all on function public.name_registered(text) from public, anon;
grant execute on function public.name_registered(text) to authenticated;

-- ---------- APPOINTMENTS ----------------------------------------------
create or replace function public.check_new_appointment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_now timestamp := now() at time zone 'Asia/Manila';
begin
  if not public.is_active() then
    raise exception 'Your account has been deactivated.';
  end if;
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
  -- "Other" needs the customer to type the pet type (pet_type_other comes from updates.sql)
  if new.pet_type = 'Other' then
    new.pet_type_other := trim(regexp_replace(new.pet_type_other, '\s+', ' ', 'g'));
    if char_length(new.pet_type_other) not between 2 and 30
       or new.pet_type_other !~ '^[[:alpha:]][[:alpha:] -]*$' then
      raise exception 'Type your pet type using letters only (2 to 30 characters).';
    end if;
  else
    new.pet_type_other := '';
  end if;
  new.cancelled_by := '';
  -- vets, services and time slots are managed by the admin (tables from updates.sql)
  if not exists (select 1 from public.services s where s.name = new.service) then
    raise exception 'Choose a valid service.';
  end if;
  if not exists (select 1 from public.vets v where v.name = new.vet and v.resigned_at is null) then
    raise exception 'Choose a valid veterinarian.';
  end if;
  if not exists (select 1 from public.time_slots t where t.slot_time = new.appt_time) then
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
  if new.status = 'Confirmed' and old.appt_date < v_today then
    raise exception 'A past appointment cannot be confirmed.';
  end if;
  -- completed only once the appointment's time has started (clinic time)
  if new.status = 'Completed'
     and old.appt_date + old.appt_time::time > (now() at time zone 'Asia/Manila') then
    raise exception 'An appointment can only be marked completed once it has started.';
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
  if not public.is_active() then
    raise exception 'Your account has been deactivated.';
  end if;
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
  -- categories are managed by the admin (table from updates.sql)
  select c.name into new.category from public.categories c where lower(c.name) = lower(trim(new.category));
  if new.category is null then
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

-- make Supabase's API see the changes right away
notify pgrst, 'reload schema';
