-- FORIRA: manual InstaPay transfer support
alter table public.delivery_orders drop constraint if exists delivery_orders_payment_method_check;
alter table public.delivery_orders add constraint delivery_orders_payment_method_check check (payment_method in ('cash','instapay'));
alter table public.delivery_orders add column if not exists payment_receipt_url text;
alter table public.delivery_orders add column if not exists payment_confirmed_at timestamptz;

create or replace function public.forira_confirm_instapay_received(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_order public.delivery_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  select * into v_order from public.delivery_orders where id=p_order_id for update;
  if not found then raise exception 'الطلب غير موجود'; end if;
  if v_order.driver_id <> auth.uid() then raise exception 'تأكيد الدفع متاح للكابتن المسند إليه الطلب فقط'; end if;
  if v_order.payment_method <> 'instapay' then raise exception 'طريقة الدفع لهذا الطلب ليست إنستا باي'; end if;
  if v_order.status not in ('accepted','arrived_pickup','picked_up','arrived_dropoff','delivered') then raise exception 'لا يمكن تأكيد الدفع في حالة الطلب الحالية'; end if;
  update public.delivery_orders set payment_status='paid',payment_confirmed_at=now() where id=p_order_id;
  return jsonb_build_object('order_id',p_order_id,'payment_status','paid');
end;
$$;
revoke all on function public.forira_confirm_instapay_received(uuid) from public;
grant execute on function public.forira_confirm_instapay_received(uuid) to authenticated;
