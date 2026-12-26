// Browser exercise of the actual cap sync output. No external requests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve('android/app/src/main/assets/public');
assert.equal(readFileSync(resolve(root, 'android-profile.txt'), 'utf8'), 'closed');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
try {
  for (const suffix of ['', '?commercial=1', '?labs=1&e2e#lab', '?labs=1&e2e#artlab']) {
    const ctx = await browser.newContext({
      viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
    });
    const external = [];
    await ctx.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin !== 'https://localhost') {
        external.push(u.origin);
        return route.abort();
      }
      const path = resolve(root, u.pathname === '/' ? 'index.html' : '.' + u.pathname);
      return path.startsWith(root + sep) ? route.fulfill({ path }) : route.abort();
    });
    if (suffix) await ctx.addInitScript(() => {
      localStorage.setItem('nrl-sim-dev-settings-unlocked', '1');
      localStorage.setItem('nrl-sim-labs', JSON.stringify({
        visible: true, on: { experiments: true }, hintsSeen: [], fieldLength: 60,
        overrides: { 'open-screens': true }, testCareer: { preset: 'short-run', fresh: true, from: 1 },
      }));
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => {
      // Browser lacks the native Capacitor App back-button implementation.
      if (e.message !== 'Not implemented on web.') errors.push(e.message);
    });
    await page.goto('https://localhost/' + suffix);
    await page.locator('[data-nrl-settings], [data-nrl-prologue-start]').first().waitFor();
    assert.equal(await page.locator('[data-nrl-prologue-start], [data-nrl-full-game]').count(), 0,
      'a development-only commercial override must never open the mock store');
    if (await page.locator('[data-nrl-back]').count()) await page.locator('[data-nrl-back]').click();
    const logo = page.locator('.nrl-title-brand > :first-child');
    await logo.waitFor();
    const started = Date.now();
    for (let i = 0; i < 5; i++) await logo.tap();
    assert.ok(Date.now() - started < 2000, 'gesture must fit the unlock window');
    await page.locator('[data-nrl-settings]').first().tap();
    await page.locator('[data-privacy-link]').first().waitFor();
    const body = await page.locator('body').innerText();
    assert.match(body, /support/i);
    assert.match(body, /build /i);
    assert.doesNotMatch(body, /developer settings|test career|all platforms|test purchase/i);
    assert.equal(await page.locator('[data-nrl-paywall-buy], [data-share-ask], [data-nrl-full-game]').count(), 0);
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(k =>
      k.startsWith('nrl-sim-entitlements-') || k.startsWith('nrl-sim-devtest:'))), []);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log(suffix || 'clean install', body.replaceAll('\n', ' '));
    if (process.env.E2E_OUT) await page.screenshot({ path: resolve(process.env.E2E_OUT, suffix.split('#')[1] ?? (suffix ? 'commercial' : 'clean')) + '.png' });
    await ctx.close();
  }
} finally {
  await browser.close();
}
