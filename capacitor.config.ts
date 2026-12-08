import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lucaferro.fittracker',
  appName: 'FitTracker',
  webDir: 'dist/FitTracker/browser',
  backgroundColor: '#05070D',
  android: {
    backgroundColor: '#05070D',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: '#05070D',
      style: 'DARK',
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#05070D',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
  },
};

export default config;
