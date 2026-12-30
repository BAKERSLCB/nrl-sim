// #1677. Android only. Do not treat a key, a demo or a boolean as proof of live billing.
import { loadEnv, type Plugin } from 'vite';
import { releaseFrom } from '../src/labs/flags';

/** The signed app. Debug adds `.test`. */
export const PLAY_APP_ID = 'au.straightcooked.bigrugbycoach';

type Env = Record<string, string | undefined>;

export function playProfile(env: Env, closed: boolean, productionMode: boolean): 'closed' | 'private' | 'paid' {
  const stamp = env.VITE_APP_ENV?.trim().toLowerCase();
  if (!closed && stamp !== 'android-play' && stamp !== 'prod' && !releaseFrom(env)) return 'private';
  // import.meta.env.DEV alone enables ?commercial=1, even with the release
  // switches set. Check Vite's resolved mode before stamping a locked build.
  if (!productionMode) throw new Error('Play release requires a production Vite build.');
  // The paid build is asked for by name. storeBuild (vite.config.ts) checks its key, product and app ID.
  if (!closed && env.NRL_RC_MODE === 'live') {
    if (env.VITE_RELEASE !== '1' || env.VITE_DEV_SETTINGS !== '0' || env.VITE_COMMERCIAL !== '1' || stamp !== 'android-play'
      || env.VITE_WEB_CHECKOUT_URL || env.NRL_MATCH_PREVIEW_LENGTH || env.VITE_CALLER_C === '1' || env.VITE_E2E_ADVANCE_PROBE === '1'
      || env.NRL_RC_APP_ID !== PLAY_APP_ID || !env.NRL_RC_PUBLIC_KEY?.startsWith('goog_')) {
      throw new Error('Unsafe paid Play build settings.');
    }
    return 'paid';
  }
  if (Object.entries(env).some(([key, value]) =>
    ((/^VITE_(RC_|REVENUECAT)/i.test(key) || /^NRL_RC_/.test(key)) && value) ||
    (key.startsWith('VITE_') && value?.trim().startsWith('test_')))) {
    throw new Error('Play release cannot include Test Store or unverified store configuration.');
  }
  if (!closed) {
    // A release tag lands here. It must not ship the whole game free.
    throw new Error('Public Play release on hold (#1959, #1961). Ask for a closed or a paid test build.');
  }
  if (env.VITE_RELEASE !== '1' || env.VITE_DEV_SETTINGS !== '0' || env.VITE_COMMERCIAL !== '0'
    || env.VITE_POSTHOG_KEY || env.VITE_WEB_CHECKOUT_URL || stamp !== 'android-play'
    || env.NRL_MATCH_PREVIEW_LENGTH || env.VITE_CALLER_C === '1' || env.VITE_E2E_ADVANCE_PROBE === '1') {
    throw new Error('Unsafe closed Play test settings.');
  }
  return 'closed';
}

export function playProfilePlugin(closed: boolean): Plugin {
  let profile: ReturnType<typeof playProfile>;
  return {
    name: 'android-play-profile',
    apply: 'build',
    configResolved({ env, mode, envDir, isProduction }) {
      const privateEnv = loadEnv(mode, envDir, ['NRL_RC_', 'NRL_MATCH_PREVIEW_LENGTH']);
      profile = playProfile({ ...privateEnv, ...env }, closed, isProduction && !env.DEV && env.PROD === true);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'android-profile.txt', source: profile });
    },
  };
}
