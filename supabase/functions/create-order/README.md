# Supabase Edge Function: create-order

This function is a source-controlled implementation draft. It is **not deployed** by this commit.

## Purpose
- Requires a valid signed-in Supabase user JWT.
- Allows active customer profiles only.
- Reads pricing from `pricing_settings` on the server.
- Obtains driving distance from a configured OSRM-compatible routing endpoint.
- Calculates the cash fee on the server and inserts a pending order using the caller's JWT, so existing RLS remains in force.
- Does not use or expose the service-role key.

## Required function configuration
Supabase normally provides `SUPABASE_URL` and `SUPABASE_ANON_KEY` to Edge Functions. Configure:
- `ROUTING_API_BASE_URL`: base URL of an OSRM-compatible routing service, without a trailing slash.

Do not point production traffic at the public OSRM demo server. Use a contracted/managed routing provider or a self-hosted service with appropriate capacity and terms.

## Request
POST JSON:
```json
{
  "pickup_address": "Pickup address",
  "pickup_lat": 31.2001,
  "pickup_lng": 29.9187,
  "dropoff_address": "Dropoff address",
  "dropoff_lat": 31.2156,
  "dropoff_lng": 29.9553,
  "package_description": "Small parcel"
}
```

The client must send a Supabase access token in the Authorization Bearer header. The server ignores client-supplied distance, fee, status, driver, and payment fields.

## Important pre-deployment checks
1. Confirm the live `profiles` table has `role` and `active` columns and the pricing table has `base_fee`, `price_per_km`, and `minimum_fee`.
2. Confirm the Edge Function's JWT verification is enabled.
3. Confirm the caller can SELECT its own profile and pricing row, and INSERT an order under the existing RLS policies.
4. Validate coordinates against a trusted geocoding result before production. This function calculates a route between submitted coordinates; it does not independently prove that those coordinates match the typed addresses.
5. Test invalid sessions, inactive/non-customer profiles, route failures, pricing changes, and successful order creation in a non-production project first.

## Deployment status
Not deployed. No production database changes were made.
