import { isPlayer } from '../../src/core/saveValidation';
import { createNewGame } from '../../src/core/state';
import { pickFreshLegs } from '../../src/match/league/bench';
import { describe, expect, it } from 'vitest';
import { POSITIONS, extraRoleStats, generatePlayer, overallRating } from '../../src/data/player';
import { drawPositions, fullPositions, POSITION_WEIGHTS, startingPositions, validExtraPositions } from '../../src/data/positions';
import { makeRng } from '../../src/utils/rng';

describe('additional positions (#2153)', () => {
  it('uses inclusive boundaries, renormalising the original row without replacement', () => {
    function draw(...rolls: number[]) {
      return drawPositions('lock', { int: (min, max) => {
        const roll = rolls.shift()!;
        expect(roll).toBeGreaterThanOrEqual(min);
        expect(roll).toBeLessThanOrEqual(max);
        return roll;
      } });
    }
    expect(draw(60)).toEqual([]);
    expect(draw(61, 40)).toEqual(['second-row']);
    expect(draw(95, 41)).toEqual(['prop']);
    expect(draw(96, 1, 60)).toEqual(['second-row', 'five-eighth']);
    expect(draw(100, 100, 90)).toEqual(['five-eighth', 'hooker']);
  });

  it('covers all nine rows and keeps draws stable and distinct', () => {
    const counts = [0, 0, 0];
    for (const [index, position] of POSITIONS.entries()) {
      const row = POSITION_WEIGHTS[position];
      expect(row.reduce((sum, [, weight]) => sum + weight, 0)).toBe(100);
      expect(new Set([position, ...row.map(([role]) => role)]).size).toBe(5);
      for (let n = 0; n < 10000; n++) {
        const id = 'sample-' + (9 * n + index);
        const result = startingPositions(id, position);
        if (n < 10) expect(result).toEqual(startingPositions(id, position));
        if (!validExtraPositions({ position, ...result })) throw Error(id);
        counts[fullPositions({ position, ...result }).length - 1]++;
      }
    }
    counts.forEach((n, i) => expect(n / 90000).toBeCloseTo([.60, .35, .05][i]!, 2));
  });

  it('uses exact extra cover on the bench without inheriting the other half', () => {
    const bench = [{ energy: 1, position: 'winger' }, { energy: .9, position: 'lock', fullPositions: ['lock', 'five-eighth'] }] as const;
    const pick = (position: 'five-eighth' | 'halfback') => pickFreshLegs([{ slot: 4, energy: .1, position }], bench, .5, .7);
    expect(pick('five-eighth')?.bench).toBe(1);
    expect(pick('halfback')?.bench).toBe(0);
  });

  it('rejects invalid saves and counts learned prop towards the three roles', () => {
    expect(validExtraPositions({ position: 'lock' })).toBe(true);
    for (const extraPositions of ['prop', ['wing'], ['lock'], ['prop', 'prop'], ['prop','hooker','centre']]) {
      expect(validExtraPositions({ position: 'lock', extraPositions })).toBe(false);
    }
    const learned = { position: 'lock', learnedProp: {} };
    expect(validExtraPositions({ ...learned, extraPositions: ['hooker'] })).toBe(true);
    expect(validExtraPositions({ ...learned, extraPositions: ['prop'] })).toBe(false);
    expect(validExtraPositions({ ...learned, extraPositions: ['hooker','halfback'] })).toBe(false);
  });

  it('preserves new roles and leaves existing specialists alone during a save round trip', () => {
    const state = createNewGame('The Nine', 2153);
    const [existing, utility] = state.squad;
    delete existing.extraPositions;
    utility.extraPositions = POSITIONS.filter(role => role !== utility.position).slice(0, 2);
    const [first, second] = JSON.parse(JSON.stringify([existing, utility]));
    expect(isPlayer(first)).toBe(true);
    expect(isPlayer(second)).toBe(true);
    expect(first.extraPositions).toBeUndefined();
    expect(second.extraPositions).toEqual(utility.extraPositions);
    expect(isPlayer({ ...second, extraPositions: [utility.position] })).toBe(false);
  });

  it('gives playmaking locks useful ball skills while keeping their primary rating basis', () => {
    const rng = makeRng(2153);
    let count = 0;
    for (let i = 0; i < 500; i++) {
      const p = generatePlayer(rng, { position: 'lock', quality: 'star' });
      if (!p.extraPositions?.includes('five-eighth')) continue;
      count++;
      const { strength, stamina, speed, footyIQ } = p.stats;
      const { handling, kicking, footyIQ: read } = extraRoleStats(p, 'five-eighth');
      expect(read).toBeGreaterThanOrEqual(footyIQ);
      expect(extraRoleStats(p, 'lock')).toEqual(p.stats);
      expect(Math.min(handling, kicking)).toBeGreaterThan(25);
      expect(overallRating(p)).toBe((strength + stamina + speed + footyIQ) / 4);
    }
    expect(count).toBeGreaterThan(0);
  });
});
