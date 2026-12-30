import { describe, expect, it } from 'vitest';
import type { PlayerSnap, Snapshot } from '../../../src/match/core/snapshot';
import { LiveSim } from '../../../src/match/league/live';
import { labSheet, DEFAULT_HOME, DEFAULT_AWAY } from '../../../src/match/lab/sheets';
import { signals } from '../../../src/match/view/support';
import { attackPicture, runningPair, type CarrySignal } from '../../../src/labs/art/trial/attack';
import { frameKey, hand, matchCast } from '../../../src/labs/art/trial/frame';
import { matchPose, type PitchPicture } from '../../../src/labs/art/trial/pose';
import { signalPicture } from '../../../src/labs/art/trial/signals';

const home = labSheet(DEFAULT_HOME, 'gen', { attack: 'grind' });
const away = labSheet(DEFAULT_AWAY, 'gen', { attack: 'expansive' });
const roster = {
  ...home, roster: [{ name: 'Sam', id: 'a', position: 'prop' as const }, { name: 'Ben', id: 'b', position: 'winger' as const }],
  bench: [{ name: 'Ben', id: 'c', position: 'lock' as const }],
};
const cast = matchCast({ home: roster, away });
const carry: PitchPicture = { who: 'a', action: 'carry', strideFrame: 2, frame: 2, facing: 'front', left: false, possession: true };
const run: PitchPicture = { ...carry, who: 'b', action: 'run', possession: false };

function play(style: 'grind' | 'expansive', dir: 1 | -1 = 1) {
  const c: PlayerSnap = { side: 'home', slot: 7, who: 'a', x: 30, y: 34, headX: dir,
    speed: 5, pose: 'run', freeRun: true, caughtTick: 100 };
  const back: PlayerSnap = { ...c, slot: 1, who: 'b', x: c.x - 3 * dir, y: 40 };
  const marker: PlayerSnap = { ...c, side: 'away', who: 'd', x: c.x + 8 * dir, headX: -dir };
  const s: Snapshot = {
    tick: 107, phase: { kind: 'play', since: 96 }, openRun: { dir, through: false, style },
    label: '', events: [], attacking: c.side, players: [c, back, marker],
    ball: { x: c.x, y: c.y, lift: 1, holder: { side: c.side, slot: c.slot } },
  };
  return { s, c, back, marker };
}

describe('the running game on the park', () => {
  it('shows a forward driving at the line with close support, then reads the new plan in either direction', () => {
    for (const dir of [1, -1] as const) {
      const { s, c, back, marker } = play('grind', dir);
      const original = structuredClone(s);
      const pair = runningPair(s, cast)!;
      expect(pair).toEqual({ carrier: c, support: back, style: 'grind' });
      expect(attackPicture(carry, c, pair, 1).signal).toBe('brace');
      expect(attackPicture(run, back, pair, 1).signal).toBe('surge');
      expect(s).toEqual(original);
      marker.y = 48;
      expect(runningPair(s, cast)).toBeUndefined();
      s.openRun!.style = 'expansive';
      const options = signals(s)!;
      expect(options.ask).toBe(back);
      const wide = runningPair(s, cast, options)!;
      const ask = signalPicture(run, back, options, 1, s.ball);
      const show = (screen: number) => attackPicture(carry, c, wide, screen).signal;
      expect([show(1), show(-1)].sort()).toEqual(['scan', 'scanBack']);
      expect(attackPicture(ask, back, wide, 1).signal).toMatch(/^offer/);
      expect(attackPicture(run, back, wide, 1).signal).toBe('sweep');
      delete s.openRun!.style;
      expect(runningPair(s, cast, options)).toBeUndefined();
    }
  });

  it('keeps the current man and the actual pass window, even when the bench shares his name', () => {
    const { s, back, c } = play('expansive');
    expect(runningPair(s, cast)?.support).toBe(back);
    back.who = 'c';
    expect(runningPair(s, cast)).toBeUndefined();
    back.who = 'b';
    back.x = c.x + .5;
    expect(runningPair(s, cast)).toBeUndefined();
    back.x = c.x - 2;
    back.binned = true;
    expect(runningPair(s, cast)).toBeUndefined();
    delete back.binned;
    back.y = c.y + 15;
    expect(runningPair(s, cast)).toBeUndefined();
    s.ball.holder!.slot = back.slot;
    expect(runningPair(s, cast)?.carrier).toBe(back);
    back.speed = 3;
    expect(runningPair(s, cast)).toBeUndefined();
  });

  it('leaves breaks, spent legs, catches, planted feet and the other gestures alone', () => {
    const { s, c, back } = play('grind');
    const pair = runningPair(s, cast)!;
    for (const p of [{ ...carry, tired: 1 }, { ...carry, action: 'catch' }, { ...carry, stop: 'near' },
      { ...carry, jink: 0 }, { ...carry, movement: 'cutForward' }, { ...carry, signal: 'point' }] as const) {
      expect(attackPicture(p, c, pair, 1)).toBe(p);
    }
    const ask = { ...run, signal: 'ask' as const };
    expect(attackPicture(ask, back, pair, 1)).toBe(ask);
    c.legs = 0;
    expect(runningPair(s, cast)).toBeUndefined();
    c.legs = 1;
    s.openRun!.through = true;
    expect(runningPair(s, cast)).toBeUndefined();
    s.openRun!.through = false;
    s.tick = 102;
    expect(runningPair(s, cast)).toBeUndefined();
    s.tick = 110;
    s.phase!.kind = 'tackle';
    expect(runningPair(s, cast)).toBeUndefined();
  });

  it('changes the shoulders and hands while preserving the grip, ground and tile identity across the stride', () => {
    const kinds: CarrySignal[] = ['brace', 'scan', 'scanBack', 'sweep', 'surge', 'offer', 'offerBack'];
    for (const facing of ['front', 'side', 'back'] as const) for (const signal of kinds) for (const half of [0, 1]) {
      const held = signal !== 'surge' && !signal.startsWith('offer');
      const p = { ...(held ? carry : run), facing };
      const actor = cast.home.get(p.who)!;
      const before = matchPose(actor.look, p, half);
      const after = matchPose(actor.look, { ...p, signal }, half);
      expect(after.near).toEqual(before.near);
      expect(after.far).toEqual(before.far);
      expect(after.free).not.toEqual(before.free);
      if (held) {
        expect(hand(actor, p, half)).toEqual(hand(actor, { ...p, signal }, half));
        expect(after.carry.wrist).toEqual(before.carry.wrist);
      }
      expect(frameKey(actor, p, half, 88)).not.toBe(frameKey(actor, { ...p, signal }, half, 88));
    }
  });

  it('reads a live drive from the selected side without changing the match by taking pictures', () => {
    const create = () => new LiveSim(home, away, 7, { touchJudges: true, weather: 'clear', scuffles: { mode: 'occasional' } });
    const watched = create(), other = create(), people = matchCast({ home, away });
    while (watched.tick < 280) {
      watched.step();
      const s = watched.snapshot();
      runningPair(s, people, signals(s));
      other.step();
    }
    const at = watched.snapshot();
    expect(at).toEqual(other.snapshot());
    expect(at.openRun?.style).toBe('grind');
    expect(runningPair(at, people)?.carrier.who).toBe('Xavier Stampton');
  });
});
