import { readFileSync } from 'node:fs';
import { transformWithEsbuild } from 'vite';
import { afterEach, expect, it, vi } from 'vitest';
import { __setStorage, __unlockSaves, getSlotSummaries, loadCareer, setActiveSlot } from '../../src/core/save';
import { installLocks } from '../helpers/writerLocks';
import { acquireSlotWriterSession, canWriteSlot, releaseSlotWriterSession } from '../../src/core/storage/writerSession';
import { leagueSlotState } from '../helpers/leagueSlot';
import { liveMatchKey, slotKey } from '../../src/core/storageKeys';

afterEach(() => { __setStorage(null); vi.restoreAllMocks(); });

it.each([
  { dev: false, privateSlot: false },
  { dev: true, privateSlot: false },
  { dev: true, privateSlot: true },
])('the boot Continue loop protects a rejected save (dev=$dev, private=$privateSlot) (#522, #1679)', async ({ dev, privateSlot }) => {
  installLocks();
  const bytes = new Map([[slotKey(1), JSON.stringify(await leagueSlotState('Continue'))], [liveMatchKey(1), 'parked match original']]);
  __setStorage({ getItem: k => bytes.get(k) ?? null, setItem: (k, v) => { bytes.set(k, v); }, removeItem: k => { bytes.delete(k); } });
  __unlockSaves(); setActiveSlot(1);
  expect(getSlotSummaries()[0].status).toBe('ok');
  const reachedRecovery = new Error('recovery shown');
  const privateCareer = { ready: vi.fn(() => true), abort: vi.fn() };
  const remove = vi.fn();
  const showLeagueLoading = vi.fn(() => ({ remove }));
  const showTitleFlow = vi.fn().mockImplementationOnce(async () => {
    // Another tab/storage change after the title offered Continue.
    bytes.set(slotKey(1), '{rejected after Continue');
    expect(await acquireSlotWriterSession(1, null)).toBe('acquired');
    return { mode: 'continue', privateCareer: privateSlot ? privateCareer : undefined };
  }).mockImplementationOnce(async () => {
    expect(canWriteSlot(1, null)).toBe(false);
    expect(remove).toHaveBeenCalledOnce();
    throw reachedRecovery;
  });
  const startErrorReporting = vi.fn(); const defaults = vi.fn(); const clearLiveMatch = vi.fn(); const loadState = vi.fn(); const preparePack = vi.fn();
  const warmInitialGroundsArt = vi.fn(() => vi.fn());
  // Execute the real boot section in isolation: importing main itself would boot
  // Phaser and register every system. No copy of the guard under test lives here.
  const main = readFileSync(new URL('../../src/main.ts', import.meta.url), 'utf8');
  const section = main.slice(main.indexOf('  const firstTitle = playtest'), main.indexOf('  if (getState().league.clubs.length === 0)'));
  // new Function runs a script. Apply Vite's build flag before evaluating
  // the excerpt so it contains no module-only import.meta expression.
  const { code } = await transformWithEsbuild(
    `async function bootSection() { const playtest = null; const uiRoot = {}; ${section} }`,
    'bootSection.ts', { target: 'es2020', define: { 'import.meta.env.DEV': String(dev) } },
  );
  const readCareer = vi.fn(loadCareer);
  const dependencies = { canAskToShare: () => false, askToShareStats: vi.fn(), showTitleFlow, showLeagueLoading, nextFrame: vi.fn(), document: { hidden: false },
    warmInitialGroundsArt, startErrorReporting, loadCareer: readCareer, createNewGame: defaults,
    clearLiveMatch, loadState, preparePack, releaseSlotWriterSession };
  const run = new Function(...Object.keys(dependencies), `${code}\nreturn bootSection();`);
  const result = run(...Object.values(dependencies));
  if (privateSlot) {
    await expect(result).resolves.toBeUndefined();
    expect(privateCareer.ready).toHaveBeenCalledOnce();
    expect(privateCareer.abort).toHaveBeenCalledOnce();
    expect(showTitleFlow).toHaveBeenCalledOnce();
  } else {
    await expect(result).rejects.toBe(reachedRecovery);
    expect(showTitleFlow).toHaveBeenCalledTimes(2);
  }
  expect(readCareer).toHaveBeenCalledOnce();
  expect(showLeagueLoading).toHaveBeenCalledWith(expect.anything(), 'continue');
  expect(defaults).not.toHaveBeenCalled(); expect(loadState).not.toHaveBeenCalled(); expect(clearLiveMatch).not.toHaveBeenCalled(); expect(preparePack).not.toHaveBeenCalled();
  expect(bytes.get(slotKey(1))).toBe('{rejected after Continue');
  expect(bytes.get(liveMatchKey(1))).toBe('parked match original');
  expect(getSlotSummaries()[0].status).toBe('corrupt');
});
