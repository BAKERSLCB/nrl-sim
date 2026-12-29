// Browser smoke test of the actual synced assets. No Apple account or live requests.
import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';
import { checkPublicClubForm, confirmStartingLeague } from '../e2e-webkit/newClub.mjs';

const root = resolve('ios/App/App/public');
const origin = 'https://localhost';
const id = 'au.straightcooked.bigrugbycoach';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
});
try {
  for (const [width, height, seeded, query] of [
    [844, 390, false, ''],
    [667, 375, true, ''],
    [568, 320, true, '?commercial=1&labs=1&e2e#lab'],
  ]) {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const external = [];
    const errors = [];
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        external.push(url.href);
        return route.abort();
      }
      const path = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
      return path.startsWith(root + sep) ? route.fulfill({ path }) : route.abort();
    });
    if (seeded) await ctx.addInitScript(() => {
      localStorage.setItem('nrl-sim-dev-settings-unlocked', '1');
      localStorage.setItem('nrl-sim-dev-prologue-mode', '1');
      localStorage.setItem('nrl-sim-labs', JSON.stringify({
        visible: true, on: { experiments: true }, hintsSeen: [], overrides: { 'open-screens': true },
      }));
    });
    // Simulate only the installed identity. The Apple lookup will fail offline.
    await ctx.addInitScript(id => {
      window.Capacitor = {
        PluginHeaders: [{ name: 'App', methods: [{ name: 'getInfo', rtype: 'promise' }] }],
        nativePromise: async (plugin, fn) => {
          if (plugin !== 'App' || fn !== 'getInfo') throw Error('Unexpected plugin call');
          return { id, version: '1.0.0', build: '1', name: 'Big Coach' };
        },
      };
    }, id);
    const page = await ctx.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const assertFree = async () => {
      assert.equal(await page.locator('[data-nrl-prologue-start], [data-nrl-full-game], [data-nrl-login], [data-nrl-paywall-buy], [data-share-ask], .nrl-labs-open').count(), 0);
      assert.doesNotMatch(await page.locator('body').innerText(), /developer settings|test purchase|all platforms|restore purchases/i);
      assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('nrl-sim-entitlements-'))), []);
    };
    await page.goto(origin + '/' + query);
    await checkPublicClubForm(page);
    await assertFree();
    if (seeded) {
      await page.locator('[data-nrl-back]').tap();
      const logo = page.locator('.nrl-title-brand > :first-child');
      await logo.waitFor();
      await assertFree();
      const started = Date.now();
      for (let i = 0; i < 5; i++) await logo.tap();
      assert.ok(Date.now() - started < 2000, 'Five taps must fit the developer unlock window');
      await page.locator('[data-nrl-settings]').first().tap();
      await page.locator('[data-privacy-link]').first().waitFor();
      await assertFree();
    } else {
      await page.locator('[data-nrl-clubname]').fill('Test Club');
      await page.locator('[data-nrl-start]').tap();
      await confirmStartingLeague(page);
      const advance = page.locator('.nrl-dock [data-hud="advance"]');
      await page.locator('[data-expansion-work]').or(advance).first().waitFor();
      if (await page.locator('[data-expansion-work]').isVisible()) await page.locator('[data-expansion-work]').tap();
      await advance.waitFor();
      await page.reload();
      await page.locator('[data-nrl-continue-1]').tap();
      await advance.waitFor();
      await assertFree();
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(external, ['https://itunes.apple.com/lookup?bundleId=' + id + '&country=au']);
    console.log(width, height, seeded ? query || 'stored developer settings' : 'New club → reload → Continue', 'passed');
    await ctx.close();
  }
} finally {
  await browser.close();
}
