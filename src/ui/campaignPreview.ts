// #451/#1955. Offline rehearsal only. Nothing imports this at boot.
// The host controls eligibility, age of its fetch and allowed destinations.
// A message cannot opt itself in or enable live delivery.
import { createAnnouncementPresenter, readAnnouncement } from './announcement';

const FRESH_MS = 15 * 60_000;
const ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
type Options = Parameters<typeof createAnnouncementPresenter>[0] & {
  // Local fixtures supply isolated storage. No career store.
  seen: Pick<Storage, 'getItem' | 'setItem'>;
  testAudience: () => boolean;
  optedIn: () => boolean;
  online: () => boolean;
  approvedLinks: readonly string[];
  observe: (id: string, action: 'shown' | 'clicked' | 'dismissed' | 'withdrawn') => void;
};

export function campaignPreview(host: Options) {
  let active: { id: string; snapshot: string; from: number; until: number } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function allowed(): boolean {
    try {
      const now = Date.now();
      return !!active && now >= active.from && now < active.until && host.online() === true
        && host.testAudience() === true && host.optedIn() === true;
    } catch { return false; }
  }
  const observe: Options['observe'] = (id, action) => {
    try { host.observe(id, action); } catch { /* Optional local evidence must never block dismissal. */ }
  };
  const presenter = createAnnouncementPresenter({
    ...host,
    surface: () => allowed() ? host.surface() : 'unavailable',
    removed: outcome => {
      clearTimeout(timer);
      const id = active?.id;
      active = undefined;
      if (id) observe(id, outcome);
    },
  });

  /** A bad refresh or an explicit off closes only this presenter's own dialog. */
  function update(raw: unknown, fetchedAt: number): boolean {
    try {
      const input = raw as Record<string, unknown> | null;
      const id = input?.id;
      const expiry = input?.expiresAt;
      const target = input?.cta as Record<string, unknown> | undefined;
      if (input?.enabled !== true || input.audience !== 'test' ||
          typeof id !== 'string' || !ID.test(id) || !Number.isSafeInteger(fetchedAt) || fetchedAt > Date.now() ||
          typeof expiry !== 'number' || !Number.isSafeInteger(expiry) ||
          !target || (target.kind !== 'action' && !(target.kind === 'link' && typeof target.url === 'string'
            && host.approvedLinks.includes(target.url)))) return withdraw();
      // Compare only the validated, normalized fields the presenter renders.
      const message = readAnnouncement(input, host.appBase);
      if (!message) return withdraw();
      const snapshot = JSON.stringify(message);
      const until = Math.min(expiry, fetchedAt + FRESH_MS);
      if (active) {
        if (active.id !== id || active.snapshot !== snapshot) return withdraw();
        active.until = Math.min(active.until, until);
        if (!allowed()) return withdraw();
        schedule(active.until);
        presenter.surfaceChanged();
        return !!active;
      }
      active = { id, snapshot, from: fetchedAt, until };
      const key = 'nrl-sim-preview-seen:' + id;
      if (!allowed() || host.seen.getItem(key) !== null || !presenter.show(input)) return withdraw();
      host.seen.setItem(key, '1');
      if (host.seen.getItem(key) !== '1') return withdraw();
      schedule(until);
      observe(id, 'shown');
      return true;
    } catch { return withdraw(); }
  }

  function schedule(until: number): void {
    clearTimeout(timer);
    timer = setTimeout(withdraw, Math.max(0, until - Date.now()));
  }
  function withdraw(): false {
    clearTimeout(timer);
    if (active) active.until = 0;
    presenter.surfaceChanged();
    active = undefined;
    return false;
  }
  return { update, withdraw, surfaceChanged: presenter.surfaceChanged };
}
