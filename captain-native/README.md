# FORIRA Captain — Native Android

This is the new standalone Android captain application written in Kotlin + Jetpack Compose. It does not use Expo, React Native, or an embedded JavaScript runtime.

- Package ID: `com.forira.driver`
- Backend: existing FORIRA Supabase project.
- UI direction: DiDi-inspired map-first home, with inDrive-style order cards and FORIRA navy/orange identity.
- Build: `gradle :app:assembleDebug`

The original `driver-app/` Expo project and customer app are left untouched while the native replacement is validated. Do not remove them until the Kotlin build and backend flows are tested on-device.

Initial native milestone includes email/phone sign-in, driver profile loading, map-first dashboard, order list, accept/status RPC calls, availability toggle, and account sign-out. Earnings history, profile photo editing, continuous GPS publishing, push notifications, chat/calling, and full route overlays remain follow-up milestones and must be tested against the existing database policies before release.

Build validation is run by the dedicated GitHub Actions workflow on this branch. The first CI attempt exposed Kotlin compile errors; those source errors have been corrected and the workflow now pins Gradle 8.9. A fresh CI run is required before treating the APK as buildable.
