# FORIRA Captain Push Notifications

The captain app registers an Expo push token after sign-in and stores it in `public.forira_push_tokens` with the `captain` role. New-order alerts are sent by the `forira-notify` Supabase Edge Function. Android remote delivery still requires valid Firebase Cloud Messaging v1 credentials configured for the EAS project used by both app identifiers.
