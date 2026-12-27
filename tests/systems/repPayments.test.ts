import { describe, expect, it } from 'vitest';
import { getState, loadState } from '../../src/core/state';
import { advanceWeek } from '../../src/core/time';
import { currentCalendarFixtures } from '../../src/systems/competitionCalendar';
import { registerFixturesSystem } from '../../src/systems/fixtures';
import { registerPlayerMatchSystem } from '../../src/systems/matchday';
import type { RepCall } from '../../src/data/repFooty';
import { currentRepGame, currentRepSeries } from '../../src/systems/repDuty';
import { answerRepCall, departForReps, settleReps } from '../../src/systems/repSeries';
import { clone, installCupTestHooks, received } from '../helpers/openCupCareer';
import { checkRepWallets, repWeek } from '../helpers/repCareer';

installCupTestHooks();
function trip(terms: 1 | 2) {
  const state = repWeek(9, terms);
  const call = currentRepGame(state) as RepCall;
  const keep = call.named.find(p => p.clubId === state.clubId)!.playerId;
  const booking = answerRepCall(state, { season: 2, week: 9, support: 'beach', keep });
  if (!booking.ok) throw Error(booking.message);
  const { state: away, result } = departForReps(booking.state);
  if (!result) throw Error('Expected a Hotplate match');
  return { away, result, call, keep };
}

describe('Hotplate club payments', () => {
  it('pays every sending club for actual travellers including unused reserves and replacements', () => {
    const { away, result, call, keep } = trip(2);
    expect(result.players.some(p => p.playerId === keep)).toBe(false);
    expect(result.players.some(p => !call.named.some(n => n.playerId === p.playerId))).toBe(true);
    expect(result.players.some(p => p.clubId !== away.clubId && !p.played)).toBe(true);
    const original = clone(away);
    expect(() => settleReps(away, { ...result, payment: 0 })).toThrow('Wrong rep payment');
    const settled = settleReps(away, result);
    expect(away).toEqual(original);
    checkRepWallets(away, settled, result, 1000);
    expect(settled.money - away.money).toBe(result.players.filter(p => p.clubId === away.clubId).length * 1000);
    expect(settleReps(settled, result)).toBe(settled);
  });

  it('pays for the trip when the Saturday opponent has to forfeit, without manufacturing gate income', () => {
    const { away } = trip(2);
    const { fixture } = currentCalendarFixtures(away).find(({ fixture: f }) =>
      f.homeId === away.clubId || f.awayId === away.clubId)!;
    const opponentId = fixture.homeId === away.clubId ? fixture.awayId : fixture.homeId;
    const opponent = away.league.clubs.find(c => c.id === opponentId)!;
    opponent.squad!.forEach((p, i) => { p.injuredWeeks = i < 12 ? 0 : 3; });
    loadState(away);
    registerFixturesSystem();
    registerPlayerMatchSystem();
    advanceWeek();
    const next = getState();
    expect(next.week).toBe(10);
    const clubGame = next.competitions!.instances.flatMap(i => i.fixtures).find(f => f.id === fixture.id)!;
    expect(clubGame.result?.decider).toBe('forfeit');
    const receipt = currentRepSeries(next)!.games[0]!;
    if (receipt.status !== 'played') throw Error('Expected the Hotplate to go ahead');
    expect(receipt.payment).toBeGreaterThan(0);
    expect(receipt.players.some(p => p.clubId === opponentId)).toBe(false);
    expect(received(next)).toBe(received(away));
    expect(received(next, opponentId)).toBe(received(away, opponentId));
    checkRepWallets(away, next, receipt, 1000);
    expect(next.finance.find(b => b.season === 2)!.prize - away.finance.find(b => b.season === 2)!.prize).toBe(receipt.payment);
  });

  it('leaves the older series at its quoted rate and never backfills a rival wallet', () => {
    const { away, result } = trip(1);
    const settled = settleReps(away, result);
    checkRepWallets(away, settled, result, 0);
    expect(settled.money - away.money).toBe(result.players.filter(p => p.clubId === away.clubId).length * 2000);
  });

  it('refuses an unsafe balance before publishing any part of the receipt', () => {
    const { away, result } = trip(2);
    const id = result.players.find(p => p.clubId !== away.clubId)!.clubId;
    away.league.clubs.find(c => c.id === id)!.cash = Number.MAX_SAFE_INTEGER;
    const original = clone(away);
    expect(() => settleReps(away, result)).toThrow(/rival cash/);
    expect(away).toEqual(original);
  });
});
