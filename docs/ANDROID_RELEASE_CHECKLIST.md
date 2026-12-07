# FORIRA Android APK Release Checklist

This checklist is for the two separate Android apps on `rebuild/uber-style-v1`.

## App identities

| App | Working directory | Android package | EAS build profile |
|---|---|---|---|
| Customer | repository root | `com.forira.delivery` | `preview` |
| Captain | `driver-app/` | `com.forira.driver` | `preview` |

Each Expo app must be linked to its own EAS project. Do not leave both apps using the same `extra.eas.projectId`. The captain app has a manual project-link workflow at `.github/workflows/link-driver-eas.yml`; run it only after the repository secret `EXPO_TOKEN` is configured, then verify the resulting captain `projectId` is different from the customer project's ID.

## EAS environment variables

Create the EAS environment named `preview` and set these public app configuration variables for BOTH apps:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `GOOGLE_MAPS_API_KEY`

The customer and captain apps use the same Supabase project and restricted Android Maps key may include both package/signature pairs. Never put `SUPABASE_SERVICE_ROLE_KEY` in an app's EAS environment or compiled JavaScript.

Server-side Supabase Edge Function secrets are separate from EAS app variables. Confirm these exist where required:

- `SUPABASE_SERVICE_ROLE_KEY` for the captain phone-login function
- `GEOAPIFY_API_KEY` for address routing and quote generation
- SMS provider credentials/configuration in Supabase Auth for OTP delivery

## Google Maps Android key

1. Enable **Maps SDK for Android** in the Google Cloud project.
2. Restrict the API key to Android apps.
3. Add the customer package `com.forira.delivery` and the EAS Android signing SHA-1 fingerprint.
4. Add the captain package `com.forira.driver` and its EAS Android signing SHA-1 fingerprint.
5. Restrict API access to Maps SDK for Android.
6. Set the key as `GOOGLE_MAPS_API_KEY` in EAS environment `preview`.

The two apps may have different signing fingerprints. Add the exact fingerprint shown by EAS for each app's Android credentials.

## Build commands

After both EAS projects are linked and all variables/credentials are ready:

Customer APK (run from repository root):
```bash
eas build --platform android --profile preview
```

Captain APK (run from `driver-app/`):
```bash
eas build --platform android --profile preview
```

The preview profile produces installable APKs. A successful TypeScript/Expo CI workflow does not produce APK files.

## Acceptance tests on two Android phones

- Customer can sign up/sign in using phone OTP; verify SMS is actually delivered.
- Customer can add/change profile photo.
- Location permission and current GPS work.
- Map tiles load; pickup/dropoff pins can be selected and saved.
- Customer order is created and visible to eligible captains.
- Captain can accept/decline and update trip milestones.
- Customer sees the assigned captain's real, changing GPS position.
- Customer cancellation is rejected after the permitted cancellation stage.
- Captain cancellation follows the server-enforced trip rules.
- Completion and customer rating persist.
- Push notifications work with the production Expo/Supabase configuration.
- Confirm RLS prevents a customer/captain from reading or changing another user's private data.

## Do not release until

- Both APK builds finish successfully and APK artifacts are downloaded.
- Each APK installs on a physical Android phone.
- The two-phone end-to-end flow passes.
- Pending production database security migrations have been reviewed, applied deliberately, and verified with a fresh Supabase Security Advisor check.
