import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bus } from '../../src/core/events';
import {
  enableAutosave, flushSaveMeta, loadCareer, pendingLeagueSaveProblem, retryPendingLeagueSave, save, saveIfChanged, setActiveSlot, writeSlot,
} from '../../src/core/save';
import { getState, loadState, setState, stateInstallation, type GameState } from '../../src/core/state';
import { actionRecord, RecoveryBlocked, restoreAction } from '../../src/core/storage/actionJournal';
import { checksumOf } from '../../src/core/storage/meta';
import { LocalSaveStore, setCareerNamespace } from '../../src/core/storage/local';
import { DEV_TEST_PREFIX, liveMatchKey, saveMetaKey, slotKey } from '../../src/core/storageKeys';
import { advanceWeek, weekHeld } from '../../src/core/time';
import { shownStats } from '../../src/data/player';
import { chooseEvent, plantPending } from '../../src/systems/events';
import { setTrainingFocus, spendSquadByFocus, spendSquadPoint, undoSquadSpend } from '../../src/systems/training';
import { commitUndo, demolishWithUndo, undoNow } from '../../src/systems/undo';
import { buildFacility, moveFacility, upgradeFacility, validCells } from '../../src/world/placement';
import { finishMatch, leagueCareer, playSlot } from '../helpers/clubLoopCareer';
import { bytes, installCupTestHooks } from '../helpers/openCupCareer';

installCupTestHooks();
const key = slotKey(1);
const stored = (): GameState => JSON.parse(bytes.get(key)!);
const player = () => getState().squad[0]!;
const spend = () => spendSquadPoint(player().id, shownStats(player().position)[0]!);
const build = () => {
  const plot = validCells(getState(), 'trainingPaddock')[0]!;
  return buildFacility('trainingPaddock', plot.x, plot.y);
};
const resume = () => {
  const opened = loadCareer();
  if (opened.status !== 'ok') throw Error('Continue refused the checkpoint');
  loadState(opened.state);
};
let off: (() => void) | undefined;
beforeEach(async () => {
  setCareerNamespace(null);
  await leagueCareer(43);
  setState({ money: 39100, squad: getState().squad.map((p, i) => i ? p : { ...p, unspentPoints: 3, morale: 50 }) });
  expect(saveIfChanged(getState())).toBe(true);
  off = enableAutosave({});
});
afterEach(() => { off?.(); commitUndo(); });

it('persists the entire facility payment, movement and each reversal before its receipt', () => {
  const receipts: number[] = [];
  bus.on('money:changed', ({ delta }) => {
    receipts.push(delta);
    const s = stored();
    expect(s.money).toBe(getState().money);
    expect(s.finance[0]!.facilities).toBe(s.money - 39100);
    expect(s.facilities).toEqual(getState().facilities);
  });
  const f = build()!;
  expect(stored().rngSeed).toBe(getState().rngSeed);
  expect(undoNow()).toBe(true);
  expect(stored()).toMatchObject({ facilities: [], money: 39100 });
  const id = build()!.id;
  expect(id).not.toBe(f.id);
  expect(upgradeFacility(id)).toBe(true);
  expect(undoNow()).toBe(false);
  resume();
  expect(getState()).toMatchObject({ money: 15100, facilities: [{ id, level: 2, constructionSpend: 24000 }] });
  const plot = validCells(getState(), 'trainingPaddock', { ignoreId: id }).find(p => p.x !== f.x || p.y !== f.y)!;
  expect(moveFacility(id, plot.x, plot.y).ok).toBe(true);
  expect(demolishWithUndo(id)).not.toBeNull();
  expect(stored().facilities).toEqual([]);
  expect(undoNow()).toBe(true);
  resume();
  expect(getState().facilities).toMatchObject([{ ...plot, level: 2, constructionSpend: 24000 }]);
  expect(receipts).toHaveLength(7);
  expect(getState().money).toBe(39100 + receipts.reduce((sum, delta) => sum + delta, 0));
});

it('writes only for accepted point commands, including a whole batch and its Undo', () => {
  const writes = vi.spyOn(localStorage, 'setItem');
  const source = player(), owner = stateInstallation();
  const stat = shownStats(source.position)[0]!;
  setState({ money: 42000 });
  expect(spendSquadPoint('missing', stat)).toBe(false);
  expect(spend()).toBe(true);
  expect(stored().squad[0]).toMatchObject({ unspentPoints: 2, stats: { [stat]: source.stats[stat] + 1 } });
  const batch = spendSquadByFocus();
  expect(stored().squad[0]!.unspentPoints).toBe(0);
  expect(undoSquadSpend(batch)).toBe(true);
  expect(stateInstallation()).toBe(owner);
  expect(writes.mock.calls.filter(([k]) => k === key)).toHaveLength(3);
  resume();
  expect(player()).toMatchObject({ unspentPoints: 2, stats: { [stat]: source.stats[stat] + 1 } });
});

it.each(['quota', 'drop', 'truncate', 'readback'] as const)('keeps the exact previous checkpoint on %s and retries once', failure => {
  const id = build()!.id;
  expect(plantPending('fanDay')).toBe(true);
  expect(saveIfChanged(getState())).toBe(true);
  const original = bytes.get(key), state = getState();
  const receipt = vi.fn(), notify = vi.fn();
  bus.on('money:changed', receipt);
  bus.on('ui:notify', notify);
  let failRead = false;
  vi.spyOn(localStorage, 'getItem').mockImplementation(k => {
    if (k === key && failRead) { failRead = false; throw Error('readback'); }
    return bytes.get(k) ?? null;
  });
  const writer = vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => {
    if (k === key && v !== original) {
      if (failure === 'quota') throw new DOMException('quota', 'QuotaExceededError');
      if (failure === 'drop') return;
      if (failure === 'truncate') v = v.slice(0, -10);
      if (failure === 'readback') failRead = true;
    }
    bytes.set(k, v);
  });
  expect(upgradeFacility(id)).toBe(false);
  expect(spend()).toBe(false);
  expect(chooseEvent('fanDay-show', 0)).toBe(false);
  expect(getState()).toBe(state);
  expect(bytes.get(key)).toBe(original);
  expect(receipt).not.toHaveBeenCalled();
  expect(notify.mock.calls.every(([notice]) => notice.kind === 'danger')).toBe(true);
  expect(notify).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringMatching(/try again/) }));
  writer.mockRestore();
  expect(chooseEvent('fanDay-show', 0)).toBe(true);
  resume();
  expect(chooseEvent('fanDay-show', 0)).toBe(false);
  expect(getState().money).toBe(state.money - 5000);
  expect(getState().finance[0]!.events).toBe(-5000);
  expect(getState().reputation).toBe(state.reputation + 4);
  expect(receipt).toHaveBeenCalledTimes(1);
});

it('resumes a free answer and its morale once, then pays and settles one real League week once', () => {
  build();
  expect(plantPending('twinTrial')).toBe(true);
  const find = () => getState().squad.find(p => p.id === id)!;
  const id = getState().eventDeck.pending.find(e => e.cardId === 'twinTrial')!.subjectId!;
  const morale = find().morale;
  expect(saveIfChanged(getState())).toBe(true);
  const paid = vi.fn(), advanced = vi.fn();
  bus.on('clubLoop:paid', paid);
  bus.on('week:advanced', advanced);
  expect(chooseEvent('twinTrial-show', 0)).toBe(true);
  resume();
  expect(chooseEvent('twinTrial-show', 0)).toBe(false);
  expect(find().morale).toBe(morale + 6);
  expect(paid).not.toHaveBeenCalled();
  playSlot();
  const settled = getState();
  expect(spend()).toBe(true);
  resume();
  expect(getState().clubLoop).toEqual(settled.clubLoop);
  expect(getState().clubLoop.electrolytes).toBe(4);
  expect(getState().matchIncome).toEqual(settled.matchIncome);
  expect(paid).toHaveBeenCalledTimes(1);
  expect(advanced).toHaveBeenCalledTimes(1);
});

it('refuses a replaced or deleted slot, an old destination and a mid-write change in ownership', () => {
  const old = bytes.get(key)!, state = getState();
  bytes.set(key, JSON.stringify({ ...state, clubName: 'Someone else' }));
  expect(spend()).toBe(false);
  expect(stored().clubName).toBe('Someone else');
  bytes.delete(key);
  expect(spend()).toBe(false);
  expect(bytes.has(key)).toBe(false);
  bytes.set(key, old);
  setCareerNamespace(DEV_TEST_PREFIX);
  expect(spend()).toBe(false);
  expect(bytes.has(DEV_TEST_PREFIX + key)).toBe(false);
  setCareerNamespace(null);
  vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => { bytes.set(k, v); if (k === key) setActiveSlot(2); });
  expect(spend()).toBe(false);
  expect(bytes.get(key)).toBe(old);
  expect(bytes.has(slotKey(2))).toBe(false);
  expect(getState()).toBe(state);
});

it('never checkpoints a held match or lets an edit retire its failed settlement', () => {
  const original = bytes.get(key);
  let finish: (() => void) | undefined;
  bus.on('match:started', match => { finish = () => finishMatch(match); });
  advanceWeek();
  expect(weekHeld()).toBe(true);
  expect(spend()).toBe(false);
  expect(bytes.get(key)).toBe(original);
  const fail = vi.spyOn(localStorage, 'setItem').mockImplementation((k,v) => {
    if (k === key) throw Error('full');
    bytes.set(k,v);
  });
  finish!();
  expect(pendingLeagueSaveProblem()).not.toBeNull();
  fail.mockRestore();
  const paid = getState().clubLoop;
  expect(spend()).toBe(false);
  expect(bytes.get(key)).toBe(original);
  expect(retryPendingLeagueSave()).toBeNull();
  expect(spend()).toBe(true);
  resume();
  expect(getState().clubLoop).toEqual(paid);
});

it('repairs an exact stale WebView copy after several taps without replaying the decisions or spending twice', () => {
  const id = build()!.id;
  expect(plantPending('twinTrial')).toBe(true);
  expect(saveIfChanged(getState())).toBe(true);
  flushSaveMeta();
  const baseline = new Map(bytes);
  off!();
  let last: ReturnType<typeof actionRecord> | undefined;
  off = enableAutosave({}, saved => {
    expect(saved.current()).toBe(true);
    last = actionRecord(saved, last);
  });
  expect(upgradeFacility(id)).toBe(true);
  // A separate, ordinary verified save can also still be buffered.
  setTrainingFocus('speed');
  save(getState());
  expect([spend(), spend(), spend()]).toEqual([true, true, true]);
  expect(chooseEvent('twinTrial-show', 0)).toBe(true);
  flushSaveMeta();
  const record = last!;
  expect(record.ancestors).toHaveLength(6);
  expect(record.payload).toBe(bytes.get(key));
  const receipts = vi.fn();
  bus.on('money:changed', receipts);
  const store = new LocalSaveStore(localStorage, 3);
  const restore = () => restoreAction(store, record, () => true);
  expect(restore()).toBe(false);
  for (const [k, v] of baseline) bytes.set(k, v);
  expect(restore()).toBe(true);
  expect(bytes.get(key)).toBe(record.payload);
  expect(restore()).toBe(false);
  resume();
  expect(getState()).toMatchObject({ money: 15100, training: { focus: 'speed' }, facilities: [{ level: 2, constructionSpend: 24000 }] });
  expect(player().unspentPoints).toBe(0);
  expect(chooseEvent('twinTrial-show', 0)).toBe(false);
  expect(receipts).not.toHaveBeenCalled();
});

it('ignores damaged, parked, unowned, removed and superseded checkpoints and preserves a failed repair for retry', () => {
  flushSaveMeta();
  const baseline = new Map(bytes);
  off!();
  let record!: ReturnType<typeof actionRecord>;
  off = enableAutosave({}, saved => { record = actionRecord(saved); });
  expect(spend()).toBe(true);
  flushSaveMeta();
  const store = new LocalSaveStore(localStorage, 3);
  const restore = () => restoreAction(store, record, () => true);
  for (const [k, v] of baseline) bytes.set(k, v);
  expect(restoreAction(store, { ...record, payload: record.payload.slice(0, -4) }, () => true)).toBe(false);
  expect(restoreAction(store, record, () => false)).toBe(false);
  bytes.set(liveMatchKey(1), 'parked');
  expect(restore()).toBe(false);
  bytes.delete(liveMatchKey(1));
  bytes.set(key, JSON.stringify({ ...stored(), clubName: 'New club' }));
  expect(restore()).toBe(false);
  bytes.delete(key);
  expect(restore()).toBe(false);
  expect(bytes.has(key)).toBe(false);
  bytes.set(key, baseline.get(key)!);
  bytes.set(saveMetaKey(1), JSON.stringify({ ...record.meta, revision: record.meta.revision + 1 }));
  expect(restore()).toBe(false);
  bytes.set(saveMetaKey(1), baseline.get(saveMetaKey(1))!);
  const writer = vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw Error('quota'); });
  expect(restore).toThrow('quota');
  expect(bytes.get(key)).toBe(baseline.get(key));
  writer.mockRestore();
  expect(restore()).toBe(true);
  expect(bytes.get(key)).toBe(record.payload);
});

it('recovers across a paid League interval without replaying its settlement and breaks the chain on replacement', () => {
  flushSaveMeta();
  const baseline = new Map(bytes);
  off!();
  let record!: ReturnType<typeof actionRecord>;
  off = enableAutosave({}, saved => { record = actionRecord(saved, record); });
  const paid = vi.fn(), advanced = vi.fn();
  bus.on('clubLoop:paid', paid);
  bus.on('week:advanced', advanced);
  expect(build()).toBeTruthy();
  playSlot();
  expect(spend()).toBe(true);
  flushSaveMeta();
  const expected = getState();
  const store = new LocalSaveStore(localStorage, 3);
  for (const [k, v] of baseline) bytes.set(k, v);
  expect(restoreAction(store, record, () => true)).toBe(true);
  resume();
  expect(getState().money).toBe(expected.money);
  expect(getState().matchIncome).toEqual(expected.matchIncome);
  expect(getState().clubLoop).toEqual(expected.clubLoop);
  expect(paid).toHaveBeenCalledTimes(1);
  expect(advanced).toHaveBeenCalledTimes(1);
  expect(writeSlot(1, { ...getState(), clubName: 'Other club' }, bytes.get(key)!, true)).toBe(true);
  resume();
  expect(spend()).toBe(true);
  expect(record.ancestors).toHaveLength(1);
  flushSaveMeta();
  for (const [k, v] of baseline) bytes.set(k, v);
  expect(restoreAction(store, record, () => true)).toBe(false);
});

it.each(['baseline', 'partial flush'])('retains both point spends after a lost metadata flush and a %s rollback', cause => {
  flushSaveMeta();
  const baseline = new Map(bytes);
  off!();
  let record!: ReturnType<typeof actionRecord>;
  off = enableAutosave({}, saved => { record = actionRecord(saved, record); });
  const drop = vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => {
    if (k !== saveMetaKey(1)) bytes.set(k, v);
  });
  expect(spend()).toBe(true);
  flushSaveMeta();
  drop.mockRestore();
  const first = bytes.get(key)!;
  expect(spend()).toBe(true);
  flushSaveMeta();
  expect(record.ancestors).toHaveLength(2);
  for (const [k, v] of baseline) bytes.set(k, v);
  if (cause === 'partial flush') bytes.set(key, first);
  expect(restoreAction(new LocalSaveStore(localStorage, 3), record, () => true)).toBe(true);
  resume();
  expect(player().unspentPoints).toBe(1);
});

it('refuses a transient initial metadata read error before confirming a spend, then retries once', () => {
  flushSaveMeta();
  const before = bytes.get(key)!;
  off!();
  const confirm = vi.fn();
  off = enableAutosave({}, confirm);
  const fail = vi.spyOn(localStorage, 'getItem').mockImplementation(k => {
    if (k === saveMetaKey(1)) throw Error('blocked');
    return bytes.get(k) ?? null;
  });
  expect(spend()).toBe(false);
  expect(confirm).not.toHaveBeenCalled();
  expect(player().unspentPoints).toBe(3);
  expect(bytes.get(key)).toBe(before);
  fail.mockRestore();
  expect(spend()).toBe(true);
  expect(player().unspentPoints).toBe(2);
  expect(confirm).toHaveBeenCalledTimes(1);
});

it('repairs a first spend after migration while preserving the original again before replacement', () => {
  flushSaveMeta();
  const legacy = JSON.stringify({ ...stored(), version: 65 });
  const meta = JSON.parse(bytes.get(saveMetaKey(1))!);
  bytes.set(key, legacy);
  bytes.set(saveMetaKey(1), JSON.stringify({ ...meta, saveVersion: 65, checksum: checksumOf(legacy) }));
  const baseline = new Map(bytes);
  resume();
  off!();
  let record!: ReturnType<typeof actionRecord>;
  off = enableAutosave({}, saved => { record = actionRecord(saved); });
  expect(spend()).toBe(true);
  flushSaveMeta();
  bytes.clear();
  for (const [k, v] of baseline) bytes.set(k, v);
  const store = new LocalSaveStore(localStorage, 3);
  expect(store.recovery(1)).toEqual([]);
  expect(restoreAction(store, record, () => true)).toBe(true);
  expect(store.recovery(1)).toEqual([legacy]);
  resume();
  expect(player().unspentPoints).toBe(2);
});

it.each(['missing', 'dropped', 'repair'] as const)('retains a second spend across a cold boot with %s metadata', fault => {
  flushSaveMeta();
  if (fault === 'missing') bytes.delete(saveMetaKey(1));
  const initial = new Map(bytes);
  let record!: ReturnType<typeof actionRecord>;
  const restart = () => {
    off!();
    resume();
    off = enableAutosave({}, saved => { record = actionRecord(saved, record); });
  };
  const boot = () => restoreAction(new LocalSaveStore(localStorage, 3), record, () => true);
  const rewind = (snapshot: Map<string, string>) => {
    bytes.clear();
    for (const [k, v] of snapshot) bytes.set(k, v);
  };
  restart();
  const dropMeta = () => vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => {
    if (k !== saveMetaKey(1)) bytes.set(k, v);
  });
  const first = fault === 'dropped' ? dropMeta() : undefined;
  expect(spend()).toBe(true);
  flushSaveMeta();
  first?.mockRestore();
  if (fault !== 'dropped') rewind(initial);
  if (fault === 'repair') {
    const broken = dropMeta();
    expect(boot).toThrow(RecoveryBlocked);
    expect(bytes.get(key)).toBe(record.payload);
    broken.mockRestore();
  }
  expect(boot()).toBe(true);
  expect(JSON.parse(bytes.get(saveMetaKey(1))!)).toEqual(record.meta);
  const afterFirst = new Map(bytes);
  restart();
  expect(player().unspentPoints).toBe(2);
  expect(spend()).toBe(true);
  flushSaveMeta();
  rewind(afterFirst);
  expect(boot()).toBe(true);
  restart();
  expect(player().unspentPoints).toBe(1);
});
