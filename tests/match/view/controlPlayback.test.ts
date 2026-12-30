// Labs: match controls (Leon, 30 Oct). Skips retain the event recorder.
import { expect, it, vi } from 'vitest';
import { Runner } from '../../../src/match/core/engine';
import { LiveSim } from '../../../src/match/league/live';
import { sideSheet } from '../../../src/match/balance/measure';
import { MatchRecorder, runMatch } from '../../../src/match/league/match';
import { LivePlayback, KeyMoments } from '../../../src/match/view/livePlayback';
import { SET_TACKLES } from '../../../src/config';

it('set skips retain every event, stop at the last or a change of ball, and resume playback', () => {
  const home = sideSheet('H', { rating: 60 }), away = sideSheet('A', { rating: 60 });
  const runner = new Runner((seed) => new LiveSim(home, away, seed), 3);
  const rec = new MatchRecorder({ home: 'H', away: 'A' });
  runner.onEvents = (es) => rec.add(es, runner.cur);
  runner.onStep = () => rec.clock((runner.current as LiveSim).matchSeconds);
  while ((runner.current as LiveSim).phaseKind !== 'play') runner.step();
  const side = (runner.current as LiveSim).inPossession;
  // Big words cannot be read at a skip's pace: the banners take over for the stretch, then hand back.
  const wordless = vi.fn();
  // Thin view wiring replaced by inert surfaces; this is the production skip method.
  const pb = Object.create(LivePlayback.prototype) as LivePlayback;
  Object.assign(pb, {
    runner, opts: { controlsSide: side, overlay: { wordless } }, holds: 0, finishEmitted: false, awaitingSkip: false,
    replay: null, replayGate: 'off', keyMoments: new KeyMoments(), view: { draw: vi.fn() },
    scene: { fieldToWorld: (x: number, y: number) => ({ x, y }), cameras: { main: { centerOn: vi.fn() } } },
    showClock: vi.fn(), persistProgress: vi.fn(), finish: vi.fn(),
  });
  runner.play();
  const before = runner.tick;
  pb.skipSet();
  expect(wordless.mock.calls).toEqual([[true], [false]]);
  const sim = runner.current as LiveSim;
  expect(runner.tick).toBeGreaterThan(before);
  expect(sim.tackleCount >= SET_TACKLES - 1 || sim.inPossession !== side || sim.tickEvents.some((e) => e.kind === 'try' || e.kind === 'set-start')).toBe(true);
  expect(runner.playing).toBe(true);
  while (!runner.finished) runner.step();
  expect(rec.result(runner.current as LiveSim)).toEqual(runMatch(home, away, { seed: 3 }));
}, 30_000);

it('says a paid call once: on the chip, or by a tag when there is no chip; and as a pop-up without big words', () => {
  const verdict = { side: 'home', call: 'kickoff-long', paid: true, metres: 0, how: 'kick' };
  const pay = (chip: boolean, big: boolean) => {
    const say = vi.fn(), show = vi.fn();
    const pb = Object.create(LivePlayback.prototype) as LivePlayback;
    Object.assign(pb, {
      runner: { current: { verdicts: [verdict] } }, opts: { coachSide: 'home', onCallResult: () => chip },
      words: big ? { say } : null, popups: { show }, lastActor: { home: 4 }, verdictsSeen: 0, skipping: null, playShown: null,
    });
    (pb as unknown as { passVerdicts(): void }).passVerdicts();
    return { say, show };
  };
  expect(pay(true, true).say).not.toHaveBeenCalled();
  const { say, show } = pay(false, true);
  expect(say).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ size: 'tag', tone: 'hot', side: 'home', slot: 4, text: expect.stringMatching(/^Long kick/) }));
  expect(show).not.toHaveBeenCalled();
  expect(pay(true, false).show).toHaveBeenCalledOnce();
});

it('names whoever is drawn with the ball, from the sheets, a reserve too, and nobody when the live picture is not on', () => {
  const sheet = { roster: [{ id: 'h4', name: 'Joe Smith' }], bench: [{ id: 'h12', name: 'Sam Van Dyke' }] };
  const man = (side: string, slot: number, who: string) => ({ side, slot, who, x: slot, y: 0 });
  const named = (over: object = {}, snap: object = {}, who = 'h4') => {
    const sprite = { x: 100, y: 50 };
    const pb = Object.create(LivePlayback.prototype) as LivePlayback;
    Object.assign(pb, {
      opts: { home: sheet, away: { roster: [{ id: 'a4', name: 'Al Jones' }] } }, view: { largePlayers: true },
      replay: null, skipping: null, awaitingSkip: false, finishEmitted: false, runOn: null,
      scene: { popupView: () => ({ left: 20, top: 10, width: 400, height: 200 }), cameras: { main: { worldView: {} } }, players: { home: Array(9).fill({ sprite }), away: Array(9).fill({ sprite }) } },
      runner: { cur: { tick: 100, ball: { x: 4, y: 0, holder: { side: 'home', slot: 4 } }, players: [man('away', 4, 'a4'), man('home', 4, who)], ...snap } }, ...over,
    });
    return (pb as unknown as { wordFrame(zoom: number): { runner: { name: string; x: number; y: number } | null } }).wordFrame(2).runner;
  };
  const his = named()!;
  expect(his).toMatchObject({ side: 'home', slot: 4, name: 'Smith', x: 160 });
  expect(his.y).toBeGreaterThan(80); // his boots are at 80
  expect(named({}, {}, 'h12')).toMatchObject({ name: 'Dyke' });
  expect(named({}, {}, 'nobody')).toBeNull();
  // Held up: the sim has given the other side the ball, and he is still drawn with it.
  const contact = { outcome: 'held-up', releaseTick: 105, carrier: { side: 'home', slot: 4, who: 'h4' }, defenders: [{ side: 'away', slot: 4, who: 'a4' }] };
  const theirs = { x: 4, y: 0, holder: { side: 'away', slot: 4 } };
  expect(named({}, { contact, ball: theirs })).toMatchObject({ name: 'Smith' });
  expect(named({}, { contact, ball: theirs, tick: 105 })).toMatchObject({ name: 'Jones' });
  for (const off of [{ replay: {} }, { skipping: 'seek' }, { awaitingSkip: true }, { finishEmitted: true }, { runOn: { state: 'staged', picture: {} } }]) expect(named(off), JSON.stringify(off)).toBeNull();
  expect(named({}, { phase: { kind: 'half-time', since: 90 } })).toBeNull();
});
