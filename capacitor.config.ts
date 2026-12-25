import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor configuration for the Monetra Android APK.
 *
 * Chosen over TWA because Capacitor serves the built Angular bundle from local
 * assets inside the WebView (https://localhost via WebViewAssetLoader), so
 * IndexedDB and the service worker keep working with no internet at all.
 *
 * Application ID and display name must stay in sync with the GitHub Actions
 * workflow (docs/ANDROID-BUILD.md).
 */
const config: CapacitorConfig = {
  appId: 'com.azriel.monetra',
  appName: 'Monetra',
  webDir: 'dist/monetra/browser',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabledEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 600,
      backgroundColor: '#1E3A5F',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
  },
};

export default config;
