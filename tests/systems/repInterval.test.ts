import { expect, it, vi } from 'vitest';
import { loadSlot } from '../../src/core/save';
import { getState, loadState } from '../../src/core/state';
import { advanceWeeks, failedIntervalProblem } from '../../src/core/time';
import { CAMP_RULES } from '../../src/data/playerAssignments';
import { changeCampBooking, currentSkillsCamp } from '../../src/systems/playerAssignments';
import { currentRepGame, currentRepSeries } from '../../src/systems/repDuty';
import { answerRepCall, openRepSeries } from '../../src/systems/repSeries';
import { clone, fixtureHooks, installCupTestHooks } from '../helpers/openCupCareer';
import { repStart } from '../helpers/repCareer';

// The shipped dates are separate. Bring the first call forward in this file
// to exercise both real departures on the same verified League checkpoint.
vi.mock('../../src/data/repFooty', async importOriginal => {
  const source = await importOriginal<typeof import('../../src/data/repFooty')>();
  const { CAMP_RULES } = await import('../../src/data/playerAssignmentRules');
  const weeks = [CAMP_RULES.departureWeek, ...source.REP_RULES.weeks.slice(1)];
  return { ...source, REP_RULES: { ...source.REP_RULES, weeks } };
});

installCupTestHooks();

it.each(['replacement', 'cancellation'])('keeps a late rep %s through a Skills Camp departure and reload', outcome => {
  loadState(openRepSeries(repStart()));
  fixtureHooks();
  advanceWeeks(CAMP_RULES.closesWeek - 1);
  const state = getState();
  const offer = currentSkillsCamp(state)!;
  const participantId = state.squad[0]!.id;
  const booked = changeCampBooking(state, offer.id, offer.revision, { kind: 'book', participantId, focus: null });
  if (!booked.ok) throw Error(booked.message);
  loadState(booked.state);
  advanceWeeks(1);

  const season = state.season, week = CAMP_RULES.departureWeek;
  expect(getState().week).toBe(week);
  const decision = answerRepCall(getState(), { season, week, support: 'bush' });
  if (!decision.ok) throw Error(decision.message);
  const before = clone(decision.state);
  const game = currentRepGame(before);
  if (game?.status !== 'confirmed') throw Error('Expected both teams to be booked');
  const out = game.travellers.find(p => p.clubId !== state.clubId)!;
  for (const club of before.league.clubs) {
    for (const [i, p] of (club.squad ?? []).entries()) {
      if (outcome === 'cancellation' ? i >= 13 : p.id === out.playerId) p.injuredWeeks = 3;
    }
  }
  loadState(before);
  advanceWeeks(1);
  expect(failedIntervalProblem()).toBeNull();
  expect(getState().week).toBe(week + 1);
  const saved = loadSlot();
  if (saved.status !== 'ok') throw Error(saved.status);
  expect(saved.state).toEqual(getState());
  expect(currentSkillsCamp(saved.state)).toMatchObject({ status: 'completed', booking: { participantId } });
  const [result] = currentRepSeries(saved.state)!.games;
  if (outcome === 'cancellation') {
    expect(result).toEqual({ week, status: 'cancelled' });
  } else {
    if (result?.status !== 'played') throw Error('Expected a settled rep game');
    expect(result.players.some(p => p.playerId === out.playerId || p.playerId === participantId)).toBe(false);
    expect(result.players.some(p => !game.travellers.some(t => t.playerId === p.playerId))).toBe(true);
  }
}, 30000);
