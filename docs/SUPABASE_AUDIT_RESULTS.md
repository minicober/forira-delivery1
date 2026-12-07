# FORIRA Supabase Audit — Live Project Findings

Last checked: 2026-12-07
Project: FORIRA (`skwlowiveaklsvhuvfjx`), PostgreSQL 17.12, status ACTIVE_HEALTHY.

This file records read-only checks of the connected production project. SQL files in the rebuild branch are not automatically applied to the live database.

## Confirmed live tables and policies

- `profiles`, `driver_profiles`, `pricing_settings`, `delivery_orders`, `driver_ratings`, `driver_order_dismissals`, and `forira_push_tokens` exist; RLS is enabled on the inspected public tables.
- `profiles` includes `role` and `is_active`.
- `driver_profiles` includes `current_lat`, `current_lng`, and `location_updated_at`.
- The live policy `Drivers update own live location` permits only an approved captain to update their own location and enforces the Alexandria coordinate bounds (latitude 30.9–31.4, longitude 29.7–30.2).
- A separate `Read own driver profile` SELECT policy and `FORIRA admin full access drivers` policy are present.

## Confirmed live grants

The live project no longer has broad table-level UPDATE/DELETE/TRUNCATE grants for the public API roles on the inspected app tables.

- `authenticated`: SELECT on profiles, driver_profiles, pricing_settings, delivery_orders; INSERT on delivery_orders.
- `anon`: SELECT on pricing_settings only.
- `driver_profiles`: authenticated has narrow column UPDATE privileges for current_lat, current_lng, location_updated_at, is_available, and verification_status; driver registration INSERT privileges are column-limited.

## Confirmed live Edge Functions

- `create-order`: ACTIVE, version 6, JWT verification enabled. Its deployed implementation validates the signed-in customer, checks coordinates inside Alexandria, requests a Geoapify driving route, calculates the quote, and inserts the order. It requires the server-side `GEOAPIFY_API_KEY`; whether that secret is currently configured was not verified.
- `address-suggest`: ACTIVE, JWT verification enabled.
- `forira-notify`: ACTIVE, JWT verification enabled.
- `captain-phone-login`: ACTIVE, JWT verification disabled; its own authentication behavior should be reviewed before release.

## Customer live tracking

The database contains the customer location RPC `forira_get_order_driver_location`; its execute privilege is limited to authenticated users. It verifies the requesting customer owns the active order before returning the assigned captain's coordinates.

## Remaining security findings

Supabase Security Advisor currently reports:
- Three SECURITY DEFINER RPCs callable by unauthenticated roles: `forira_cancel_driver_order`, `forira_rate_driver`, and `forira_set_customer_avatar`. Their bodies check `auth.uid()` and ownership, but unauthenticated EXECUTE is unnecessary. A corrective migration has been added in the rebuild branch: `20261207000003_restrict_anon_security_definer_rpcs.sql`. It has not been applied to production.
- Leaked-password protection is disabled in Supabase Auth.
- Other SECURITY DEFINER RPCs are executable by authenticated users for app workflows; review their authorization checks as part of the release security test.

## Release gates

1. Review and explicitly apply the pending branch migrations to production only after approval; then re-run grant, policy, and Security Advisor checks.
2. Verify the `GEOAPIFY_API_KEY` secret and test real address suggestions, route quotes, and order creation using a test account.
3. Confirm the SMS provider is configured and test phone OTP delivery end-to-end.
4. Configure a restricted Google Maps Android SDK key for both app package IDs before building APKs.
5. Test customer and captain apps on two physical Android devices: signup/login, map, order request, captain acceptance, live GPS, cancellation, completion, and rating.
6. Do not treat CI typechecks as a substitute for APK builds or physical-device tests.
