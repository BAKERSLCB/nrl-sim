// tests/match/view/bigWordLayer.test.ts — where the big word goes, and that a rewind takes it down.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StubNode, stubDocument } from '../../ui/stubDom';
import { BigWordLayer, RUNNER_AFTER_MS, type WordFrame } from '../../../src/match/view/bigWordLayer';
import { WORD_MS, type Word } from '../../../src/match/view/bigWords';

/** The big word lands at 400 to 700 across, 14 to 90 down. */
class PageNode extends StubNode {
  dataset: Record<string, string> = {};
  getBoundingClientRect() { return { left: 400, top: 14, right: 700, bottom: 90 }; }
  private readonly flags = new Set<string>();
  toggleAttribute(k: string, on: boolean): void { if (on) this.flags.add(k); else this.flags.delete(k); }
  override removeAttribute(k: string): void { this.flags.delete(k); }
  has(k: string): boolean { return this.flags.has(k); }
}
const word: Word = { text: 'Try!', size: 'big', tone: 'hot', side: 'home', slot: 1, ms: WORD_MS.score, rank: 9 };
const at = (left: number, top: number) => ({ head: () => null, keepClear: [{ left, top, width: 30, height: 70 }], runner: null });
const big = (): PageNode => document.body.querySelector('.nrl-bw-big') as unknown as PageNode;

beforeEach(() => {
  stubDocument();
  (document as unknown as Record<string, unknown>).createElement = (tag: string) => new PageNode(tag);
  vi.stubGlobal('window', { innerWidth: 844 });
});
afterEach(() => vi.unstubAllGlobals());

it('sits beside the score, and drops to the foot only when the ball is under it', () => {
  const layer = new BigWordLayer({ home: '#f00', away: '#00f' });
  layer.say(word);
  layer.update(16, at(100, 200));
  expect(big().hidden).toBe(false);
  expect(big().has('data-low')).toBe(false);
  layer.clear();
  expect(big().hidden).toBe(true);
  layer.say(word);
  layer.update(16, at(500, 40));
  expect(big().has('data-low')).toBe(true);
  layer.update(16, at(100, 200)); // placed once: it does not hop back
  expect(big().has('data-low')).toBe(true);
});
it('does not lose a word to one long frame', () => {
  const layer = new BigWordLayer({ home: '#f00', away: '#00f' });
  layer.say(word);
  layer.update(5000, at(100, 200));
  expect(big().hidden).toBe(false);
});

const runs = (runner: WordFrame['runner']): WordFrame => ({ head: () => null, keepClear: [], runner });
const smith = { side: 'home', slot: 1, name: 'Smith', x: 300, y: 200 } as const;
const jones = { side: 'home', slot: 2, name: 'Jones', x: 340, y: 210 } as const;
const label = (): PageNode => document.body.querySelector('.nrl-bw-runner') as unknown as PageNode;
const hold = (layer: BigWordLayer, runner: WordFrame['runner'], ms = RUNNER_AFTER_MS): void => {
  layer.update(16, runs(runner));
  for (let t = 0; t < ms; t += 50) layer.update(50, runs(runner));
};

it('names the man with the ball once he has had it a moment, and drops the name as it leaves his hands', () => {
  const layer = new BigWordLayer({ home: '#f00', away: '#00f' });
  hold(layer, smith, RUNNER_AFTER_MS - 50);
  expect(label().hidden).toBe(true); // quick hands do not flicker
  layer.update(50, runs(smith));
  expect(label().hidden).toBe(false);
  expect(label().textContent).toBe('Smith');
  layer.update(16, runs(jones));
  expect(label().hidden).toBe(true);
  hold(layer, jones);
  expect(label().textContent).toBe('Jones');
  layer.update(16, runs(null));
  expect(label().hidden).toBe(true);
});
it('leaves his name off while a big word has it, not while someone else is the news, and takes it down for a replay', () => {
  const layer = new BigWordLayer({ home: '#f00', away: '#00f' });
  hold(layer, smith);
  layer.say({ ...word, sub: 'Smith' });
  layer.update(16, runs(smith));
  expect(label().hidden).toBe(true);
  layer.clear();
  hold(layer, smith);
  layer.say({ ...word, slot: 5, sub: 'Brown' });
  layer.update(16, runs(smith));
  expect(label().hidden).toBe(false);
  layer.clear();
  expect(label().hidden).toBe(true);
});
it('keeps his name on screen near the edge, and lets it go with him when the camera is dragged off him', () => {
  const layer = new BigWordLayer({ home: '#f00', away: '#00f' });
  hold(layer, { ...smith, x: 10 });
  expect(label().hidden).toBe(false);
  expect((label().style as unknown as Record<string, string>).translate).toBe('56px 200px');
  for (const x of [-1, 845]) {
    layer.update(16, runs({ ...smith, x }));
    expect(label().hidden, String(x)).toBe(true);
  }
  layer.update(16, runs(smith));
  expect(label().hidden).toBe(false);
});
