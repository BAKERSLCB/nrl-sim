import { expect, it, vi } from 'vitest';
import { REVIEW_ATTEMPT_KEY } from '../../src/core/storageKeys';
import { tryReviewAfterReport } from '../../src/fx/reviewPrompt';

const eligible = { platform: 'android', completedCareerMatches: 3, idleAfterReport: true,
  demo: false, checkout: false, saveConfirmed: true } as const;
const now = 1_800_000_000_000;
function memory() {
  const values = new Map<string, string>();
  return { values, getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => { values.set(k, v); }, removeItem: (k: string) => { values.delete(k); } };
}

it('leaves web, early, busy, trial, checkout, unconfirmed and unconfigured exits alone', () => {
  const store = memory(), request = vi.fn(async () => {});
  tryReviewAfterReport(eligible, store);
  for (const change of [{ platform: 'web' }, { completedCareerMatches: 2 }, { completedCareerMatches: NaN },
    { idleAfterReport: false }, { demo: true }, { checkout: true }, { saveConfirmed: false }] as const) {
    tryReviewAfterReport({ ...eligible, ...change }, store, request, now);
  }
  expect(store.values.size).toBe(0);
  expect(request).not.toHaveBeenCalled();
});

it.each(['android', 'ios'] as const)('caps %s attempts locally even if the native call fails or is suppressed', platform => {
  const store = memory(), request = vi.fn(async () => {}).mockRejectedValueOnce(new Error('unavailable'));
  const exit = { ...eligible, platform };
  const day = 86400_000;
  for (const elapsed of [0, 0, -1, 119, 120, 121]) tryReviewAfterReport(exit, store, request, now + elapsed * day);
  expect(request.mock.calls).toEqual([[platform], [platform]]);
  expect([...store.values]).toEqual([[REVIEW_ATTEMPT_KEY, String(now + 120 * day)]]);
});

it('fails closed on corrupt, missing, blocked or non-persisting storage and swallows bridge throws', () => {
  const store = memory(), request = vi.fn(async () => {});
  tryReviewAfterReport(eligible, null, request);
  tryReviewAfterReport(eligible, { ...store, setItem: () => {} }, request);
  tryReviewAfterReport(eligible, { ...store, setItem: () => { throw Error(); } }, request);
  for (const raw of ['corrupt', '0xff', '1e2', ' 500 ', '1.0', '005']) {
    store.values.set(REVIEW_ATTEMPT_KEY, raw);
    tryReviewAfterReport(eligible, store, request, now);
    expect(store.values.get(REVIEW_ATTEMPT_KEY)).toBe(raw);
  }
  expect(request).not.toHaveBeenCalled();
  expect(() => tryReviewAfterReport(eligible, memory(), () => { throw Error(); })).not.toThrow();
});
