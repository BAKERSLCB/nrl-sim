// A browser test of the actual JS SDK and game entry point with a fake Capacitor
// transport. No credentials or external requests. Never copy this build into an app.
import assert from 'node:assert/strict';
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
  for (const action of ['pending', 'purchase', 'restore']) {
    await page.goto(origin);
    await page.locator('[data-nrl-prologue-start]').waitFor();
    assert.equal(await page.locator('[data-nrl-login]').count(), 0);
    await page.locator('[data-nrl-full-game]').first().tap();
    const buy = page.locator('[data-nrl-paywall-buy]');
    await page.getByText('A$9.99', { exact: true }).waitFor();
    assert.equal(await buy.count(), 1);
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
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  process.kill(-server.pid);
}
