import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.zeuspanel.app',
  appName: 'ZeusPanel',
  webDir: 'dist',
  server: {
    // Serves the app from https://localhost on Android; add that origin to
    // the backend CORS_ORIGINS (it is included by default). Local Server
    // Mode needs no backend at all on any platform.
    androidScheme: 'https',
    iosScheme: 'https',
    // Allow plain-http API servers on a LAN during development. Prefer HTTPS
    // in production, especially with COOKIE_SAMESITE=none refresh cookies.
    cleartext: true,
  },
  android: { allowMixedContent: true },
  ios: { contentInset: 'automatic', scrollEnabled: true },
}

export default config
