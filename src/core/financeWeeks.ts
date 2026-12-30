import type { FinanceLine } from './state';

export const LEDGER_WEEKS = 6;

export interface FinanceWeek {
  season: number;
  week: number;
  lines: Partial<Record<FinanceLine, number>>;
}

/** Order by the owner date, even for a closing prize announced next season. */
export function compareWeeks(a: Pick<FinanceWeek, 'season' | 'week'>, b: Pick<FinanceWeek, 'season' | 'week'>): number {
  return a.season - b.season || a.week - b.week;
}

/** Display history only. Never touch the wallet, season books or an older checkpoint. */
export function recordWeek(weeks: readonly FinanceWeek[] = [], { season, week, line }: {
  season: number; week: number; line: FinanceLine;
}, delta: number, limit = LEDGER_WEEKS): FinanceWeek[] {
  const next = weeks.slice();
  const index = next.findIndex(row => row.season === season && row.week === week);
  const lines = next[index]?.lines ?? {};
  const updated = { season, week, lines: { ...lines, [line]: (lines[line] ?? 0) + delta } };
  if (index >= 0) next[index] = updated;
  else {
    next.push(updated);
    next.sort(compareWeeks);
    if (next.length > limit) next.splice(0, next.length - limit);
  }
  return next;
}
