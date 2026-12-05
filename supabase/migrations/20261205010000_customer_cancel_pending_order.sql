-- Allow a customer to cancel only their own order while it is still pending.
-- The UPDATE predicate makes cancellation atomic with captain acceptance.
begin;

create or replace function public.forira_cancel_pending_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_updated integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  update public.delivery_orders
     set status = 'cancelled'
   where id = p_order_id
     and customer_id = v_user_id
     and status = 'pending';

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.forira_cancel_pending_order(uuid) from public, anon;
grant execute on function public.forira_cancel_pending_order(uuid) to authenticated;

commit;
