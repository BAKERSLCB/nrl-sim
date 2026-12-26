import type { SyncState, WebCareerSync } from './sync';

export const syncMessage: Record<SyncState['kind'] | 'checking', string> = {
  checking: 'Checking cloud saves…',
  empty: 'Empty slot',
  queued: 'Saved here. Waiting to sync.',
  synced: 'Synced',
  offline: 'Offline. Cloud saves will retry when you reconnect.',
  failed: 'Couldn’t sync. Check your connection, then retry.',
  'too-large': 'Too large for cloud saves. This version is only on this browser. Keep its data. Any earlier cloud save stays unchanged.',
  'storage-full': 'Browser storage is full. Free space without clearing game data, then try again.',
  changed: 'A save changed during sync. Check again.',
  'signed-out': 'Signed out. Sync paused.',
  invalid: 'This save couldn’t be verified. Check recovery copies.',
  'update-required': 'Update the game before syncing this career.',
  'parked-match': 'Finish your match on this device before syncing.',
  busy: 'This career is open. Try again when it closes.',
  occupied: 'Choose an empty slot to keep both careers.',
  unavailable: 'Cloud copy unavailable. Check the account before retrying.',
  conflict: 'Both careers changed. Check the two copies below.',
};

/** Mount only for the paid web title. Invalidate the session's current()
 * before unmounting, including on logout, account switch or entering play. */
export function watchTitle(sync: WebCareerSync, report: (states: SyncState[] | 'checking') => void): () => void {
  let stopped = false;
  let running = false;
  let again = false;
  let retries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const backoff = [2000, 8000, 30000];
  const check = async () => {
    if (stopped) return;
    clearTimeout(timer);
    if (running) { again = true; return; }
    running = true;
    report('checking');
    const states = await sync.refresh(navigator.onLine !== false);
    running = false;
    if (stopped) return;
    if (again) { again = false; void check(); return; }
    report(states);
    if (states.some(s => s.kind === 'failed' || s.kind === 'changed') && retries < backoff.length)
      timer = setTimeout(check, backoff[retries++]);
  };
  const reconnect = () => { retries = 0; void check(); };
  window.addEventListener('online', reconnect);
  window.addEventListener('offline', reconnect);
  void check();
  return () => {
    stopped = true;
    clearTimeout(timer);
    window.removeEventListener('online', reconnect);
    window.removeEventListener('offline', reconnect);
  };
}
