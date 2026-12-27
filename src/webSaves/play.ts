// Loaded only by the opt-in loopback Careers panel.
import { webAccount } from '../commercial/webAccount';
import { flushSaveMeta, saveForQuit, SLOT_COUNT } from '../core/save';
import { prefixedStorage, type StorageLike } from '../core/storage/local';
import { bindPlayingStorage } from '../core/storage/playing';
import type { SaveMeta } from '../core/storage/types';
import { checksumOf, parseMeta } from '../core/storage/meta';
import { acquireSlotWriterSession, canWriteSlot, releaseSlotWriterSession, slotWriterLocksSupported } from '../core/storage/writerSession';
import { liveMatchKey, recoveryKey, saveMetaKey, slotKey, webLocalOnlyKey, webOwnerPrefix } from '../core/storageKeys';
import { reloadApp } from '../ui/back';
import { button, el } from '../ui/dom';
import { WebRemote } from './remote';
import { WebCareerSync, type SyncState } from './sync';
import { syncMessage } from './title';

export type OpenMode = 'synced' | 'parked-match' | 'too-large' | Extract<SyncState, { kind: 'conflict' }>;

export interface PrivateCareer {
  ready(): boolean;
  abort(): void;
  quit(): void;
}

type Request = (args: Record<string, unknown>, current: () => boolean) => Promise<unknown>;

let opening = false;

export async function openPrivateCareer(storage: StorageLike, remote: WebRemote, slot: number, meta: SaveMeta,
  mode: OpenMode, request: Request, current: () => boolean): Promise<PrivateCareer | string> {
  if (!slotWriterLocksSupported()) return 'This browser cannot lock a private career. Try another browser.';
  const prefix = webOwnerPrefix(remote.owner);
  if (opening) return syncMessage.busy;
  opening = true;
  const result = await acquireSlotWriterSession(slot, prefix);
  if (result !== 'acquired') { opening = false; return syncMessage.busy; }
  const view = prefixedStorage(storage, prefix);
  const owns = () => slotWriterLocksSupported() && canWriteSlot(slot, prefix);
  let bound = false;
  try {
    // Recheck the exact copy after the lock grant. The scoped list also
    // rechecks the session, partition and paid grant against the server.
    const cloud = (await remote.list())[slot - 1].meta;
    const raw = view.getItem(slotKey(slot));
    // Recheck both copies the owner saw. A divergent branch can only
    // enter local-only play, never the ordinary publisher.
    if (!current() || !owns() || !raw || checksumOf(raw) !== meta.checksum ||
      (view.getItem(liveMatchKey(slot)) !== null) !== (mode === 'parked-match') ||
      (mode === 'synced' && cloud?.checksum !== meta.checksum) ||
      (mode === 'too-large' && cloud?.checksum !== meta.lastSyncedChecksum)) return syncMessage.changed;
    const key = webLocalOnlyKey(slot);
    if (typeof mode === 'object') {
      if (!mode.recovery || mode.device.checksum !== meta.checksum || cloud?.checksum !== mode.cloud.checksum ||
        (mode.recovery === 'protected' ? view.getItem(key) === null : !remote.overLimit(slot, raw, meta)))
        return syncMessage.changed;
      // Mark before play, under the writer. Even if gameplay later trims
      // the save below the cap, a reload must preserve this choice.
      if (view.getItem(key) === null) {
        view.setItem(key, '1');
        if (view.getItem(key) !== '1') return syncMessage.failed;
      }
    }
    const career = play(storage, view, remote.owner, slot, meta.checksum, request, owns, mode);
    bound = true;
    return career;
  } catch (error) {
    if (error instanceof Error && error.name === 'QuotaExceededError') return syncMessage['storage-full'];
    return 'Couldn’t verify this career. Check your connection and storage, then try again.';
  } finally { opening = false; if (!bound && owns()) releaseSlotWriterSession(); }
}

function play(storage: StorageLike, view: StorageLike, owner: string, slot: number, expected: string,
  request: Request, owns: () => boolean, mode: OpenMode): PrivateCareer {
  const recovering = typeof mode === 'object' || view.getItem(webLocalOnlyKey(slot)) !== null;
  const recoveryStatus = 'Saved here only. Other devices use the cloud copy.';
  let generation = 0;
  let verified = webAccount.current();
  let ended = false;
  let running = false;
  let again = false;
  let attempts = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let storageError = false;
  const live = () => !ended && owns() && !!verified?.owned && webAccount.current() === verified &&
    !webAccount.pendingLogout() && navigator.onLine && !document.hidden;

  const indicator = button('', () => { attempts = 0; void publish(); });
  indicator.setAttribute('data-playing-save', '');
  indicator.style.cssText = 'position:fixed;z-index:10000;top:env(safe-area-inset-top,0);left:50%;transform:translateX(-50%);max-width:72vw;white-space:normal;min-height:0;padding:4px 10px;font-size:12px';
  const report = (text: string) => {
    indicator.style.pointerEvents = text.includes('Tap to retry') ? 'auto' : 'none';
    indicator.textContent = storageError ? 'Storage full. Free space and retry saving before leaving.' : text;
  };
  const message = el('p');
  const retry = button('Verify account', () => { void webAccount.run({ action: 'status' }); });
  const cover = document.createElement('dialog');
  cover.setAttribute('data-private-locked', '');
  cover.style.cssText = 'color:white;background:#15242b;border:none;border-radius:12px;padding:20px;max-width:min(90vw,420px)';
  const returnButton = button('Return to Careers', () => {
    // Pagehide is best effort. Keep the cover and the open writer if the
    // checkpoint cannot land. A failed boot has no installed career to save.
    if (!ended && saveForQuit().kind !== 'saved') {
      message.textContent = 'Couldn’t save your changes. Check storage or verify the same account, then retry.';
      return;
    }
    if (!navigator.onLine) {
      // The loopback app cannot reload offline. Leave a safe, closed screen.
      ended = true;
      flushSaveMeta();
      releaseSlotWriterSession();
      retry.hidden = true;
      returnButton.disabled = true;
      window.addEventListener('online', () => {
        returnButton.disabled = false;
        returnButton.textContent = 'Return to Careers';
      }, { once: true });
      message.textContent = recovering
        ? 'Career closed on this browser. Keep its data. Reconnect and verify the same account to play the local copy.'
        : 'Career closed on this browser. You can close this tab. Reconnect here and open Cloud saves before switching devices.';
      return;
    }
    reloadApp();
  });
  cover.append(message, retry, returnButton);
  cover.oncancel = event => event.preventDefault();
  const style = el('style', { text: '[data-private-locked]::backdrop { background:#101b21 }' });
  const exit = document.createElement('dialog');
  exit.setAttribute('data-cloud-quit', '');
  exit.setAttribute('aria-label', 'Save and quit');
  exit.style.cssText = cover.style.cssText;
  const progress = el('p', { attrs: { role: 'status' } });
  const pending = 'Saved on this browser. Waiting for cloud confirmation…';
  const localOnly = recovering ? 'Keep this browser’s data. Other devices can Continue the separate cloud copy.'
    : 'Other devices may have an older save. To retry later, open Cloud saves here with the same account.';
  const retryQuit = button('Retry sync', quit);
  const quitLocal = button('Quit with local save', () => {
    if (!exit.open || !live()) return;
    if (checkpoint()) reloadApp();
  });
  exit.append(progress, el('p', { text: localOnly }), retryQuit, quitLocal, button('Keep playing', () => exit.close()));
  document.body.append(indicator, style, cover, exit);

  function checkpoint() {
    if (saveForQuit().kind === 'saved') {
      flushSaveMeta();
      return true;
    }
    progress.textContent = 'Couldn’t save the latest changes here. Check your storage, then retry.';
    retryQuit.hidden = recovering;
    return false;
  }

  // Invoked only after the normal local checkpoint succeeds. Join the existing
  // publisher, including an in-flight autosave, without issuing a second CAS.
  function quit() {
    if (!live()) { void recheck(); return; }
    if (!exit.open) exit.showModal();
    else if (!checkpoint()) return;
    retryQuit.hidden = true;
    if (recovering) { progress.textContent = 'Saved on this browser only.'; return; }
    progress.textContent = pending;
    void publish();
  }

  function finishQuit() {
    // The player may have cancelled, or a new save may have landed since
    // the request started. Only leave on the acknowledged, current bytes.
    if (!exit.open || !live() || !checkpoint()) return;
    try {
      const raw = view.getItem(slotKey(slot));
      const meta = parseMeta(view.getItem(saveMetaKey(slot)));
      if (raw && meta && meta.checksum === checksumOf(raw) && meta.lastSyncedChecksum === meta.checksum &&
        view.getItem(liveMatchKey(slot)) === null) {
        reloadApp();
        return;
      }
    } catch { /* keep the local exit available */ }
    report('Cloud sync failed. Tap to retry.');
    progress.textContent = 'Couldn’t confirm the latest save in the cloud.';
    retryQuit.hidden = false;
  }

  function lock(text: string) {
    exit.close();
    verified = null;
    generation++;
    clearTimeout(timer);
    message.textContent = text;
    returnButton.textContent = navigator.onLine ? 'Return to Careers' : 'Close with local save';
    if (!cover.open) cover.showModal();
  }

  async function recheck() {
    if (ended) return;
    lock(recovering ? 'Private career locked. Verify the same account to resume. Closing saves only to this browser.'
      : 'Private career locked. Verify the same account to resume. Returning saves here only. Open Cloud saves here before switching devices.');
    const member = webAccount.current();
    if (!member?.owned || webAccount.pendingLogout() || document.hidden || !owns()) return;
    const turn = generation;
    const current = () => turn === generation && webAccount.current() === member && !webAccount.pendingLogout() && owns();
    try {
      const scope = await request({ p_op: 'scope' }, current);
      if (!current() || !scope || typeof scope !== 'object' || !('scope' in scope) || scope.scope !== owner) return;
      verified = member;
      if (!live()) return;
      cover.close();
      attempts = 0;
      void publish();
    } catch { /* Stay covered. A later verified session can retry. */ }
  }

  async function publish() {
    if (!live()) return;
    clearTimeout(timer);
    if (recovering) { report(recoveryStatus); return; }
    if (running) { again = true; return; }
    running = true;
    const turn = generation;
    const current = () => turn === generation && live();
    const remote = new WebRemote({ owner, current, rpc: async (_, args) => ({
      data: await request(args, current), error: null,
    }) });
    report('Checking cloud save…');
    flushSaveMeta();
    const result = await new WebCareerSync(storage, remote).publish(slot, current);
    running = false;
    if (again) { again = false; schedule(); return; }
    if (!current()) return;
    if (result.kind === 'queued') { schedule(); return; }
    if (result.kind === 'synced') attempts = 0;
    report(result.kind === 'too-large' ? 'Cloud limit reached. Saved here only.'
      : result.kind === 'conflict' ? 'Two copies. Save & quit, then review both in Cloud saves.'
      : result.kind === 'failed' ? 'Cloud sync failed. Tap to retry.' : syncMessage[result.kind]);
    if (exit.open) {
      if (result.kind === 'synced') return finishQuit();
      progress.textContent = result.kind === 'conflict'
        ? 'Two saves differ. Quit with the local save and review both in Cloud saves.'
        : result.kind === 'parked-match' || result.kind === 'too-large' || result.kind === 'storage-full'
          ? syncMessage[result.kind] : 'Couldn’t confirm the latest save in the cloud.';
      retryQuit.hidden = result.kind === 'too-large';
      return;
    }
    if ((result.kind === 'failed' || result.kind === 'changed') && attempts < 3)
      timer = setTimeout(publish, [2000, 8000, 30000][attempts++]);
  }

  function schedule() {
    clearTimeout(timer);
    if (recovering) { report(recoveryStatus); return; }
    report('Cloud sync pending');
    timer = setTimeout(publish, 600);
  }

  // All game writes, including match checkpoints and pagehide, go to this
  // one view. Never fall back to the guest store after logout or lease loss.
  const otherSlots = new Set<string>();
  for (let n = 1; n <= SLOT_COUNT; n++) {
    if (n !== slot) for (const key of [slotKey, liveMatchKey, saveMetaKey, recoveryKey]) otherSlots.add(key(n));
  }
  function write(key: string, value: string | null) {
    if (otherSlots.has(key) || (key === slotKey(slot) && value === null)) throw new Error('Outside the selected career');
    if (!owns()) throw new Error('Private writer lost');
    try {
      if (value === null) view.removeItem(key);
      else view.setItem(key, value);
    } catch (error) {
      storageError = true;
      report('');
      throw error;
    }
    if (key === slotKey(slot) || key === liveMatchKey(slot)) {
      if (key === slotKey(slot)) storageError = false;
      schedule();
    }
  }
  bindPlayingStorage(webOwnerPrefix(owner), {
    getItem: key => otherSlots.has(key) ? null : view.getItem(key),
    setItem: (key, value) => write(key, value),
    removeItem: key => write(key, null),
  });
  webAccount.watch(() => { void recheck(); });
  report(recovering ? recoveryStatus : mode === 'too-large' ? 'Cloud limit reached. Saved here only.' : syncMessage[mode]);
  return {
    quit,
    ready: () => {
      try { return live() && checksumOf(view.getItem(slotKey(slot)) ?? '') === expected; }
      catch { return false; }
    },
    abort() {
      ended = true;
      lock('Couldn’t open the selected private career. Return to Careers and check Cloud saves.');
      retry.hidden = true;
      releaseSlotWriterSession();
    },
  };
}
