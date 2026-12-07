# FORIRA rebuild — Uber/DiDi-style two-app product

## Product decision
Build two separate Android applications sharing one backend:
- Customer app: request a ride, select pickup/drop-off on a real interactive map, see fare estimate, follow the assigned captain live, cancel only while the order is cancellable, and rate the completed ride.
- Captain app: register/login, submit profile and vehicle documents for review, go online/offline, receive nearby requests, accept/reject, navigate to pickup/drop-off, and publish live GPS updates during an active trip.
- Admin dashboard: review/approve captains, inspect active/completed trips, manage service settings and monitor operational issues.

## Non-negotiable implementation rules
- No screenshot/mockup in place of a working screen or feature.
- No fake map, hard-coded route, fake GPS movement, demo login, or simulated successful OTP.
- Use a native interactive map component with device location permission and real coordinates.
- Phone sign-in must use Supabase Phone OTP with a configured SMS provider; show clear errors if provider/configuration is missing.
- Trips and state transitions must be persisted in Supabase and enforced by database policies/server-side functions, not only client-side UI.
- Live tracking must publish real captain coordinates and subscribe to Supabase Realtime; show a stale/offline state when updates stop.
- Keep customer and captain Android package IDs separate.
- Never put Supabase service-role keys or other server secrets in either mobile app.

## Proposed trip lifecycle
requested -> accepted -> captain_arriving -> in_progress -> completed
Cancellable states: requested (customer cancellation) and accepted/captain_arriving only if product policy explicitly allows it. Every transition must be authorized server-side and recorded with timestamps.

## Delivery phases
1. Audit current app/backend and establish a clean rebuild branch.
2. Shared backend schema, RLS, RPC/Edge Functions, phone OTP configuration guide, realtime location.
3. Customer app: real map, OTP auth, pickup/drop-off, fare quote, request/cancel, live tracking, rating.
4. Captain app: OTP auth, onboarding/documents, availability, incoming request, trip lifecycle, live location.
5. Admin dashboard and operational controls.
6. Automated type/lint/tests, Android builds, device acceptance checklist, then release APKs and QR codes.

## Acceptance gates (must pass before calling the product ready)
- Customer can receive and verify an actual SMS OTP on a real phone number.
- Map loads actual map tiles, asks for location permission, and centers on the actual device position.
- Pickup and drop-off are selectable by map tap/search and persist as coordinates plus readable addresses.
- A customer request appears in the captain app from the backend; captain acceptance updates customer state.
- Captain GPS updates appear on the customer's map in realtime using actual device coordinates.
- Customer cancellation obeys the server-enforced state rules.
- Completed trip can be rated and rating persists.
- RLS tests prove customers cannot read/modify other customers' trips and captains cannot accept unrelated trips.
- Both Android APKs install and pass the above end-to-end flow on physical devices.

## External configuration required before production testing
- Supabase Phone Auth with a working SMS provider, sender/template, and allowed region/number policy.
- Google Maps Android SDK key (or another selected map provider key) with Android package/SHA restrictions.
- Supabase project URL and publishable/anon key in build environment; service-role key remains server-only.
- EAS/Android signing and notification credentials as required for release.