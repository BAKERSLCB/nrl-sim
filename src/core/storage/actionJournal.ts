// A WebView can acknowledge localStorage before it reaches disk. Keep one
// strict, device-only copy of the last confirmed action, never a command log.
// Boot can repair a known predecessor, never choose a winner by wall clock.
import { importSave, SLOT_COUNT, type ActionCheckpoint } from '../save';
import { ACTION_CHECKPOINT_DB, DEVICE_ID_KEY, liveMatchKey, slotKey } from '../storageKeys';
import { browserStorage, LocalSaveStore } from './local';
import { checksumOf, parseMeta } from './meta';
import type { SaveMeta } from './types';
import { withSlotWriter } from './writerSession';

interface ActionRecord {
  slot: number;
  payload: string;
  meta: SaveMeta;
  ancestors: string[];
}
const identity = (slot: number, m: SaveMeta) => JSON.stringify([slot, m.deviceId, m.revision, m.updatedAt, m.checksum]);

/** Several taps can reach disk together. Keep a bounded chain of prior receipts,
 * never following an import, replacement or unrelated save. */
export function actionRecord(saved: ActionCheckpoint, last?: ActionRecord): ActionRecord {
  const { slot, payload, meta, previous } = saved;
  const ancestors: string[] = [];
  if (previous && previous.deviceId === meta.deviceId && previous.revision + 1 === meta.revision) {
    ancestors.push(identity(slot, previous));
    if (last?.slot === slot && identity(slot, last.meta) === ancestors[0]) ancestors.push(...last.ancestors.slice(0, 63));
  }
  return { slot, payload, meta, ancestors };
}

/** Under the slot's writer lease. Never resurrect an empty slot, overwrite a
 * different career, replace a parked match or double-apply the action. */
export function restoreAction(store: LocalSaveStore, record: ActionRecord, owns: () => boolean): boolean {
  const { slot, payload, ancestors } = record;
  if (!Number.isInteger(slot) || slot < 1 || slot > SLOT_COUNT) return false;
  const meta = parseMeta(JSON.stringify(record.meta));
  const current = store.storedMeta(slot);
  const original = store.storage.getItem(slotKey(slot));
  if (!meta || !current || !original || !Array.isArray(ancestors) || !ancestors.includes(identity(slot, current))
    || current.deviceId !== meta.deviceId || current.revision >= meta.revision
    || store.storage.getItem(DEVICE_ID_KEY) !== meta.deviceId || current.checksum !== checksumOf(original)
    || typeof payload !== 'string' || meta.checksum !== checksumOf(payload) || !importSave(payload).ok) return false;
  const safe = () => {
    const receipt = store.storedMeta(slot);
    return owns() && store.storage.getItem(liveMatchKey(slot)) === null
      && !!receipt && identity(slot, receipt) === identity(slot, current);
  };
  if (!safe()) return false;
  store.write(slot, payload, meta, undefined, true, safe, original);
  store.flush();
  return true;
}

// Resolve only on transaction completion. Never let a blocked database hang
// launch or a late open start a write after a timeout.
const STORE = 'actions';
function journal(write?: ActionRecord | null): Promise<ActionRecord | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(ACTION_CHECKPOINT_DB, 1);
    let tx: IDBTransaction | undefined;
    let done = false;
    const finish = (ok: boolean, result?: ActionRecord) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (ok) resolve(result);
      else reject(new Error('Device checkpoint unavailable'));
    };
    const timer = setTimeout(() => {
      finish(false);
      try { tx?.abort(); } catch { /* already complete */ }
    }, 5000);
    open.onerror = () => finish(false);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onsuccess = () => {
      const db = open.result;
      try {
        if (done) return;
        tx = db.transaction(STORE, write === undefined ? 'readonly' : 'readwrite', { durability: 'strict' });
        const store = tx.objectStore(STORE);
        if (write === null) store.delete('last');
        else if (write) store.put(write, 'last');
        const check = store.get('last');
        tx.onabort = () => finish(false);
        tx.oncomplete = () => finish(!write || check.result?.payload === write.payload, check.result);
      } catch { finish(false); }
      finally { db.close(); }
    };
  });
}

export async function recoverDeviceAction(): Promise<ActionRecord | undefined> {
  const record = await journal();
  if (!record || !Number.isInteger(record.slot) || record.slot < 1 || record.slot > SLOT_COUNT) return;
  const storage = browserStorage();
  if (!storage) return;
  const store = new LocalSaveStore(storage, SLOT_COUNT);
  const result = await withSlotWriter(record.slot, null, async owns => {
    if (restoreAction(store, record, owns)) return record; // keep until seen on a later boot
    // Already applied, absent, parked, or superseded. Do not replay it later.
    await journal(null);
    return undefined;
  });
  return 'value' in result ? result.value : undefined;
}

export async function writeDeviceAction(record: ActionRecord): Promise<void> {
  await journal(record);
}
