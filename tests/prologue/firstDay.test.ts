import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { __setCommercial } from '../../src/commercial/flags';
import { __resetDemo, clubReady, demoBlocked } from '../../src/commercial/demo';
import { __resetEntitlementService, getEntitlementService } from '../../src/commercial/entitlements';
import { bus } from '../../src/core/events';
import { getState } from '../../src/core/state';
import { slotKey } from '../../src/core/storageKeys';
import { advanceUntil } from '../../src/core/advance';
import { advanceWeek, advanceWeeks, withFastForward, clearTickHooks, clearHeldWeek } from '../../src/core/time';
import { registerFixturesSystem } from '../../src/systems/fixtures';
import { registerPlayerMatchSystem } from '../../src/systems/matchday';
import { STARTING_FACILITIES } from '../../src/data/facility';
import { commitFirstChoice, firstChoices } from '../../src/prologue/firstDay';
import { prepareLeagueCareer } from '../../src/systems/leagueCareerSetup';
import { prepareSigning } from '../../src/systems/freeagency';
import { validatePlotPlacement } from '../../src/world/placement';
import { finished, localClub, localStore, reopen } from './local';

let storage: ReturnType<typeof localStore>;
beforeEach(() => { storage = localStore(); });
afterEach(() => {
  clearHeldWeek();
  clearTickHooks();
  bus.clear();
  __setCommercial(null);
  __resetDemo();
  __resetEntitlementService();
  vi.unstubAllGlobals();
});

it('always has a legal second choice on Normal', async () => {
  for (const seed of [1, 16, 409, 65533, 0xbadbeef]) {
    const run = finished();
    const s = await prepareLeagueCareer({ seed, prologue: run, clubName: 'Dogs' });
    expect(s.settings.difficulty).toBe('normal');
    s.prologue = { runId: run.id, ending: 'sacked', formerClubId: 'rival-reapers' };
    const { builds, signings } = firstChoices(s);
    expect(builds.length, `${seed} builds, cash ${s.money}`).toBeGreaterThan(0);
    expect(signings.length).toBeGreaterThan(0);
    for (const b of builds) {
      expect(validatePlotPlacement(s, b.id, b.x, b.y).ok).toBe(true);
      expect(signings.some(q => prepareSigning({ ...s, money: s.money - b.cost }, q.id).ok)).toBe(true);
    }
    for (const p of signings) {
      const deal = prepareSigning(s, p.id, true);
      expect(deal.ok && builds.some(b => validatePlotPlacement(deal.next, b.id, b.x, b.y).ok)).toBe(true);
    }
  }
}, 30000);

it.each([false, true])('books both actions once, plays Round 1 and gates every path in Week 2 (champion=%s)', async won => {
  const start = await localClub(won);
  expect(start.pack).toBe('au');
  expect(start.squad.length).toBeGreaterThan(9);
  expect(start.facilities).toHaveLength(0);
  expect(start.unlocks?.facilities).toEqual([...STARTING_FACILITIES]);
  expect(start.roguelite).toBeUndefined();
  expect(start.cardWeek).toBeUndefined();
  expect(start.prologue?.ending).toBe(won ? 'champion' : 'sacked');
  expect(start.competitions?.leagueCareer?.access).toHaveLength(1);
  expect(demoBlocked()).toBe(true);
  const first = won ? firstChoices(start).builds.slice(-1)[0]! : firstChoices(start).signings.slice(-1)[0]!;
  expect(commitFirstChoice(first)).toEqual({ ok: true });
  const half = reopen();
  expect(clubReady(half)).toBe(false);
  expect(demoBlocked()).toBe(true);
  expect(commitFirstChoice(first).ok).toBe(false);
  expect(half.money).toBe(start.money - first.cost);
  const second = won ? firstChoices(half).signings[0]! : firstChoices(half).builds[0]!;
  expect(commitFirstChoice(second)).toEqual({ ok: true });
  expect(commitFirstChoice(second).ok).toBe(false);
  const club = reopen();
  expect(clubReady(club)).toBe(true);
  expect(club.money).toBe(start.money - first.cost - second.cost);
  expect(club.facilities).toHaveLength(1);
  expect(club.prologue?.firstFacility).toBe(club.facilities[0]!.id);
  expect(club.squad).toHaveLength(start.squad.length + 1);
  expect(club.squad.slice(-1)[0]?.id).toBe(club.prologue?.firstSigning);
  expect(club.freeAgents.some(p => p.id === club.prologue?.firstSigning)).toBe(false);
  expect(firstChoices(club)).toEqual({ builds: [], signings: [] });
  expect(demoBlocked()).toBe(false);
  registerFixturesSystem();
  registerPlayerMatchSystem();
  const done = vi.fn();
  const remove = bus.on('commercial:demoEnded', done);
  try {
    advanceWeeks(1);
    expect(done).not.toHaveBeenCalled();
    const after = reopen();
    expect(after.week).toBe(2);
    expect(after.prologue).toEqual(club.prologue);
    expect(after.league.ladder.every(row => row.played === 1)).toBe(true);
    expect(after.competitions!.calendar!.slots).toHaveLength(21);
    expect(after.competitions!.instances.flatMap(i => i.fixtures).some(f =>
      f.stageId === 'regular' && f.round === 1 && f.slot === 1 && [f.homeId, f.awayId].includes(after.clubId) && f.status === 'completed')).toBe(true);
    expect(demoBlocked()).toBe(true);
    advanceWeek();
    advanceWeeks(4);
    withFastForward(advanceWeek);
    const run = await advanceUntil({ kind: 'weeks', weeks: 3 }, async () => {});
    expect(run).toMatchObject({ weeksPlayed: 0, stop: { kind: 'demo' } });
    expect(done).toHaveBeenCalledTimes(4);
    expect(getState()).toEqual(after);
    await getEntitlementService().purchase('standard');
    expect(demoBlocked()).toBe(false);
    expect(reopen()).toEqual(after);
  } finally { remove(); }
}, 25000);

it('a failed second write never publishes, double-spends or invites a sale', async () => {
  const start = await localClub();
  const build = firstChoices(start).builds[0]!;
  expect(commitFirstChoice(build).ok).toBe(true);
  const before = getState();
  const signing = firstChoices(before).signings[0]!;
  const signed = vi.fn();
  const remove = bus.on('player:signed', signed);
  const save = storage.setItem;
  try {
    storage.setItem = (key, raw) => { if (key !== slotKey(1)) save(key, raw); };
    expect(commitFirstChoice(signing).ok).toBe(false);
    expect(getState()).toBe(before);
    expect(signed).not.toHaveBeenCalled();
    expect(clubReady(reopen())).toBe(false);
    storage.setItem = save;
    expect(commitFirstChoice(signing).ok).toBe(true);
    expect(signed).toHaveBeenCalledTimes(1);
    expect(clubReady(reopen())).toBe(true);
  } finally { remove(); }
}, 25000);
