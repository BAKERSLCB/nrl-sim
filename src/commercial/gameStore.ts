// #1961. The game and both entry points share one service. The old stub and its
// editable localStorage cache must never seed an SDK-backed installation.
import { releaseBuild } from '../labs/flags';
import { EntitlementService, getEntitlementService, type Entitlements, hasFullGame, PLATFORM } from './entitlements';
import { EMPTY, RevenueCatProvider } from './revenuecat';
import type { StoreBuild } from './storeBuild';

declare const __NRL_STORE__: StoreBuild | null;
export const nativeStore = typeof __NRL_STORE__ !== 'undefined' && __NRL_STORE__
  ? new RevenueCatProvider(__NRL_STORE__) : null;
const nativeService = nativeStore ? new EntitlementService(nativeStore, EMPTY) : null;

// #835: the old first-run record is a private QA convenience only.
// Neither an existing save nor its slot/name ever proves paid ownership.
const webAccounts = PLATFORM === 'web' && import.meta.env.VITE_WEB_ACCOUNTS === '1';
export const GRANDFATHER_EXISTING_SAVES = !nativeStore && !webAccounts && (import.meta.env.DEV
  || ['dev', 'android-test', 'ios-test'].includes(import.meta.env.VITE_APP_ENV)
  || import.meta.env.VITE_E2E_ADVANCE_PROBE === '1');

export function paidCareerGate(): boolean {
  return !GRANDFATHER_EXISTING_SAVES || releaseBuild();
}

export function ownsCareer(ent: Entitlements): boolean {
  // The provider verifies the current web session or native customer. Never
  // widen that answer via a legacy all-platform tier or cross-buy flag.
  if (!paidCareerGate()) return hasFullGame(ent, PLATFORM);
  if (ent.tier !== 'standard' || ent.platforms.length !== 1 || ent.platforms[0] !== PLATFORM) return false;
  if (PLATFORM === 'web') return ent.source === 'web';
  return (PLATFORM === 'ios' || PLATFORM === 'android') && ent.source === 'revenuecat';
}

export function gameEntitlements(): EntitlementService {
  return nativeService ?? getEntitlementService();
}

export async function startStore(): Promise<void> {
  if (!nativeStore) return;
  const store = nativeStore;
  // getCustomerInfo reads RevenueCat's persistent cache offline. A failed
  // check must never replace a good answer or hold the title indefinitely.
  const refresh = () => store.current().catch(() => undefined);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh();
  });
  window.addEventListener('online', () => void refresh());
  await Promise.race([refresh(), new Promise(resolve => setTimeout(resolve, 2500))]);
}
