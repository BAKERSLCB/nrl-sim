import { afterEach, expect, it, vi } from 'vitest';
import type { Entitlements } from '../../src/commercial/entitlements';
import { storeBuild } from '../../src/commercial/storeBuild';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock('../../src/platform');
  vi.resetModules();
});

it.each(['android', 'ios', 'web'] as const)('requires one current %s platform and its own paid provider', async platform => {
  vi.stubEnv('VITE_RELEASE', '1');
  vi.doMock('../../src/platform', async importOriginal => ({
    ...await importOriginal<typeof import('../../src/platform')>(), APP_PLATFORM: platform,
  }));
  const { ownsCareer, paidCareerGate } = await import('../../src/commercial/gameStore');
  const { entitlementsFor } = await import('../../src/commercial/entitlements');
  expect(paidCareerGate()).toBe(true);
  const source = platform === 'web' ? 'web' : 'revenuecat';
  const current = entitlementsFor('standard', source);
  expect(ownsCareer(current)).toBe(true);
  for (const other of ['web', 'android', 'ios'] as const) {
    if (other === platform) continue;
    expect(ownsCareer({ ...current, platforms: [other] })).toBe(false);
    expect(ownsCareer({ ...current, platforms: [platform, other] })).toBe(false);
  }
  const sources: Entitlements['source'][] = ['web', 'revenuecat', 'stub', 'grandfathered', 'steam'];
  for (const provider of sources) {
    expect(ownsCareer(entitlementsFor('standard', provider))).toBe(provider === source);
    expect(ownsCareer(entitlementsFor('allPlatforms', provider))).toBe(false);
    expect(ownsCareer(entitlementsFor('demo', provider))).toBe(false);
  }
});

it('keeps legacy tester grants out of the opt-in web account pilot even on localhost', async () => {
  vi.stubEnv('VITE_WEB_ACCOUNTS', '1');
  const { ownsCareer, paidCareerGate } = await import('../../src/commercial/gameStore');
  const { entitlementsFor } = await import('../../src/commercial/entitlements');
  expect(paidCareerGate()).toBe(true);
  expect(ownsCareer(entitlementsFor('standard', 'web'))).toBe(true);
  expect(ownsCareer(entitlementsFor('standard', 'stub'))).toBe(false);
  expect(ownsCareer(entitlementsFor('standard', 'grandfathered'))).toBe(false);
});

it('rejects both store test modes even if the web account pilot flag leaks into production', () => {
  for (const platform of ['android', 'ios', 'web'] as const) {
    for (const mode of ['test-store', 'sandbox']) {
      const env = { VITE_COMMERCIAL: '1', NRL_RC_MODE: mode, VITE_WEB_ACCOUNTS: '1' };
      expect(() => storeBuild(platform, env, true)).toThrow(/need each other/);
      expect(() => storeBuild(platform, { ...env, VITE_APP_ENV: 'prod' }, false)).toThrow(/need each other/);
    }
  }
});
