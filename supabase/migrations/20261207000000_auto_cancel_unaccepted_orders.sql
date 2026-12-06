-- Cancel pending customer orders after 10 minutes without captain acceptance.
-- A cron job runs every minute; the update is atomic and only touches still-pending orders.
begin;
create extension if not exists pg_cron;
alter table public.delivery_orders
  add column if not exists cancellation_reason text;
create index if not exists delivery_orders_pending_timeout_idx
  on public.delivery_orders (created_at)
  where status = 'pending' and driver_id is null;
select cron.unschedule(jobid)
  from cron.job
 where jobname = 'forira-expire-unaccepted-orders';
select cron.schedule(
  'forira-expire-unaccepted-orders',
  '* * * * *',
  $job$
    update public.delivery_orders
       set status = 'cancelled',
           cancellation_reason = 'no_captain_timeout'
     where status = 'pending'
       and driver_id is null
       and created_at <= now() - interval '10 minutes';
  $job$
);
commit;
