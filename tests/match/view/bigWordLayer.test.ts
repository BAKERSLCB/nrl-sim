// tests/match/view/bigWordLayer.test.ts — where the big word goes, and that a rewind takes it down.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StubNode, stubDocument } from '../../ui/stubDom';
import { BigWordLayer } from '../../../src/match/view/bigWordLayer';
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
const at = (left: number, top: number) => ({ head: () => null, keepClear: [{ left, top, width: 30, height: 70 }] });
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
