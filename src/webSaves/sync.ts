// Reconcile only at the title. During play, publish under the existing writer.
// The owner's slot IS the durable queue entry. Compare its bytes with the
// acknowledged checksum on every pass, including after a crash or lost reply.
import { migrateState, SLOT_COUNT } from '../core/save';
import { SAVE_VERSION } from '../core/state';
import { liveMatchKey, saveMetaKey, webAttachmentKey, webLocalOnlyKey, webOwnerPrefix } from '../core/storageKeys';
import { resolveSaveConflict } from '../core/storage/conflict';
import { LocalSaveStore, prefixedStorage, type StorageLike } from '../core/storage/local';
import { checksumOf, factsFromSource, nextMeta } from '../core/storage/meta';
import type { SaveMeta } from '../core/storage/types';
import { canWriteSlot, slotWriterLocksSupported, withSlotWriter } from '../core/storage/writerSession';
import { bytes, MAX_SAVE_BYTES, OversizedSave } from './limits';
import { checkSlot, InvalidSave, StaleCopy, WebRemote, type Snapshot } from './remote';

export type SyncState =
  | { kind: 'empty' | 'queued' | 'synced' | 'offline' | 'failed' | 'changed' | 'signed-out'
      | 'too-large' | 'storage-full' | 'invalid' | 'update-required' | 'parked-match' | 'busy' | 'occupied' | 'unavailable' }
  | { kind: 'conflict'; device: SaveMeta; cloud: SaveMeta; recovery?: 'oversize' | 'protected' };

type Result = SyncState['kind'];
type Guard = () => boolean;
type Action = (current: Guard) => Promise<SyncState>;

class Blocked extends Error {
  constructor(readonly kind: Exclude<Result, 'conflict'>) { super(kind); }
}

function failure(error: unknown): SyncState {
  if (error instanceof Blocked) return { kind: error.kind };
  if (error instanceof StaleCopy) return { kind: 'changed' };
  if (error instanceof InvalidSave) return { kind: 'invalid' };
  if (error instanceof OversizedSave) return { kind: 'too-large' };
  if (error instanceof Error && error.name === 'QuotaExceededError') return { kind: 'storage-full' };
  return { kind: 'failed' };
}

function validate({ payload, meta }: Snapshot): void {
  let source: unknown;
  try { source = JSON.parse(payload); } catch { throw new InvalidSave(); }
  const facts = factsFromSource(source);
  if (facts.saveVersion > SAVE_VERSION) throw new Blocked('update-required');
  if (facts.saveVersion !== meta.saveVersion || meta.club !== facts.club ||
    meta.season !== facts.season || meta.week !== facts.week) throw new InvalidSave();
  const result = migrateState(source);
  if (!result.ok || !result.state.competitions?.leagueCareer) throw new InvalidSave();
  // Keep original bytes. The game's normal Continue path handles migration,
  // including preservation before any version upgrade or repair.
}

function intact(store: LocalSaveStore, slot: number, expected: string | null, current: Guard): void {
  if (!current() || store.read(slot) !== expected) throw new StaleCopy();
  if (store.storage.getItem(liveMatchKey(slot)) !== null) throw new Blocked('parked-match');
}

function record(storage: StorageLike, key: string, value: string): void {
  storage.setItem(key, value);
  if (storage.getItem(key) !== value) throw new Blocked('failed');
}

export class WebCareerSync {
  private readonly local: LocalSaveStore;
  private readonly prefix: string;
  private running = false;

  constructor(private readonly storage: StorageLike, private readonly remote: WebRemote) {
    this.prefix = webOwnerPrefix(remote.owner);
    this.local = new LocalSaveStore(prefixedStorage(storage, this.prefix), SLOT_COUNT);
  }

  private async run(slot: number, action: Action, namespace: string | null = this.prefix): Promise<SyncState> {
    checkSlot(slot);
    if (!this.remote.current()) return { kind: 'signed-out' };
    if (slotWriterLocksSupported() && canWriteSlot(slot, namespace)) return { kind: 'busy' };
    try {
      const lock = await withSlotWriter(slot, namespace, owns =>
        action(() => owns() && this.remote.current()));
      if (!this.remote.current()) return { kind: 'signed-out' };
      return 'value' in lock ? lock.value : { kind: 'busy' };
    } catch (err) {
      if (!this.remote.current()) return { kind: 'signed-out' };
      return failure(err);
    }
  }

  private install(slot: number, snapshot: Snapshot, expected: string | null, current: Guard, synced: boolean): void {
    const { payload, meta } = snapshot;
    intact(this.local, slot, expected, current);
    const sidecar = synced ? { ...meta, lastSyncedChecksum: meta.checksum }
      : nextMeta(null, payload, factsFromSource(JSON.parse(payload)), this.local.deviceId(), Date.now());
    this.local.write(slot, payload, sidecar, undefined, true, current, expected);
    this.local.flush();
    if (this.local.storedMeta(slot)?.checksum !== sidecar.checksum ||
      this.local.storedMeta(slot)?.lastSyncedChecksum !== sidecar.lastSyncedChecksum) throw new Blocked('failed');
  }

  /** Only after the account and exact source shown by the consent UI are confirmed.
   * Never scan the guest's other slots or read the finals / playtest namespaces. */
  attach(slot: number, consent: { owner: string; checksum: string; confirmed: true }): Promise<SyncState> {
    return this.run(slot, async guestCurrent => {
      if (consent.confirmed !== true || consent.owner !== this.remote.owner) throw new StaleCopy();
      const guest = new LocalSaveStore(this.storage, SLOT_COUNT);
      const payload = guest.read(slot);
      if (!payload || checksumOf(payload) !== consent.checksum) throw new StaleCopy();
      const source = { payload, meta: guest.listing(slot, payload).meta! };
      validate(source);
      if (bytes(payload) > MAX_SAVE_BYTES) throw new OversizedSave();
      return this.run(slot, async owns => {
        const current = () => guestCurrent() && owns();
        intact(guest, slot, payload, current);
        if (this.local.read(slot) !== null) throw new Blocked('occupied');
        const key = webAttachmentKey(slot);
        const owner = this.storage.getItem(key);
        if (owner !== null && owner !== this.remote.owner) throw new Blocked('unavailable');
        // Fail closed on quota or crash. The same owner can retry an incomplete copy.
        record(this.storage, key, this.remote.owner);
        this.install(slot, source, null, () => current() && this.storage.getItem(key) === this.remote.owner
          && guest.read(slot) === payload && this.storage.getItem(liveMatchKey(slot)) === null, false);
        return { kind: 'queued' };
      });
    }, null);
  }

  private async reconcile(slot: number, cloud: SaveMeta | null, current: Guard): Promise<SyncState> {
    const payload = this.local.read(slot);
    intact(this.local, slot, payload, current);
    const device = this.local.listing(slot, payload).meta;
    const protectedHere = this.local.storage.getItem(webLocalOnlyKey(slot)) !== null;
    if (protectedHere && (!device || !cloud)) throw new Blocked('unavailable');
    if (!device && !cloud) return { kind: 'empty' };
    if (cloud && cloud.saveVersion > SAVE_VERSION) throw new Blocked('update-required');
    const decision = resolveSaveConflict(device, cloud);
    const base = device?.lastSyncedChecksum;
    if (device && payload !== null) {
      // An exact match (including after Keep both) ends local-only mode.
      // A smaller checkpoint or a cloud rollback alone never authorizes a push.
      if (protectedHere && decision === 'same') this.local.storage.removeItem(webLocalOnlyKey(slot));
      // The payload hash was just recomputed. Don't migrate an unchanged
      // late-season career on every title visit.
      if (decision === 'same' && base === device.checksum) return { kind: 'synced' };
      validate({ payload, meta: device });
      if (cloud && decision !== 'same') {
        // Timestamps and per-device revisions can't prove ancestry. Even a
        // same-device win needs the other side to match the last shared base.
        const push = decision === 'keep-local' && base === cloud.checksum;
        const pull = decision === 'take-remote' && base === device.checksum && cloud.lastSyncedChecksum === base;
        if (protectedHere || (!push && !pull)) {
          const result: SyncState = { kind: 'conflict', device, cloud };
          if (this.remote.overLimit(slot, payload, device)) result.recovery = 'oversize';
          else if (protectedHere) result.recovery = 'protected';
          return result;
        }
      }
      if (!cloud && base) throw new Blocked('unavailable'); // deleted or incomplete listing
      if (decision === 'keep-local') {
        await this.remote.write(slot, payload, device, cloud?.checksum ?? null);
      }
      if (decision === 'same' || decision === 'keep-local') {
        intact(this.local, slot, payload, current);
        if (base !== device.checksum) record(this.local.storage, saveMetaKey(slot),
          JSON.stringify({ ...device, lastSyncedChecksum: device.checksum }));
        return { kind: 'synced' };
      }
    }
    const incoming = await this.remote.snapshot(slot);
    if (!incoming || incoming.meta.checksum !== cloud?.checksum) throw new StaleCopy();
    validate(incoming);
    this.install(slot, incoming, payload, current, true);
    return { kind: 'synced' };
  }

  /** The open game owns this slot. Never install a download over live state.
   * A later local save can land while the server commits. Advance only its
   * shared base, leaving that newer payload queued for the next pass. */
  async publish(slot: number, owns: Guard): Promise<SyncState> {
    const current = () => owns() && this.remote.current();
    try {
      if (!current()) return { kind: 'signed-out' };
      const cloud = (await this.remote.list())[slot - 1].meta;
      if (!current()) return { kind: 'signed-out' };
      const payload = this.local.read(slot);
      intact(this.local, slot, payload, current);
      if (!cloud || !payload) return { kind: 'unavailable' };
      const device = this.local.listing(slot, payload).meta!;
      if (cloud.checksum !== device.checksum) {
        if (this.local.storage.getItem(webLocalOnlyKey(slot)) !== null || cloud.checksum !== device.lastSyncedChecksum)
          return { kind: 'conflict', device, cloud };
        validate({ payload, meta: device });
        await this.remote.write(slot, payload, device, cloud.checksum);
      }
      if (!current()) return { kind: 'signed-out' };
      const latest = this.local.read(slot);
      if (!latest) return { kind: 'changed' };
      const meta = this.local.listing(slot, latest).meta!;
      if (meta.lastSyncedChecksum !== device.checksum) {
        if (meta.lastSyncedChecksum !== device.lastSyncedChecksum) return { kind: 'changed' };
        record(this.local.storage, saveMetaKey(slot), JSON.stringify({ ...meta, lastSyncedChecksum: device.checksum }));
      }
      if (this.local.storage.getItem(liveMatchKey(slot)) !== null) return { kind: 'parked-match' };
      return { kind: latest === payload ? 'synced' : 'queued' };
    } catch (error) {
      return failure(error);
    }
  }

  /** One metadata request per title/reconnect. Never busy-loop on a failed CAS. */
  async refresh(online = true): Promise<SyncState[]> {
    const all = (kind: Exclude<Result, 'conflict'>): SyncState[] =>
      Array.from({ length: SLOT_COUNT }, () => ({ kind }));
    if (!this.remote.current()) return all('signed-out');
    if (!online) return all('offline');
    if (this.running) return all('busy');
    this.running = true;
    try {
      const rows = await this.remote.list();
      const results: SyncState[] = [];
      for (const { slot, meta } of rows) {
        results.push(await this.run(slot, current => this.reconcile(slot, meta, current)));
      }
      return this.remote.current() ? results : all('signed-out');
    } catch (err) {
      return all(!this.remote.current() ? 'signed-out' : err instanceof InvalidSave ? 'invalid' : 'failed');
    } finally {
      this.running = false;
    }
  }

  /** Keep both branches. First verify a separate copy of this device's career
   * in a free local AND cloud slot. Only then may the original take the cloud
   * bytes the player saw. A failure can leave an extra copy, never a lost one. */
  keepBoth(slot: number, free: number, choice: Extract<SyncState, { kind: 'conflict' }>): Promise<SyncState> {
    return this.run(slot, async owns => {
      if (slot === free) throw new Blocked('occupied');
      const payload = this.local.read(slot);
      if (!payload || checksumOf(payload) !== choice.device.checksum) throw new StaleCopy();
      const local = { payload, meta: this.local.listing(slot, payload).meta! };
      validate(local);
      if (this.remote.overLimit(slot, payload, local.meta)) throw new OversizedSave();
      const cloud = await this.remote.snapshot(slot);
      if (!cloud || cloud.meta.checksum !== choice.cloud.checksum) throw new StaleCopy();
      validate(cloud);
      return this.run(free, async other => {
        const current = () => owns() && other();
        intact(this.local, slot, payload, current);
        if (this.local.read(free) !== null || (await this.remote.list())[free - 1].present)
          throw new Blocked('occupied');
        intact(this.local, slot, payload, current);
        this.install(free, local, null, current, false);
        const saved = await this.reconcile(free, null, current);
        if (saved.kind !== 'synced') return saved;
        const latest = await this.remote.list();
        if (latest[slot - 1].meta?.checksum !== cloud.meta.checksum ||
          latest[free - 1].meta?.checksum !== local.meta.checksum) throw new StaleCopy();
        intact(this.local, free, payload, current);
        this.install(slot, cloud, payload, current, true);
        return { kind: 'synced' };
      });
    });
  }

  /** Explicit recovery always creates a separate playable copy. */
  restoreBackup(slot: number, free: number, expectedChecksum?: string): Promise<SyncState> {
    return this.run(free, async current => {
      if (free === slot || this.local.read(free) !== null || (await this.remote.list())[free - 1].present)
        throw new Blocked('occupied');
      const backup = await this.remote.snapshot(slot, true);
      if (!backup) throw new Blocked('unavailable');
      if (expectedChecksum !== undefined && expectedChecksum !== backup.meta.checksum) throw new StaleCopy();
      validate(backup);
      this.install(free, backup, null, current, false);
      return { kind: 'queued' };
    });
  }
}
