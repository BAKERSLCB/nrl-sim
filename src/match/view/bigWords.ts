// src/match/view/bigWords.ts — big words (#1574, after the gridiron fork's HUD): what earns a word
// over the pitch, and what is up. Pure. One big word at a time for the things that change the game, a small
// tag over a man for a few contacts, and nothing for the rest: the picture already shows a step or a kick.
// The words themselves are popups.ts's, so both looks call a moment the same thing.
import type { Side, SimEvent } from '../core/snapshot';
import { popupFor, surnameOf } from './popups';

export interface Word {
  text: string;
  /** big: one at a time, across the top of the pitch. tag: small, over a man. */
  size: 'big' | 'tag';
  /** A second, smaller line under a big word: whose it was. */
  sub?: string;
  /** hot: good news for the coached side (for whoever did it, with nobody coaching). cold: not. */
  tone: 'hot' | 'cold';
  /** The side whose colours the second line wears. */
  side: Side;
  slot: number;
  /** How long it stays, real ms. */
  ms: number;
  /** The ball is still live under it: said smaller. */
  live?: true;
  /** A lower one does not talk over a higher one. */
  rank: number;
}

export const WORD_MS = { big: 1500, score: 2400, tag: 1300 } as const;
/** From this rank up a word keeps its whole time; under it, only its first beat is safe from a smaller one. */
const SCORE_RANK = 9;
const FIRST_BEAT_MS = 700;
/** Any more and nobody is watching the footy. */
export const MOST_TAGS = 2;

type Rule = { good: 'theirs' | 'others'; rank: number; live?: true };
const doer = (rank: number, live?: true): Rule => ({ good: 'theirs', rank, ...(live && { live }) });
const other = (rank: number, live?: true): Rule => ({ good: 'others', rank, ...(live && { live }) });

/** The big words: points, the ball changing hands, the whistle, and a clean break. `good` is who it suits, seen from the side the event names. */
const BIG: Readonly<Record<string, Rule>> = {
  try: doer(SCORE_RANK),
  'field-goal': doer(8),
  'penalty-goal': doer(8),
  'sin-bin': other(8),
  penalty: other(7),
  'held-up': doer(7),
  'tackle:ankle-tap': doer(7, true),
  'tackle:try-saver': doer(7),
  intercept: doer(7, true),
  strip: doer(7, true),
  'charge-down': doer(7, true),
  '40-20': doer(7),
  error: other(6),
  drop: other(6),
  'on-full': other(6),
  'dead-ball:drop-out': other(6),
  'dead-ball:held': other(6),
  'scrum-win:steal': doer(6, true),
  // Named for the tackler who gave it away.
  'six-again': other(6, true),
  'goal-line-stand': doer(6),
  'line-break': doer(5, true),
};

type Suits = Rule['good'];
/** Contacts worth a tag, whoever's they are, and who each suits. */
const TAGS: Readonly<Record<string, Suits>> = {
  'break-tackle': 'theirs', offload: 'theirs', 'big-hit': 'theirs', regather: 'theirs', 'run-down': 'theirs', injury: 'others',
};
/** Worth one only for the coached side: something he called, or can do something about. */
const OWN_TAGS: Readonly<Record<string, Suits>> = {
  'play-comes-off': 'theirs', 'play-falls-apart': 'others', 'play-breaks-down': 'others', gassed: 'others',
};
/** Skills that let down the man they name: a gamble that missed, an offside played on from. */
const TRAIT_AGAINST: ReadonlySet<string> = new Set(['gamble', 'advantage']);

/** popups.ts shouts in capitals; the big word's are the stylesheet's, and a tag is quieter without them. */
const sentence = (s: string): string => s.charAt(0) + s.slice(1).toLowerCase();
const otherSide = (s: Side): Side => (s === 'home' ? 'away' : 'home');

/**
 * What an event says in this look, or null: most say nothing. `mine`: the coached side. `carrier`: who has
 * the ball, for the one skill (Wrecking Ball) the sim reports on the man who was run over by it.
 */
export function wordFor(e: SimEvent, sameTick?: readonly SimEvent[], mine?: Side, carrier?: { side: Side; slot: number } | null): Word | null {
  if (e.side === undefined || e.slot === undefined) return null;
  const p = popupFor(e, sameTick);
  if (!p) return null;
  const { side, slot } = e;
  const tone = (suits: Side): Word['tone'] => (mine === undefined || suits === mine ? 'hot' : 'cold');
  const tag = (text: string, good: Suits, rank: number, on: { side: Side; slot: number } = { side, slot }): Word =>
    ({ text, size: 'tag', tone: tone(good === 'theirs' ? on.side : otherSide(on.side)), side: on.side, slot: on.slot, rank, ms: WORD_MS.tag });
  const rule = BIG[`${e.kind}:${e.detail}`] ?? BIG[e.kind];
  if (rule) {
    const missed = e.detail === 'missed';
    // A missed shot is good news for the other mob.
    const suits = (rule.good === 'theirs') === missed ? otherSide(side) : side;
    // A held-up names the first man in, and its skill can be the second's: leave the skill off.
    const sub = [surnameOf(e.player), e.kind === 'held-up' ? undefined : e.trait].filter(Boolean).join(' · ');
    return {
      text: sentence(p.word), size: 'big', tone: tone(suits), side, slot, rank: rule.rank,
      ms: rule.rank >= SCORE_RANK ? WORD_MS.score : WORD_MS.big,
      ...(sub && { sub }), ...(rule.live && { live: true as const }),
    };
  }
  // A skill by its own name, where the old look put it on a third line.
  if (e.trait && e.kind === 'tackle') return carrier && carrier.side !== side ? tag(e.trait, 'theirs', 4, carrier) : null;
  if (e.trait) return tag(e.trait, TRAIT_AGAINST.has(e.kind) ? 'others' : 'theirs', 4);
  const good = TAGS[e.kind] ?? (side === mine ? OWN_TAGS[e.kind] : undefined);
  return good ? tag(sentence(p.word), good, 2) : null;
}

/** A coach's call that paid off, when the chip over COACH did not say so: its result (callResultText), over the man who made it count. */
export function paidWord(result: string, side: Side, slot: number): Word {
  return { text: result, size: 'tag', tone: 'hot', side, slot, rank: 3, ms: WORD_MS.big };
}

/** What is up, on real time. Give it each word as it happens and the ms since the last frame. */
export class WordBoard {
  big: { word: Word; age: number } | null = null;
  readonly tags: { word: Word; age: number }[] = [];

  say(word: Word): void {
    if (word.size === 'big') {
      const up = this.big;
      // Two of a kind at once (a man binned from each side): the sim tells the offender's first, and his is the news.
      if (up && up.age === 0 && word.rank === up.word.rank) return;
      if (up && word.rank < up.word.rank && (up.word.rank >= SCORE_RANK || up.age < FIRST_BEAT_MS)) return;
      this.big = { word, age: 0 };
      return;
    }
    // One a man, the better of two on him; the oldest makes way for a third.
    const his = this.tags.findIndex((t) => t.word.side === word.side && t.word.slot === word.slot);
    if (his >= 0) {
      const had = this.tags[his]!;
      if (had.age === 0 && had.word.rank > word.rank) return;
      this.tags.splice(his, 1);
    }
    if (this.tags.length >= MOST_TAGS) this.tags.shift();
    this.tags.push({ word, age: 0 });
  }

  advance(ms: number): void {
    if (this.big && (this.big.age += ms) >= this.big.word.ms) this.big = null;
    for (let i = this.tags.length - 1; i >= 0; i--) {
      const t = this.tags[i]!;
      if ((t.age += ms) >= t.word.ms) this.tags.splice(i, 1);
    }
  }

  clear(): void {
    this.big = null;
    this.tags.length = 0;
  }
}
