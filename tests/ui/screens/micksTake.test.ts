import { describe, expect, it } from 'vitest';
import { buildNewGameState } from '../../../src/core/state';
import type { MatchResult, TeamSheet } from '../../../src/sim/events';
import { buildMatchReport } from '../../../src/ui/screens/matchReport';
import { createTakePicker, scoringPicks } from '../../../src/ui/screens/micksTake';

const fixture = { round: 6, homeId: 'rival', awayId: 'player' };
const names = { player: 'Cavehole Crushers', rival: 'Broken Hill Brollys' };
const result: MatchResult = {
  homeScore: 11, awayScore: 5, events: [], injuries: [], weather: 'clear', momentumTimeline: [],
  stats: { possession: [50, 50], tackles: [0, 0], errors: [0, 0], tries: [2, 1] },
};
const report = (played: MatchResult) => buildMatchReport(played, fixture, names, null);

describe('Mick’s take (#2122)', () => {
  it('uses the settled points at the actual finals cut, including an away loss and a tied table', () => {
    const rows = [12, 10, 8, 6, 6, 4, 4, 4].map((points, i) => ({
      points, position: i + 1, played: 6, clubId: i === 5 ? 'player' : String(i),
    }));
    const take = (cut: number) => createTakePicker()(report(result), result, fixture, { rows, place: 6, cut }, 5);
    expect(take(4)).toMatch(/two points.*the four/i);
    expect(take(2)).not.toMatch(/the four|two points/i);
    rows[5]!.points = 6;
    expect(take(4)).toMatch(/tie-break|level on points/i);
    expect(take(0)).not.toMatch(/level on points|the four|two points/i);
  });

  it.each([[11, 5], [5, 11], [5, 5]])('never repeats in a rolling dozen, even with only a %i–%i result', (homeScore, awayScore) => {
    const choose = createTakePicker();
    const played = { ...result, homeScore, awayScore };
    const r = report(played);
    const lines = Array.from({ length: 40 }, (_, i) => choose(r, played, { ...fixture, round: i + 1 }));
    for (let i = 0; i <= 28; i++) expect(new Set(lines.slice(i, i + 12)).size).toBe(12);
    expect(createTakePicker()(r, played, { ...fixture, round: 1 })).toBe(lines[0]);
  });

  it('rotates topics and wording even when the only change is the pupil’s name', () => {
    const choose = createTakePicker();
    const lines = Array.from({ length: 12 }, (_, i) => {
      const name = 'Smith' + i;
      return choose({ ...report(result), takeFacts: { pupil: name } }, result, fixture).replace(name, '@');
    });
    expect(lines[0]).toContain('@');
    expect(lines[1]).not.toContain('@');
    expect(new Set(lines).size).toBe(12);
    expect(lines.filter(l => l.includes('@')).length).toBe(3);
  });

  it('only credits a judged human call on the coach’s side', () => {
    const call = { minute: 1, tick: 1, second: 1, text: '', how: 'line-break', player: 'Ben West', paid: true };
    const played: MatchResult = { ...result, calls: { made: [1, 1], paid: [1, 1] },
      whatWon: { traits: [], specials: [], coaching: [{ ...call, side: 'home' }, { ...call, side: 'away', paid: false }] } };
    expect(createTakePicker()(report(played), played, fixture)).not.toMatch(/West|your call/);
    played.whatWon!.coaching!.push({ ...call, side: 'away', player: 'Lee Taylor' });
    expect(createTakePicker()(report(played), played, fixture)).toContain('Taylor');
  });

  it('requires a try credited to our starter or a verified new signing, even with matching opponent IDs', () => {
    const state = buildNewGameState('Crushers', 2122);
    const p = state.squad[0]!;
    const sheet: TeamSheet = {
      clubId: 'player', roster: [{ id: p.id, position: 'five-eighth', name: p.name, stats: p.stats }],
      name: 'Crushers', attack: 60, defense: 60, kicking: 60, fitness: 60, colors: ['#000', '#fff'],
    };
    const played: MatchResult = { ...result, events: [{ t: 4, teamId: 'rival', kind: 'try', playerId: p.id }] };
    expect(scoringPicks(state, sheet, played)).toEqual({});
    played.events[0]!.teamId = 'player';
    expect(scoringPicks(state, sheet, played)).toEqual({ fiveEighth: p.name });
    p.clubHistory = { academyDiscountUsed: false, spells: [{ clubId: 'player', start: { season: 1, week: 1 }, arrival: 'transfer' }] };
    expect(scoringPicks(state, sheet, played)).toEqual({ signing: p.name, fiveEighth: p.name });
    state.season++;
    expect(scoringPicks(state, sheet, played).signing).toBeUndefined();
  });

  it('never credits a second-half try for a comeback won on penalty goals alone', () => {
    const home = { round: 2, homeId: 'player', awayId: 'rival' };
    const played: MatchResult = {
      ...result, homeScore: 6, awayScore: 4, stats: { ...result.stats, tries: [0, 1] },
      events: [
        { t: 1, teamId: 'rival', kind: 'try' },
        { t: 2, teamId: 'player', kind: 'half-time' },
        ...[3, 4, 5].map(t => ({ t, teamId: 'player', kind: 'penalty-goal' as const, detail: 'good' })),
      ],
    };
    const r = buildMatchReport(played, home, names, null);
    const choose = createTakePicker();
    for (let i = 0; i < 12; i++) expect(choose(r, played, home)).not.toContain('to cross');
  });

  it.each(['win', 'loss'] as const)('respects an official tie-break %s on level scores', kind => {
    const played = { ...result, awayScore: 11 };
    const r = report(played);
    const official = { ...r, headline: { kind, text: kind.toUpperCase() } };
    const sameOutcome = kind === 'win' ? { ...result, awayScore: 17 } : result;
    const expected = createTakePicker(), actual = createTakePicker();
    // With no other evidence, both cards must draw from the same twelve verdict lines.
    const sample = (picker: ReturnType<typeof createTakePicker>, card: typeof r, match: MatchResult) =>
      new Set(Array.from({ length: 12 }, () => picker(card, match, fixture)));
    expect(sample(actual, official, played)).toEqual(sample(expected, report(sameOutcome), sameOutcome));
  });

  it('only mentions a half-time plan when the right side played it and the evidence holds', () => {
    const played: MatchResult = { ...result, events: [
      { t: 3, teamId: 'rival', kind: 'half-time' }, { t: 4, teamId: 'player', kind: 'try', player: 'Lee Smith' },
    ], planChanges: [{ side: 'home', at: 'half-time', minute: 3, attack: 'expansive', defence: 'rush' }] };
    const take = () => createTakePicker()(report(played), played, fixture);
    expect(take()).not.toMatch(/Expansive|Rush/);
    played.planChanges![0]!.side = 'away';
    expect(take()).toContain('Expansive');
    played.planChanges!.push({ side: 'away', at: 'try', minute: 4, attack: 'grind', defence: 'rush' });
    expect(take()).not.toMatch(/Expansive|Rush/);
  });
});
