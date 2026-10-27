import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cm.ethnovigil.app',
  appName: 'EthnoVigil',
  webDir: 'www',
  server: { androidScheme: 'https' },
  android: { loggingBehavior: 'none' },
  plugins: {
    CapacitorSQLite: {
      androidIsEncryption: true,
    },
  },
};

export default config;
