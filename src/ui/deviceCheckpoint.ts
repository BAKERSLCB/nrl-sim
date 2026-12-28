import type { ActionCheckpoint } from '../core/save';
import { slotKey } from '../core/storageKeys';
import { actionRecord, recoverDeviceAction, writeDeviceAction } from '../core/storage/actionJournal';
import { acknowledgeNativeCheckpoint } from '../core/storage/nativeCheckpoint';
import { setBackLayer } from './back';
import { button, el } from './dom';
import { showLandscapeDialog } from './orientation';

/** Only native builds load this. The slot has already passed synchronous
 * readback. Keep the controls covered until the device copy finishes too.
 * A retry confirms the same bytes and never calls the club command again. */
export async function prepareDeviceCheckpoint(): Promise<(saved: ActionCheckpoint) => void> {
  let last = await recoverDeviceAction().catch(() => {
    console.warn('nrl-sim: could not check the last device checkpoint');
    return undefined;
  });
  return saved => {
    const record = actionRecord(saved, last);
    last = record;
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
          acknowledgeNativeCheckpoint(slotKey(saved.slot), saved.payload),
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
