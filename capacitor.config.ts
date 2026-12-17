import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.app.oblivion',
  appName: 'Oblivion',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#000000',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    allowNavigation: ['*'],
  },
};

export default config;
