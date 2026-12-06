import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.blueseamobile.black',
  appName: 'BLACK',
  webDir: 'dist',
  android: { allowMixedContent: false, captureInput: true, backgroundColor: '#05020d' },
  plugins: {
    SplashScreen: { launchShowDuration: 900, launchAutoHide: true, backgroundColor: '#05020d', androidScaleType: 'CENTER_CROP' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert', 'banner', 'list'] }
  }
};
export default config;
