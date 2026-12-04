# FORIRA Captain App

Standalone Expo Android app for FORIRA drivers.

## Setup
1. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in the EAS `preview` environment.
2. Create/link a separate EAS project for this app before building.
3. Run `npm install` in this directory.
4. Run `eas build --platform android --profile preview`.

The first version supports driver sign-in, account creation, driver details submission, and verification status. Dispatch and job actions remain disabled until secure driver authorization and order-assignment policies are implemented and tested.

## Backend prerequisites before onboarding tests
- Confirm that a trusted database trigger or server-side process creates the matching `profiles` row for every new Auth user. The mobile app must not be allowed to choose or elevate its own role.
- Confirm the authenticated database role has the required `INSERT` grant on `driver_profiles`, and that row-level security permits a driver to insert only their own pending profile.
- Restrict access to national ID data to the minimum necessary administrative workflow; do not expose it in ordinary profile reads or driver-facing screens.
- Keep service-role credentials exclusively on a trusted server. Never place them in the Expo app or `EXPO_PUBLIC_*` variables.
- Do not enable live order dispatch until approval checks, assignment rules, and end-to-end authorization tests are in place.
