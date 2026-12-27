import { describe, expect, it } from 'vitest';
import { migrateState } from '../../src/core/save';
import { REP_COACH_SAVE_VERSION, REP_FOOTY_SAVE_VERSION, REP_LIVE_SAVE_VERSION } from '../../src/core/saveVersions';
import { getState, loadState, SAVE_VERSION, type GameState } from '../../src/core/state';
import { advanceWeeks } from '../../src/core/time';
import type { RepBooking, RepCall } from '../../src/data/repFooty';
import { runMatch } from '../../src/match/league/match';
import { asOldSave } from '../../src/qa/soak';
import { confirmRepCall } from '../../src/systems/repCommit';
import { currentRepGame, currentRepSeries } from '../../src/systems/repDuty';
import { startRepLive } from '../../src/systems/repLive';
import { openRepSeries } from '../../src/systems/repSeries';
import { repPreview } from '../../src/ui/repView';
import { clone, fixtureHooks, installCupTestHooks } from '../helpers/openCupCareer';
import { nextYear, repWeek } from '../helpers/repCareer';

installCupTestHooks();
function upgrade(raw: Record<string, unknown>) {
  const before = clone(raw);
  const result = migrateState(raw);
  if (!result.ok) throw Error(result.message);
  expect(raw).toEqual(before);
  expect(result.state.version).toBe(SAVE_VERSION);
  expect(result.repairs).toEqual([]);
  return result.state;
}
function live() {
  const result = startRepLive(getState());
  if (!result.ok) throw Error(result.message);
  return result.session;
}
function originalCall() {
  loadState(upgrade(asOldSave(repWeek(9, 1), REP_LIVE_SAVE_VERSION)));
  return getState();
}
const saved = (state: GameState) => upgrade(JSON.parse(JSON.stringify(state)));
const booking = () => currentRepGame(getState()) as RepBooking;

describe('terms travel with the Hotplate series', () => {
  it('keeps every pre-tuning series on its original terms and refuses an anachronistic or missing rule', () => {
    const state = originalCall();
    for (const version of [REP_FOOTY_SAVE_VERSION, REP_COACH_SAVE_VERSION, REP_LIVE_SAVE_VERSION]) {
      const old = upgrade(asOldSave(state, version));
      expect(currentRepSeries(old)?.terms).toBe(1);
      expect(currentRepGame(old)).toEqual(currentRepGame(state));
      expect(migrateState({ ...clone(state), version }).ok).toBe(false);
    }
    expect(migrateState({ ...asOldSave(state, REP_LIVE_SAVE_VERSION), version: SAVE_VERSION }).ok).toBe(false);
    Object.assign(currentRepSeries(state)!, { terms: 3 });
    expect(migrateState({ ...clone(state) }).ok).toBe(false);
  }, 20000);

  it('keeps four as a real limit on upgraded series and allows five only on the new draw', () => {
    const original = originalCall();
    const fresh = repWeek();
    const mostNamed = (state: GameState) => Math.max(...currentRepSeries(state)!.clubs.map(id =>
      (currentRepGame(state) as RepCall).named.filter(p => p.clubId === id).length));
    expect(mostNamed(saved(original))).toBe(4);
    expect(mostNamed(saved(fresh))).toBe(5);
    const wrong = clone(fresh);
    currentRepSeries(wrong)!.terms = 1;
    expect(migrateState({ ...wrong }).ok).toBe(false);
    expect(migrateState(asOldSave(fresh, REP_LIVE_SAVE_VERSION)).ok).toBe(false);
  }, 20000);

  it.each([true, false])('shows, saves and deducts the same repeat cost with an old series = %s', legacy => {
    const start = legacy ? originalCall() : repWeek();
    const id = (currentRepGame(start) as RepCall).named.find(p => p.clubId === start.clubId)!.playerId;
    const costs = legacy ? [10, 20, 30] : [10, 15, 20];
    fixtureHooks();
    for (const [index, week] of [9, 12, 15].entries()) {
      const cost = costs[index]!;
      const draft = repPreview(getState(), 'bush', id)!;
      expect(draft.cost).toBe(cost);
      expect(draft.payment).toBe(draft.sent * (legacy ? 2000 : 1000));
      const answered = confirmRepCall(getState(), draft.answer);
      if (!answered.ok) throw Error(answered.message);
      const before = getState().squad.find(p => p.id === id)!.morale;
      if (week === 12) {
        const watching = live();
        expect(watching.live.onProgress?.([], 50, [], [], 2)).toBe(true);
        watching.close();
        const reload = () => legacy ? upgrade(asOldSave(getState(), REP_LIVE_SAVE_VERSION)) : saved(getState());
        loadState(reload());
        const resumed = live();
        expect(resumed.live.resumeAt).toBe(50);
        const { home, away, live: inputs } = resumed;
        const score = runMatch(home, away, { seed: inputs.seed, weather: inputs.weather, goldenPoint: true });
        expect(resumed.finish(score).ok).toBe(true);
        loadState(reload());
        expect(booking().pending?.refusal).toMatchObject({ playerId: id, cost });
        expect(booking().pending?.payment).toBe(draft.payment);
        const repriced = clone(getState());
        (currentRepGame(repriced) as RepBooking).pending!.payment += 1000;
        expect(migrateState({ ...repriced }).ok).toBe(false);
        const altered = clone(getState());
        (currentRepGame(altered) as RepBooking).pending!.refusal!.cost = legacy ? 15 : 20;
        expect(migrateState({ ...altered }).ok).toBe(false);
        expect(getState().squad.find(p => p.id === id)!.morale).toBe(before);
      }
      advanceWeeks(3);
      const after = saved(getState());
      expect(after.squad.find(p => p.id === id)!.morale).toBe(Math.max(1, before - cost));
      expect(currentRepSeries(after)!.games[index]).toMatchObject({ status: 'played', payment: draft.payment, refusal: { playerId: id, cost } });
    }
    const previous = clone(currentRepSeries(getState()));
    advanceWeeks(8);
    const next = saved(openRepSeries(nextYear(getState())));
    expect(next.competitions!.repFooty![0]).toEqual(previous);
    expect(currentRepSeries(next)).toMatchObject({ terms: 2, games: [] });
    if (!legacy) {
      currentRepSeries(next)!.terms = 1;
      expect(migrateState({ ...next }).ok).toBe(false);
    }
  }, 60000);
});
