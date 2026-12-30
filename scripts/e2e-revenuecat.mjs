// A browser test of the actual JS SDK and game entry point with a fake Capacitor
// transport. No credentials or external requests. Never copy this build into an app.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { chromium } from 'playwright-core';
import { HOST, requireFreePort, startPreview } from './lib/previewServer.mjs';

const dist = 'e2e-output/revenuecat';
const port = Number(process.env.E2E_PORT ?? 4252);
await requireFreePort(port);
const config = { mode: 'sandbox', platform: 'android', appId: 'example.app', apiKey: '', product: 'example_unlock' };
process.env.VITE_COMMERCIAL = '1';
process.env.VITE_E2E_ADVANCE_PROBE = '1';
await build({
  build: { outDir: dist }, logLevel: 'warn',
  define: { __NRL_STORE__: JSON.stringify(config), __NRL_PLATFORM__: JSON.stringify(config.platform) },
});
// A real Local club after its free Round 1, for the offer at the Week 2 advance.
const seedFile = dist + '/local-week-two.json';
execFileSync(process.execPath, [fileURLToPath(import.meta.resolve('vite-node/cli')), '--script', 'scripts/e2e-webkit/fixtures/localWeekTwo.ts', seedFile], { stdio: 'inherit' });
const localClub = JSON.parse(readFileSync(seedFile, 'utf8'));
const { server, ready } = startPreview({ dist, port });
let browser;
try {
  await ready;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 568, height: 320 }, hasTouch: true, serviceWorkers: 'block' });
  const origin = 'http://' + HOST + ':' + port;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ product, appId }) => {
    localStorage.setItem('nrl-sim-entitlements-stub', 'allPlatforms');
    const api = window.testStore = { calls: [], result: 'cancel', config: null };
    const info = (owned = false) => ({
      requestDate: new Date().toISOString(), nonSubscriptionTransactions: [], entitlements: { verification: 'VERIFIED',
        active: owned ? { full_career_android: { identifier: 'full_career_android', productIdentifier: product,
          store: 'PLAY_STORE', isSandbox: true, isActive: true, verification: 'VERIFIED', expirationDate: null } } : {} },
    });
    const lifetime = { identifier: '$rc_lifetime', packageType: 'LIFETIME', presentedOfferingContext: { offeringIdentifier: 'career' },
      product: { identifier: product, productCategory: 'NON_SUBSCRIPTION', productType: 'CONSUMABLE',
        price: 9.99, priceString: 'A$9.99', currencyCode: 'AUD', subscriptionPeriod: null } };
    const promise = name => ({ name, rtype: 'promise' });
    window.androidBridge = {};
    window.Capacitor = {
      PluginHeaders: [
        { name: 'App', methods: [promise('getInfo'), promise('toggleBackButtonHandler'), { name: 'addListener' }] },
        { name: 'Purchases', methods: ['configure', 'isConfigured', 'getCustomerInfo', 'getOfferings', 'purchasePackage', 'restorePurchases']
          .map(promise).concat({ name: 'addCustomerInfoUpdateListener' }) },
      ],
      nativeCallback(plugin, method, options, listener) {
        if (typeof options === 'function') listener = options;
        if (plugin === 'Purchases' && method === 'addCustomerInfoUpdateListener') api.update = owned => listener(info(owned));
        return 'listener';
      },
      async nativePromise(plugin, method, args) {
        if (plugin === 'App') return { id: appId };
        api.calls.push(method);
        if (method === 'isConfigured') return { isConfigured: false };
        if (method === 'configure') { api.config = args; return; }
        if (method === 'getCustomerInfo') return { customerInfo: info(api.result === 'approved' || sessionStorage.getItem('cold') === 'owned') };
        if (method === 'getOfferings') return { current: { identifier: 'career', lifetime } };
        if (method === 'restorePurchases') return { customerInfo: info(api.result === 'restore') };
        if (method === 'purchasePackage' && args.aPackage.product.identifier === product) {
          if (api.result === 'purchase') return { customerInfo: info(true), productIdentifier: product };
          throw { code: api.result === 'cancel' ? '1' : '20' };
        }
        throw new Error('Unexpected SDK call');
      },
    };
  }, config);
  // Buy, Restore and the small print, on the smallest phone, with nothing to scroll.
  const fits = async scroller => assert.equal(await page.locator(scroller).evaluate(node =>
    node.scrollHeight - node.clientHeight), 0, 'The offer must fit the smallest phone');
  for (const action of ['pending', 'purchase', 'restore']) {
    await page.goto(origin);
    await page.locator('[data-nrl-prologue-start]').waitFor();
    assert.equal(await page.locator('[data-nrl-login]').count(), 0);
    await page.locator('[data-nrl-full-game]').first().tap();
    const buy = page.locator('[data-nrl-paywall-buy]');
    await page.getByText('A$9.99', { exact: true }).waitFor();
    assert.equal(await buy.count(), 1);
    await fits('.nrl-modal-scroll:has([data-nrl-paywall])');
    const configured = await page.evaluate(() => window.testStore.config);
    assert.equal(configured.apiKey, '');
    assert.equal(configured.appUserID, undefined);
    assert.equal(configured.entitlementVerificationMode, 'INFORMATIONAL');
    await buy.tap();
    await page.getByText(/Purchase cancelled/).waitFor();
    await page.evaluate(value => { window.testStore.result = value; }, action);
    if (action === 'restore') await page.locator('[data-nrl-paywall-restore]').tap();
    else await buy.tap();
    if (action === 'pending') {
      await page.getByText(/Waiting for store approval/).waitFor();
      assert.ok(await buy.isDisabled());
      assert.equal(await page.evaluate(() => window.testStore.calls.filter(m => m === 'purchasePackage').length), 2);
      await page.reload();
      await page.locator('[data-nrl-full-game]').first().tap();
      await page.getByText(/Waiting for store approval/).waitFor();
      assert.ok(await buy.isDisabled());
      await page.locator('[data-nrl-paywall-restore]').tap();
      await page.getByText(/Still awaiting approval/).waitFor();
      assert.ok(await buy.isDisabled());
      await page.evaluate(() => {
        window.testStore.result = 'approved';
        document.dispatchEvent(new Event('visibilitychange'));
      });
    }
    await page.locator('[data-nrl-paywall]').waitFor({ state: 'detached' });
    await page.locator('[data-nrl-prologue-start]').waitFor({ state: 'detached' });
    const calls = await page.evaluate(() => window.testStore.calls);
    assert.equal(calls.filter(call => call === 'configure').length, 1);
    assert.equal(calls.filter(call => call === 'purchasePackage').length, action === 'pending' ? 0 : action === 'restore' ? 1 : 2);
    assert.equal(await page.locator('[data-nrl-full-game]').count(), 0);
    if (action === 'restore') {
      await page.locator('[data-nrl-prologue-entry]').tap();
      await page.locator('[data-nrl-prologue-start]').waitFor();
      assert.equal(await page.locator('[data-nrl-full-game]').count(), 0);
      await page.locator('[data-nrl-back]').tap();
      await page.evaluate(() => window.testStore.update(false));
      await page.locator('[data-nrl-full-game]').waitFor();
      await page.evaluate(() => window.testStore.update(true));
      await page.locator('[data-nrl-full-game]').waitFor({ state: 'detached' });
      console.log('Mock Capacitor bridge passed: owner replay, refund and restored slot actions');
    }
    console.log('Mock Capacitor bridge passed:', action);
  }
  await page.evaluate(() => sessionStorage.setItem('cold', 'owned'));
  await page.reload();
  await page.locator('.nrl-title-main-setup').first().waitFor();
  assert.equal(await page.locator('[data-nrl-prologue-start], [data-nrl-full-game]').count(), 0);
  assert.deepEqual(await page.evaluate(() => window.testStore.calls), ['isConfigured', 'configure', 'getCustomerInfo']);
  console.log('Mock Capacitor bridge passed: returning owner cold start');

  // The club a free coach built: always opens, stops at Week 2, and carries on once bought.
  await page.evaluate(keys => {
    localStorage.clear();
    sessionStorage.clear();
    // The page being left saves on its way out. Seed the next page before it boots.
    sessionStorage.setItem('seed', JSON.stringify(keys));
  }, localClub);
  await page.addInitScript(() => {
    const seed = sessionStorage.getItem('seed');
    if (!seed) return;
    sessionStorage.removeItem('seed');
    localStorage.clear();
    for (const [key, value] of JSON.parse(seed)) localStorage.setItem(key, value);
  });
  await page.reload();
  const week = () => page.evaluate(() => {
    const { season, week: w, clubName, money, squad, facilities, competitions } = JSON.parse(localStorage.getItem('nrl-sim-save-slot-1'));
    return { season, week: w, clubName, money, squad, facilities, competitions };
  });
  const openClub = async () => {
    await page.locator('[data-nrl-continue-1]').tap();
    await page.locator('[data-hud="advance"]').waitFor({ timeout: 45000 });
    assert.equal(await page.locator('[data-nrl-paywall]').count(), 0, 'Opening the club must not open the offer');
  };
  const offer = async () => {
    await page.locator('[data-hud="advance"]').tap();
    await page.getByText('A$9.99', { exact: true }).waitFor();
    assert.match(await page.locator('[data-nrl-paywall]').innerText(), /Bandits at The Patch from Week 2/);
    assert.equal(await page.locator('[data-nrl-paywall-buy]').count(), 1);
    await fits('.gf-local-panel');
    assert.equal(await page.locator('[data-nrl-login], [data-nrl-paywall-login], [data-nrl-paywall-replay]').count(), 0);
  };
  await openClub();
  await offer();
  // The whole club the coach built, not only its week.
  const waiting = await week();
  assert.deepEqual([waiting.season, waiting.week, waiting.clubName, typeof waiting.money], [1, 2, 'Bandits', 'number']);
  assert.ok(waiting.squad.length && waiting.facilities && waiting.competitions);
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('[data-nrl-local]')), 'Focus must be inside the offer');
  await page.locator('[data-nrl-paywall-later]').tap();
  await page.locator('[data-nrl-paywall]').waitFor({ state: 'detached' });
  assert.deepEqual(await week(), waiting);
  await page.reload();
  await openClub();
  await offer();
  await page.locator('[data-nrl-paywall-buy]').tap();
  await page.getByText(/Purchase cancelled/).waitFor();
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('[data-nrl-local]')), 'Focus must stay inside the offer');
  // Larger text and the longest names must still leave the store's answer in view.
  const answer = await page.evaluate(() => {
    const root = document.documentElement, lead = document.querySelector('.nrl-paywall-lead');
    const scale = root.style.getPropertyValue('--nrl-text-scale'), words = lead.textContent;
    root.style.setProperty('--nrl-text-scale', '1.3');
    lead.textContent = `Your first result is saved. Keep coaching ${'Longclub '.repeat(3)} at ${'Longground '.repeat(4)} from Week 2.`;
    const result = { status: document.querySelector('[data-nrl-paywall-status]').getBoundingClientRect().bottom,
      panel: document.querySelector('.gf-local-panel').getBoundingClientRect().bottom };
    root.style.setProperty('--nrl-text-scale', scale);
    lead.textContent = words;
    return result;
  });
  assert.ok(answer.status <= answer.panel, 'The result must be in view at Larger text: ' + JSON.stringify(answer));
  assert.deepEqual(await week(), waiting);
  await page.evaluate(() => { window.testStore.result = 'purchase'; });
  await page.locator('[data-nrl-paywall-buy]').tap();
  await page.locator('[data-nrl-paywall]').waitFor({ state: 'detached' });
  assert.deepEqual(await week(), waiting);
  // A refund stops the open club again, with a way to restore. The save is untouched.
  await page.evaluate(() => window.testStore.update(false));
  await offer();
  assert.deepEqual(await week(), waiting);
  await page.evaluate(() => { window.testStore.result = 'restore'; });
  await page.locator('[data-nrl-paywall-restore]').tap();
  await page.locator('[data-nrl-paywall]').waitFor({ state: 'detached' });
  assert.deepEqual(await week(), waiting);
  await page.locator('[data-hud="advance"]').tap();
  await page.waitForFunction(() => !document.querySelector('[data-nrl-paywall]')
    && (JSON.parse(localStorage.getItem('nrl-sim-save-slot-1')).week > 2 || document.querySelector('.nrl-mo-controls')), null, { timeout: 45000 });
  console.log('Mock Capacitor bridge passed: free Round 1, Week 2 offer, not now, cancel, buy, refund, restore and play on');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  process.kill(-server.pid);
}
