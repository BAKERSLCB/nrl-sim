import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bus } from '../../src/core/events';
import { recordWeek, type FinanceWeek } from '../../src/core/financeWeeks';
import { __setStorage, loadCareer, migrateState, setActiveSlot, writeSlot } from '../../src/core/save';
import { createNewGame, getState, loadState, SAVE_VERSION, setState } from '../../src/core/state';
import { bookDecision, publishDecision } from '../../src/systems/events';
import { registerFinanceSystem } from '../../src/systems/economy';
import { ledgerRows } from '../../src/ui/screens/finance';
import { leagueSlotState } from '../helpers/leagueSlot';

beforeEach(() => {
  const storage = new Map<string, string>();
  __setStorage({
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, value); },
    removeItem: key => { storage.delete(key); },
  });
  setActiveSlot(1);
  registerFinanceSystem();
});

afterEach(() => {
  bus.clear();
  __setStorage(null);
});

function resume(slot: number): void {
  setActiveSlot(slot);
  const result = loadCareer(slot);
  if (result.status !== 'ok') throw new Error(result.status);
  loadState(result.state);
}

it('keeps each League ledger with its slot and neither pays nor announces it on Continue', async () => {
  const club = await leagueSlotState();
  loadState(club);
  const moved = vi.fn();
  bus.on('money:changed', moved);
  setState({ money: club.money + 9000 });
  bus.emit('money:changed', { reason: 'gate', delta: 9000, balance: getState().money });
  const before = getState();
  expect(writeSlot(1, before)).toBe(true);
  expect(writeSlot(2, await leagueSlotState())).toBe(true);
  resume(2);
  expect(ledgerRows(getState().financeWeeks)).toEqual([]);
  resume(1);
  expect(getState().money).toBe(before.money);
  expect(getState().finance).toEqual(before.finance);
  expect(ledgerRows(getState().financeWeeks)).toMatchObject([{ gate: 9000, net: 9000 }]);
  expect(moved).toHaveBeenCalledTimes(1);

  setState({ money: before.money - 500 });
  bus.emit('money:changed', { reason: 'build:test', delta: -500, balance: getState().money });
  expect(ledgerRows(getState().financeWeeks)).toMatchObject([{ net: 8500, otherLines: { facilities: -500 } }]);
  expect(ledgerRows(before.financeWeeks)[0].net).toBe(9000);
});

it('includes decision money before publishing the notice and never rebooks it', async () => {
  const state = await leagueSlotState();
  const booked = bookDecision({ state, money: [{ amount: 100, reason: 'event: Example' }], news: [] });
  expect(writeSlot(1, booked.state)).toBe(true);
  resume(1);
  const saved = getState();
  expect(ledgerRows(saved.financeWeeks)).toMatchObject([{ otherLines: { events: 100 }, net: 100 }]);
  publishDecision(booked);
  expect(getState()).toBe(saved);
  expect(saved.money).toBe(state.money + 100);
});

it('records pre-booked receipts once, including a notice sent after the verified save', () => {
  const club = createNewGame('Receipts', 43);
  const stamp = { season: 1, week: -1 };
  const receipt = { reason: 'grant', delta: 800, balance: club.money, stamp, booked: true };
  bus.emit('money:changed', receipt);
  const first = getState();
  expect(first.finance).toEqual(club.finance);
  expect(first.money).toBe(club.money);
  expect(ledgerRows(first.financeWeeks)).toMatchObject([{ income: 800 }]);
  bus.emit('money:changed', { ...receipt, weeklyBooked: true });
  expect(getState()).toBe(first);
});

it('retains the six newest owner dates and credits a late closing prize to its own week', () => {
  let weeks: FinanceWeek[] = [];
  for (let week = 21; week <= 27; week++) weeks = recordWeek(weeks, { season: 1, week, line: 'gate' }, 9000);
  weeks = recordWeek(weeks, { season: 2, week: 1, line: 'grant' }, 13200);
  weeks = recordWeek(weeks, { season: 1, week: 27, line: 'prize' }, 4000);
  weeks = recordWeek(weeks, { season: 1, week: 3, line: 'sponsor' }, 1);
  const rows = ledgerRows(JSON.parse(JSON.stringify(weeks)));
  expect(rows.map(r => r.week)).toEqual([1, 27, 26, 25, 24, 23]);
  expect(rows[0]).toMatchObject({ season: 2, income: 13200, net: 13200 });
  expect(rows[1]).toMatchObject({ season: 1, gate: 9000, otherLines: { prize: 4000 }, net: 13000 });
});

it('migrates v66 without reconstructing weeks from season totals', async () => {
  const old = { ...await leagueSlotState(), version: 66 };
  old.finance[0].gate = 9000;
  const raw = JSON.stringify(old);
  expect(migrateState({ ...old, financeWeeks: [] })).toMatchObject({ ok: false, reason: 'corrupt' });
  const loaded = migrateState(old);
  expect(loaded).toMatchObject({ ok: true, state: { version: SAVE_VERSION, finance: old.finance } });
  if (!loaded.ok) return;
  expect(ledgerRows(loaded.state.financeWeeks)).toEqual([]);
  expect(JSON.stringify(old)).toBe(raw);
});

it('rejects duplicated, unbounded, misdated or invalid weekly lines', () => {
  const state = createNewGame('Invalid', 7);
  const row = { season: 1, week: 1, lines: { gate: 1 } };
  for (const financeWeeks of [[row, row], Array(7).fill(row), [{ ...row, season: 2 }],
    [{ ...row, lines: { unknown: 1 } }], [{ ...row, lines: { gate: Infinity } }]]) {
    expect(migrateState({ ...state, financeWeeks }).ok).toBe(false);
  }
});
