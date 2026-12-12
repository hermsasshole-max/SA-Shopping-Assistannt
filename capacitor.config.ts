import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'za.co.randsense.app',
  appName: 'RandSense SA',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#0B0F17',
  },
};

export default config;
