import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { drawFrame, frameKey, matchCast } from '../../../src/labs/art/trial/frame';
import { matchPose, type PitchPicture } from '../../../src/labs/art/trial/pose';
import { personalReaction, reactionStyle } from '../../../src/labs/art/trial/reactions';
import { savePicture } from '../../../src/labs/art/trial/signals';
import { Tiles } from '../../../src/labs/art/trial/tiles';
import { TrialView } from '../../../src/labs/art/trial/view';
import type { PlayerSnap, Snapshot } from '../../../src/match/core/snapshot';
import { pictureContext, playerPicture, REACT_HOLD_TICKS } from '../../../src/match/view/playerPicture';
import { SCORER_CHEERS } from '../../../src/match/view/tryCheer';
import { scene, sheet } from './scene';

const young = { id: 'wing', name: 'Matt King', position: 'winger' as const, age: 19 };
const captain = { id: 'half', name: 'Mick King', position: 'halfback' as const, age: 21 };
const club = { clubId: 'H', squad: [young, captain] };
const home = { ...sheet('H'), captain: captain.id, roster: [young, captain, { name: 'Scorer', position: 'centre' as const }] };
const sheets = { home, away: sheet('A') };
const cast = matchCast(sheets, club);
const moments = ['try', 'error', 'save'] as const;
type Moment = typeof moments[number];

function passage(moment: Moment, slot = 0) {
  const man: PlayerSnap = { who: slot === 0 ? young.id : captain.id, side: 'home', slot, pose: 'idle', x: 88, y: 31, speed: 0, headX: 1 };
  const scored = moment === 'try';
  const holder: PlayerSnap = scored ? { ...man, who: 'Scorer', slot: 2, x: 92, pose: 'celebrate', tryTick: 100, celebrationTick: 100 }
    : { ...man, side: 'away', who: 'A 0', slot: 0, x: 65 };
  if (scored) { man.celebrationTick = 100; man.pose = 'celebrate'; }
  if (moment === 'error') { man.react = 'error'; man.reactTick = 120; }
  if (moment === 'save') man.heldUpRelease = 120;
  const s: Snapshot = {
    tick: 124, phase: { kind: scored ? 'try' : moment === 'error' ? 'scrum' : 'set-piece', since: scored ? 100 : 120 },
    events: [], label: '', players: [man, holder],
    ball: { x: holder.x, y: holder.y, lift: 1, holder: { side: holder.side, slot: holder.slot } },
  };
  const picture = () => {
    const shared = playerPicture(man, man, s.tick, s.ball.holder, 1, pictureContext(s));
    return scored ? { ...shared, action: 'celebrate' as const, frame: 3, lift: 4 } : savePicture(shared, man, s);
  };
  return { s, man, holder, picture };
}

describe('the same man on three occasions (#2030)', () => {
  it('fits the squad and the chosen captain, including a reserve and two Kings', () => {
    expect(cast.home.get(young.id)?.reaction).toBe('arms');
    expect(cast.home.get(captain.id)?.reaction).toBe('chest');
    const changed = matchCast({ ...sheets, home: { ...home, captain: young.id } }, club);
    expect(changed.home.get(young.id)?.reaction).toBe('chest');
    expect(changed.home.get(captain.id)?.reaction).toBe('arms');
    const reserve = matchCast({ ...sheets, home: { ...home, roster: [captain], bench: [young] } }, club);
    expect(reserve.home.get(young.id)?.reaction).toBe(cast.home.get(young.id)?.reaction);
    expect(reactionStyle(young.id, young.position, false, 31)).toBe('chest');
    // Generated sides have neither ages nor a named captain.
    const picks = Array.from({ length: 16 }, (_, i) => reactionStyle('King ' + i, 'prop', false));
    expect(new Set(picks)).toEqual(new Set(['arms', 'chest']));
  });

  it.each(moments)('shows a readable %s over the same boots, then a quiet alternative', moment => {
    const { man, s, picture } = passage(moment);
    const person = cast.home.get(young.id)!;
    for (const facing of ['front', 'side', 'back'] as const) {
      const base = { ...picture(), facing };
      const wide = personalReaction(base, man, s, 'arms');
      const close = personalReaction(base, man, s, 'chest');
      const tired = personalReaction(base, { ...man, blown: true }, s, 'arms');
      expect(tired.response).toBe('nod');
      expect(personalReaction(base, { ...man, legs: .04 }, s, 'chest')).toEqual(tired);
      expect(tired.lift ?? 0).toBe(0);
      const neutral = matchPose(person.look, base, 0);
      const [open, tight, quiet] = [wide, close, tired].map(p => {
        expect(p.action).toBe(base.action);
        const pose = matchPose(person.look, p, 0);
        expect([pose.near, pose.far, pose.hip, pose.centre]).toEqual([neutral.near, neutral.far, neutral.hip, neutral.centre]);
        return pose;
      });
      expect(open.carry.wrist[1]).toBeLessThan(tight.carry.wrist[1] - 14);
      expect(quiet.carry.wrist[1]).toBeGreaterThan(quiet.neck[1] + 20);
      expect(new Set([base, wide, close, tired].map(p => frameKey(person, p, 0, 88))).size).toBe(4);
      const pixels = (p: PitchPicture) => drawFrame(person, p, 0, 88).data;
      const a = pixels(wide), b = pixels(close);
      expect(a.filter((v, i) => v !== b[i]).length).toBeGreaterThan(200);
    }
  });

  it.each(moments)('keeps the real %s participant, a single ball and the same picture on seek', moment => {
    const preference = { matches: false };
    vi.stubGlobal('window', { matchMedia: () => preference });
    const view = new TrialView(scene({ contact: true }).surface, sheets, club);
    const frames = vi.spyOn(Tiles.prototype, 'prepare');
    try {
      view.drawing.select(88);
      for (const slot of [0, 1]) {
        const { man, s } = passage(moment, slot);
        const before = structuredClone(s);
        const draw = (previous: Snapshot, speed: number) => {
          frames.mockClear();
          view.draw(previous, s, 1, speed);
          expect(view.drawing.renderReason).toBe('trial');
          const pictures = frames.mock.calls.map(([, , p]) => p);
          expect(pictures.filter(p => p.possession)).toHaveLength(1);
          return pictures.filter(p => p.response);
        };
        const live = draw({ ...s, tick: s.tick - 1 }, 1);
        expect(live).toHaveLength(1);
        expect(live[0]).toMatchObject({ who: man.who, response: slot ? 'chest' : 'arms' });
        expect(draw(s, 4)).toEqual(live);
        preference.matches = true;
        expect(draw(s, 2)).toEqual([]);
        preference.matches = false;
        expect(draw(s, 1)).toEqual(live);
        expect(s).toEqual(before);
      }
    } finally {
      frames.mockRestore();
      view.drawing.dispose(false);
      vi.unstubAllGlobals();
    }
  });

  it('leaves the scorer, the other side, a moving mate and a busy or substituted player alone', () => {
    const { man, s, holder, picture } = passage('try');
    const base = picture();
    const score = playerPicture(holder, holder, s.tick, s.ball.holder, 1, pictureContext(s));
    expect(personalReaction(score, holder, s, 'arms')).toBe(score);
    for (const changes of [{ side: 'away' as const }, { who: 'replacement' }, { interchanging: true },
      { binned: true }, { absent: true }, { celebrationTick: 95 }]) {
      expect(personalReaction(base, { ...man, ...changes }, s, 'arms')).toBe(base);
    }
    for (const action of ['run', 'carry', 'catch', 'ptb', 'scrumBind', 'tackle', 'kick'] as const) {
      const busy = { ...base, action };
      expect(personalReaction(busy, man, s, 'arms')).toBe(busy);
    }
  });

  it('keeps a distant teammate upright and in character for every shared cheer, even when exhausted', () => {
    const { man, s, holder } = passage('try');
    man.x = holder.x - 20; // Outside the group that runs in to meet him.
    const seen = new Set<string>();
    for (const since of [100, 101, 102, 103]) {
      man.celebrationTick = holder.tryTick = holder.celebrationTick = since;
      s.phase = { kind: 'try', since };
      s.tick = since + 24;
      for (const exhausted of [false, true]) {
        man.blown = exhausted;
        const shared = playerPicture(man, man, s.tick, s.ball.holder, 1, pictureContext(s));
        seen.add(shared.action);
        const cheer = personalReaction(shared, man, s, 'arms');
        expect(cheer.response).toBe(exhausted ? 'nod' : 'arms');
        expect(['celebrate', 'fistPump']).toContain(cheer.action);
        expect(cheer.frame).toBe(2);
        if (exhausted) expect(cheer.lift).toBe(0);
      }
      const score = playerPicture(holder, holder, s.tick, s.ball.holder, 1, pictureContext(s));
      expect(personalReaction(score, holder, s, 'chest')).toBe(score);
    }
    expect(seen).toEqual(new Set(SCORER_CHEERS));
  });

  it('keeps an exhausted saver resting when still and nodding on the run', () => {
    const { man, s, picture } = passage('save');
    man.blown = true;
    const resting = picture();
    expect(resting.action).toBe('blowing');
    expect(personalReaction(resting, man, s, 'arms')).toBe(resting);
    man.pose = 'run';
    man.speed = 5;
    expect(personalReaction(picture(), man, s, 'arms')).toMatchObject({
      action: 'run', signal: 'saveFist', response: 'nod',
    });
  });

  it('gives up an error at the deadline, at the whistle and when the ball comes near', () => {
    const { man, s, holder, picture } = passage('error');
    const base = picture();
    const show = () => personalReaction(picture(), man, s, 'arms');
    holder.x = man.x + 3;
    expect(show().response).toBeUndefined();
    holder.x = 64;
    expect(show().response).toBe('arms');
    s.tick = man.reactTick! + REACT_HOLD_TICKS;
    expect(personalReaction(base, man, s, 'arms')).toBe(base);
    s.tick = man.reactTick! + 2;
    s.phase = { kind: 'full-time', since: s.tick };
    expect(personalReaction(base, man, s, 'arms')).toBe(base);
  });
});
