// #1961. Only the selected public SDK key goes into a native bundle.
// Never use VITE_* for these inputs. Whole-object import.meta.env reads ship them all.
import type { AppPlatform } from '../platform';

export interface StoreBuild {
  platform: 'ios' | 'android';
  mode: 'test-store' | 'sandbox';
  appId: string;
  apiKey: string;
  product: string;
}

export function storeBuild(platform: AppPlatform, env: Record<string, string | undefined>, release: boolean): StoreBuild | null {
  const mode = env.NRL_RC_MODE;
  if (Object.keys(env).some(key => /^VITE_(RC_|REVENUECAT)/i.test(key))) {
    throw new Error('Use NRL_RC_* inputs only. Never expose store credentials through Vite.');
  }
  if (env.VITE_COMMERCIAL !== '1') {
    if (mode) throw new Error('RevenueCat requires an explicit commercial test build');
    return null;
  }
  // No production checkout is authorised (#1959). Keep CI, local demos and the sideload APK isolated.
  if (release || env.VITE_APP_ENV === 'prod') throw new Error('Commercial release is on hold');
  if (platform === 'web') {
    if (!mode && (env.VITE_APP_ENV === 'dev' || env.VITE_E2E_ADVANCE_PROBE === '1')) return null;
    throw new Error('Paid web checkout is not configured (#1679)');
  }
  if (env.VITE_APP_ENV === platform + '-test') {
    if (mode) throw new Error('The private demo cannot use an SDK key');
    return null;
  }
  if (mode !== 'test-store' && mode !== 'sandbox') throw new Error('Select Test Store or native sandbox');
  const { NRL_RC_APP_ID: appId, NRL_RC_PUBLIC_KEY: apiKey, NRL_RC_PRODUCT_ID: product } = env;
  const prefix = mode === 'test-store' ? 'test_' : platform === 'ios' ? 'appl_' : 'goog_';
  if (!apiKey?.startsWith(prefix) || !/^[A-Za-z0-9]+$/.test(apiKey.slice(prefix.length)) || apiKey === prefix) {
    throw new Error('Missing or wrong platform public SDK key');
  }
  if (!appId || !/^[\w-]+(?:\.[\w-]+)+$/.test(appId) || !product || !/^[\w.-]+$/.test(product)) {
    throw new Error('Set the verified installed app ID and one-time product ID');
  }
  if ((mode === 'test-store') !== /\.(dev|test)$/.test(appId)) throw new Error('Check the test vs signed app ID');
  return { platform, mode, appId, apiKey, product };
}
