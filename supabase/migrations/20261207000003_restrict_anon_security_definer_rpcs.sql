-- Security-definer RPCs must not be callable by unauthenticated roles.
-- Signed-in clients retain the RPCs needed by customer and captain flows.
begin;

revoke execute on function public.forira_cancel_driver_order(uuid) from public, anon;
revoke execute on function public.forira_rate_driver(uuid, smallint, text) from public, anon;
revoke execute on function public.forira_set_customer_avatar(text) from public, anon;

grant execute on function public.forira_cancel_driver_order(uuid) to authenticated;
grant execute on function public.forira_rate_driver(uuid, smallint, text) to authenticated;
grant execute on function public.forira_set_customer_avatar(text) to authenticated;

commit;
