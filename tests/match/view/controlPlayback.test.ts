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

it('names whoever has the ball from the sheets, a reserve too, and nobody when the live picture is not on', () => {
  const sheet = { roster: [{ id: 'h4', name: 'Joe Smith' }], bench: [{ id: 'h12', name: 'Sam Van Dyke' }] };
  const at = { x: 10, y: 20 };
  const named = (over: object = {}, who = 'h4', holder: object | null = { side: 'home', slot: 4 }) => {
    const pb = Object.create(LivePlayback.prototype) as LivePlayback;
    Object.assign(pb, {
      opts: { home: sheet, away: sheet }, replay: null, skipping: null, awaitingSkip: false, finishEmitted: false, runOn: null,
      runner: { cur: { ball: { holder }, players: [{ side: 'away', slot: 4, who: 'x' }, { side: 'home', slot: 4, who }] } }, ...over,
    });
    return (pb as unknown as { runnerAt(p: typeof at): unknown }).runnerAt(at);
  };
  expect(named()).toEqual({ side: 'home', slot: 4, name: 'Smith', ...at });
  expect(named({}, 'h12')).toMatchObject({ name: 'Dyke' });
  expect(named({}, 'nobody')).toBeNull();
  expect(named({}, 'h4', null)).toBeNull();
  for (const off of [{ replay: {} }, { skipping: 'seek' }, { awaitingSkip: true }, { finishEmitted: true }]) expect(named(off), JSON.stringify(off)).toBeNull();
});
