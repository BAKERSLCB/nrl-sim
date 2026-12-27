import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { migrateState } from '../../src/core/save';
import { setCareerNamespace } from '../../src/core/storage/local';
import { getState, loadState, type GameState } from '../../src/core/state';
import { advanceWeeks, clearTickHooks } from '../../src/core/time';
import { acceptLeagueEntry, previewLeagueEntry } from '../../src/systems/leagueEntry';
import { currentRepSeries } from '../../src/systems/repDuty';
import { openRepSeries } from '../../src/systems/repSeries';
import type { RepReceipt } from '../../src/data/repFooty';
import { fixtureHooks, received } from './openCupCareer';

/** Subtract the normal League receipts to isolate the Hotplate prize. */
export function checkRepWallets(before: GameState, after: GameState, score: RepReceipt, rate: number) {
  for (const c of before.league.clubs) {
    const now = after.league.clubs.find(r => r.id === c.id)!;
    if (c.id === before.clubId) expect(now.cash).toBe(c.cash);
    else {
      const count = score.players.filter(p => p.clubId === c.id).length;
      const normal = received(after, c.id) - received(before, c.id);
      expect(now.cash).toBe(c.cash! + normal + count * rate);
    }
    expect(now.capAccount).toEqual(c.capAccount);
  }
}

export function nextYear(state: GameState) {
  const choice = previewLeagueEntry(state, state.competitions!.world!.profile.startingDivisionId);
  if (!choice.ok) throw Error(choice.message);
  const result = acceptLeagueEntry(state, choice.preview);
  if (!result.ok) throw Error(result.message);
  return result.state;
}

export function repStart(renew = true) {
  setCareerNamespace(null);
  const bytes = readFileSync(new URL('../fixtures/saves/league-career/v32-au-next-season-choice.json', import.meta.url), 'utf8');
  const migrated = migrateState(JSON.parse(bytes));
  if (!migrated.ok) throw new Error(migrated.message);
  // Retain the starting squad through year two so the fit floor leaves room for call-ups.
  if (renew) for (const p of migrated.state.squad) {
    if (p.deal?.endSeason === 1 && !p.deal.renewal) p.deal.renewal = { salary: p.deal.salary, startSeason: 2, endSeason: 3 };
  }
  return nextYear(migrated.state);
}

export function repWeek(week = 9, terms: 1 | 2 = 2): GameState {
  const start = openRepSeries(repStart());
  // Generate historical calls with their original limit before the draw.
  currentRepSeries(start)!.terms = terms;
  loadState(start);
  fixtureHooks();
  advanceWeeks(week - 1);
  clearTickHooks();
  return getState();
}
