# FORIRA Supabase Audit — Findings

Date: 2026-12-03

This document records the read-only schema and policy results supplied from the FORIRA Supabase project. It does not change the database.

## Confirmed delivery_orders columns

- `id`: uuid, primary key, default `gen_random_uuid()`
- `customer_id`: uuid, required, references `profiles(id)`
- `driver_id`: uuid, nullable, references `profiles(id)`
- `pickup_address`, `dropoff_address`, `package_description`: required text
- `pickup_lat`, `pickup_lng`, `dropoff_lat`, `dropoff_lng`: nullable double precision
- `distance_km`: required numeric, no default
- `delivery_fee`: required numeric, default 20
- `payment_method`: required text, default cash
- `payment_status`: required text, default unpaid
- `status`: required text, default pending
- `created_at`: timestamptz, nullable, default now()

## Confirmed constraints

- Orders reference customer and driver profiles.
- Payment method is restricted to `cash`.
- Payment status is restricted to `unpaid` or `paid`.
- Order status is restricted to `pending`, `accepted`, `picked_up`, `delivered`, or `cancelled`.
- Driver type is restricted to `company` or `independent`.
- Driver verification status is restricted to `pending`, `approved`, `rejected`, or `suspended`.
- Profile role is restricted to `customer`, `driver`, or `admin`.
- Pricing settings is constrained to the singleton row `id = 1`.

## Confirmed RLS policies

### delivery_orders
- Customer INSERT requires `customer_id = auth.uid()`, `driver_id IS NULL`, `status = 'pending'`, and `payment_method = 'cash'`.
- Customer/driver SELECT is limited to rows where the user is the customer or assigned driver.
- Admin has ALL access through `is_forira_admin()`.

### driver_profiles
- A user may INSERT a row where `user_id = auth.uid()`.
- A user may SELECT their own driver profile.
- Admin has ALL access through `is_forira_admin()`.

### pricing_settings
- SELECT is allowed to all authenticated/anon roles covered by the policy.
- Admin has ALL access through `is_forira_admin()`.

### profiles
- A user may SELECT their own profile.
- Admin has ALL access through `is_forira_admin()`.

## Security assessment — do not enable live order submission yet

1. No customer UPDATE policy for orders was included in the supplied policy results. No driver UPDATE policy was included either. This is a good restrictive default, but a trusted backend workflow is still needed for assignment and status transitions.
2. The customer INSERT check does not validate `distance_km` or `delivery_fee`. Because distance is required and the fee has a client-usable default, a client must not be trusted to calculate or submit either value.
3. Driver self-registration is permitted at the row level. Driver authorization must additionally require an approved driver profile and a driver role; profile creation must not equal approval.
4. The current SELECT policy exposes only a user's own orders or assigned orders, which is a useful baseline. Admin access depends on the reviewed `is_forira_admin()` helper.
5. The supplied output does not include confirmation of whether RLS is enabled/forced on every table, nor the full column definitions and policies for every table beyond the policy rows shown.

## Required next verification

Before writing a migration or enabling order creation, verify:
- RLS enabled and forced state for all four public tables.
- Full column definitions for `profiles`, `driver_profiles`, and `pricing_settings`.
- The exact current `is_forira_admin()` function definition and grants.

## Implementation direction

Use a trusted server-side operation (for example, a Supabase Edge Function with user JWT verification) to validate the customer, calculate distance and price from trusted inputs/provider data, insert the pending cash order, and later handle driver assignment and permitted status transitions. Never put the Supabase service-role key in the mobile app. Do not create client-side UPDATE permissions that allow users to assign drivers, change prices, or mark orders delivered.


## RLS status verification (additional result supplied 2026-12-03)

The user ran a read-only query against `pg_class` and `pg_namespace`. All four expected tables report RLS enabled; none has FORCE ROW LEVEL SECURITY enabled:

| Table | RLS enabled | FORCE RLS |
|---|---:|---:|
| `delivery_orders` | true | false |
| `driver_profiles` | true | false |
| `pricing_settings` | true | false |
| `profiles` | true | false |

Interpretation: RLS is enabled on all four tables, which is the important baseline. `FORCE ROW LEVEL SECURITY = false` means table owners can normally bypass RLS; this is not by itself proof of a vulnerability because trusted backend/service roles and table ownership must be assessed separately. Do not switch FORCE RLS on blindly; first verify table ownership, grants, and which database roles the backend uses.

## Current gate

Schema and policy review is now sufficient to design the next secure implementation step, but not to enable direct client-side order inserts. The recommended next change is a server-side order-creation operation that validates the signed-in customer, accepts pickup/dropoff details only, obtains trusted route distance, reads pricing settings server-side, calculates the fee, and inserts the pending cash order. Driver assignment and status transitions should be separate privileged operations with explicit approval and transition checks.

Still not verified from the supplied results: complete definitions of `profiles`, `driver_profiles`, and `pricing_settings`; table ownership and grants; and actual Edge Function deployment/configuration. No production migration or order workflow has been applied.
