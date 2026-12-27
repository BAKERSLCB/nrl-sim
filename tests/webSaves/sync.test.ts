import { expect, it, vi } from 'vitest';
import { SAVE_VERSION } from '../../src/core/state';
import { LocalSaveStore, prefixedStorage, type StorageLike } from '../../src/core/storage/local';
import { checksumOf, factsOf, nextMeta } from '../../src/core/storage/meta';
import { FINALS_PREFIX, liveMatchKey, saveMetaKey, slotKey, webLocalOnlyKey, webOwnerPrefix } from '../../src/core/storageKeys';
import { WebRemote, type Snapshot, type WebSession } from '../../src/webSaves/remote';
import { WebCareerSync } from '../../src/webSaves/sync';
import source from '../fixtures/saves/league-career/v32-au-week-19.json';

const alice = '11111111111111111111111111111111';
const bob = '22222222222222222222222222222222';
const original = JSON.stringify(source);
const changed = (name: string) => JSON.stringify({ ...source, clubName: name });
const consent = { owner: alice, checksum: checksumOf(original), confirmed: true } as const;
function snapshot(payload: string, now = 10): Snapshot {
  return { payload, meta: nextMeta(null, payload, factsOf(payload), 'other', now) };
}

class Storage implements StorageLike {
  map = new Map<string, string>();
  full = false;
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) {
    if (this.full) throw new Error('storage full');
    this.map.set(key, value);
  }
  removeItem(key: string) { this.map.delete(key); }
}

class Server {
  rows = new Map<number, Snapshot>();
  backup = new Map<number, Snapshot>();
  writes = 0;
  error = false;
  loseReply = false;
  before: (op: unknown) => void = () => {};
  rpc: WebSession['rpc'] = async (_, args) => {
    expect(args.p_scope).toBe(alice);
    const { p_op, p_slot, p_payload, p_meta, p_expected } = args;
    this.before(p_op);
    if (this.error) return { data: null, error: 'offline' };
    const slot = Number(p_slot);
    const row = this.rows.get(slot);
    if (p_op === 'list') return { data: [...this.rows].map(([slot, s]) => ({ slot, meta: s.meta })), error: null };
    if (p_op === 'read') return { data: row ?? null, error: null };
    if (p_op === 'backup') return { data: this.backup.get(slot) ?? null, error: null };
    if ((row?.meta.checksum ?? null) !== p_expected) return { data: false, error: null };
    if (row) this.backup.set(slot, row);
    this.rows.set(slot, { payload: String(p_payload), meta: p_meta as Snapshot['meta'] });
    this.writes++;
    if (this.loseReply) throw new Error('disconnected after commit');
    return { data: true, error: null };
  };
}

function device(server = new Server(), storage = new Storage(), owner = alice) {
  const session = { owner, current: () => session.active, active: true, rpc: server.rpc };
  const remote = new WebRemote(session);
  const local = new LocalSaveStore(prefixedStorage(storage, webOwnerPrefix(owner)), 3);
  const sync = new WebCareerSync(storage, remote);
  function play(payload: string, now = Date.now()) {
    local.write(1, payload, nextMeta(local.storedMeta(1), payload, factsOf(payload), local.deviceId(), now));
    local.flush();
  }
  return { session, server, storage, local, sync, remote, play, check: async () => (await sync.refresh())[0] };
}

it('only attaches the exact consented guest career, never the demo or another account’s copy', async () => {
  const { sync, storage, local, server, session, check } = device();
  storage.setItem(FINALS_PREFIX + slotKey(1), original);
  storage.setItem(slotKey(2), original);
  expect((await sync.attach(1, consent)).kind).toBe('changed');
  expect((await check()).kind).toBe('empty');
  expect(server.writes).toBe(0);
  storage.setItem(slotKey(1), original);
  expect((await sync.attach(1, { ...consent, owner: bob })).kind).toBe('changed');
  expect((await sync.attach(1, { ...consent, checksum: 'stale' })).kind).toBe('changed');
  storage.setItem(liveMatchKey(1), 'parked');
  expect((await sync.attach(1, consent)).kind).toBe('parked-match');
  storage.removeItem(liveMatchKey(1));
  expect((await sync.attach(1, consent)).kind).toBe('queued');
  expect(local.read(2)).toBeNull();
  expect(storage.getItem(slotKey(1))).toBe(original);
  const other = device(server, storage, bob);
  expect((await other.sync.attach(1, { ...consent, owner: bob })).kind).toBe('unavailable');
  expect(other.local.read(1)).toBeNull();
  session.active = false;
  expect((await check()).kind).toBe('signed-out');
  expect(server.writes).toBe(0);
});

it('coalesces writes across reload, disconnect and lost acknowledgement, then recovers the previous copy', async () => {
  const { play, storage, server, sync } = device();
  play(original);
  expect((await sync.refresh(false))[0].kind).toBe('offline');
  const latest = changed('Latest');
  play(latest);
  server.error = true;
  const reopened = device(server, storage);
  expect((await reopened.check()).kind).toBe('failed');
  server.error = false;
  server.loseReply = true;
  expect((await reopened.check()).kind).toBe('failed');
  server.loseReply = false;
  for (let i = 0; i < 3; i++) expect((await reopened.check()).kind).toBe('synced');
  expect(server.writes).toBe(1);
  expect(server.rows.get(1)?.payload).toBe(latest);
  reopened.play(original, Date.now() + 1000);
  expect((await reopened.check()).kind).toBe('synced');
  expect((await reopened.sync.restoreBackup(1, 2, 'changed')).kind).toBe('changed');
  expect(reopened.local.read(2)).toBeNull();
  expect((await reopened.sync.restoreBackup(1, 2, checksumOf(latest))).kind).toBe('queued');
  expect(reopened.local.read(2)).toBe(latest);
  expect(reopened.local.read(1)).toBe(original);
  expect((await reopened.sync.restoreBackup(1, 2)).kind).toBe('occupied');
});

it('rejects stale CAS and preserves both careers in separate slots only after an explicit choice', async () => {
  const { server, sync, check, play, local, storage } = device();
  play(original);
  const peer = changed('Peer');
  server.before = op => { if (op === 'write') server.rows.set(1, snapshot(peer)); };
  expect((await check()).kind).toBe('changed');
  server.before = () => {};
  const conflict = await check();
  if (conflict.kind !== 'conflict') throw Error(conflict.kind);
  expect(conflict.cloud.club).toBe('Peer');
  expect(local.read(1)).toBe(original);
  storage.full = true;
  expect((await sync.keepBoth(1, 2, conflict)).kind).toBe('failed');
  storage.full = false;
  expect(local.read(1)).toBe(original);
  expect(server.rows.get(1)?.payload).toBe(peer);
  expect((await sync.keepBoth(1, 2, conflict)).kind).toBe('synced');
  for (const [slot, payload] of [[1, peer], [2, original]] as const) {
    expect(local.read(slot)).toBe(payload);
    expect(server.rows.get(slot)?.payload).toBe(payload);
  }
});

it('downloads a direct successor but never rolls a newer local career back on a stale listing', async () => {
  const a = device(), b = device(a.server);
  a.play(original, 100);
  await a.check();
  const stale = a.server.rows.get(1)!;
  expect((await b.check()).kind).toBe('synced');
  const newer = changed('Later');
  a.play(newer, 200);
  expect((await a.check()).kind).toBe('synced');
  expect((await b.check()).kind).toBe('synced');
  expect(b.local.read(1)).toBe(newer);
  a.server.rows.set(1, stale);
  expect((await b.check()).kind).toBe('conflict');
  expect(b.local.read(1)).toBe(newer);
});

it('discards delayed reads after logout or a competing local write, and blocks parked matches', async () => {
  const { server, local, session, check, play } = device();
  server.rows.set(1, snapshot(original));
  server.before = op => { if (op === 'read') session.active = false; };
  expect((await check()).kind).toBe('signed-out');
  expect(local.read(1)).toBeNull();
  session.active = true;
  const later = changed('A local update');
  server.before = op => { if (op === 'read') play(later); };
  expect((await check()).kind).toBe('changed');
  expect(local.read(1)).toBe(later);
  local.storage.setItem(liveMatchKey(1), 'in progress');
  expect((await check()).kind).toBe('parked-match');
  expect(server.writes).toBe(0);
});

it('refuses malformed, mismatched, future or unsupported payloads before installation', async () => {
  const { server, check, local, play } = device();
  for (const input of [{ ...snapshot(original), payload: 'truncated' }, snapshot('{"version":32}'),
    snapshot(JSON.stringify({ ...source, version: 27 }))]) {
    server.rows.set(1, input);
    expect((await check()).kind).toBe('invalid');
    expect(local.read(1)).toBeNull();
  }
  const future = JSON.stringify({ ...source, version: SAVE_VERSION + 1 });
  server.rows.set(1, snapshot(future));
  expect((await check()).kind).toBe('update-required');
  server.rows.clear();
  play(future);
  expect((await check()).kind).toBe('update-required');
  play('{"version":32}');
  expect((await check()).kind).toBe('invalid');
  expect(server.writes).toBe(0);
});

it('does not claim success on sidecar failure and handles an occupied recovery destination', async () => {
  const { storage, server, play, check, sync, local } = device();
  play(original);
  const set = storage.setItem.bind(storage);
  storage.setItem = (k, v) => { if (!k.endsWith(saveMetaKey(1))) set(k, v); };
  expect((await check()).kind).toBe('failed');
  expect(local.read(1)).toBe(original);
  server.rows.set(2, snapshot(original));
  expect((await sync.restoreBackup(1, 2)).kind).toBe('occupied');
});

it('rejects unconditional writes and removal, duplicate manifests and changed session identity', async () => {
  const { remote, session } = device();
  const rpc = vi.fn(async () => ({ data: [1, 1].map(slot => ({ slot, meta: snapshot(original).meta })), error: null }));
  session.rpc = rpc;
  await expect(remote.write(1, original, snapshot(original).meta)).rejects.toThrow();
  await expect(remote.remove(1)).rejects.toThrow();
  await expect(remote.list()).rejects.toThrow();
  session.owner = bob;
  await expect(remote.read(1)).rejects.toThrow();
  expect(rpc).toHaveBeenCalledTimes(1);
});

it('times out a hung request and retries from durable bytes on a fresh pass', async () => {
  vi.useFakeTimers();
  try {
    const { session, server, play, check } = device();
    play(original);
    session.rpc = () => new Promise(() => {});
    const pending = check();
    await vi.advanceTimersByTimeAsync(15000);
    expect((await pending).kind).toBe('failed');
    session.rpc = server.rpc;
    expect((await check()).kind).toBe('synced');
    expect(server.writes).toBe(1);
  } finally { vi.useRealTimers(); }
});

it('keeps both sources if the cloud changes while a fork is being saved', async () => {
  const { server, sync, play, check, local } = device();
  play(original);
  server.rows.set(1, snapshot(changed('Other')));
  const choice = await check();
  if (choice.kind !== 'conflict') throw Error(choice.kind);
  const later = changed('Later');
  server.before = op => { if (op === 'write') server.rows.set(1, snapshot(later)); };
  expect((await sync.keepBoth(1, 2, choice)).kind).toBe('changed');
  expect(local.read(1)).toBe(original);
  expect(local.read(2)).toBe(original);
  expect(server.rows.get(1)?.payload).toBe(later);
});

it('publishes under the game lease without overwriting a newer checkpoint in flight', async () => {
  const d = device();
  d.server.rows.set(1, snapshot(original));
  await d.check();
  d.play(changed('Second'));
  d.server.before = op => { if (op === 'write') d.play(changed('Third')); };
  expect((await d.sync.publish(1, () => true)).kind).toBe('queued');
  expect(d.server.rows.get(1)?.payload).toBe(changed('Second'));
  expect(d.local.read(1)).toBe(changed('Third'));
  expect(d.local.storedMeta(1)?.lastSyncedChecksum).toBe(checksumOf(changed('Second')));
  d.server.before = () => {};
  expect((await d.sync.publish(1, () => true)).kind).toBe('synced');
  expect(d.server.rows.get(1)?.payload).toBe(changed('Third'));
});

it('never pulls over a playing club, even with a newer cloud copy or a failed CAS', async () => {
  const d = device();
  d.server.rows.set(1, snapshot(original));
  await d.check();
  const other = snapshot(changed('Other'));
  d.server.rows.set(1, other);
  expect((await d.sync.publish(1, () => true)).kind).toBe('conflict');
  expect(d.local.read(1)).toBe(original);
  d.server.rows.set(1, snapshot(original));
  d.play(changed('Playing'));
  d.server.before = op => { if (op === 'write') d.server.rows.set(1, other); };
  expect((await d.sync.publish(1, () => true)).kind).toBe('changed');
  expect(d.local.read(1)).toBe(changed('Playing'));
  expect(d.server.rows.get(1)).toBe(other);
  expect((await d.check()).kind).toBe('conflict');
});

it('recovers a lost acknowledgement on reload, retaining the local copy on quota failure', async () => {
  const d = device();
  d.server.rows.set(1, snapshot(original));
  await d.check();
  d.play(changed('Durable'));
  d.server.loseReply = true;
  expect((await d.sync.publish(1, () => true)).kind).toBe('failed');
  d.storage.full = true;
  expect((await d.sync.publish(1, () => true)).kind).toBe('failed');
  expect(d.local.read(1)).toBe(changed('Durable'));
  d.storage.full = false;
  expect((await device(d.server, d.storage).check()).kind).toBe('synced');
  expect(d.server.writes).toBe(1);
});

it('does not send parked matches or acknowledge after logout or lease loss', async () => {
  const d = device();
  d.server.rows.set(1, snapshot(original));
  await d.check();
  d.play(changed('Playing'));
  d.local.storage.setItem(liveMatchKey(1), 'parked');
  expect((await d.sync.publish(1, () => true)).kind).toBe('parked-match');
  d.local.storage.removeItem(liveMatchKey(1));
  let owns = true;
  d.server.before = op => { if (op === 'list') owns = false; };
  expect((await d.sync.publish(1, () => owns)).kind).toBe('signed-out');
  expect(d.server.writes).toBe(0);
  d.server.before = op => { if (op === 'write') d.session.active = false; };
  await d.sync.publish(1, () => true);
  expect(d.local.storedMeta(1)?.lastSyncedChecksum).toBe(checksumOf(original));
  expect(d.local.read(1)).toBe(changed('Playing'));
});

it('retains an oversized edit without uploading, acknowledging or displacing its last good copies', async () => {
  const d = device();
  const previous = snapshot(original);
  d.server.rows.set(1, previous);
  await d.check();
  const good = changed('Current');
  d.play(good);
  expect((await d.check()).kind).toBe('synced');
  const big = changed('Next').padEnd(2097153);
  d.play(big);
  expect((await d.check()).kind).toBe('too-large');
  expect((await d.sync.publish(1, () => true)).kind).toBe('too-large');
  expect((await device(d.server, d.storage).check()).kind).toBe('too-large');
  expect(d.local.storedMeta(1)?.lastSyncedChecksum).toBe(checksumOf(good));
  expect(d.local.read(1) === big).toBe(true);
  expect(d.server.writes).toBe(1);
  expect(d.server.rows.get(1)?.payload === good).toBe(true);
  expect(d.server.backup.get(1)).toBe(previous);
  d.server.rows.set(1, snapshot(changed('Remote')));
  const conflict = await d.check();
  if (conflict.kind !== 'conflict') throw Error('Divergent remote must still require consent');
  expect(conflict.recovery).toBe('oversize');
  expect((await d.sync.keepBoth(1, 2, conflict)).kind).toBe('too-large');
  expect(d.local.read(2)).toBeNull();
  expect(d.server.writes).toBe(1);
});

it('rejects oversized guest migration before claiming a slot', async () => {
  const d = device();
  const big = original.padEnd(2097153);
  d.storage.setItem(slotKey(1), big);
  expect((await d.sync.attach(1, { ...consent, checksum: checksumOf(big) })).kind).toBe('too-large');
  expect(d.storage.getItem(slotKey(1)) === big).toBe(true);
  expect(d.local.read(1)).toBeNull();
  expect(d.server.writes).toBe(0);
});

it('keeps a recovered branch local after shrinking, even if the cloud returns to its old base', async () => {
  const d = device();
  const base = snapshot(original);
  d.server.rows.set(1, base);
  await d.check();
  d.local.storage.setItem(webLocalOnlyKey(1), '1');
  const smaller = changed('Local after recovery');
  d.play(smaller);
  const reload = device(d.server, d.storage);
  const choice = await reload.check();
  if (choice.kind !== 'conflict') throw Error(choice.kind);
  expect(choice.recovery).toBe('protected');
  expect((await reload.sync.publish(1, () => true)).kind).toBe('conflict');
  expect(d.server.writes).toBe(0);
  expect(d.server.rows.get(1)).toBe(base);
  expect(d.local.read(1)).toBe(smaller);
  expect(device(d.server, d.storage, bob).local.storage.getItem(webLocalOnlyKey(1))).toBeNull();

  // Only explicit Keep both may move the smaller branch to an empty slot.
  expect((await reload.sync.keepBoth(1, 2, choice)).kind).toBe('synced');
  expect((await reload.check()).kind).toBe('synced');
  expect(d.local.storage.getItem(webLocalOnlyKey(1))).toBeNull();
  expect(d.local.read(1)).toBe(original);
  expect(d.server.rows.get(2)?.payload).toBe(smaller);
  reload.play(changed('Ordinary'));
  expect((await reload.check()).kind).toBe('synced');
  expect(d.server.rows.get(1)?.payload).toBe(changed('Ordinary'));
});

it('offers local recovery when JSON escaping alone would exceed the wire limit', async () => {
  const d = device();
  const escaped = JSON.stringify({ ...source, padding: '\\'.repeat(730000) });
  expect(new TextEncoder().encode(escaped).length).toBeLessThan(2097152);
  d.play(escaped);
  d.server.rows.set(1, snapshot(changed('Cloud')));
  const choice = await d.check();
  if (choice.kind !== 'conflict') throw Error(choice.kind);
  expect(choice.recovery).toBe('oversize');
  expect((await d.sync.keepBoth(1, 2, choice)).kind).toBe('too-large');
  expect(d.local.read(2)).toBeNull();
  expect(d.server.writes).toBe(0);
});
