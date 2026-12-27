// Disconnected #1679 adapter. The caller owns auth and binds RPC to one
// session. Never cache a token here or follow a client across user changes.
import { bytes, MAX_REQUEST_BYTES, MAX_SAVE_BYTES, OversizedSave } from './limits';
import { isNativeApp } from '../platform';
import { SLOT_COUNT } from '../core/save';
import { checksumOf, parseMeta } from '../core/storage/meta';
import type { RemoteSaveStore, SaveMeta, SlotListing } from '../core/storage/types';

export interface WebSession {
  /** Opaque save partition from the server. Never an auth UUID or bearer credential. */
  readonly owner: string;
  current(): boolean;
  rpc(name: 'web_careers', args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}

export class StaleCopy extends Error {}
export class InvalidSave extends Error {}
export interface Snapshot { payload: string; meta: SaveMeta }

function metadata(value: unknown): SaveMeta {
  const meta = parseMeta(JSON.stringify(value));
  if (!meta || !/^[a-f0-9]{14}$/.test(meta.checksum) || !Number.isSafeInteger(meta.revision)
    || meta.revision < 0 || !Number.isSafeInteger(meta.updatedAt) || meta.updatedAt < 0
    || !Number.isSafeInteger(meta.saveVersion) || meta.saveVersion < 1) throw new InvalidSave();
  return meta;
}

export function checkSlot(slot: number): void {
  if (!Number.isInteger(slot) || slot < 1 || slot > SLOT_COUNT) throw new RangeError('Invalid career slot');
}

export class WebRemote implements RemoteSaveStore {
  readonly owner: string;
  constructor(private readonly session: WebSession) {
    this.owner = session.owner;
    if (isNativeApp() || !/^[a-f0-9]{32}$/.test(this.owner))
      throw new Error('Expected a web save partition');
  }

  current(): boolean {
    return this.session.owner === this.owner && this.session.current();
  }

  private async call(op: string, slot?: number, args = {}): Promise<unknown> {
    if (slot !== undefined) checkSlot(slot);
    if (!this.current()) throw new Error('Session ended');
    // A lost reply may still have committed. Release the slot lease and
    // re-list before retrying, never repeat a write blindly.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const { data, error } = await Promise.race([
        this.session.rpc('web_careers', {
          p_op: op, p_scope: this.owner, ...(slot === undefined ? {} : { p_slot: slot }), ...args,
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Sync timed out')), 15000);
        }),
      ]);
      if (error || !this.current()) throw new Error('Sync unavailable');
      return data;
    } finally { clearTimeout(timer); }
  }

  async list(): Promise<SlotListing[]> {
    const rows = await this.call('list');
    if (!Array.isArray(rows)) throw new InvalidSave();
    const slots: SlotListing[] = Array.from({ length: SLOT_COUNT }, (_, i) => ({ slot: i + 1, present: false, meta: null }));
    for (const row of rows) {
      if (!row || !Number.isInteger(row.slot) || slots[row.slot - 1]?.present !== false) throw new InvalidSave();
      slots[row.slot - 1] = { slot: row.slot, present: true, meta: metadata(row.meta) };
    }
    return slots;
  }

  async snapshot(slot: number, backup = false): Promise<Snapshot | null> {
    const row = await this.call(backup ? 'backup' : 'read', slot) as Partial<Snapshot> | null;
    if (row === null) return null;
    const meta = metadata(row?.meta);
    if (typeof row.payload !== 'string' || checksumOf(row.payload) !== meta.checksum) throw new InvalidSave();
    return { payload: row.payload, meta };
  }

  async read(slot: number): Promise<string | null> {
    return (await this.snapshot(slot))?.payload ?? null;
  }

  // A conflict normally never attempts a write. Check the same raw and
  // escaped request limits before offering to copy it to another slot.
  overLimit(slot: number, payload: string, meta: SaveMeta): boolean {
    return bytes(payload) > MAX_SAVE_BYTES || bytes(JSON.stringify({
      p_op: 'write', p_scope: this.owner, p_slot: slot, p_expected: meta.lastSyncedChecksum ?? null,
      p_payload: payload, p_meta: meta,
    })) > MAX_REQUEST_BYTES;
  }

  async write(slot: number, payload: string, meta: SaveMeta, ifChecksum?: string | null): Promise<void> {
    if (ifChecksum === undefined || metadata(meta).checksum !== checksumOf(payload)) throw new InvalidSave();
    if (bytes(payload) > MAX_SAVE_BYTES) throw new OversizedSave();
    const ok = await this.call('write', slot, { p_expected: ifChecksum, p_payload: payload, p_meta: meta });
    if (ok !== true) throw new StaleCopy();
  }

  async remove(_slot: number): Promise<never> {
    // No unconditional deletion or propagation of an empty device.
    throw new Error('Cloud deletion disabled');
  }
}
