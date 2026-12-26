// #1677. Android only. Do not treat a key, a demo or a boolean as proof of live billing.
import { loadEnv, type Plugin } from 'vite';
import { releaseFrom } from '../src/labs/flags';

type Env = Record<string, string | undefined>;

export function playProfile(env: Env, closed: boolean, productionMode: boolean): 'closed' | 'private' {
  const stamp = env.VITE_APP_ENV?.trim().toLowerCase();
  if (!closed && stamp !== 'android-play' && stamp !== 'prod' && !releaseFrom(env)) return 'private';
  // import.meta.env.DEV alone enables ?commercial=1, even with the release
  // switches set. Check Vite's resolved mode before stamping a locked build.
  if (!productionMode) throw new Error('Play release requires a production Vite build.');
  if (Object.entries(env).some(([key, value]) =>
    ((/^VITE_(RC_|REVENUECAT)/i.test(key) || /^NRL_RC_/.test(key)) && value) ||
    (key.startsWith('VITE_') && value?.trim().startsWith('test_')))) {
    throw new Error('Play release cannot include Test Store or unverified store configuration.');
  }
  if (!closed) {
    // Replace this stop only with #1961's verified production provider and product checks.
    throw new Error('Public Play release on hold (#1959, #1961). No free fallback or mock checkout.');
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
