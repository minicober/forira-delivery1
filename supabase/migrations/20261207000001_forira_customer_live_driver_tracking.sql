create or replace function public.forira_get_order_driver_location(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order record;
  v_location record;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;
  select id, customer_id, driver_id, status, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng
    into v_order
  from public.delivery_orders
  where id = p_order_id and customer_id = (select auth.uid())
    and status in ('accepted','arrived_pickup','picked_up','arrived_dropoff');
  if not found or v_order.driver_id is null then return null; end if;
  select current_lat, current_lng, location_updated_at into v_location
  from public.driver_profiles where user_id = v_order.driver_id and verification_status = 'approved';
  if not found then
    return jsonb_build_object('status',v_order.status,'pickup_lat',v_order.pickup_lat,'pickup_lng',v_order.pickup_lng,'dropoff_lat',v_order.dropoff_lat,'dropoff_lng',v_order.dropoff_lng,'latitude',null,'longitude',null,'location_updated_at',null);
  end if;
  return jsonb_build_object('status',v_order.status,'pickup_lat',v_order.pickup_lat,'pickup_lng',v_order.pickup_lng,'dropoff_lat',v_order.dropoff_lat,'dropoff_lng',v_order.dropoff_lng,'latitude',v_location.current_lat,'longitude',v_location.current_lng,'location_updated_at',v_location.location_updated_at);
end;
$function$;
revoke all on function public.forira_get_order_driver_location(uuid) from public, anon, authenticated;
grant execute on function public.forira_get_order_driver_location(uuid) to authenticated;