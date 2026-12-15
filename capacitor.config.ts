import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.routiva.mobile',
  appName: 'Routiva',
  webDir: 'www',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_routiva',
      iconColor: '#10B981',
    },
    StatusBar: {
      overlaysWebView: true,
    },
  },
};

export default config;
