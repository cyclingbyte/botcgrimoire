import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'de.cyclingbyte.botcgrim',
  appName: 'BOTC Grimoire',
  webDir: 'dist',
  // The app's page is https://localhost, which is where a phone keeps its saved games and the
  // server's CORS rule looks. These are Capacitor's defaults, named so that neither ever moves.
  server: { androidScheme: 'https', hostname: 'localhost' }
};

export default config;
