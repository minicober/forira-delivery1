-- Captain-to-customer ratings, restricted to the assigned captain after delivery.
create table if not exists public.customer_ratings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.delivery_orders(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  driver_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
alter table public.customer_ratings enable row level security;
drop policy if exists "customers read own ratings" on public.customer_ratings;
create policy "customers read own ratings" on public.customer_ratings for select to authenticated using (customer_id = (select auth.uid()));
drop policy if exists "drivers read ratings they gave" on public.customer_ratings;
create policy "drivers read ratings they gave" on public.customer_ratings for select to authenticated using (driver_id = (select auth.uid()));
create or replace function public.forira_rate_customer(p_order_id uuid, p_rating smallint, p_comment text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_order public.delivery_orders%rowtype;
begin
 if v_uid is null then raise exception 'يجب تسجيل الدخول'; end if;
 if p_rating < 1 or p_rating > 5 then raise exception 'التقييم من نجمة إلى خمس نجوم'; end if;
 select * into v_order from public.delivery_orders where id=p_order_id and driver_id=v_uid and status='delivered';
 if not found then raise exception 'يمكن تقييم العميل بعد إتمام الرحلة فقط'; end if;
 insert into public.customer_ratings(order_id,customer_id,driver_id,rating,comment)
 values(v_order.id,v_order.customer_id,v_uid,p_rating,left(coalesce(p_comment,''),500));
 return jsonb_build_object('success',true);
exception when unique_violation then raise exception 'تم تقييم هذا العميل في هذه الرحلة من قبل';
end; $$;
revoke all on function public.forira_rate_customer(uuid,smallint,text) from public, anon;
grant execute on function public.forira_rate_customer(uuid,smallint,text) to authenticated;
grant select on public.customer_ratings to authenticated;
