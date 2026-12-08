-- =====================================================================
-- VetCare: notifications for admins and customers.
-- Run AFTER schema.sql and updates.sql in Supabase > SQL Editor. Safe to run again.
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

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('appointment', 'order', 'stock')),
  title text not null,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

-- Users see only their own, and may only mark them as read or remove them. Only the triggers below create them.
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, delete, update (read) on public.notifications to authenticated;

drop policy if exists "notifications: read own" on public.notifications;
create policy "notifications: read own" on public.notifications
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "notifications: mark own" on public.notifications;
create policy "notifications: mark own" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "notifications: remove own" on public.notifications;
create policy "notifications: remove own" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.notify_admins(p_kind text, p_title text, p_message text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, message)
  -- deactivated admins cannot log in, so they get no notifications
  select id, p_kind, p_title, p_message from public.profiles where role = 'admin' and active
$$;
revoke all on function public.notify_admins(text, text, text) from public, anon, authenticated;

-- ---------- APPOINTMENTS ----------------------------------------------
create or replace function public.notify_appointment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_when text := to_char(new.appt_date, 'Mon FMDD, YYYY') || ' at ' || to_char(new.appt_time::time, 'FMHH12:MI AM');
begin
  if tg_op = 'INSERT' then
    perform public.notify_admins('appointment', 'New appointment',
      format('%s booked %s for %s on %s.', new.customer_name, new.service, new.pet_name, v_when));
  elsif new.status <> old.status and new.customer_id is distinct from auth.uid() then
    if new.status = 'Cancelled' then
      insert into public.notifications (user_id, kind, title, message)
      values (new.customer_id, 'appointment', 'Appointment cancelled',
        format('The clinic %s cancelled your %s appointment for %s on %s.',
          coalesce(nullif(new.cancelled_by, ''), 'staff'), new.service, new.pet_name, v_when));
    else
      insert into public.notifications (user_id, kind, title, message)
      values (new.customer_id, 'appointment', 'Appointment ' || lower(new.status),
        format('Your %s appointment for %s on %s is now %s.', new.service, new.pet_name, v_when, new.status));
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists notify_appointment on public.appointments;
create trigger notify_appointment after insert or update of status on public.appointments
  for each row execute function public.notify_appointment();

-- ---------- ORDERS ----------------------------------------------------
create or replace function public.notify_order()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_admins('order', 'New order',
      format('%s placed order %s for %s.', new.customer_name, new.id, new.fulfillment));
  elsif new.status <> old.status and new.customer_id is distinct from auth.uid() then
    if new.status = 'Cancelled' then
      insert into public.notifications (user_id, kind, title, message)
      values (new.customer_id, 'order', 'Order cancelled',
        format('The clinic %s cancelled your order %s. Any reserved items were returned to stock.',
          coalesce(nullif(new.cancelled_by, ''), 'staff'), new.id));
    elsif new.status = 'Ready for Pickup' then
      insert into public.notifications (user_id, kind, title, message)
      values (new.customer_id, 'order', 'Order ready for pickup',
        format('Your order %s is ready! Pick it up at the clinic. Total: ₱%s (%s).',
          new.id, to_char(new.total, 'FM999,999,990.00'), coalesce(nullif(new.payment, ''), 'Pay at store')));
    else
      insert into public.notifications (user_id, kind, title, message)
      values (new.customer_id, 'order', 'Order ' || lower(new.status),
        format('Your order %s is now %s.', new.id, new.status));
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists notify_order on public.orders;
create trigger notify_order after insert or update of status on public.orders
  for each row execute function public.notify_order();

-- ---------- LOW STOCK -------------------------------------------------
-- Admins and staff both track stock, so both get these (active accounts only).
create or replace function public.notify_stock_team(p_title text, p_message text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, message)
  select id, 'stock', p_title, p_message from public.profiles where role in ('admin', 'staff') and active
$$;
revoke all on function public.notify_stock_team(text, text) from public, anon, authenticated;

-- Notifies only at the moment a product becomes low or runs out, not on every sale after that.
create or replace function public.notify_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stock = 0 and (tg_op = 'INSERT' or old.stock > 0) then
    perform public.notify_stock_team('Out of stock', format('%s is out of stock.', new.name));
  elsif new.stock > 0 and new.stock <= new.reorder_level
        and (tg_op = 'INSERT' or old.stock > old.reorder_level) then
    perform public.notify_stock_team('Low stock',
      format('%s has only %s left (reorder at %s).', new.name, new.stock, new.reorder_level));
  end if;
  return null;
end;
$$;

drop trigger if exists notify_stock on public.products;
create trigger notify_stock after insert or update of stock, reorder_level on public.products
  for each row execute function public.notify_stock();

-- ---------- REAL-TIME ---------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- make Supabase's API see the changes right away
notify pgrst, 'reload schema';
