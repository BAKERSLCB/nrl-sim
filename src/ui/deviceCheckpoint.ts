import type { ActionCheckpoint } from '../core/save';
import { FINALS_PREFIX, slotKey } from '../core/storageKeys';
import { actionRecord, recoverDeviceAction, RecoveryBlocked, writeDeviceAction } from '../core/storage/actionJournal';
import { acknowledgeNativeCheckpoint } from '../core/storage/nativeCheckpoint';
import { setBackLayer } from './back';
import { button, el } from './dom';
import { showLandscapeDialog } from './orientation';

/** Only native builds load this. The slot has already passed synchronous
 * readback. Keep the controls covered until the device copy finishes too.
 * A retry confirms the same bytes and never calls the club command again. */
export async function prepareDeviceCheckpoint(): Promise<(saved: ActionCheckpoint) => void> {
  const last = { last: await recoverBeforeContinue('last'), finals: await recoverBeforeContinue('finals') };
  return saved => {
    const key = saved.finalsRun === undefined ? 'last' : 'finals';
    const physicalSlot = (key === 'finals' ? FINALS_PREFIX : '') + slotKey(saved.slot);
    const record = actionRecord(saved, last[key]);
    last[key] = record;
    const status = el('p', { attrs: { role: 'status' } });
    const retry = button('Retry device save', () => void confirm(), { class: 'nrl-btn-primary' });
    const later = button('Keep playing', close, { class: 'nrl-btn-outline' });
    const buttons = el('div', {}, retry, later);
    const dialog = el('dialog', { attrs: { 'aria-label': 'Device save', 'data-action-checkpoint': '' } }, status, buttons);
    dialog.style.cssText = 'max-width:min(26rem,85vw);border-radius:12px;padding:16px;text-align:center;';
    dialog.oncancel = e => e.preventDefault();
    document.body.append(dialog);
    const release = setBackLayer(dialog, () => {});
    const hide = showLandscapeDialog(dialog);
    function close() {
      release();
      hide();
      dialog.remove();
    }
    async function confirm() {
      buttons.hidden = true;
      status.textContent = 'Saving on this device…';
      try {
        if (!saved.current()) return close();
        const [, copy] = await Promise.all([
          writeDeviceAction(record),
          acknowledgeNativeCheckpoint(physicalSlot, saved.payload),
        ]);
        if (!saved.current()) return close();
        if (copy === 'confirmed' || copy === 'inactive') {
          return close();
        }
      } catch { /* The local action still stands. Only retry the device copy. */ }
      status.textContent = 'Your change is in the local save. We couldn’t confirm the device copy. Retry before closing the game.';
      buttons.hidden = false;
      retry.focus();
    }
    void confirm();
  };
}

// A known newer record must not be superseded by playing the stale slot.
// If the database itself is unavailable (including unsupported WebViews),
// explain the uncertainty and let the player opt into the local copy.
async function recoverBeforeContinue(key: 'last' | 'finals') {
  for (;;) {
    try { return await recoverDeviceAction(key); }
    catch (error) {
      const blocked = error instanceof RecoveryBlocked;
      const retry = await new Promise<boolean>(resolve => {
        const message = blocked
          ? 'We couldn’t restore your latest club change. Check free space and close any other open game, then retry.'
          : 'We couldn’t check the device copy. Your local save may be older.';
        const dialog = el('dialog', { attrs: { 'aria-label': 'Recover device save' } },
          el('p', { text: message }), button('Retry recovery', () => finish(true), { class: 'nrl-btn-primary' }));
        if (!blocked) dialog.append(button('Use local save', () => finish(false), { class: 'nrl-btn-outline' }));
        dialog.oncancel = e => e.preventDefault();
        document.body.append(dialog);
        const release = setBackLayer(dialog, () => {});
        const hide = showLandscapeDialog(dialog);
        function finish(again: boolean) {
          release();
          hide();
          dialog.remove();
          resolve(again);
        }
      });
      if (!retry) return undefined;
    }
  }
}
