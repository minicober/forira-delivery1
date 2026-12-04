# FORIRA Captain App

Standalone Expo Android app for FORIRA drivers.

## Setup
1. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in the EAS `preview` environment.
2. Create/link a separate EAS project for this app before building.
3. Run `npm install` in this directory.
4. Run `eas build --platform android --profile preview`.

The first version supports driver sign-in, account creation, driver details submission, and verification status. Dispatch and job actions remain disabled until secure driver authorization and order-assignment policies are implemented and tested.
