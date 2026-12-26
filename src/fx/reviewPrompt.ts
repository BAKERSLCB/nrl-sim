// #1956. No startup hook. A signed app must supply its own native adapter.
// Eligibility has no match outcome, ownership, spend or satisfaction input.
import { REVIEW_ATTEMPT_KEY } from '../core/storageKeys';
import type { StorageLike } from '../core/storage/local';
import type { AppPlatform } from '../platform';

const COOLDOWN = 120 * 24 * 60 * 60 * 1000;
type NativePlatform = Exclude<AppPlatform, 'web'>;
interface ReportExit {
  platform: AppPlatform;
  completedCareerMatches: number;
  idleAfterReport: boolean;
  demo: boolean;
  checkout: boolean;
  saveConfirmed: boolean;
}

/** Claim before asking. Even an unavailable store or suppressed prompt uses this attempt. */
export function tryReviewAfterReport(exit: ReportExit, storage: StorageLike | null,
  request?: (platform: NativePlatform) => Promise<void>, now = Date.now()): void {
  if (!request || !storage || (exit.platform !== 'android' && exit.platform !== 'ios')
      || !Number.isSafeInteger(exit.completedCareerMatches) || exit.completedCareerMatches < 3
      || exit.idleAfterReport !== true || exit.demo !== false || exit.checkout !== false
      || exit.saveConfirmed !== true || !Number.isSafeInteger(now) || now <= 0) return;
  try {
    const raw = storage.getItem(REVIEW_ATTEMPT_KEY);
    if (raw !== null) {
      const last = Number(raw);
      if (!Number.isSafeInteger(last) || String(last) !== raw || last <= 0 || now - last < COOLDOWN) return;
    }
    storage.setItem(REVIEW_ATTEMPT_KEY, String(now));
    if (storage.getItem(REVIEW_ATTEMPT_KEY) !== String(now)) return;
    void request(exit.platform).catch(() => {});
  } catch { /* Missing storage or native support must never delay the club. */ }
}
