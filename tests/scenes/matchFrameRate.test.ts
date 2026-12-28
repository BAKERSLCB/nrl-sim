import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import { matchFrameRate } from '../../src/scenes/matchFrameRate';

function rig() {
  const step = vi.fn((_time: number, _delta: number) => {});
  const loop = { callback: step as (time: number, delta: number) => void };
  const scale = new EventEmitter();
  const canvas = new EventTarget();
  let covered = true;
  const stop = matchFrameRate({ loop, scale, canvas }, () => covered);
  const frame = (time: number) => loop.callback(time, 16);
  return { step, loop, scale, canvas, stop, frame, cover: (value: boolean) => { covered = value; } };
}

it('draws the field twice per second behind Pause and Settings, returning on the next frame', () => {
  const { step, frame, cover } = rig();
  for (let i = 0; i < 60; ++i) frame(i * 1000 / 60);
  expect(step).toHaveBeenCalledTimes(2);
  cover(false);
  frame(994);
  expect(step).toHaveBeenLastCalledWith(994, 16);
  frame(1010);
  expect(step).toHaveBeenCalledTimes(4);
});

it('redraws after a resize or graphics restore and hands the clock back on teardown', () => {
  const { step, loop, frame, scale, canvas, stop } = rig();
  frame(0);
  frame(16);
  scale.emit('resize');
  frame(32);
  frame(48);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  frame(64);
  expect(step.mock.calls.map(c => c[0])).toEqual([0, 32, 64]);
  stop();
  expect(loop.callback).toBe(step);
  expect(scale.listenerCount('resize')).toBe(0);
});

it('never overwrites a later owner of the clock', () => {
  const { loop, stop } = rig();
  const next = vi.fn();
  loop.callback = next;
  stop();
  expect(loop.callback).toBe(next);
});
