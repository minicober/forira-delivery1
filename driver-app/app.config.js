const mapsApiKey = process.env.GOOGLE_MAPS_API_KEY;

if (process.env.EAS_BUILD && !mapsApiKey) {
  throw new Error('Missing GOOGLE_MAPS_API_KEY. Configure it in the EAS build environment before creating an Android build.');
}

module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(mapsApiKey ? {
      config: {
        ...config.android?.config,
        googleMaps: { apiKey: mapsApiKey },
      },
    } : {}),
  },
});
