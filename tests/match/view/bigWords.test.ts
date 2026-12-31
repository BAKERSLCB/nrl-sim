import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../../../src/match/core/snapshot';
import { HALF_BREAK } from '../../../src/match/view/lineBreak';
import { MOST_TAGS, WORD_MS, WordBoard, wordFor, type Word } from '../../../src/match/view/bigWords';

const ev = (kind: string, over: Partial<SimEvent> = {}): SimEvent =>
  ({ tick: 1, kind, text: '', side: 'home', slot: 3, player: 'Cruz Goalby', ...over }) as SimEvent;
const word = (over: Partial<Word>): Word =>
  ({ text: 'x', size: 'big', tone: 'hot', side: 'home', slot: 0, ms: WORD_MS.big, rank: 5, ...over });

describe('what earns a word', () => {
  it('says a try big, longest and over everything, with whose it was', () => {
    expect(wordFor(ev('try'), [], 'home')).toMatchObject({ text: 'Try!', size: 'big', tone: 'hot', sub: 'Goalby', ms: WORD_MS.score, rank: 9 });
  });
  it('colours by who it suits, not by what it is', () => {
    expect(wordFor(ev('try'), [], 'away')!.tone).toBe('cold');
    // The man named gave these away.
    for (const kind of ['error', 'penalty', 'sin-bin', 'six-again']) {
      expect(wordFor(ev(kind), [], 'home')!.tone, kind).toBe('cold');
      expect(wordFor(ev(kind), [], 'away')!.tone, kind).toBe('hot');
    }
  });
  it('turns a missed shot round: bad for the kicker, good for the other mob', () => {
    for (const kind of ['field-goal', 'penalty-goal']) {
      expect(wordFor(ev(kind), [], 'home')!.tone, kind).toBe('hot');
      expect(wordFor(ev(kind, { detail: 'missed' }), [], 'home')!.tone, kind).toBe('cold');
      expect(wordFor(ev(kind, { detail: 'missed' }), [], 'away')!.tone, kind).toBe('hot');
    }
  });
  it('tags your own bad luck cold, and theirs hot', () => {
    expect(wordFor(ev('injury'), [], 'home')).toMatchObject({ size: 'tag', tone: 'cold' });
    expect(wordFor(ev('injury'), [], 'away')!.tone).toBe('hot');
    for (const kind of ['gassed', 'play-falls-apart', 'play-breaks-down']) {
      expect(wordFor(ev(kind), [], 'home'), kind).toMatchObject({ size: 'tag', tone: 'cold' });
      expect(wordFor(ev(kind), [], 'away'), kind).toBeNull();
    }
    expect(wordFor(ev('play-comes-off'), [], 'home')!.tone).toBe('hot');
    expect(wordFor(ev('gamble', { trait: 'Gambler I' }), [], 'home')!.tone).toBe('cold');
  });
  it('puts Wrecking Ball over the man who has it, not the tackler he ran over', () => {
    const e = ev('tackle', { side: 'away', slot: 7, trait: 'Wrecking Ball II' });
    expect(wordFor(e, [], 'home', { side: 'home', slot: 2 })).toMatchObject({ text: 'Wrecking Ball II', tone: 'hot', side: 'home', slot: 2 });
    expect(wordFor(e, [], 'home', null)).toBeNull();
  });
  it('leaves the skill off a held-up, which names the first man in', () => {
    expect(wordFor(ev('held-up', { trait: 'Brick Wall II' }), [], 'home')!.sub).toBe('Goalby');
  });
  it('is always hot with nobody coaching', () => {
    expect(wordFor(ev('strip'), [])!.tone).toBe('hot');
  });
  it('says a clean break and leaves a half break alone', () => {
    expect(wordFor(ev('line-break'), [], 'home')).toMatchObject({ text: 'Line break!', live: true });
    expect(wordFor(ev('line-break', { detail: HALF_BREAK }), [], 'home')).toBeNull();
  });
  it('puts a skill on the name line of a big word, and in a tag on its own', () => {
    expect(wordFor(ev('strip', { trait: 'Pickpocket III' }), [], 'home')).toMatchObject({ size: 'big', sub: 'Goalby · Pickpocket III' });
    expect(wordFor(ev('big-hit', { trait: 'Hitman I' }), [], 'home')).toMatchObject({ size: 'tag', text: 'Hitman I' });
  });
  it('tags a bust and a big hit for either side', () => {
    for (const kind of ['break-tackle', 'big-hit']) {
      expect(wordFor(ev(kind), [], 'home')!.size, kind).toBe('tag');
      expect(wordFor(ev(kind), [], 'away')!.size, kind).toBe('tag');
    }
  });
  it('tags an offload over the man who got it away, whoever he plays for (Leon asked for it back)', () => {
    expect(wordFor(ev('offload'), [], 'home')).toMatchObject({ text: 'Offload!', size: 'tag', tone: 'hot', side: 'home', slot: 3 });
    expect(wordFor(ev('offload'), [], 'away')).toMatchObject({ text: 'Offload!', size: 'tag', tone: 'cold' });
  });
  it('stays quiet for what the picture already shows', () => {
    for (const kind of ['step', 'fend', 'dart', 'kick', 'scrum', 'touch', 'conversion', 'interchange', 'tackle', 'quick-tap', 'penalty-choice']) {
      expect(wordFor(ev(kind), [], 'home'), kind).toBeNull();
    }
  });
  it('says nothing for an event with nobody on it', () => {
    const { slot: _, ...nobody } = ev('try');
    expect(wordFor(nobody as SimEvent, [], 'home')).toBeNull();
  });
});

describe('what is up', () => {
  it('holds one big word: the newest, unless it would talk over a bigger one', () => {
    const b = new WordBoard();
    const tryWord = word({ text: 'Try!', rank: 9, ms: WORD_MS.score });
    b.say(word({ text: 'Line break!' }));
    b.say(tryWord);
    expect(b.big!.word).toBe(tryWord);
    b.advance(WORD_MS.score - 1);
    b.say(word({ text: 'Knock-on!', rank: 6 }));
    expect(b.big!.word).toBe(tryWord);
    b.advance(1);
    expect(b.big).toBeNull();
  });
  it('gives any word its first beat before a smaller one takes over', () => {
    const b = new WordBoard();
    b.say(word({ text: 'Strip!', rank: 7 }));
    b.say(word({ text: 'Line break!', rank: 5 }));
    expect(b.big!.word.text).toBe('Strip!');
    b.advance(700);
    b.say(word({ text: 'Line break!', rank: 5 }));
    expect(b.big!.word.text).toBe('Line break!');
  });
  it('keeps the sin bin over the penalty it came with, whichever is told first', () => {
    for (const order of [['penalty', 'sin-bin'], ['sin-bin', 'penalty']]) {
      const b = new WordBoard();
      const evs = order.map((k) => ev(k));
      for (const e of evs) { const w = wordFor(e, evs, 'home'); if (w) b.say(w); }
      expect(b.big!.word.text).toBe('Sin bin!');
    }
  });
  it('keeps the offender up when a scuffle bins a man from each side', () => {
    const b = new WordBoard();
    const evs = [ev('sin-bin'), ev('sin-bin', { side: 'away', player: 'Dane Addison' }), ev('penalty')];
    for (const e of evs) b.say(wordFor(e, evs, 'home')!);
    expect(b.big!.word).toMatchObject({ text: 'Sin bin!', sub: 'Goalby', tone: 'cold' });
  });
  it('holds two tags at most and one a man', () => {
    const b = new WordBoard();
    for (const slot of [1, 2, 3]) b.say(word({ size: 'tag', slot }));
    expect(b.tags.map((t) => t.word.slot)).toEqual([2, 3]);
    expect(b.tags).toHaveLength(MOST_TAGS);
    b.advance(10);
    b.say(word({ size: 'tag', slot: 3, text: 'new' }));
    expect(b.tags.filter((t) => t.word.slot === 3).map((t) => t.word.text)).toEqual(['new']);
  });
  it('drops the lot on a rewind', () => {
    const b = new WordBoard();
    b.say(word({})); b.say(word({ size: 'tag' })); b.clear();
    expect(b.big).toBeNull();
    expect(b.tags).toHaveLength(0);
  });
});
