// src/match/view/bigWordLayer.ts — draws bigWords.ts over the pitch, in DOM: crisp at any zoom, and under
// the score bug, the banner and the buttons. The big word has one home, the clear strip beside the score
// bug, and leaves it for the foot of the pitch only when the ball is up there; a tag rides over its man.
// Whoever has the ball wears his surname under his boots.
import type { Side } from '../core/snapshot';
import { el, getRoot } from '../../ui/dom';
import { MOST_TAGS, WordBoard, type Word } from './bigWords';

export interface WordFrame {
  /** Where a man's head is, CSS px in the window; null when he is not drawn. */
  head(side: Side, slot: number): { x: number; y: number } | null;
  /** What the big word must not cover (the ball and whoever has it), CSS px. */
  keepClear: readonly { left: number; top: number; width: number; height: number }[];
  /** Who has the ball, and the spot under his boots, CSS px; null in the air, in a replay or with the match stopped. */
  runner: { side: Side; slot: number; name: string; x: number; y: number } | null;
}

const STYLE_ID = 'nrl-big-words-style';
/** A tag's middle stays this far from each side of the window, CSS px, and its foot this far below the top. */
const SIDE_ROOM = 56;
const TOP_ROOM = 124;
/** A frame that took longer than this (a load, a phone waking) does not eat a word nobody has seen, ms. */
const LONGEST_FRAME = 100;
/** He has had the ball this long before his name comes up, real ms: quick hands do not flicker. */
export const RUNNER_AFTER_MS = 300;

export class BigWordLayer {
  private readonly board = new WordBoard();
  private readonly strong = el('strong');
  private readonly sub = el('span');
  private readonly big = el('div', { class: 'nrl-bw-big' }, this.strong, this.sub);
  private readonly tagEls = Array.from({ length: MOST_TAGS }, () => el('div', { class: 'nrl-bw-tag' }));
  private readonly runner = el('div', { class: 'nrl-bw-runner' });
  private readonly root = el('div', { class: 'nrl-bw', attrs: { 'aria-hidden': 'true' } }, this.runner, ...this.tagEls, this.big);
  private shownBig: Word | null = null;
  /** Whose name is due, and how long he has had the ball, real ms. */
  private has: { who: string; ms: number } | null = null;
  private readonly shownTags: (Word | null)[] = this.tagEls.map(() => null);

  constructor(colours: Readonly<Record<Side, string>>) {
    ensureStyle();
    this.big.hidden = true;
    this.runner.hidden = true;
    for (const t of this.tagEls) t.hidden = true;
    this.root.style.setProperty('--home', colours.home);
    this.root.style.setProperty('--away', colours.away);
    getRoot().append(this.root);
  }

  /** A big word is up, or about to be. */
  get saying(): boolean { return !!this.board.big; }

  say(word: Word): void { this.board.say(word); }

  update(deltaMs: number, frame: WordFrame): void {
    this.board.advance(Math.min(deltaMs, LONGEST_FRAME));
    const word = this.board.big?.word ?? null;
    if (word !== this.shownBig) {
      this.shownBig = word;
      this.big.hidden = !word;
      if (word) {
        this.strong.textContent = word.text;
        this.big.style.setProperty('--n', String(word.text.length));
        this.sub.textContent = word.sub ?? '';
        this.sub.hidden = !word.sub;
        this.big.dataset.tone = word.tone;
        this.big.dataset.side = word.side;
        this.big.toggleAttribute('data-live', !!word.live);
        this.big.removeAttribute('data-low');
        // Measured at its own size, not the slam's. Placed once, as it lands: a word that moves about is worse than one in the way.
        this.big.style.animation = 'none';
        const box = this.big.getBoundingClientRect();
        this.big.toggleAttribute('data-low', frame.keepClear.some((k) =>
          k.left < box.right && k.left + k.width > box.left && k.top < box.bottom && k.top + k.height > box.top));
        slam(this.big);
      }
    }
    const up = this.board.tags.map((t) => t.word);
    this.shownTags.forEach((shown, i) => {
      if (!shown || up.includes(shown)) return;
      this.shownTags[i] = null;
      this.tagEls[i]!.hidden = true;
    });
    for (const w of up) {
      let i = this.shownTags.indexOf(w);
      const fresh = i < 0;
      if (fresh) i = this.shownTags.indexOf(null);
      if (i < 0) continue;
      const node = this.tagEls[i]!;
      this.shownTags[i] = w;
      const at = frame.head(w.side, w.slot);
      node.hidden = !at;
      if (fresh) {
        node.textContent = w.text;
        node.dataset.tone = w.tone;
      }
      if (!at) continue;
      const x = Math.max(SIDE_ROOM, Math.min(window.innerWidth - SIDE_ROOM, at.x));
      node.style.translate = `${Math.round(x)}px ${Math.round(Math.max(TOP_ROOM, at.y))}px`;
      if (fresh) slam(node);
    }
    this.nameRunner(deltaMs, frame.runner);
  }

  private nameRunner(deltaMs: number, r: WordFrame['runner']): void {
    const who = r && `${r.side}${r.slot} ${r.name}`;
    if (!who) this.has = null;
    else if (this.has?.who === who) this.has.ms += Math.min(deltaMs, LONGEST_FRAME);
    else this.has = { who, ms: 0 };
    // A big word about him has his name under it already.
    const big = this.board.big?.word;
    const said = !!big?.sub && big.side === r?.side && big.slot === r?.slot;
    // Dragged out of the picture, he takes his name with him.
    const seen = !!r && r.x >= 0 && r.x <= window.innerWidth;
    const up = seen && !said && this.has!.ms >= RUNNER_AFTER_MS;
    this.runner.hidden = !up;
    if (!up) return;
    if (this.runner.textContent !== r.name) this.runner.textContent = r.name;
    this.runner.style.translate = `${Math.round(Math.max(SIDE_ROOM, Math.min(window.innerWidth - SIDE_ROOM, r.x)))}px ${Math.round(r.y)}px`;
  }

  /** Drop every word: a replay must not keep the live match's on the rewound picture. */
  clear(): void {
    this.board.clear();
    this.shownBig = null;
    this.has = null;
    this.big.hidden = true;
    this.runner.hidden = true;
    this.shownTags.fill(null);
    for (const t of this.tagEls) t.hidden = true;
  }

  destroy(): void { this.root.remove(); }
}

/** Start the arrival again on a node that is already up. */
function slam(node: HTMLElement): void {
  node.style.animation = 'none';
  void node.offsetWidth;
  node.style.animation = '';
}

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.append(style);
}

const CSS = `
.nrl-bw { position: fixed; inset: 0; z-index: 14; overflow: hidden; pointer-events: none; --bw-ink: #05070d; --bw-hot: #ff6b1a; --bw-cold: #4a7cb8; }
.nrl-bw [hidden] { display: none; }
.nrl-bw { --bw-l: calc(max(var(--nrl-mo-score-right, 308px), 12px) + 14px); --bw-r: calc(14px + var(--nrl-safe-r, 0px)); --bw-w: calc(100vw - var(--bw-l) - var(--bw-r)); }
.nrl-bw-big { position: absolute; left: calc(var(--bw-l) + var(--bw-w) / 2); top: calc(14px + var(--nrl-safe-t, 0px)); translate: -50% 0; width: max-content; display: flex; flex-direction: column; align-items: center; animation: nrl-bw-slam 300ms var(--nrl-ease-out, ease-out) backwards; }
.nrl-bw-big[data-low] { left: 50%; top: auto; bottom: calc(76px + var(--nrl-safe-b, 0px)); }
.nrl-bw-big strong { --under: var(--bw-hot); color: #fff; font: 400 min(var(--bw-size), calc(var(--bw-w) / (var(--n) * 0.74)))/1 "Archivo Black", "Arial Black", sans-serif; text-transform: uppercase; letter-spacing: -0.045em; white-space: nowrap; transform: skew(-9deg) rotate(-3deg); -webkit-text-stroke: 0.15em var(--bw-ink); paint-order: stroke fill; text-shadow: 0 0.075em var(--under), 0 0.13em var(--bw-ink), 0.03em 0.12em var(--bw-ink), -0.03em 0.12em var(--bw-ink); }
.nrl-bw-big { --bw-size: clamp(38px, 13.5vh, 64px); }
.nrl-bw-big[data-live] { --bw-size: clamp(32px, 11vh, 50px); }
.nrl-bw-big[data-tone="cold"] strong { --under: var(--bw-cold); color: #dfe6f2; }
.nrl-bw-big span { margin-top: 8px; padding: 3px 12px 4px; background: var(--bw-ink); border-radius: 5px; border-bottom: 3px solid var(--home); color: #fff; font: 600 1rem/1.2 "Oswald", "Arial Narrow", sans-serif; transform: rotate(-3deg); }
.nrl-bw-big[data-side="away"] span { border-bottom-color: var(--away); }
.nrl-bw-tag { position: absolute; left: 0; top: 0; width: max-content; transform: translate(-50%, -100%); padding: 2px 9px 3px; border-radius: 7px; background: #ffd23d; color: #0b1220; font: 700 0.875rem/18px "Oswald", "Arial Narrow", sans-serif; letter-spacing: 0.02em; box-shadow: 0 0 0 2px var(--bw-ink), 0 3px 0 2px var(--bw-ink); animation: nrl-bw-pop 220ms var(--nrl-ease-out, ease-out) backwards; }
.nrl-bw-tag[data-tone="cold"] { background: #cfdcee; }
.nrl-bw-runner { position: absolute; left: 0; top: 0; width: max-content; transform: translate(-50%, 0); color: #fff; font: 600 0.8125rem/1.2 "Oswald", "Arial Narrow", sans-serif; letter-spacing: 0.01em; white-space: nowrap; -webkit-text-stroke: 4px var(--bw-ink); paint-order: stroke fill; }
@keyframes nrl-bw-slam { from { opacity: 0; transform: scale(1.7); } 55% { opacity: 1; transform: scale(0.96); } }
@keyframes nrl-bw-pop { from { opacity: 0; transform: translate(-50%, -60%) scale(0.7); } }
/* The tray and the cards are what a coach is reading: the words wait behind them. */
#ui-root:has(.nrl-mo-tray-open, .nrl-mo-plan, .nrl-mo-sheet, .nrl-mo-ft) .nrl-bw { visibility: hidden; }
@media (prefers-reduced-motion: reduce) { .nrl-bw * { animation: none !important; } }
`;
