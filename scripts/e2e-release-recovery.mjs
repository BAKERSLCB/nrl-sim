// #1957. Local release smoke check. Never point this at an existing player's browser or a live origin.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { HOST, requireFreePort, startPreview } from './lib/previewServer.mjs';
import { confirmStartingLeague, setupStep } from './e2e-webkit/newClub.mjs';

const port = Number(process.env.E2E_PORT ?? 4236);
const root = 'http://' + HOST + ':' + port + '/';
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
const slot = 'nrl-sim-save-slot-1';
const read = page => page.evaluate(key => localStorage.getItem(key), slot);
const errors = [];
await requireFreePort(port);
const preview = startPreview({ dist: 'dist', port });
let browser;
try {
  await preview.ready;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  await ctx.route('**/*', route => {
    if (route.request().url().startsWith(root)) return route.continue();
    errors.push('Unexpected external request');
    return route.abort();
  });
  const open = async () => {
    const page = await ctx.newPage();
    page.on('pageerror', () => errors.push('Uncaught page error'));
    const response = await page.goto(root);
    assert.equal(response?.status(), 200);
    if (!await page.evaluate(() => navigator.onLine)) assert.ok(response.fromServiceWorker(), 'Offline load missed the service worker');
    const label = await page.locator('[data-nrl-build]').textContent();
    assert.ok(label.endsWith(' ' + sha), 'Stale dist or unexpected title build');
    console.log(label, response.fromServiceWorker() ? 'cached' : 'online');
    return page;
  };
  const first = await open();
  await setupStep(first, 1);
  await first.fill('[data-nrl-clubname]', 'Recovery FC');
  await setupStep(first, 2);
  await first.locator('[data-nrl-start]').tap();
  await confirmStartingLeague(first);
  await first.locator('[data-expansion-work]').tap();
  await first.waitForSelector('.nrl-dock');
  const skip = first.locator('.nrl-tutorial-skip');
  if (await skip.count()) await skip.first().tap();
  await first.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active, null, { timeout: 60000 });
  await first.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.clubName === 'Recovery FC', slot);
  const saved = JSON.parse(await read(first));
  const identity = s => [s.version, s.clubName, s.season, s.week, s.rngSeed, s.money];
  await first.close();
  // A completely unavailable origin must still let this installation resume.
  await ctx.setOffline(true);
  const offline = await open();
  assert.equal(await offline.evaluate(() => navigator.onLine), false);
  assert.deepEqual(identity(JSON.parse(await read(offline))), identity(saved));
  await offline.locator('[data-nrl-continue-1]').tap();
  await offline.waitForSelector('.nrl-dock');
  await offline.locator('.nrl-nav [data-screen="squad"]').tap();
  await offline.waitForSelector('[data-screen-key="squad"]');
  assert.deepEqual(identity(JSON.parse(await read(offline))), identity(saved));
  assert.deepEqual(errors, []);
  console.log('Offline Continue and Squad passed. Same version, club, season, week, seed and funds.');
} finally {
  await browser?.close();
  if (preview.server.exitCode === null) process.kill(-preview.server.pid);
}
