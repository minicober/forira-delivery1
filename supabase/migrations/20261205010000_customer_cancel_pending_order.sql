-- Allow customers to cancel only their own pending orders.
-- The invoker function and narrow RLS policy keep authorization in Postgres.
begin;

grant update (status) on table public.delivery_orders to authenticated;

drop policy if exists "customers_cancel_own_pending_orders" on public.delivery_orders;
create policy "customers_cancel_own_pending_orders"
on public.delivery_orders
for update
to authenticated
using (
  customer_id = (select auth.uid())
  and status = 'pending'
)
with check (
  customer_id = (select auth.uid())
  and status = 'cancelled'
);

create or replace function public.forira_cancel_pending_order(p_order_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_updated integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  update public.delivery_orders
     set status = 'cancelled'
   where id = p_order_id
     and customer_id = (select auth.uid())
     and status = 'pending';

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.forira_cancel_pending_order(uuid) from public, anon;
grant execute on function public.forira_cancel_pending_order(uuid) to authenticated;

commit;
