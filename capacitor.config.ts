import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.blueseamobile.black',
  appName: 'BLACK',
  webDir: 'dist',
  android: { allowMixedContent: false, captureInput: true, backgroundColor: '#080b12' },
  plugins: {
    SplashScreen: { launchShowDuration: 0, backgroundColor: '#080b12' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert', 'banner', 'list'] }
  }
};
export default config;
