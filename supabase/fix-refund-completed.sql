-- Older fix: migration-3-refund-checks-order-steps.sql replaces this. Do not run this after migration 3.
-- Lets a customer request a refund on ANY order that is Completed
-- (delivered or picked up). Safe to run more than once.
-- Paste in Supabase > SQL Editor > New query > Run.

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

revoke all on function public.request_refund(text, text) from public, anon;
grant execute on function public.request_refund(text, text) to authenticated;
