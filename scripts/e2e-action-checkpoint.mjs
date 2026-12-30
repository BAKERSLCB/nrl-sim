// VITE_E2E_ADVANCE_PROBE=1 npx vite build && node scripts/e2e-action-checkpoint.mjs
// For the Android bundle, also set NRL_NATIVE=1 on the build and pass --android.
// For the launch story, build with VITE_COMMERCIAL=1 VITE_APP_ENV=android-test (the
// private demo, no store key) and add --finals.
// Chromium tests the packaged JS and offline recovery, not OS force-stop.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { BASE, confirmStartingLeague, openDecisionsFromInbox, openNav, toGrounds, waitForClubForm } from './e2e-webkit/common.mjs';

const android = process.argv.includes('--android');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const slot = 'nrl-sim-save-slot-1';
async function offline(storageState) {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', serviceWorkers: 'block', storageState,
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(BASE).origin) return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname;
    return route.fulfill({ path: join(process.env.DIST ?? 'dist', file) }).catch(() => route.abort());
  });
  await context.setOffline(true);
  return context;
}

function read(s) {
  const f = s.facilities.find(f => f.defId === 'trainingPaddock'), player = s.squad[0];
  return {
    week: s.week, money: s.money, level: f.level, spend: f.constructionSpend,
    books: s.finance.at(-1).facilities, points: player.unspentPoints,
    total: Object.values(player.stats).reduce((a, b) => a + b, 0), morale: player.morale,
    pending: s.eventDeck.pending.map(x => x.id),
  };
}

async function reopen(bytes, expected, failure) {
  const cold = await offline(bytes);
  const page = await cold.newPage();
  if (failure) await page.addInitScript(({ slot, failure }) => {
    const method = failure === 'quota' ? 'setItem' : 'getItem';
    const target = failure === 'quota' ? slot : 'nrl-sim-save-meta-1';
    const original = Storage.prototype[method];
    Storage.prototype[method] = function (...args) {
      if (args[0] === target) {
        Storage.prototype[method] = original;
        throw Error(failure);
      }
      return original.apply(this, args);
    };
  }, { slot, failure });
  await page.goto(BASE);
  if (failure) {
    const retry = page.getByRole('button', { name: 'Retry recovery' });
    await retry.waitFor();
    assert.equal(await page.locator('[data-nrl-continue-1]').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Use local save' }).count(), 0);
    await retry.tap();
  }
  await page.locator('[data-nrl-continue-1]').tap();
  await page.locator('.nrl-dock').waitFor();
  assert.deepEqual(read(await page.evaluate(() => window.__nrlState())), expected);
  await cold.close();
}

async function career() {
  const context = await offline();
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('nrlsim.iosInstallHintShown', '1'));
  const tap = selector => page.locator(selector).first().tap();
  const check = async () => {
    await page.locator('[data-action-checkpoint]').waitFor({ state: 'detached' });
    const state = read(await page.evaluate(() => window.__nrlState()));
    assert.deepEqual(read(await page.evaluate(k => JSON.parse(localStorage.getItem(k)), slot)), state);
    return state;
  };

  await page.goto(BASE);
  await waitForClubForm(page);
  await tap('[data-nrl-start]');
  await confirmStartingLeague(page);
  await tap('[data-expansion-work]');
  await toGrounds(page);
  await openNav(page, 'build');
  await tap('[data-build-card="trainingPaddock"]');
  await tap('[data-place-facility="trainingPaddock"]');
  await tap('.nrl-placebar:not([hidden]) [data-place-go]');
  await page.locator('.nrl-placebar:not([hidden])').waitFor({ state: 'detached' });
  assert.equal((await check()).level, 1);

  // Set up the disposable fixture and save it once before the test starts.
  await page.evaluate(() => {
    const s = window.__nrlState();
    s.money = 31100;
    s.squad[0].unspentPoints = 3;
    s.squad[0].morale = 50;
    if (!window.__nrlShowCard('twinTrial')) throw Error('Missing twins decision');
    const event = window.__nrlState().eventDeck.pending.find(e => e.cardId === 'twinTrial');
    event.subjectId = s.squad[0].id;
    event.subjectName = s.squad[0].name;
  });
  await page.reload();
  await tap('[data-nrl-continue-1]');
  await page.locator('.nrl-dock').waitFor();
  await toGrounds(page);
  await page.waitForFunction(() => window.__nrlGame?.scene.isActive('Grounds'));
  const original = await check();
  const baseline = await context.storageState();
  const pos = await page.evaluate(() => {
    const scene = window.__nrlGame.scene.getScene('Grounds');
    const f = window.__nrlState().facilities.find(f => f.defId === 'trainingPaddock');
    const t = scene.cellToWorld(f.x + 1.5, f.y + 1.5);
    const c = scene.cameras.main, r = scene.game.canvas.getBoundingClientRect();
    return [
      r.left + (c.centerX + (t.x - c.midPoint.x) * c.zoom) * r.width / scene.scale.width,
      r.top + (c.centerY + (t.y - c.midPoint.y) * c.zoom) * r.height / scene.scale.height,
    ];
  });
  await page.touchscreen.tap(...pos);
  if (android) await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[0] === 'actions' && args[1] === 'readwrite') {
        IDBDatabase.prototype.transaction = transaction;
        throw Error('Failed device copy');
      }
      return transaction.apply(this, args);
    };
  });
  await tap('.nrl-facility-upgrade');
  if (android) await page.getByRole('button', { name: 'Retry device save' }).tap();
  const upgraded = await check();
  assert.deepEqual(upgraded, { ...original, money: 15100, level: 2, spend: 24000, books: -24000 });
  await tap('.nrl-facility-close');
  await openNav(page, 'squad');
  await page.getByRole('button', { name: /^Spend stat points/ }).tap();
  for (let i = 1; i <= 3; i++) {
    await tap('[data-spend-to]:not([disabled])');
    assert.deepEqual(await check(), { ...upgraded, points: 3 - i, total: original.total + i });
  }
  await toGrounds(page);
  await openDecisionsFromInbox(page);
  await tap('[data-event-choice="0"]');
  const after = await check();
  assert.deepEqual(after, { ...upgraded, points: 0, total: original.total + 3, morale: 56, pending: [] });

  // Snapshot while still foregrounded, before a pagehide or background save.
  const capture = await context.storageState({ indexedDB: android });
  await reopen(capture, after);
  if (android) {
    capture.origins[0].localStorage = baseline.origins[0].localStorage;
    await reopen(capture, after);
    await reopen(capture, after, 'quota');
    await reopen(capture, after, 'metadata');
  }
  console.log('Offline Continue passed', { android, after });
}

async function finals() {
  const key = 'nrl-sim-finals:' + slot;
  const context = await offline();
  const page = await context.newPage();
  const start = '[data-nrl-prologue-start]';
  const guide = page.locator('[data-nrl-finals-guide]:not([hidden])');
  const saving = page.locator('[data-action-checkpoint]');
  await page.goto(BASE);
  await page.locator(start).tap();
  await guide.getByRole('button', { name: 'Keep Nash' }).tap();
  await guide.getByRole('button', { name: /Answer/ }).tap();

  // Give a disposable story player two points. Fail the first attempt read
  // after local acceptance, then simulate an engine ignoring strict mode.
  const before = await page.evaluate(() => {
    const s = window.__nrlState();
    const p = s.squad.find(p => p.name === 'Jarrah Ironbark');
    p.unspentPoints = 2;
    const read = Storage.prototype.getItem, write = Storage.prototype.setItem;
    let committed = false;
    Storage.prototype.setItem = function (...args) {
      write.apply(this, args);
      if (args[0] === 'nrl-sim-finals:nrl-sim-save-slot-1') committed = true;
    };
    Storage.prototype.getItem = function (...args) {
      if (committed && args[0] === 'nrl-sim-finals:run') {
        Storage.prototype.getItem = read;
        Storage.prototype.setItem = write;
        throw Error('attempt temporarily unavailable');
      }
      return read.apply(this, args);
    };
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[0] === 'actions' && args[1] === 'readwrite') {
        IDBDatabase.prototype.transaction = original;
        return original.call(this, args[0], args[1], { durability: 'relaxed' });
      }
      return original.apply(this, args);
    };
    return { id: p.id, speed: p.stats.speed, reputation: s.reputation };
  });
  await page.locator('[data-event-choice="0"]').tap();
  const retry = page.getByRole('button', { name: 'Retry device save' });
  await retry.tap();
  await retry.waitFor();
  const unconfirmed = await context.storageState({ indexedDB: true });
  assert.equal(unconfirmed.origins[0].indexedDB.find(db => db.name === 'nrl-sim-action-checkpoint')
    .stores.find(store => store.name === 'actions').records.length, 0);
  await retry.tap();
  await saving.waitFor({ state: 'detached' });
  const baseline = await context.storageState();
  await openNav(page, 'squad');
  await page.getByRole('button', { name: /^Spend stat points/ }).tap();
  const spend = page.locator(`[data-spend-to="${before.id}:speed"]`);
  for (const delay of [500, 1000]) {
    // Delay the transaction completion signal, not the player's tap. The
    // modal must still cover controls until strict completion is observed.
    await page.evaluate(() => {
      const original = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (...args) {
        const tx = original.apply(this, args);
        if (args[0] === 'actions' && args[1] === 'readwrite') {
          IDBDatabase.prototype.transaction = original;
          if (tx.durability !== 'strict') throw Error('missing strict durability');
          tx.addEventListener('complete', e => {
            e.stopImmediatePropagation();
            window.releaseCheckpoint = () => tx.oncomplete(e);
          });
        }
        return tx;
      };
    });
    await spend.tap();
    await page.waitForFunction(() => typeof window.releaseCheckpoint === 'function');
    await page.waitForTimeout(delay);
    assert.match(await saving.innerText(), /Saving on this device/);
    await page.evaluate(() => { window.releaseCheckpoint(); delete window.releaseCheckpoint; });
    await saving.waitFor({ state: 'detached' });
    const capture = await context.storageState({ indexedDB: true });
    capture.origins[0].localStorage = baseline.origins[0].localStorage;
    const cold = await offline(capture);
    const reopened = await cold.newPage();
    await reopened.goto(BASE);
    await reopened.locator(start).tap();
    await reopened.locator('.nrl-dock').waitFor();
    const restored = await reopened.evaluate(([key, slot]) => {
      const s = JSON.parse(localStorage.getItem(key));
      const p = s.squad.find(p => p.name === 'Jarrah Ironbark');
      return [p.stats.speed, p.unspentPoints, s.reputation, s.eventDeck.pending.length, localStorage.getItem(slot)];
    }, [key, slot]);
    const spent = delay / 500;
    assert.deepEqual(restored, [before.speed + spent, 2 - spent, before.reputation + 2, 0, null]);
    await cold.close();
  }
  console.log('Offline finals Continue passed');
}

try {
  if (process.argv.includes('--finals')) await finals();
  else await career();
} finally {
  await browser.close();
}
