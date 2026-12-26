import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as demo from '../../src/commercial/demo';
import { migrateState } from '../../src/core/save';
import type { GameState } from '../../src/core/state';
import { signingFeeQuote } from '../../src/data/financeRules';
import * as labs from '../../src/labs/flags';
import { commitment, publishedCap } from '../../src/systems/cap';
import { leagueCareerStateProblem } from '../../src/systems/leagueEntryValidation';
import { validatePlayerPopulation } from '../../src/systems/playerCareer';
import { REP_RECRUITMENT } from '../../src/data/repFooty';
import { recruitRepCover } from '../../src/systems/repRecruitment';
import { currentRepSeries } from '../../src/systems/repDuty';
import { selectRepTeams } from '../../src/systems/repFooty';
import { openRepSeries } from '../../src/systems/repSeries';
import { squadStrength } from '../../src/systems/rivals';
import { clone, installCupTestHooks } from '../helpers/openCupCareer';
import { nextYear, repStart } from '../helpers/repCareer';

installCupTestHooks();
function choice() {
  const bytes = readFileSync(new URL('../fixtures/saves/league-career/v32-au-next-season-choice.json', import.meta.url), 'utf8');
  const result = migrateState(JSON.parse(bytes));
  if (!result.ok) throw Error(result.message);
  const closed = result.state;
  // Retire the last five men in each squad and empty the previous year's market.
  // Fifteen return on signed deals. The coach has exactly thirteen available.
  for (const squad of [closed.squad, ...closed.league.clubs.flatMap(c => c.squad ? [c.squad] : [])]) {
    for (const [i, p] of squad.entries()) {
      p.age = i < (squad === closed.squad ? 13 : 15) ? 22 : 37;
      p.deal = { salary: 10000, startSeason: 1, endSeason: 3 };
    }
  }
  for (const p of closed.freeAgents) p.age = 37;
  return closed;
}

const changes = (s: GameState) => s.competitions!.leagueCareer!.accepted!.annualChanges!;
const opponents = (s: GameState) => changes(s).opponents.map(o => s.league.clubs.find(c => c.id === o.clubId)!);
const draw = (s: GameState) => selectRepTeams({ ...s, week: 9 });
const optIn = () => vi.spyOn(labs, 'experimentOn').mockImplementation(id => id === 'rep-footy');

describe('the first rep series in a depleted league', () => {
  it('funds real reserve signings on annual entry and leaves the coach’s books and market alone', () => {
    const closed = choice(), original = clone(closed);
    const off = nextYear(closed);
    expect(currentRepSeries(off)).toBeUndefined();
    expect(opponents(off).map(c => c.squad!.length)).toEqual(Array(7).fill(15));
    expect(draw(openRepSeries(off))).toBeNull();

    optIn();
    const active = nextYear(closed);
    expect(draw(active)?.length).toBeGreaterThanOrEqual(18);
    expect(closed).toEqual(original);
    expect(nextYear(closed)).toEqual(active);
    expect(validatePlayerPopulation(active)).toBeNull();
    for (const key of ['rngSeed', 'squad', 'money', 'capAccount', 'freeAgents'] as const)
      expect(active[key]).toEqual(off[key]);
    expect(active.playerPopulation.shortlistIds).toEqual(off.playerPopulation.shortlistIds);
    const field = new Set(opponents(active).map(c => c.id));
    let signed = 0;
    for (const club of active.league.clubs) {
      const old = off.league.clubs.find(c => c.id === club.id)!;
      if (!field.has(club.id)) { expect(club).toEqual(old); continue; }
      expect(club.capAccount).toEqual(old.capAccount);
      expect(club.squad!.slice(0, old.squad!.length)).toEqual(old.squad);
      const extras = club.squad!.slice(old.squad!.length);
      const fees = extras.reduce((sum, p) => sum + signingFeeQuote(p.deal!.salary, false), 0);
      expect(club.cash).toBe(old.cash! - fees);
      expect(commitment(club.squad!, active.season)).toBeLessThanOrEqual(publishedCap(club.capAccount!));
      expect(changes(active).opponents.find(o => o.clubId === club.id)?.strength).toBe(squadStrength(club.squad!));
      for (const p of extras) {
        expect(p.id).toMatch(/^career-person:/);
        expect(active.playerPopulation.catalogue!.admittedIds).toContain(p.catalogueId);
        expect(p.deal).toMatchObject({ startSeason: 2, endSeason: 2 });
        expect(p.clubHistory!.spells).toEqual([{ clubId: club.id, arrival: 'signing', start: { season: 2, week: 1 } }]);
        expect(p.emergencyForPlayerId).toBeUndefined();
        expect(p.emergencyDealEndSeason).toBeUndefined();
      }
      signed += extras.length;
    }
    expect(signed).toBe(REP_RECRUITMENT.target - 14);
    expect(active.playerPopulation.nextPlayerOrdinal).toBe(off.playerPopulation.nextPlayerOrdinal + signed);
    expect(changes(active).marketBirths).toBe(changes(off).marketBirths + signed);
    expect(migrateState(clone(active) as unknown as Record<string, unknown>)).toMatchObject({ ok: true, repairs: [], state: active });
    const forged = clone(active);
    changes(forged).marketBirths = 1000;
    expect(leagueCareerStateProblem(forged)?.message).toMatch(/population counts/);
  }, 30000);

  it('leaves the roster alone if the field has cover, the series is old or there is no annual call', () => {
    const off = nextYear(choice());
    expect(recruitRepCover(off).state).toBe(off);
    const healthy = openRepSeries(repStart());
    expect(currentRepSeries(healthy)?.terms).toBe(2);
    expect(recruitRepCover(healthy).state).toBe(healthy);
    const active = openRepSeries(off);
    for (const week of [2, 9, 12, 15]) {
      const midseason = { ...active, week };
      expect(recruitRepCover(midseason).state).toBe(midseason);
    }
    currentRepSeries(active)!.terms = 1;
    expect(recruitRepCover(active).state).toBe(active);
  });

  it('changes no signings in a healthy field and respects a closed demo gate in a thin one', () => {
    const ordinary = repStart();
    const thin = choice();
    const previous = nextYear(thin);
    optIn();
    expect(repStart()).toEqual(openRepSeries(ordinary));
    vi.spyOn(demo, 'demoBlocked').mockReturnValue(true);
    expect(nextYear(thin)).toEqual(previous);
  });

  it('declines unaffordable offers without spending identities, handing out exemptions or forcing a game', () => {
    const state = openRepSeries(nextYear(choice()));
    const [capped, giant, ...others] = opponents(state);
    for (const c of others) c.cash = 0;
    const players = capped!.squad!;
    players[0]!.deal!.salary += publishedCap(capped!.capAccount!) - commitment(players, state.season);
    state.competitions!.world!.bigThree = { [giant!.id]: 76 };
    const before = clone(state);
    const noDeal = recruitRepCover(state);
    expect(noDeal.signed).toBe(0);
    expect(noDeal.state).toBe(state);
    expect(state).toEqual(before);
    expect(draw(noDeal.state)).toBeNull();
    const only = others[others.length - 1]!;
    only.cash = 100000;
    const paid = recruitRepCover(state);
    expect(paid.signed).toBe(REP_RECRUITMENT.offers);
    expect(paid.state.playerPopulation.nextPlayerOrdinal).toBe(state.playerPopulation.nextPlayerOrdinal + paid.signed);
    for (const club of opponents(paid.state).filter(c => c.id !== only.id))
      expect(club).toEqual(state.league.clubs.find(c => c.id === club.id));
    expect(draw(paid.state)).toBeNull();

    state.playerPopulation.nextPlayerOrdinal = Number.MAX_SAFE_INTEGER - 1;
    expect(recruitRepCover(state).state).toBe(state);
  });

  it('uses the shortest squads first, with a stable per-club draw independent of storage order', () => {
    const closed = choice();
    const [shortest, ...rest] = opponents(nextYear(closed));
    // Let more veterans stay on, leaving the field one place below its target.
    const extra = REP_RECRUITMENT.target - 1 - 14;
    for (const [i, rival] of rest.entries()) {
      const count = Math.floor(extra / rest.length) + Number(i < extra % rest.length);
      const squad = closed.league.clubs.find(c => c.id === rival.id)!.squad!;
      for (const p of squad.slice(15, 15 + count)) p.age = 22;
    }
    const state = openRepSeries(nextYear(closed));
    const result = recruitRepCover(state);
    expect(result.signed).toBe(1);
    expect(opponents(result.state).find(c => c.id === shortest!.id)!.squad).toHaveLength(16);
    expect(recruitRepCover(result.state).state).toBe(result.state);
    const reversed = clone(state);
    reversed.league.clubs.reverse();
    currentRepSeries(reversed)!.clubs.reverse();
    const other = recruitRepCover(reversed);
    expect(other.state.league.clubs).toEqual([...result.state.league.clubs].reverse());
    expect(other.state.playerPopulation).toEqual(result.state.playerPopulation);
  });
});
