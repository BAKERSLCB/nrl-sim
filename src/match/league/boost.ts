// src/match/league/boost.ts — plays a starter's own lift for the day (the
// twins, #1890, and the home crowd, systems/homeCrowd.ts), written beside his stats on the sheet.
import { STAT_MAX } from '../../config';
import { shownStats } from '../../data/player';
import { mapMen } from '../../data/morale';
import type { TeamSheet } from '../../sim/events';

/**
 * The home crowd's lift, in points of `boost` for every starter at his own ground. Which step a club
 * is on, and when there's no crowd, is club code (systems/homeCrowd.ts). Knobs by name (tuning.ts).
 */
export const HOME_CROWD = {
  /** The coach's club from the start. */
  start: 1,
  /** From the supporters' song, 1,800. */
  song: 2,
  /** From the whole town, 3,000. */
  town: 3,
  /** Every rival. */
  rival: 1,
};

/**
 * The two sheets with every man's `boost` on the four stats his position shows.
 * Applied after the rating spread (spread.ts): the spread moves a whole side
 * together, so a lift given to two men before it is mostly paid for by the
 * other seven, and boosting two wingers lost matches.
 */
export function boostSheets(home: TeamSheet, away: TeamSheet): [TeamSheet, TeamSheet] {
  const play = (sheet: TeamSheet): TeamSheet => (!sheet.roster?.some((e) => e.boost) ? sheet
    : mapMen(sheet, (e) => {
      if (!e.boost || !e.stats) return e;
      const stats = { ...e.stats };
      for (const key of shownStats(e.position)) stats[key] = Math.min(STAT_MAX, stats[key] + e.boost);
      return { ...e, stats };
    }));
  return [play(home), play(away)];
}
