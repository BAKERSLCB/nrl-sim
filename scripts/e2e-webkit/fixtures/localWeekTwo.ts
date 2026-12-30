// A Local club that has played its free Round 1, as the browser's stored keys.
import { writeFileSync } from 'node:fs';
import { __setCommercial } from '../../../src/commercial/flags';
import { setDemoSlot } from '../../../src/commercial/demo';
import { setActiveSlot } from '../../../src/core/save';
import { getState } from '../../../src/core/state';
import { PROLOGUE_KEY } from '../../../src/core/storageKeys';
import { advanceWeeks } from '../../../src/core/time';
import type { Prologue } from '../../../src/prologue/session';
import { registerFixturesSystem } from '../../../src/systems/fixtures';
import { startLeagueCareer } from '../../../src/systems/leagueCareerSetup';

const [destination] = process.argv.slice(2);
if (!destination) throw new Error('Supply a destination path.');
const map = new Map<string, string>();
Object.assign(globalThis, { localStorage: {
  get length() { return map.size; },
  key: (i: number) => [...map.keys()][i] ?? null,
  getItem: (k: string) => map.get(k) ?? null,
  setItem: (k: string, v: string) => { map.set(k, v); },
  removeItem: (k: string) => { map.delete(k); },
} });
__setCommercial(true);
setActiveSlot(1);
setDemoSlot(1);
const prologue: Prologue = {
  id: 'b'.repeat(32), version: 1, coachName: 'Sam', choices: [0, 1, 0, 1, 0],
  result: { scored: 16, conceded: 18, won: false }, answered: true, accepted: true, replay: false,
};
localStorage.setItem(PROLOGUE_KEY, JSON.stringify(prologue));
const career = await startLeagueCareer({ clubName: 'Bandits', groundName: 'The Patch', coachName: 'Sam', seed: 101, prologue });
if (!career.ok) throw new Error(career.message);
registerFixturesSystem();
advanceWeeks(1);
if (getState().week !== 2) throw new Error('Round 1 was not played');
writeFileSync(destination, JSON.stringify([...map]));
