// A small, paid recruiting round for a thin Hotplate field (#1949).
import { LEAGUE } from '../config';
import { bigThreeOf } from '../content/career/bigThree';
import type { GameState, RivalClub } from '../core/state';
import { REP_RECRUITMENT, REP_RULES } from '../data/repFooty';
import { makeRng } from '../utils/rng';
import { isFieldable } from './lineup';
import { admitRecruitIntake, sampleMarketIntake } from './playerCareer';
import { currentRepSeries } from './repDuty';
import { hashString, RIVAL_DEPTH_GAP, RIVAL_SQUAD_MIN, signOneAtRollover, weakestPosition, withDerivedStrength } from './rivals';

/** A save from before the trial keeps its previous annual intake bound. */
export function repCoverLimit(state: GameState): number {
  const series = currentRepSeries(state);
  return series?.terms === 2 ? (series.clubs.length - 1) * REP_RECRUITMENT.offers : 0;
}

/** Only after the ordinary market and the Big Three have finished. Ignore the coach's
 * roster so selling players cannot trigger a second draft. Everyone still has to
 * qualify on fitness and allegiance on the actual date. */
export function recruitRepCover(state: GameState): { state: GameState; signed: number } {
  const series = currentRepSeries(state);
  const unchanged = { state, signed: 0 };
  if (series?.terms !== 2 || state.week !== 1 || series.games.length) return unchanged;
  const clubs = state.league.clubs.filter(c => c.id !== state.clubId && c.squad && series.clubs.includes(c.id));
  const capacity = (club: RivalClub) =>
    Math.max(0, Math.min(REP_RULES.maxAway, club.squad!.filter(isFieldable).length - REP_RULES.minimumLeft));
  let needed = REP_RECRUITMENT.target - clubs.reduce((n, club) => n + capacity(club), 0);
  if (needed <= 0) return unchanged;

  const giants = bigThreeOf(state.competitions?.world);
  const seed = state.competitions!.leagueCareer!.scheduleSeed;
  const draw = (id: string) => hashString(`rep-cover:${seed}:${state.season}:${id}`);
  const eligible = clubs.filter(c => !giants.has(c.id));
  let next = state;
  let signed = 0;
  for (let round = 0; round < REP_RECRUITMENT.offers && needed > 0; round++) {
    eligible.sort((a, b) => a.squad!.length - b.squad!.length || draw(a.id) - draw(b.id) || a.id.localeCompare(b.id));
    for (const [i, club] of eligible.entries()) {
      if (needed <= 0) break;
      if (club.squad!.length >= RIVAL_SQUAD_MIN) continue;
      const rng = makeRng(draw(club.id + ':' + round));
      const target = Math.max(34, Math.min(club.strength, LEAGUE.MEAN) - RIVAL_DEPTH_GAP);
      const sample = sampleMarketIntake(rng, target, { position: weakestPosition(club.squad!) });
      // A declined offer spends no cash, player ID or catalogue entry.
      const batch = admitRecruitIntake(next, [sample]);
      if (!batch) continue;
      const deal = signOneAtRollover(club, batch.players, state.season, false);
      if (!deal) continue;
      const updated = withDerivedStrength(deal.club);
      eligible[i] = updated;
      next = { ...next, playerPopulation: batch.playerPopulation,
        league: { ...next.league, clubs: next.league.clubs.map(c => c.id === club.id ? updated : c) } };
      signed++;
      needed -= capacity(updated) - capacity(club);
    }
  }
  return { state: next, signed };
}
