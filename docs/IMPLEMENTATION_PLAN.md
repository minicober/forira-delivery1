# FORIRA implementation plan

This document records the implementation sequence for the current Expo + Supabase starter. It is a planning document, not a claim that these features are implemented or production-ready.

## Product scope

- Brand: FORIRA — "اطلب وإحنا نوصل".
- Initial service area: Alexandria, Egypt.
- A customer requests pickup of an item at one address and delivery to another address.
- Drivers may be company employees or independent contractors.
- Payment at launch: cash.
- Initial pricing rule supplied by the product owner: EGP 15 base fee + EGP 5 per km, with a minimum fare of EGP 20. The administrator must be able to change these values.

## Current repository baseline

- Expo SDK 54, React Native 0.81, React 19.
- Supabase JS client configured for React Native session persistence.
- The current `App.tsx` contains customer email sign-up/sign-in and a draft order form.
- The order button is intentionally non-functional. It does not insert a delivery order.
- No driver app, admin dashboard, trusted distance calculation, dispatch flow, or release build has been verified.

## Required backend contract before enabling order creation

1. Confirm the live database columns and constraints for `delivery_orders`, `profiles`, `driver_profiles`, and `pricing_settings`. Do not write a migration against guessed column names.
2. Add a trusted server-side operation (Supabase Edge Function or equivalent) that accepts only pickup/drop-off coordinates and the item description from the authenticated customer.
3. Validate the authenticated user on the server. Never accept customer ID, driver ID, order status, payment status, distance, or fare as trusted client input.
4. Calculate route distance using a configured routing provider on the server. Do not trust a client-supplied `distance_km`.
5. Read the active pricing configuration on the server and calculate: `max(minimum_fee, base_fee + price_per_km * distance_km)`. Confirm rounding and currency rules before implementation.
6. Insert a new order with the authenticated customer, no assigned driver, pending status, cash payment, and the server-calculated distance and fee.
7. Return only the created order's safe public fields to the customer app. Keep provider credentials and Supabase service-role credentials on the server only.
8. Add tests for invalid coordinates, missing addresses, unauthenticated calls, altered customer/driver IDs, negative or extreme distances, pricing changes, and duplicate submissions.

## Required authorization rules

- Customers can read only their own orders.
- Drivers can read only orders assigned to them, plus explicitly available jobs through a separately designed and authorized dispatch flow.
- Drivers cannot assign themselves to arbitrary orders or change customer, fare, payment, or ownership fields.
- Driver status changes must follow a server-enforced state machine.
- Only verified and active drivers can receive assignments.
- Only administrators can manage pricing, driver verification, and dispatch overrides.
- All administrative authorization must be checked server-side and in database policies; hiding a screen in the app is not security.
- Keep row-level security enabled. Never ship the Supabase `service_role` key in the mobile app.

## Delivery sequence

1. Verify live schema and existing RLS policies; document exact columns and policy behavior.
2. Implement and test the trusted order-creation and fare-calculation backend.
3. Connect the customer order form to that backend and display the server quote before confirmation.
4. Implement driver onboarding, verification, availability, assigned-job view, and permitted status transitions.
5. Implement an admin web dashboard for driver approvals, order dispatch, pricing, and operational review.
6. Add maps, location permissions, customer/driver tracking, and notifications only after privacy and background-behavior requirements are defined.
7. Add automated checks, Android release configuration, privacy disclosures, and Play Store preparation.

## Release gate

Do not describe the app as complete or ready for Google Play until the backend authorization tests, mobile typecheck/build, real-device flows, cash-order lifecycle, driver/admin workflows, privacy review, and release signing have all been completed and recorded.
