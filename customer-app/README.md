# FORIRA Customer — clean rebuild

A separate Expo Android customer application. This app is developed independently from the captain app and does not modify Supabase schema or existing order data.

## Build environment
Set these GitHub repository values:
- Variable: `EXPO_PUBLIC_SUPABASE_URL`
- Secret: `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

The address suggestion and order-creation Edge Functions continue to use the server-side `GEOAPIFY_API_KEY` secret. Never put that key in the mobile app.

## Current integration contracts
- `address-suggest` Edge Function
- `create-order` Edge Function with `quote_only`
- `forira_cancel_pending_order` RPC
- `forira_get_order_contact` RPC
- `forira_get_order_driver_location` RPC
- `forira_rate_driver` RPC
- `forira_set_customer_avatar` RPC


Build pipeline: `.github/workflows/customer-native-rebuild.yml` produces the Android APK and a GitHub release for this isolated customer rebuild branch.
