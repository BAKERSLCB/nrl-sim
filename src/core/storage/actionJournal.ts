// A WebView can acknowledge localStorage before it reaches disk. Keep one
// strict copy per player namespace of the last confirmed action, never a command log.
// Boot can repair a known predecessor, never choose a winner by wall clock.
import { importSave, needsOriginalPreservation, SLOT_COUNT, type ActionCheckpoint } from '../save';
import { ACTION_CHECKPOINT_DB, DEVICE_ID_KEY, FINALS_PREFIX, FINALS_RUN_KEY, liveMatchKey, saveMetaKey, slotKey } from '../storageKeys';
import { browserStorage, LocalSaveStore, prefixedStorage } from './local';
import { checksumOf, parseMeta } from './meta';
import type { SaveMeta } from './types';
import { withSlotWriter } from './writerSession';

interface ActionRecord {
  finalsRun: string | undefined;
  slot: number;
  payload: string;
  meta: SaveMeta;
  ancestors: Array<{ slot: number; meta: SaveMeta | null; checksum: string }>;
}
function sameReceipt(a: SaveMeta | null, b: SaveMeta | null): boolean {
  if (!a || !b) return a === b;
  return a.deviceId === b.deviceId && a.revision === b.revision && a.updatedAt === b.updatedAt && a.checksum === b.checksum;
}

/** Several taps can reach disk together. Keep a bounded chain of prior receipts,
 * never following an import, replacement or unrelated save. */
export function actionRecord(saved: ActionCheckpoint, last?: ActionRecord): ActionRecord {
  const { slot, payload, meta, previous, finalsRun } = saved;
  const ancestors = previous.map(receipt => ({ slot, ...receipt }));
  const oldest = previous[previous.length - 1];
  if (last?.slot === slot && last.finalsRun === finalsRun && oldest?.checksum === last.meta.checksum && sameReceipt(oldest.meta, last.meta)) {
    ancestors.push(...last.ancestors.slice(0, 64 - ancestors.length));
  }
  return { slot, payload, meta, ancestors, finalsRun };
}

/** Under the slot's writer lease. Never resurrect an empty slot, overwrite a
 * different career, replace a parked match or double-apply the action. */
export function restoreAction(root: LocalSaveStore, record: ActionRecord, owns: () => boolean): boolean {
  const { slot, payload, ancestors, finalsRun } = record;
  const sameAttempt = () => finalsRun === undefined ||
    (slot === 1 && typeof finalsRun === 'string' && finalsRun !== '' && root.storage.getItem(FINALS_RUN_KEY) === finalsRun);
  if (!sameAttempt()) return false;
  const store = finalsRun === undefined ? root : new LocalSaveStore(prefixedStorage(root.storage, FINALS_PREFIX), SLOT_COUNT);
  if (!Number.isInteger(slot) || slot < 1 || slot > SLOT_COUNT) return false;
  const meta = parseMeta(JSON.stringify(record.meta));
  // At boot there are no queued receipts. Use the strict read so that
  // blocked storage cannot be mistaken for a missing or superseded save.
  const current = store.readMeta(slot);
  const original = store.storage.getItem(slotKey(slot));
  if (!meta || !original || !Array.isArray(ancestors) || ancestors.length > 64
    || (current && (current.deviceId !== meta.deviceId || current.revision >= meta.revision))
    || store.storage.getItem(DEVICE_ID_KEY) !== meta.deviceId || typeof payload !== 'string'
    || meta.checksum !== checksumOf(payload) || !importSave(payload).ok) return false;
  // The WebView may have flushed a slot before its separate metadata. Both
  // must be known receipts, and the payload must be at least as recent.
  const index = ancestors.findIndex(a => a?.slot === slot && sameReceipt(a.meta, current));
  if (index < 0) return false;
  const checksum = checksumOf(original);
  if (original !== payload && !ancestors.slice(0, index + 1).some(a => a?.slot === slot && a.checksum === checksum)) return false;
  const safe = () => owns() && sameAttempt() && store.storage.getItem(liveMatchKey(slot)) === null && sameReceipt(store.readMeta(slot), current);
  if (!safe()) return false;
  if (original === payload) {
    // A crash can leave only the metadata behind. Repair it before booting
    // a new writer, or the next confirmed spend can reuse the old revision.
    if (store.read(slot) !== payload) return false;
    store.storage.setItem(saveMetaKey(slot), JSON.stringify(meta));
  } else {
    if (needsOriginalPreservation(original)) store.keepCorrupt(original, slot);
    store.write(slot, payload, meta, undefined, true, safe, original);
    store.flush();
  }
  if (!owns() || !sameAttempt() || store.read(slot) !== payload || !sameReceipt(store.readMeta(slot), meta)) throw new RecoveryBlocked();
  return true;
}

// Resolve only on transaction completion. Never let a blocked database hang
// launch or a late open start a write after a timeout.
const STORE = 'actions';
// Keep the original key for existing ordinary checkpoints. A finals retry
// must never replace a career's pending recovery (or the other way round).
type JournalKey = 'last' | 'finals';
function journal(key: JournalKey, write?: ActionRecord | null): Promise<ActionRecord | undefined> {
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
        if (write === null) store.delete(key);
        else if (write) store.put(write, key);
        const check = store.get(key);
        tx.onabort = () => finish(false);
        tx.oncomplete = () => finish(!write || check.result?.payload === write.payload, check.result);
      } catch { finish(false); }
      finally { db.close(); }
    };
  });
}

export class RecoveryBlocked extends Error {}

export async function recoverDeviceAction(key: JournalKey): Promise<ActionRecord | undefined> {
  const record = await journal(key);
  if ((key === 'finals') !== (record?.finalsRun !== undefined)) return;
  if (!record || !Number.isInteger(record.slot) || record.slot < 1 || record.slot > SLOT_COUNT) return;
  const storage = browserStorage();
  if (!storage) throw new RecoveryBlocked();
  const store = new LocalSaveStore(storage, SLOT_COUNT);
  const namespace = key === 'finals' ? FINALS_PREFIX : null;
  const result = await withSlotWriter(record.slot, namespace, async owns => {
    try {
      if (restoreAction(store, record, owns)) return record; // keep until seen on a later boot
    } catch {
      // Keep the only confirmed copy and retry before showing a stale Continue.
      throw new RecoveryBlocked();
    }
    // A known replacement, deletion or already applied checkpoint ends the
    // chain. A read exception above never authorizes discarding the record.
    await journal(key, null);
    return undefined;
  });
  if (!('value' in result)) throw new RecoveryBlocked();
  return result.value;
}

export async function writeDeviceAction(record: ActionRecord): Promise<void> {
  await journal(record.finalsRun === undefined ? 'last' : 'finals', record);
}
