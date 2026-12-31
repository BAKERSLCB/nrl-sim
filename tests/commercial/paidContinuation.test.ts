import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { __resetDemo, demoBlocked, FIRST_RUN_KEY, isGrandfathered, recordFirstRun, setDemoSlot } from '../../src/commercial/demo';
import { EMPTY, RevenueCatProvider, type StoreClient } from '../../src/commercial/revenuecat';
import { __resetEntitlementService, EntitlementService, CACHE_KEY, entitlementsFor, STUB_KEY } from '../../src/commercial/entitlements';
import { __setCommercial } from '../../src/commercial/flags';
import { needsDemo } from '../../src/prologue/session';
import { slotKey, writeSlot } from '../../src/core/save';
import { showTitleFlow } from '../../src/ui/title';
import { closeModal } from '../../src/ui/dom';
import { leagueSlotState } from '../helpers/leagueSlot';
import { StubNode, stubDocument } from '../ui/stubDom';
import { stubLocalStorage } from './memStorage';
import * as offer from '../../src/ui/screens/careerOffer';
import * as access from '../../src/commercial/gameStore';

vi.mock('../../src/platform', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/platform')>(), APP_PLATFORM: 'android',
}));

beforeEach(() => {
  stubLocalStorage();
  stubDocument();
  vi.stubEnv('VITE_RELEASE', '1');
  __setCommercial(true);
  setDemoSlot(1);
});
afterEach(() => {
  closeModal();
  __resetDemo();
  __resetEntitlementService();
  __setCommercial(null);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('gates an existing tester at Continue without changing a byte or hiding recovery (#835)', async () => {
  const state = await leagueSlotState('Old Mates');
  writeSlot(1, state);
  const raw = localStorage.getItem(slotKey(1));
  const record = JSON.stringify({ slots: [{ slot: 1, clubName: state.clubName }] });
  localStorage.setItem(FIRST_RUN_KEY, record);
  localStorage.setItem(STUB_KEY, 'allPlatforms');
  localStorage.setItem(CACHE_KEY, JSON.stringify(entitlementsFor('standard', 'stub')));
  expect(isGrandfathered(1, state)).toBe(false);
  expect(needsDemo()).toBe(true);
  expect(demoBlocked(state)).toBe(true);
  const root = new StubNode('div');
  const show = vi.spyOn(offer, 'openCareerOffer').mockImplementation(() => document.createElement('div'));
  const result = showTitleFlow(root as unknown as HTMLElement);
  const resume = root.querySelector('[data-nrl-continue-1]')!;
  resume.click();
  expect(show).toHaveBeenCalledExactlyOnceWith({ reason: 'demo' });
  expect(root.querySelector('[data-nrl-recover-1]')).toBeTruthy();
  expect(localStorage.getItem(slotKey(1))).toBe(raw);
  expect(localStorage.getItem(FIRST_RUN_KEY)).toBe(record);
  // Fresh anonymous installation with a recovered local save. Simulate only
  // the native store's reply. There is no reusable game login or customer ID.
  const client = {
    addCustomerInfoUpdateListener: async () => 'listener',
    restorePurchases: vi.fn(async () => ({ customerInfo: {
      requestDate: new Date().toISOString(), originalAppUserId: 'new-anonymous-install',
      entitlements: { verification: 'VERIFIED', active: { full_career_android: {
        identifier: 'full_career_android', productIdentifier: 'career_android', store: 'PLAY_STORE',
        expirationDate: null, isActive: true, isSandbox: true, verification: 'VERIFIED',
      } } },
    } })),
  };
  const provider = new RevenueCatProvider({
    mode: 'sandbox', platform: 'android', appId: 'example.app', product: 'career_android', apiKey: '',
  }, async () => client as unknown as StoreClient);
  const restored = new EntitlementService(provider, EMPTY);
  vi.spyOn(access, 'gameEntitlements').mockReturnValue(restored);
  expect(demoBlocked(state)).toBe(true);
  await provider.restore();
  expect(client.restorePurchases).toHaveBeenCalledExactlyOnceWith();
  expect(demoBlocked(state)).toBe(false);
  resume.click();
  expect(await result).toEqual({ mode: 'continue' });
  expect(localStorage.getItem(slotKey(1))).toBe(raw);
});

it('always reopens a Local club, and stops it at Week 2 until it is owned (#2021)', async () => {
  const state = await leagueSlotState('New Mates');
  state.prologue = { runId: 'a'.repeat(32), formerClubId: 'rival-reapers', ending: 'champion' };
  const at = (season: number, week: number) => ({ ...state, season, week });
  expect(demoBlocked(at(1, 1))).toBe(false);
  for (const [season, week] of [[1, 2], [1, 3], [2, 1]] as const) expect(demoBlocked(at(season, week)), `${season}/${week}`).toBe(true);
});

it('creates no production slot grant and rejects an old all-platform or wrong-store record', () => {
  recordFirstRun([{ slot: 1, status: 'ok', clubName: 'Classic FC' }]);
  expect(localStorage.getItem(FIRST_RUN_KEY)).toBeNull();
  expect(access.ownsCareer(entitlementsFor('allPlatforms', 'revenuecat'))).toBe(false);
  expect(access.ownsCareer(entitlementsFor('standard', 'grandfathered'))).toBe(false);
  expect(access.ownsCareer({ ...entitlementsFor('standard', 'revenuecat'), platforms: ['ios'] })).toBe(false);
});
