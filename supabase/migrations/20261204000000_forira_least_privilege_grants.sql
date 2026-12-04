-- FORIRA least-privilege table grants.
-- Apply only after reviewing this migration. It preserves authenticated customer
-- sign-in and the current RLS policies while removing broad client table rights.
begin;

revoke all privileges on table
  public.profiles,
  public.driver_profiles,
  public.pricing_settings,
  public.delivery_orders
from public, anon, authenticated;

-- Signed-in users may read only rows allowed by the existing RLS policies.
grant select on table
  public.profiles,
  public.driver_profiles,
  public.pricing_settings,
  public.delivery_orders
to authenticated;

-- Pricing is intentionally readable before sign-in so the public app can show
-- the current minimum fare. No write access is granted to anon.
grant select on table public.pricing_settings to anon;

-- Order creation is reserved for the authenticated, JWT-verified server
-- function. The existing INSERT RLS policy still enforces customer_id,
-- driver_id IS NULL, pending status, and cash payment.
grant insert on table public.delivery_orders to authenticated;

commit;
