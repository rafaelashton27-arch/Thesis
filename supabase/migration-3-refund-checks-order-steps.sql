-- =====================================================================
-- VetCare: Migration 3  (refund checks + order steps in order)
-- Paste in Supabase > SQL Editor > New query > Run.
-- Run it AFTER migration-2-vets-feedback-refunds.sql. Safe to run more than once.
--
-- 1. Refunds: staff must first record that they received the item back,
--    or that they checked proof (photo, video, courier report...) that it was
--    damaged / missing / wrong. Only then can the refund be approved.
-- 2. Orders: status can only move one step at a time
--    (Pending -> Preparing -> Ready for Pickup / Out for Delivery -> Completed),
--    or be cancelled before it is completed. No skipping steps.
-- =====================================================================

-- ---------- REFUND REQUESTS: issue type + staff check ------------------

alter table public.refund_requests add column if not exists issue_type text not null default 'Other';
alter table public.refund_requests add column if not exists verification text;
alter table public.refund_requests add column if not exists verification_note text not null default '';
alter table public.refund_requests add column if not exists verified_at timestamptz;
alter table public.refund_requests add column if not exists verified_by text;

alter table public.refund_requests drop constraint if exists refund_requests_issue_type_check;
alter table public.refund_requests add constraint refund_requests_issue_type_check
  check (issue_type in ('Damaged', 'Missing item', 'Wrong item', 'Expired', 'Other'));
alter table public.refund_requests drop constraint if exists refund_requests_verification_check;
alter table public.refund_requests add constraint refund_requests_verification_check
  check (verification is null or verification in ('Item received', 'Proof checked'));

-- Customer asks for a refund on their own completed order, and says what went wrong.
drop function if exists public.request_refund(text, text);
create or replace function public.request_refund(p_order_id text, p_reason text, p_issue text)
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
  if p_issue is null or p_issue not in ('Damaged', 'Missing item', 'Wrong item', 'Expired', 'Other') then
    raise exception 'Choose what was wrong with the order.';
  end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then
    raise exception 'Please explain the reason for the refund.';
  end if;
  if length(trim(p_reason)) > 300 then raise exception 'Keep the reason under 300 characters.'; end if;

  select * into o from public.orders where id = p_order_id;
  if not found or o.customer_id <> auth.uid() then raise exception 'Order not found.'; end if;
  if o.status <> 'Completed' then
    raise exception 'Refunds can only be requested after the order is completed.';
  end if;

  insert into public.refund_requests (order_id, customer_id, customer_name, reason, amount, issue_type)
  values (p_order_id, auth.uid(), o.customer_name, trim(p_reason), o.total, p_issue);
exception
  when unique_violation then
    raise exception 'A refund was already requested for this order.';
end;
$$;

-- Staff record how they checked the claim: the item came back, or they saw proof.
create or replace function public.verify_refund(p_id text, p_method text, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  rr public.refund_requests;
  v_note text := trim(coalesce(p_note, ''));
begin
  if not public.is_active() then raise exception 'Your account has been deactivated.'; end if;
  if public.app_role() = 'admin' then
    raise exception 'Admins can view refunds only. Refunds are checked by staff.';
  end if;
  if coalesce(public.app_role(), '') <> 'staff' then raise exception 'You are not allowed to do that.'; end if;
  if p_method not in ('Item received', 'Proof checked') then
    raise exception 'Choose whether the item was received back or proof was checked.';
  end if;
  if length(v_note) < 10 then
    raise exception 'Describe what you checked (at least 10 characters).';
  end if;
  if length(v_note) > 200 then raise exception 'Keep the note under 200 characters.'; end if;

  select * into rr from public.refund_requests where id = p_id for update;
  if not found then raise exception 'Refund request not found.'; end if;
  if rr.status <> 'Pending' then raise exception 'This request was already resolved.'; end if;
  if rr.verification is not null then raise exception 'This request was already checked.'; end if;

  update public.refund_requests
  set verification = p_method,
      verification_note = v_note,
      verified_at = now(),
      verified_by = (select name from public.profiles where id = auth.uid())
  where id = p_id;
end;
$$;

-- Staff approve or reject. Approving needs the check above first; rejecting needs a reason.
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
  if p_status = 'Approved' and rr.verification is null then
    raise exception 'Confirm you received the item back or checked proof of the problem before approving.';
  end if;

  update public.refund_requests
  set status = p_status, staff_note = coalesce(trim(p_note), ''), resolved_at = now()
  where id = p_id;

  if p_status = 'Approved' then
    update public.orders set status = 'Refunded' where id = rr.order_id;
  end if;
end;
$$;

-- ---------- ORDERS: one step at a time ---------------------------------

create or replace function public.set_order_status(p_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders;
  r text := public.app_role();
  v_handover text;
  v_next text;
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

  if o.status in ('Cancelled', 'Refunded', 'Completed') then
    raise exception 'A % order cannot be changed.', lower(o.status);
  end if;

  -- the only step that may come next (cancelling is allowed before completion)
  v_handover := case when o.fulfillment = 'delivery' then 'Out for Delivery' else 'Ready for Pickup' end;
  v_next := case o.status
    when 'Pending' then 'Preparing'
    when 'Preparing' then v_handover
    when v_handover then 'Completed'
  end;
  if p_status <> 'Cancelled' and p_status is distinct from v_next then
    raise exception 'Order % is "%". The next step is "%".', o.id, o.status, coalesce(v_next, 'none');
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

revoke all on function public.request_refund(text, text, text)  from public, anon;
revoke all on function public.verify_refund(text, text, text)   from public, anon;
revoke all on function public.resolve_refund(text, text, text)  from public, anon;
revoke all on function public.set_order_status(text, text)      from public, anon;
grant execute on function public.request_refund(text, text, text)  to authenticated;
grant execute on function public.verify_refund(text, text, text)   to authenticated;
grant execute on function public.resolve_refund(text, text, text)  to authenticated;
grant execute on function public.set_order_status(text, text)      to authenticated;
