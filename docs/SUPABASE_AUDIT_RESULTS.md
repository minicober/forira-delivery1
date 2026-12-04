# FORIRA Supabase Audit — Findings

Date: 2026-12-04

This document records read-only schema, policy, and privilege results supplied from the FORIRA Supabase project. It does not itself change the database.

## Confirmed live schema and pricing

- `delivery_orders` includes UUID id, customer/driver ids, pickup/dropoff addresses and nullable coordinates, required numeric distance and fee, cash payment fields, status, and created timestamp.
- `profiles` has `role` and `is_active` columns. The role check allows customer, driver, and admin.
- `driver_profiles` has driver type, vehicle details, verification status, availability, and approval timestamp.
- `pricing_settings` is a singleton row with base fee EGP 15, price/km EGP 5, and minimum EGP 20.

## Confirmed RLS policies

- Orders: customer INSERT is constrained to their own customer_id, no driver, pending status, and cash payment; SELECT is limited to own or assigned orders; admins have an ALL policy.
- Driver profiles: users may insert their own driver profile and read their own; admins have an ALL policy.
- Pricing: SELECT policy is true; admins have an ALL policy.
- Profiles: users may read their own profile; admins have an ALL policy.
- `is_forira_admin()` is SECURITY DEFINER and checks the current user's profile role equals admin.

## Confirmed RLS flags

RLS is enabled on all four tables. FORCE ROW LEVEL SECURITY is false on all four. Do not enable FORCE blindly; table ownership and backend role behavior must be checked first.

## Confirmed table grants — security issue

The supplied `information_schema.role_table_grants` output showed broad table-level privileges for both `anon` and `authenticated` on all four tables, including INSERT, UPDATE, DELETE, and TRUNCATE. The subsequent `has_table_privilege` check confirmed that both roles can TRUNCATE all four tables. RLS does not protect against TRUNCATE.

## Prepared least-privilege migration

The repository contains `supabase/migrations/20261204000000_forira_least_privilege_grants.sql`. It revokes all table privileges from PUBLIC, anon, and authenticated, then grants:
- authenticated: SELECT on all four tables;
- anon: SELECT on pricing_settings only;
- authenticated: INSERT on delivery_orders only.

The migration preserves the current RLS checks for order INSERT. It intentionally does not grant client UPDATE/DELETE/TRUNCATE, driver self-management writes, or admin writes through the mobile client. Trusted server-side admin/driver workflows must be designed separately.

**Important:** This migration is prepared in GitHub but has not been applied to Supabase unless separately confirmed by a fresh privilege query. Review and run it in the Supabase SQL Editor, then re-run the grant audit to verify.

## Edge Function note

The draft create-order function previously selected a nonexistent `profiles.active` field. The confirmed live column is `profiles.is_active`; the draft has been corrected to use that exact column. The function still requires a configured trusted routing service, coordinate collection in the app, deployment, and end-to-end tests. It is not deployed and order creation must remain disabled.

## Current release gate

Do not accept real orders yet. Required work still includes applying and verifying the least-privilege migration, verifying table ownership and function grants, configuring a production routing provider, adding safe coordinate capture/geocoding, deploying and testing the Edge Function, then implementing driver and admin workflows and real-device tests.
