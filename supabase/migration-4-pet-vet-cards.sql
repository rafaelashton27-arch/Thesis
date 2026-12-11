-- =====================================================================
-- VetCare: Migration 4  (Pet Vet Cards)
-- Paste in Supabase > SQL Editor > New query > Run.
-- Run it AFTER updates.sql and migration-3-refund-checks-order-steps.sql. Safe to run more than once.
--
-- What it adds
--  * pets         one card per pet of a customer (details, allergies, conditions)
--  * pet_records  vaccines, check-ups, treatments... that staff record for a pet,
--                 each one optionally tied to the appointment it came from
--  * Every appointment is linked to its pet's card. A pet booked for the first time gets
--    a card automatically, and pets from old appointments get theirs now (backfill below).
-- Customers see and edit only their own pets. Staff record visits. Admins can view.
-- =====================================================================

-- ---------- PETS --------------------------------------------------------

create table if not exists public.pets (
  id            uuid primary key default gen_random_uuid(),
  customer_id   uuid not null references public.profiles(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 30),
  species       text not null default 'Dog' check (species in ('Dog', 'Cat', 'Bird', 'Rabbit', 'Other')),
  species_other text not null default '' check (char_length(species_other) <= 30),
  breed         text not null default '' check (char_length(breed) <= 40),
  sex           text not null default 'Unknown' check (sex in ('Male', 'Female', 'Unknown')),
  color         text not null default '' check (char_length(color) <= 30),
  birth_date    date,
  weight_kg     numeric(5,2) check (weight_kg is null or (weight_kg > 0 and weight_kg <= 200)),
  microchip_no  text not null default '' check (char_length(microchip_no) <= 20),
  allergies     text not null default '' check (char_length(allergies) <= 200),
  conditions    text not null default '' check (char_length(conditions) <= 200),
  created_at    timestamptz not null default now()
);
-- one card per pet name for each customer (the same rule the booking form already uses)
create unique index if not exists pets_one_name_per_customer on public.pets (customer_id, lower(name));

-- ---------- PET RECORDS (what the vet did) -------------------------------

create table if not exists public.pet_records (
  id             uuid primary key default gen_random_uuid(),
  pet_id         uuid not null references public.pets(id) on delete cascade,
  appointment_id text references public.appointments(id) on delete set null,
  kind           text not null check (kind in ('Vaccine', 'Check-up', 'Treatment', 'Deworming', 'Grooming', 'Other')),
  title          text not null check (char_length(title) between 2 and 60),
  given_on       date not null,
  valid_until    date,
  weight_kg      numeric(5,2) check (weight_kg is null or (weight_kg > 0 and weight_kg <= 200)),
  notes          text not null default '' check (char_length(notes) <= 300),
  vet            text not null default '',
  recorded_by    text not null default '',
  created_at     timestamptz not null default now()
);
create index if not exists pet_records_pet_idx on public.pet_records (pet_id, given_on desc);

-- ---------- APPOINTMENTS point at the pet's card -------------------------

alter table public.appointments add column if not exists pet_id uuid references public.pets(id) on delete set null;

-- A new booking finds the customer's pet by name (ignoring upper/lower case), or creates its card.
-- The name of the trigger sorts after check_new_appointment, so the pet name is already tidied up.
create or replace function public.link_pet_to_appointment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.pets
  where customer_id = new.customer_id and lower(name) = lower(new.pet_name);
  if v_id is null then
    insert into public.pets (customer_id, name, species, species_other)
    values (new.customer_id, left(new.pet_name, 30), new.pet_type, coalesce(new.pet_type_other, ''))
    returning id into v_id;
  end if;
  new.pet_id := v_id;
  return new;
end;
$$;

drop trigger if exists link_pet_to_appointment on public.appointments;
create trigger link_pet_to_appointment before insert on public.appointments
  for each row execute function public.link_pet_to_appointment();

-- Cards for the pets that already have appointments
insert into public.pets (customer_id, name, species, species_other)
select distinct on (a.customer_id, lower(a.pet_name))
       a.customer_id, left(a.pet_name, 30), a.pet_type, coalesce(a.pet_type_other, '')
from public.appointments a
order by a.customer_id, lower(a.pet_name), a.created_at desc
on conflict do nothing;

update public.appointments a
set pet_id = p.id
from public.pets p
where a.pet_id is null and p.customer_id = a.customer_id and lower(p.name) = lower(a.pet_name);

-- ---------- WHO MAY SEE WHAT ---------------------------------------------
-- Writing happens only through the functions below, so there are no insert / update policies.

alter table public.pets        enable row level security;
alter table public.pet_records enable row level security;

drop policy if exists "pets: read" on public.pets;
create policy "pets: read" on public.pets
  for select to authenticated
  using (customer_id = auth.uid() or public.app_role() in ('admin', 'staff'));

drop policy if exists "pet_records: read" on public.pet_records;
create policy "pet_records: read" on public.pet_records
  for select to authenticated
  using (
    exists (
      select 1 from public.pets p
      where p.id = pet_records.pet_id
        and (p.customer_id = auth.uid() or public.app_role() in ('admin', 'staff'))
    )
  );

revoke all on public.pets, public.pet_records from anon, authenticated;
grant select on public.pets, public.pet_records to authenticated;

-- ---------- CUSTOMER: add or edit a pet ----------------------------------
-- The name cannot be changed once the card exists, because bookings find the card by name.

create or replace function public.save_pet(
  p_id uuid, p_name text, p_species text, p_species_other text, p_breed text, p_sex text,
  p_color text, p_birth date, p_weight numeric, p_microchip text, p_allergies text, p_conditions text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name  text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_other text := trim(regexp_replace(coalesce(p_species_other, ''), '\s+', ' ', 'g'));
  v_id    uuid;
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if coalesce(public.app_role(), 'customer') <> 'customer' then
    raise exception 'Pet details are kept by the pet owner.';
  end if;

  if p_species not in ('Dog', 'Cat', 'Bird', 'Rabbit', 'Other') then raise exception 'Choose a valid pet type.'; end if;
  if p_sex not in ('Male', 'Female', 'Unknown') then raise exception 'Choose a valid gender.'; end if;
  if p_species = 'Other' then
    if char_length(v_other) not between 2 and 30 or v_other !~ '^[[:alpha:]][[:alpha:] -]*$' then
      raise exception 'Type your pet type using letters only (2 to 30 characters).';
    end if;
  else
    v_other := '';
  end if;
  if p_birth is not null and p_birth > (now() at time zone 'Asia/Manila')::date then
    raise exception 'The birth date cannot be in the future.';
  end if;
  if p_weight is not null and (p_weight <= 0 or p_weight > 200) then
    raise exception 'Enter a weight between 0.1 and 200 kg.';
  end if;
  if char_length(trim(coalesce(p_breed, ''))) > 40 or char_length(trim(coalesce(p_color, ''))) > 30
     or char_length(trim(coalesce(p_microchip, ''))) > 20 or char_length(trim(coalesce(p_allergies, ''))) > 200
     or char_length(trim(coalesce(p_conditions, ''))) > 200 then
    raise exception 'One of the fields is too long.';
  end if;

  if p_id is null then
    if char_length(v_name) not between 1 and 30 or v_name !~ '[[:alpha:]]'
       or v_name ~ '[<>{}\[\]@#$%^*=+|\\/~`_!?;:",()&]' then
      raise exception 'Enter a valid pet name (up to 30 characters).';
    end if;
    insert into public.pets (customer_id, name, species, species_other, breed, sex, color, birth_date,
                             weight_kg, microchip_no, allergies, conditions)
    values (auth.uid(), v_name, p_species, v_other, trim(coalesce(p_breed, '')), p_sex, trim(coalesce(p_color, '')),
            p_birth, p_weight, trim(coalesce(p_microchip, '')), trim(coalesce(p_allergies, '')),
            trim(coalesce(p_conditions, '')))
    returning id into v_id;
  else
    update public.pets
    set species = p_species, species_other = v_other, breed = trim(coalesce(p_breed, '')), sex = p_sex,
        color = trim(coalesce(p_color, '')), birth_date = p_birth, weight_kg = p_weight,
        microchip_no = trim(coalesce(p_microchip, '')), allergies = trim(coalesce(p_allergies, '')),
        conditions = trim(coalesce(p_conditions, ''))
    where id = p_id and customer_id = auth.uid()
    returning id into v_id;
    if v_id is null then raise exception 'Pet not found.'; end if;
  end if;
  return v_id;
exception
  when unique_violation then
    raise exception 'You already have a pet with that name.';
end;
$$;

-- ---------- STAFF: record what was done ----------------------------------

create or replace function public.add_pet_record(
  p_pet_id uuid, p_appt_id text, p_kind text, p_title text,
  p_given_on date, p_valid_until date, p_weight numeric, p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text := trim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_notes text := trim(coalesce(p_notes, ''));
  v_vet   text := '';
  v_id    uuid;
  v_today date := (now() at time zone 'Asia/Manila')::date;
begin
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if public.app_role() = 'admin' then
    raise exception 'Admins can view pet cards only. Records are added by staff.';
  end if;
  if coalesce(public.app_role(), '') <> 'staff' then raise exception 'You are not allowed to do that.'; end if;

  if not exists (select 1 from public.pets where id = p_pet_id) then raise exception 'Pet not found.'; end if;
  if p_kind not in ('Vaccine', 'Check-up', 'Treatment', 'Deworming', 'Grooming', 'Other') then
    raise exception 'Choose the kind of record.';
  end if;
  if char_length(v_title) not between 2 and 60 then
    raise exception 'Enter what was done (2 to 60 characters), for example "Anti-rabies".';
  end if;
  if p_given_on is null or p_given_on > v_today then raise exception 'Choose the date it was done (not in the future).'; end if;
  if p_valid_until is not null and p_valid_until < p_given_on then
    raise exception 'The valid-until date cannot be before the date it was given.';
  end if;
  if p_weight is not null and (p_weight <= 0 or p_weight > 200) then
    raise exception 'Enter a weight between 0.1 and 200 kg.';
  end if;
  if char_length(v_notes) > 300 then raise exception 'Keep the notes under 300 characters.'; end if;

  if p_appt_id is not null then
    select a.vet into v_vet from public.appointments a where a.id = p_appt_id and a.pet_id = p_pet_id;
    if not found then raise exception 'That appointment does not belong to this pet.'; end if;
  end if;

  insert into public.pet_records (pet_id, appointment_id, kind, title, given_on, valid_until, weight_kg, notes, vet, recorded_by)
  values (p_pet_id, p_appt_id, p_kind, v_title, p_given_on, p_valid_until, p_weight, v_notes, coalesce(v_vet, ''),
          coalesce((select name from public.profiles where id = auth.uid()), ''))
  returning id into v_id;

  -- the newest weight is shown on the card
  if p_weight is not null then update public.pets set weight_kg = p_weight where id = p_pet_id; end if;
  return v_id;
end;
$$;

create or replace function public.delete_pet_record(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if coalesce(public.app_role(), '') <> 'staff' then raise exception 'Only staff can remove a record.'; end if;
  delete from public.pet_records where id = p_id;
  if not found then raise exception 'Record not found.'; end if;
end;
$$;

revoke all on function public.save_pet(uuid, text, text, text, text, text, text, date, numeric, text, text, text) from public, anon;
revoke all on function public.add_pet_record(uuid, text, text, text, date, date, numeric, text) from public, anon;
revoke all on function public.delete_pet_record(uuid) from public, anon;
grant execute on function public.save_pet(uuid, text, text, text, text, text, text, date, numeric, text, text, text) to authenticated;
grant execute on function public.add_pet_record(uuid, text, text, text, date, date, numeric, text) to authenticated;
grant execute on function public.delete_pet_record(uuid) to authenticated;

-- ---------- REAL-TIME ------------------------------------------------------
-- Skips tables that are already in the realtime publication.

do $$
declare
  t text;
begin
  foreach t in array array['pets', 'pet_records'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
    end;
  end loop;
end
$$;
