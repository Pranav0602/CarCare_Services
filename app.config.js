// Dynamic Expo config.
//
// Google Maps API keys are supplied via environment variables so they are not
// committed in source:
//   EXPO_PUBLIC_GOOGLE_MAPS_API_KEY      Android (also feeds the maps plugin)
//   EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY  iOS (only needed for PROVIDER_GOOGLE)
//
// Until the env vars are set (fresh clone), the values already present in
// app.json are kept so the app keeps working. Restrict every key in Google
// Cloud Console (Android: package + SHA-1; iOS: bundle id) and rotate the
// previously committed key — it must be treated as exposed.

const androidKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const iosKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY;

/** @type {(args: { config: any }) => any} */
module.exports = ({ config }) => {
  const next = { ...config };

  // Never expose a Maps key through `extra`.
  if (next.extra && typeof next.extra === 'object') {
    const extra = { ...next.extra };
    delete extra.googleMapsApiKey;
    next.extra = extra;
  }

  if (androidKey || iosKey) {
    if (androidKey && next.android) {
      next.android = {
        ...next.android,
        config: {
          ...(next.android.config ?? {}),
          googleMaps: { apiKey: androidKey },
        },
      };
    }
    next.plugins = (next.plugins ?? []).map((plugin) => {
      if (!Array.isArray(plugin) || plugin[0] !== 'react-native-maps') return plugin;
      const props = { ...(plugin[1] ?? {}) };
      if (androidKey) props.androidGoogleMapsApiKey = androidKey;
      if (iosKey) props.iosGoogleMapsApiKey = iosKey;
      return [plugin[0], props];
    });
  }

  return next;
};
