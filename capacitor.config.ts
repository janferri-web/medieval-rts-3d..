import type { CapacitorConfig } from '@capacitor/cli';

// Preparação para distribuição Android (ainda não executar `npx cap add android` nesta etapa).
const config: CapacitorConfig = {
  appId: 'com.medievalrts.game',
  appName: 'Medieval RTS',
  webDir: 'dist',
  android: {
    backgroundColor: '#1b2421',
  },
};

export default config;
