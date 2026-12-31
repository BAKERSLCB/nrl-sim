import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CustomerInfo, PurchasesPackage } from '@revenuecat/purchases-capacitor';
import { CACHE_KEY, EntitlementService, STUB_KEY } from '../../src/commercial/entitlements';
import { EMPTY, RevenueCatProvider, entitlementsFromCustomerInfo, priceFor, type StoreClient } from '../../src/commercial/revenuecat';
import { storeBuild, type StoreBuild } from '../../src/commercial/storeBuild';
import { buildCareerOffer, CAREER_TEXT } from '../../src/ui/screens/careerOffer';
import { stubDocument, type StubNode } from '../ui/stubDom';
import { stubLocalStorage } from './memStorage';

const config: StoreBuild = { mode: 'sandbox', platform: 'android', appId: 'example.app', product: 'career_android', apiKey: '' };
const item = {
  identifier: 'full_career_android', isActive: true, productIdentifier: config.product,
  store: 'PLAY_STORE', expirationDate: null, isSandbox: true, verification: 'VERIFIED',
};
function info(owned: boolean, time = 1000, fields = {}, verification = 'VERIFIED') {
  return { nonSubscriptionTransactions: [], requestDate: new Date(time).toISOString(), entitlements: { verification,
    active: owned ? { [item.identifier]: { ...item, ...fields } } : {},
  } } as unknown as CustomerInfo;
}
function quote(product = {}) {
  return {
    identifier: '$rc_lifetime', packageType: 'LIFETIME', presentedOfferingContext: { offeringIdentifier: 'career' },
    product: { identifier: config.product, productCategory: 'NON_SUBSCRIPTION', productType: 'CONSUMABLE',
      priceString: 'A$9.99', price: 9.99, currencyCode: 'AUD', subscriptionPeriod: null, ...product },
  } as PurchasesPackage;
}
function setup() {
  const storage = stubLocalStorage();
  storage.setItem(STUB_KEY, 'allPlatforms');
  storage.setItem(CACHE_KEY, JSON.stringify({ ...EMPTY, tier: 'standard', platforms: ['android'] }));
  let push!: (i: CustomerInfo) => void;
  const client = {
    addCustomerInfoUpdateListener: vi.fn(async cb => { push = cb; return 'listener'; }),
    getCustomerInfo: vi.fn(async () => ({ customerInfo: info(false) })),
    getOfferings: vi.fn(async () => ({ current: { identifier: 'career', lifetime: quote() } })),
    purchasePackage: vi.fn(async () => ({ productIdentifier: config.product, customerInfo: info(true, 2000) })),
    restorePurchases: vi.fn(async () => ({ customerInfo: info(false) })),
  };
  const initialize = vi.fn(async () => client as unknown as StoreClient);
  const store = new RevenueCatProvider(config, initialize);
  const service = new EntitlementService(store, EMPTY);
  return { store, service, client, initialize, update: (i: CustomerInfo) => push(i) };
}
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function mount(store: RevenueCatProvider) {
  stubDocument();
  const close = vi.fn();
  const wall = buildCareerOffer({ reason: 'title' }, close, store);
  document.body.append(wall);
  const root = wall as unknown as StubNode;
  const by = (name: string) => root.querySelector('[data-nrl-paywall-' + name + ']')!;
  return { root, close, buy: by('buy'), restore: by('restore'), status: by('status'), price: by('price') };
}
afterEach(() => vi.unstubAllGlobals());

describe('native purchase build boundary', () => {
  const env = { VITE_COMMERCIAL: '1' };
  it('keeps the mock in private builds only and refuses an unconfigured store or live checkout', () => {
    expect(storeBuild('android', {}, true)).toBeNull();
    expect(storeBuild('android', { ...env, VITE_APP_ENV: 'android-test' }, false)).toBeNull();
    expect(storeBuild('web', { ...env, VITE_E2E_ADVANCE_PROBE: '1' }, false)).toBeNull();
    for (const platform of ['android', 'ios', 'web'] as const) {
      expect(() => storeBuild(platform, env, false)).toThrow();
      expect(() => storeBuild(platform, { ...env, VITE_APP_ENV: platform + '-test' }, true)).toThrow();
    }
  });
  it('requires a matching platform, public key type, product and installed ID', () => {
    // Deliberately invalid test inputs. No SDK credential is used.
    const inputs = { ...env, NRL_RC_MODE: 'test-store', NRL_RC_PRODUCT_ID: 'career', NRL_RC_APP_ID: 'example.app.test' };
    expect(() => storeBuild('android', inputs, false)).toThrow(/public SDK/);
    expect(() => storeBuild('ios', { ...inputs, VITE_RC_KEY: 'private' }, false)).toThrow(/Vite/);
    expect(() => storeBuild('ios', { ...inputs, NRL_RC_PUBLIC_KEY: 'private' }, false)).toThrow(/public SDK/);
    expect(() => storeBuild('web', inputs, false)).toThrow();
  });
});

describe('the live release (#1961)', () => {
  // Fixture identifiers only.
  const inputs = { VITE_COMMERCIAL: '1', NRL_RC_MODE: 'live', NRL_RC_PRODUCT_ID: 'career', NRL_RC_APP_ID: 'example.app' };
  const live = { ...config, mode: 'live' } as const;
  const key = { android: 'goog_' + 'fixture', ios: 'appl_' + 'fixture' };

  it('needs a release build, a real store key and the signed app, and a release needs live', () => {
    for (const platform of ['android', 'ios'] as const) {
      const env = { ...inputs, NRL_RC_PUBLIC_KEY: key[platform] };
      expect(storeBuild(platform, env, true)).toMatchObject({ mode: 'live', platform, product: 'career', appId: 'example.app' });
      expect(() => storeBuild(platform, env, false)).toThrow(/release/);
      for (const mode of ['sandbox', 'test-store', undefined]) {
        expect(() => storeBuild(platform, { ...env, NRL_RC_MODE: mode }, true), String(mode)).toThrow(/release/);
      }
      expect(() => storeBuild(platform, { ...env, NRL_RC_APP_ID: 'example.app.test' }, true)).toThrow(/app ID/);
      expect(() => storeBuild(platform, { ...env, NRL_RC_PUBLIC_KEY: 'test_' + 'fixture' }, true)).toThrow(/public SDK/);
      expect(() => storeBuild(platform, { ...env, VITE_APP_ENV: platform + '-test' }, true)).toThrow();
      expect(() => storeBuild(platform, { ...env, VITE_COMMERCIAL: '0' }, true)).toThrow();
    }
    expect(() => storeBuild('web', { ...inputs, NRL_RC_PUBLIC_KEY: key.ios }, true)).toThrow(/web/);
  });

  it('takes a real purchase or a store tester\'s, and still refuses anything that is not the unlock', () => {
    for (const isSandbox of [true, false]) expect(entitlementsFromCustomerInfo(info(true, 1, { isSandbox }), live).tier).toBe('standard');
    for (const fields of [{ isSandbox: undefined }, { store: 'PROMOTIONAL' }, { productIdentifier: 'another' }, { verification: 'FAILED' }, { expirationDate: '2027-02-01' }]) {
      expect(() => entitlementsFromCustomerInfo(info(true, 1, fields), live)).toThrow();
    }
  });

  it('keeps a verified purchase whichever clock dated it (iPhone answers from the device when the server is down)', async () => {
    const at = (before: number, reply: number) => {
      const { client } = setup();
      client.getCustomerInfo.mockResolvedValue({ customerInfo: info(false, before) });
      client.purchasePackage.mockResolvedValue({ productIdentifier: config.product, customerInfo: info(true, reply, { isSandbox: false, originalPurchaseDateMillis: before + 1 }) });
      client.restorePurchases.mockResolvedValue({ customerInfo: info(true, reply) });
      return { store: new RevenueCatProvider(live, async () => client as unknown as StoreClient), client };
    };
    for (const [before, reply] of [[600_000, 300_000], [3_600_000, 1000]] as const) {
      const bought = at(before, reply).store;
      expect((await bought.purchase('standard', quote())).entitlements.tier).toBe('standard');
      expect(bought.hold).toBeNull();
      const restored = at(before, reply).store;
      await restored.current();
      expect((await restored.restore()).tier).toBe('standard');
    }
    // A pushed or cached answer still can't undo a newer one.
    const { store, client } = at(2000, 3000);
    await store.purchase('standard', quote());
    client.getCustomerInfo.mockResolvedValue({ customerInfo: info(false, 1000) });
    expect((await store.current()).tier).toBe('standard');
  });

  it('counts a purchase handed back after a reinstall as already owned, not as a sale', async () => {
    const { client } = setup();
    client.purchasePackage.mockResolvedValue({ productIdentifier: config.product, customerInfo: info(true, 2000, { isSandbox: false, originalPurchaseDateMillis: 10 }) });
    const store = new RevenueCatProvider(live, async () => client as unknown as StoreClient);
    expect((await store.purchase('standard', quote())).disposition).toBe('already_owned');
  });

  it('counts only money as a sale, and tells the public nothing about test accounts', async () => {
    for (const [isSandbox, disposition] of [[false, 'purchased'], [true, 'test']] as const) {
      const { client } = setup();
      client.purchasePackage.mockResolvedValue({ productIdentifier: config.product, customerInfo: info(true, 2000, { isSandbox, originalPurchaseDateMillis: 1500 }) });
      const store = new RevenueCatProvider(live, async () => client as unknown as StoreClient);
      expect((await store.purchase('standard', quote())).disposition).toBe(disposition);
    }
    const { client } = setup();
    const { root, price } = mount(new RevenueCatProvider(live, async () => client as unknown as StoreClient));
    await tick();
    expect(price.textContent).toBe('A$9.99');
    expect(root.textContent).not.toMatch(/sandbox|test/i);
  });
});

describe('scoped RevenueCat ownership', () => {
  it('checks the selected entitlement, store, SKU, lifetime, environment and verification', () => {
    expect(entitlementsFromCustomerInfo(info(true), config)).toMatchObject({ tier: 'standard', platforms: ['android'] });
    expect(entitlementsFromCustomerInfo(info(true), { ...config, platform: 'ios' }).tier).toBe('demo');
    for (const fields of [{ store: 'APP_STORE' }, { productIdentifier: 'another' }, { isSandbox: false },
      { identifier: 'all_platforms' }, { verification: 'FAILED' }, { isActive: false }, { expirationDate: '2027-02-01' }]) {
      expect(() => entitlementsFromCustomerInfo(info(true, 1, fields), config)).toThrow();
    }
    expect(() => entitlementsFromCustomerInfo(info(false, 1, {}, 'FAILED'), config)).toThrow();
    const iosInfo = info(false);
    Object.assign(iosInfo.entitlements.active, { full_career_ios: { ...item, identifier: 'full_career_ios', store: 'APP_STORE' } });
    expect(entitlementsFromCustomerInfo(iosInfo, { ...config, platform: 'ios' }).platforms).toEqual(['ios']);
    const test = { ...config, mode: 'test-store' } as const;
    const testInfo = info(false);
    Object.assign(testInfo.entitlements.active, { full_career_test: { ...item, identifier: 'full_career_test', store: 'TEST_STORE' } });
    expect(entitlementsFromCustomerInfo(testInfo, test).tier).toBe('standard');
    expect(entitlementsFromCustomerInfo(info(true), test).tier).toBe('demo');
    expect(entitlementsFromCustomerInfo(testInfo, config).tier).toBe('demo');
  });

  it('passes through the store label and rejects wrong prices, packages or recurring products', () => {
    expect(priceFor(quote({ currencyCode: 'EUR', price: 6.49, priceString: '6,49 €' }), config)).toBe('6,49 €');
    for (const fields of [{ price: 8.99 }, { price: NaN }, { priceString: '' }, { identifier: 'sub' },
      { productCategory: 'SUBSCRIPTION' }, { subscriptionPeriod: 'P1M' }, { productType: 'AUTO_RENEWABLE_SUBSCRIPTION' }]) {
      expect(() => priceFor(quote(fields), config)).toThrow();
    }
    expect(() => priceFor(null, config)).toThrow();
    expect(() => priceFor({ ...quote(), identifier: '$rc_monthly' }, config)).toThrow();
    const ios = { ...config, platform: 'ios' } as const;
    expect(() => priceFor(quote(), ios)).toThrow();
    expect(priceFor(quote({ productType: 'NON_CONSUMABLE' }), ios)).toBe('A$9.99');
  });

  it('ignores editable ownership, keeps the verified answer offline, handles refunds and ignores stale callbacks', async () => {
    const { store, client, service, update, initialize } = setup();
    expect(service.snapshot().tier).toBe('demo');
    await Promise.all([store.current(), store.offer()]);
    expect(initialize).toHaveBeenCalledOnce();
    update(info(true, 2000));
    client.getCustomerInfo.mockRejectedValueOnce(new Error('offline'));
    await service.refresh();
    update(info(false, 3000, {}, 'FAILED'));
    expect(service.snapshot().tier).toBe('standard');
    update(info(false, 4000));
    update(info(true, 2000));
    expect(service.snapshot().tier).toBe('demo');
  });

  it('rechecks ownership and price, refuses duplicate requests, and classifies sandbox as test', async () => {
    const { store, client } = setup();
    await expect(store.purchase('allPlatforms', quote())).rejects.toBe('changed');
    await expect(store.purchase('standard')).rejects.toBe('changed');
    await expect(store.purchase('standard', quote({ priceString: 'old' }))).rejects.toBe('changed');
    const purchase = store.purchase('standard', quote());
    await expect(store.restore()).rejects.toBe('busy');
    await expect(purchase).resolves.toMatchObject({ disposition: 'test' });
    await expect(store.purchase('standard', quote())).resolves.toMatchObject({ disposition: 'already_owned' });
    expect(client.purchasePackage).toHaveBeenCalledExactlyOnceWith({ aPackage: quote() });
  });

  it('does not bring up a store sheet after the coach leaves the offer', async () => {
    const { store, client } = setup();
    const { root, buy } = mount(store);
    await tick();
    buy.click();
    root.remove();
    await tick();
    expect(client.purchasePackage).not.toHaveBeenCalled();
  });

  it('checks historical transactions before retrying an interrupted unlock', async () => {
    const { store, client } = setup();
    const interrupted = info(false);
    Object.assign(interrupted, { nonSubscriptionTransactions: [{ productIdentifier: config.product }] });
    client.getCustomerInfo.mockResolvedValueOnce({ customerInfo: interrupted });
    await expect(store.purchase('standard', quote())).rejects.toBe('recover');
    expect(client.purchasePackage).not.toHaveBeenCalled();
  });

  it('rechecks a recorded payment that arrived while the quote loaded', async () => {
    const { store, client, update } = setup();
    const interrupted = info(false, 2000);
    Object.assign(interrupted, { nonSubscriptionTransactions: [{ productIdentifier: config.product }] });
    client.getOfferings.mockImplementationOnce(async () => {
      update(interrupted);
      return { current: { identifier: 'career', lifetime: quote() } };
    });
    await expect(store.purchase('standard', quote())).rejects.toBe('recover');
    expect(client.purchasePackage).not.toHaveBeenCalled();
  });

  it('blocks another charge after an apparently successful payment without access', async () => {
    const { store, client, service } = setup();
    client.purchasePackage.mockResolvedValueOnce({ productIdentifier: config.product, customerInfo: info(false) });
    await expect(store.purchase('standard', quote())).rejects.toBe('recover');
    await expect(store.purchase('standard', quote())).rejects.toBe('recover');
    expect(service.snapshot().tier).toBe('demo');
    expect(client.purchasePackage).toHaveBeenCalledOnce();
    client.restorePurchases.mockResolvedValueOnce({ customerInfo: info(true) });
    await store.restore();
    expect(service.snapshot().tier).toBe('standard');
  });
});

describe('native offer', () => {
  it('says what the money buys, once, and which phone it covers', async () => {
    for (const [platform, own, other] of [['ios', 'iPhone only.', 'Android'], ['android', 'Android only.', 'iPhone']] as const) {
      const { client } = setup();
      const { root } = mount(new RevenueCatProvider({ ...config, platform, mode: 'live' }, async () => client as unknown as StoreClient));
      await tick();
      for (const line of CAREER_TEXT.includes) expect(root.textContent).toContain(line);
      expect(root.textContent).toContain('Pay once. No subscription.');
      expect(root.textContent).toContain(own);
      expect(root.textContent).not.toContain(other);
    }
  });

  it('one price, no login, retry after cancel, wait for pending approval without a second purchase', async () => {
    const { store, client, update, service } = setup();
    const { root, price, buy, status, restore } = mount(store);
    expect(buy.disabled).toBe(true);
    await tick();
    expect(root.querySelectorAll('[data-nrl-paywall-buy]')).toHaveLength(1);
    expect(price.textContent).toBe('A$9.99');
    expect(root.words()).not.toMatch(/log in|everywhere|on the web/i);
    client.purchasePackage.mockRejectedValueOnce({ code: '1' }).mockRejectedValueOnce({ code: '20' });
    buy.click(); buy.click();
    await tick();
    expect(status.textContent).toMatch(/cancelled/);
    buy.click();
    await tick();
    expect(status.textContent).toMatch(/approval/);
    expect(buy.disabled).toBe(true);
    expect(service.snapshot().tier).toBe('demo');
    restore.click();
    await tick();
    expect(status.textContent).toMatch(/awaiting approval/);
    expect(buy.disabled).toBe(true);
    await expect(store.purchase('standard', quote())).rejects.toBe('pending');
    expect(client.purchasePackage).toHaveBeenCalledTimes(2);
    update(info(true, 2000));
    expect(service.snapshot().tier).toBe('standard');
  });

  it('checks again after the store confirms a decline, without buying automatically', async () => {
    const { store, client } = setup();
    const { root, buy, restore } = mount(store);
    await tick();
    client.purchasePackage.mockRejectedValueOnce({ code: '20' });
    buy.click();
    await tick();
    restore.click();
    await tick();
    const declined = root.querySelector('[data-nrl-paywall-declined]')!;
    declined.click();
    await tick();
    expect(client.restorePurchases).toHaveBeenCalledTimes(2);
    expect(client.purchasePackage).toHaveBeenCalledOnce();
    expect(buy.disabled).toBe(false);
  });

  it('keeps restore available without a quote and distinguishes errors from empty and successful restores', async () => {
    const { store, client } = setup();
    client.getOfferings.mockRejectedValueOnce(new Error('secret'));
    const { buy, restore, status, close } = mount(store);
    await tick();
    expect(buy.disabled).toBe(true);
    client.restorePurchases.mockRejectedValueOnce(new Error('secret'));
    restore.click();
    await tick();
    expect(status.textContent).toMatch(/Reconnect/);
    expect(status.textContent).not.toContain('secret');
    restore.click();
    await tick();
    expect(status.textContent).toMatch(/No unlock/);
    client.restorePurchases.mockResolvedValueOnce({ customerInfo: info(true) });
    restore.click();
    await tick();
    expect(close).toHaveBeenCalledOnce();
    expect(client.purchasePackage).not.toHaveBeenCalled();
  });
});
