import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { __resetAnalytics, startAnalytics } from '../../src/analytics';
import { initGameAnalytics } from '../../src/analytics/gameEvents';
import { sanitizeHandledProperties } from '../../src/analytics/handledFailures';
import { EntitlementService, entitlementsFor, type StorePurchase } from '../../src/commercial/entitlements';
import { bus } from '../../src/core/events';
import { advanceWeek, clearHeldWeek, clearTickHooks, registerTickHook, type WeekRelease } from '../../src/core/time';
import { buildPaywall, PAYWALL_TEXT } from '../../src/ui/screens/paywall';
import { createLegacyGame } from '../helpers/legacyGame';
import { stubDocument, type StubNode } from '../ui/stubDom';
import { stubLocalStorage } from '../commercial/memStorage';

const reports = vi.fn();
beforeEach(async () => {
  stubLocalStorage();
  reports.mockClear();
  await startAnalytics({
    env: { MODE: 'production', VITE_POSTHOG_KEY: 'phc_fake0000000000000000' },
    page: { hash: '', search: '', labs: false, automated: false, consent: true },
    defer: run => run(),
    load: async () => ({ createClient: () => ({ capture: vi.fn(), captureHandledFailure: reports }) }),
  });
});
afterEach(() => {
  __resetAnalytics();
  bus.clear();
  clearHeldWeek();
  clearTickHooks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('reports a terminal match failure once, ignoring ordinary blocked advances and stale callbacks', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const state = createLegacyGame('Private FC', 1);
  initGameAnalytics(state, true);
  bus.emit('week:blocked', { week: 1, season: 1, reason: 'pending decision' });
  let release!: WeekRelease;
  registerTickHook('match', 10, ctx => { release = ctx.hold!(); });
  advanceWeek();
  expect(reports).not.toHaveBeenCalled();
  release.fail(new Error('Private FC'));
  release.fail(new Error('Private FC'));
  expect(reports.mock.calls.map(([failure]) => failure)).toEqual([{ operation: 'match', code: 'blocked' }]);
});

it('distinguishes a verified but locked purchase and a failed restore from expected exits', async () => {
  stubDocument();
  const demo = entitlementsFor('demo', 'revenuecat');
  const current = async () => demo;
  const restore = vi.fn(current).mockRejectedValueOnce({ userCancelled: true }).mockResolvedValueOnce(demo)
    .mockRejectedValue(new Error('private receipt'));
  const purchase = vi.fn<() => Promise<StorePurchase>>()
    .mockResolvedValueOnce({ disposition: 'cancelled', entitlements: demo })
    .mockResolvedValueOnce({ disposition: 'test', entitlements: demo })
    .mockResolvedValue({ disposition: 'purchased', entitlements: demo });
  const service = new EntitlementService({ current, refresh: current, restore, purchase, onChange: () => () => {} }, demo);
  const close = vi.fn();
  const root = buildPaywall({ reason: 'demo', storefront: 'ios', service }, close) as unknown as StubNode;
  const tap = async (action: string) => {
    root.querySelector('[data-nrl-paywall-' + action + ']')!.click();
    await new Promise(resolve => setTimeout(resolve, 0));
    return root.querySelector('[data-nrl-paywall-status]')!.textContent;
  };
  await tap('buy');
  await tap('buy');
  await tap('restore');
  expect(await tap('restore')).toBe(PAYWALL_TEXT.nothingToRestore);
  expect(reports).not.toHaveBeenCalled();
  expect(await tap('buy')).toBe(PAYWALL_TEXT.locked);
  expect(await tap('restore')).toBe(PAYWALL_TEXT.retryRestore);
  await tap('restore');
  expect(close).not.toHaveBeenCalled();
  expect(service.snapshot()).toBe(demo);
  expect(reports.mock.calls.map(([failure]) => failure)).toEqual([
    { operation: 'purchase', code: 'locked' }, { operation: 'restore', code: 'failed' },
  ]);
});

it.each([['match', 'blocked'], ['purchase', 'locked'], ['restore', 'failed']])('rebuilds %s from the fixed pair alone', (operation, code) => {
  const props = { app_env: 'dev', platform: 'web', app_build: 'abc1234', failure_operation: operation,
    failure_code: code, message: 'private', $exception_list: [{ value: 'private' }] };
  const clean = sanitizeHandledProperties(props);
  expect(clean?.$exception_fingerprint).toBe(operation + '_' + code);
  expect(JSON.stringify(clean)).not.toContain('private');
  expect(sanitizeHandledProperties({ ...props, failure_code: 'private' })).toBeNull();
});
