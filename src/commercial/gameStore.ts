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
export const GRANDFATHER_EXISTING_SAVES = !nativeStore && (import.meta.env.DEV
  || ['dev', 'android-test', 'ios-test'].includes(import.meta.env.VITE_APP_ENV)
  || import.meta.env.VITE_E2E_ADVANCE_PROBE === '1');

export function paidCareerGate(): boolean {
  return !GRANDFATHER_EXISTING_SAVES || releaseBuild();
}

export function ownsCareer(ent: Entitlements): boolean {
  if (paidCareerGate() && (ent.source !== 'revenuecat' || ent.tier !== 'standard')) return false;
  return hasFullGame(ent, PLATFORM);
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
