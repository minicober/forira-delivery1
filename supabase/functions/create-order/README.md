# Supabase Edge Function: create-order

This function is a source-controlled implementation draft. It is **not deployed**.

## Purpose
- Requires a valid signed-in Supabase user JWT.
- Allows active customer profiles only.
- Reads pricing from `pricing_settings` on the server.
- Obtains driving distance from Geoapify Routing API.
- Calculates the cash fee on the server and inserts a pending order using the caller's JWT, so existing RLS remains in force.
- Does not use or expose the service-role key.

## Required function configuration
Supabase normally provides `SUPABASE_URL` and `SUPABASE_ANON_KEY` to Edge Functions. Configure:
- `GEOAPIFY_API_KEY`: API key created in Geoapify. Store it only in Supabase Edge Function secrets; never commit it or put it in either mobile app.

Geoapify's Free plan currently advertises 3,000 credits per day and allows commercial production use within its quota and rate limits. A simple two-point route normally costs 1 credit. The Free plan requires attribution: show “Powered by Geoapify” near the distance or map information. Monitor usage; requests may be rejected after the daily quota is reached. Confirm current plan terms before launch.

## Temporary free routing test (development only)
For a small, manual development test only, an OSRM demo endpoint may be configured as `ROUTING_API_BASE_URL`, for example:

```text
https://router.project-osrm.org
```

This is not approved for live FORIRA orders or commercial production traffic. The demo operator limits usage to reasonable non-commercial testing, at no more than one request per second, and provides no uptime or latency guarantee. Route requests are sent to the operator and may be recorded in server logs. Do not send real customer addresses during testing; use synthetic test coordinates only. Move to a self-hosted or contracted routing service before enabling real customer order creation.

A connectivity probe from this workspace could not be completed because outbound DNS/network access was unavailable. This is not evidence that the routing endpoint itself is down. Do not deploy the function until a successful route test and the remaining pre-deployment checks are complete.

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
1. Confirm the live `profiles` table has `role` and `is_active` columns and the pricing table has `base_fee`, `price_per_km`, and `minimum_fee`.
2. Confirm the Edge Function's JWT verification is enabled.
3. Confirm the caller can SELECT its own profile and pricing row, and INSERT an order under the existing RLS policies.
4. Validate coordinates against a trusted geocoding result before production. This function calculates a route between submitted coordinates; it does not independently prove that those coordinates match the typed addresses.
5. Test invalid sessions, inactive/non-customer profiles, route failures, pricing changes, and successful order creation in a non-production project first.

## Deployment status
Not deployed. No production database changes were made.
