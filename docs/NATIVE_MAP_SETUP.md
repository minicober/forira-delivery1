# Native map setup

Both Android apps now use `react-native-maps` instead of a Leaflet map embedded in a WebView.

Before producing installable Android builds, configure the same Google Maps Android SDK key for both EAS projects/build profiles:

- Set the EAS environment variable `GOOGLE_MAPS_API_KEY`.
- Enable **Maps SDK for Android** in the Google Cloud project.
- Restrict the key to the two Android package names:
  - Customer: `com.forira.delivery`
  - Captain: `com.forira.driver`
- Add the matching SHA-1 signing certificate fingerprints to the key restrictions.

The key is injected at native build time through each app's `app.config.js`. Do not commit the key to GitHub or put a Supabase service-role key in either app.

The native map displays real map tiles, supports touch selection, shows pickup/dropoff pins, and displays the captain's latest coordinates when supplied by the existing tracking flow. External turn-by-turn navigation continues to open Google Maps.
