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
revoke all on function public.forira_confirm_instapay_received(uuid) from public, anon;
grant execute on function public.forira_confirm_instapay_received(uuid) to authenticated;


-- Customer receipt upload metadata is written only by the order owner.
create or replace function public.forira_set_instapay_receipt(p_order_id uuid,p_receipt_path text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order public.delivery_orders%rowtype;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 select * into v_order from public.delivery_orders where id=p_order_id for update;
 if not found then raise exception 'الطلب غير موجود'; end if;
 if v_order.customer_id <> auth.uid() then raise exception 'رفع الإيصال متاح لصاحب الطلب فقط'; end if;
 if v_order.payment_method <> 'instapay' then raise exception 'الطلب ليس إنستا باي'; end if;
 if v_order.status not in ('accepted','arrived_pickup','picked_up','arrived_dropoff') then raise exception 'لا يمكن رفع الإيصال في الحالة الحالية'; end if;
 if p_receipt_path !~ ('^'||p_order_id::text||'/receipt/'||auth.uid()::text||'-[0-9]+[.](jpg|png|webp)$') then raise exception 'مسار الإيصال غير صالح'; end if;
 update public.delivery_orders set payment_receipt_url=p_receipt_path where id=p_order_id;
 return jsonb_build_object('order_id',p_order_id,'receipt_uploaded',true);
end; $$;
revoke all on function public.forira_set_instapay_receipt(uuid,text) from public, anon;
grant execute on function public.forira_set_instapay_receipt(uuid,text) to authenticated;

-- Expose the captain's InstaPay address only to the customer on their assigned order.
create or replace function public.forira_get_order_contact(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order record; v_name text; v_phone text; v_photo text; v_avg numeric; v_count integer; v_instapay text;
begin
 if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
 select id,customer_id,driver_id,status into v_order from public.delivery_orders
 where id=p_order_id and status in ('accepted','arrived_pickup','picked_up','arrived_dropoff','delivered');
 if not found then raise exception 'Order is not active or does not exist'; end if;
 if (select auth.uid())=v_order.customer_id then
   if v_order.driver_id is null then raise exception 'Driver not assigned'; end if;
   select full_name,phone,avatar_url,instapay_address into v_name,v_phone,v_photo,v_instapay
   from public.driver_profiles where user_id=v_order.driver_id;
   select round(avg(rating)::numeric,1),count(*)::integer into v_avg,v_count from public.driver_ratings where driver_id=v_order.driver_id;
   return jsonb_build_object('name',coalesce(v_name,''),'phone',coalesce(v_phone,''),'photo_url',v_photo,'average_rating',coalesce(v_avg,0),'rating_count',coalesce(v_count,0),'instapay_address',v_instapay);
 elsif (select auth.uid())=v_order.driver_id then
   select full_name,phone,avatar_url into v_name,v_phone,v_photo from public.profiles where id=v_order.customer_id;
   return jsonb_build_object('name',coalesce(v_name,''),'phone',coalesce(v_phone,''),'photo_url',v_photo);
 else raise exception 'Not a participant in this order'; end if;
end; $$;
revoke all on function public.forira_get_order_contact(uuid) from public;
grant execute on function public.forira_get_order_contact(uuid) to authenticated;

-- A captain cannot mark an InstaPay order paid until the customer has attached a receipt.
create or replace function public.forira_confirm_instapay_received(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order public.delivery_orders%rowtype;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 select * into v_order from public.delivery_orders where id=p_order_id for update;
 if not found then raise exception 'الطلب غير موجود'; end if;
 if v_order.driver_id <> auth.uid() then raise exception 'تأكيد الدفع متاح للكابتن المسند إليه الطلب فقط'; end if;
 if v_order.payment_method <> 'instapay' then raise exception 'طريقة الدفع لهذا الطلب ليست إنستا باي'; end if;
 if v_order.payment_receipt_url is null or btrim(v_order.payment_receipt_url) = '' then raise exception 'يجب على العميل رفع إيصال التحويل أولاً'; end if;
 if v_order.status not in ('accepted','arrived_pickup','picked_up','arrived_dropoff','delivered') then raise exception 'لا يمكن تأكيد الدفع في حالة الطلب الحالية'; end if;
 update public.delivery_orders set payment_status='paid',payment_confirmed_at=now() where id=p_order_id;
 return jsonb_build_object('order_id',p_order_id,'payment_status','paid');
end; $$;
revoke all on function public.forira_confirm_instapay_received(uuid) from public, anon;
grant execute on function public.forira_confirm_instapay_received(uuid) to authenticated;
