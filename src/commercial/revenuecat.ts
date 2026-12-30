// Anonymous, native-only lifetime unlock (#1961). No account, receipt or price in a career.
import { browserStorage } from '../core/storage/local';
import { PURCHASE_HOLD_PREFIX } from '../core/storageKeys';
import type { CustomerInfo, PurchasesPackage, PurchasesPlugin } from '@revenuecat/purchases-capacitor';
import type { Entitlements, EntitlementProvider, StorePurchase, Tier } from './entitlements';
import type { StoreBuild } from './storeBuild';

export type StoreClient = Pick<PurchasesPlugin,
  'addCustomerInfoUpdateListener' | 'getCustomerInfo' | 'restorePurchases' | 'getOfferings' | 'purchasePackage'>;

export const RC_ENTITLEMENT_IDS = { android: 'full_career_android', ios: 'full_career_ios', test: 'full_career_test' } as const;
export const RC_OFFERING = 'career';
export const EMPTY: Entitlements = { tier: 'demo', platforms: [], source: 'revenuecat', checkedAt: 0 };

export async function connect(config: StoreBuild): Promise<StoreClient> {
  const { Capacitor } = await import('@capacitor/core');
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== config.platform
    || !Capacitor.isPluginAvailable('Purchases')) throw new Error('Native store unavailable');
  const { App } = await import('@capacitor/app');
  if ((await App.getInfo()).id !== config.appId) throw new Error('Unexpected application');
  const { Purchases, ENTITLEMENT_VERIFICATION_MODE, DEVICE_IDENTIFIER_COLLECTION_MODE } =
    await import('@revenuecat/purchases-capacitor');
  // A WebView reload can leave the native singleton running.
  if (!(await Purchases.isConfigured()).isConfigured) {
    await Purchases.configure({
      apiKey: config.apiKey, diagnosticsEnabled: false,
      entitlementVerificationMode: ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL,
      deviceIdentifierCollectionMode: DEVICE_IDENTIFIER_COLLECTION_MODE.MANUAL_ONLY,
    });
  }
  // Capacitor proxies synthesize every property, including 'then'. Returning
  // the proxy itself from an async function would call Purchases.then().
  return {
    addCustomerInfoUpdateListener: cb => Purchases.addCustomerInfoUpdateListener(cb),
    getCustomerInfo: () => Purchases.getCustomerInfo(),
    restorePurchases: () => Purchases.restorePurchases(),
    getOfferings: () => Purchases.getOfferings(),
    purchasePackage: options => Purchases.purchasePackage(options),
  };
}

export function entitlementsFromCustomerInfo(info: CustomerInfo, config: StoreBuild): Entitlements {
  const { active, verification } = info.entitlements;
  const checkedAt = Date.parse(info.requestDate);
  if (!Number.isFinite(checkedAt) || !active || typeof active !== 'object' || Array.isArray(active)
    || (verification !== 'VERIFIED' && verification !== 'VERIFIED_ON_DEVICE')) {
    throw new Error('Could not verify ownership');
  }
  const id = RC_ENTITLEMENT_IDS[config.mode === 'test-store' ? 'test' : config.platform];
  const item = active[id];
  const store = config.mode === 'test-store' ? 'TEST_STORE' : config.platform === 'ios' ? 'APP_STORE' : 'PLAY_STORE';
  if (!item) return { ...EMPTY, checkedAt };
  if (item.identifier !== id || item.productIdentifier !== config.product || item.isActive !== true
    || item.expirationDate !== null || item.store !== store
    // A store's own testers and reviewers buy from the live build in its sandbox.
    || (config.mode === 'live' ? typeof item.isSandbox !== 'boolean' : item.isSandbox !== true)
    || item.verification === 'FAILED') throw new Error('Unexpected entitlement');
  return { tier: 'standard', platforms: [config.platform], source: 'revenuecat', checkedAt };
}

export function priceFor(pkg: PurchasesPackage | null, config: StoreBuild): string {
  const product = pkg?.product;
  // HybridCommon reports every Play INAPP as CONSUMABLE. The non-consumable
  // switch in RevenueCat is mandatory. Match the exact approved SKU here.
  if (!pkg || pkg.identifier !== '$rc_lifetime' || pkg.packageType !== 'LIFETIME'
    || pkg.presentedOfferingContext.offeringIdentifier !== RC_OFFERING
    || !product || product.identifier !== config.product || product.productCategory !== 'NON_SUBSCRIPTION'
    || (product.productType !== 'NON_CONSUMABLE' && !(config.platform === 'android' && product.productType === 'CONSUMABLE'))
    || product.subscriptionPeriod != null || !product.priceString?.trim()
    || !Number.isFinite(product.price) || product.price <= 0 || !/^[A-Z]{3}$/.test(product.currencyCode)
    || (product.currencyCode === 'AUD' && product.price !== 9.99)) {
    throw new Error('No matching one-time offer');
  }
  return product.priceString;
}

export type StoreProblem = 'pending' | 'cancelled' | 'recover' | 'changed' | 'busy' | 'failed';
export function problem(error: unknown): StoreProblem {
  if (error === 'recover' || error === 'busy' || error === 'changed' || error === 'pending') return error;
  if (error && typeof error === 'object') {
    // Capacitor normalizes PurchasesError.code to the SDK's numeric strings.
    const code = 'code' in error ? String(error.code) : '';
    if (code === '1' || ('userCancelled' in error && error.userCancelled === true)) return 'cancelled';
    if (code === '20') return 'pending';
    if (code === '6' || code === '7' || code === '13') return 'recover';
  }
  return 'failed';
}

export class RevenueCatProvider implements EntitlementProvider {
  private listeners = new Set<(ent: Entitlements) => void>();
  private ready?: Promise<StoreClient> | undefined;
  private latest = EMPTY;
  private busy = false;
  private blocked: 'pending' | 'recover' | null = null;

  private readonly holdKey: string;

  constructor(readonly config: StoreBuild, private readonly initialize = connect) {
    this.holdKey = PURCHASE_HOLD_PREFIX + [config.platform, config.mode, config.appId, config.product].join(':');
    try {
      const hold = browserStorage()?.getItem(this.holdKey);
      if (hold === 'pending' || hold === 'recover') this.blocked = hold;
    } catch { /* The SDK still rechecks ownership. */ }
  }

  private setHold(hold: 'pending' | 'recover' | null): void {
    if (this.blocked === hold) return;
    this.blocked = hold;
    try {
      if (hold) browserStorage()?.setItem(this.holdKey, hold);
      else browserStorage()?.removeItem(this.holdKey);
    } catch { /* Keep the in-memory guard if storage is unavailable. */ }
  }

  private client(): Promise<StoreClient> {
    return this.ready ??= this.initialize(this.config).then(async client => {
      await client.addCustomerInfoUpdateListener(info => {
        try { this.accept(info); } catch { /* Don't replace the last verified answer. */ }
      });
      return client;
    }).catch(error => { this.ready = undefined; throw error; });
  }

  /** `direct`: the store's own reply to this buy or restore, not a pushed or cached answer. */
  private accept(info: CustomerInfo, direct = false): Entitlements {
    const next = entitlementsFromCustomerInfo(info, this.config);
    // On iPhone an answer checked on the device carries the phone's clock and the rest
    // carry the server's. A wrong clock must not throw away a verified purchase.
    if (next.checkedAt < this.latest.checkedAt && !(direct && next.tier === 'standard')) return this.latest;
    if (next.tier === 'standard') this.setHold(null);
    else if (info.nonSubscriptionTransactions?.some(tx => tx.productIdentifier === this.config.product)) {
      // A payment without its entitlement needs investigation, never another charge.
      this.setHold('recover');
    }
    this.latest = next;
    for (const listener of this.listeners) listener(next);
    return next;
  }

  onChange(cb: (ent: Entitlements) => void): () => void {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }

  async current(): Promise<Entitlements> {
    const client = await this.client();
    return this.accept((await client.getCustomerInfo()).customerInfo);
  }

  refresh(): Promise<Entitlements> { return this.current(); }

  async offer(): Promise<PurchasesPackage> {
    const client = await this.client();
    const { current } = await client.getOfferings();
    if (current?.identifier !== RC_OFFERING || !current.lifetime) throw new Error('Offer unavailable');
    priceFor(current.lifetime, this.config);
    return current.lifetime;
  }

  async restore(confirmedDecline = false): Promise<Entitlements> {
    if (this.busy) throw 'busy';
    this.busy = true;
    try {
      const client = await this.client();
      const { customerInfo } = await client.restorePurchases();
      const ent = this.accept(customerInfo, true);
      // Pending orders are absent from purchase history until approved.
      // Require a confirmed decline and a second, clean restore before retry.
      if ((this.blocked !== 'pending' || confirmedDecline) && ent.tier === 'demo'
        && ent.checkedAt === Date.parse(customerInfo.requestDate)
        && Array.isArray(customerInfo.nonSubscriptionTransactions)
        && !customerInfo.nonSubscriptionTransactions.some(tx => tx.productIdentifier === this.config.product)) {
        this.setHold(null);
      }
      return ent;
    } finally { this.busy = false; }
  }

  get hold(): 'pending' | 'recover' | null { return this.blocked; }

  // Only the displayed quote authorises a purchase. Re-check after a background
  // or a second dialog. Never silently switch SKU/currency or infer a sale.
  async purchase(tier: Tier, quote?: PurchasesPackage, stillOpen = () => true): Promise<StorePurchase> {
    if (this.busy) throw 'busy';
    if (tier !== 'standard' || !quote) throw 'changed';
    this.busy = true;
    try {
      const before = await this.current();
      if (before.tier === 'standard') return { entitlements: before, disposition: 'already_owned' };
      if (this.blocked) throw this.blocked;
      const pkg = await this.offer();
      if (priceFor(quote, this.config) !== pkg.product.priceString || quote.product.price !== pkg.product.price
        || quote.product.currencyCode !== pkg.product.currencyCode) throw 'changed';
      const client = await this.client();
      // A customer update can arrive while the quote is loading.
      if (this.latest.tier === 'standard') return { entitlements: this.latest, disposition: 'already_owned' };
      if (this.blocked) throw this.blocked;
      if (!stillOpen()) throw { userCancelled: true };
      this.setHold('recover'); // the process can die while the store sheet is open
      const reply = await client.purchasePackage({ aPackage: pkg });
      if (reply.productIdentifier !== this.config.product) throw 'recover';
      const entitlements = this.accept(reply.customerInfo, true);
      if (entitlements.tier !== 'standard') throw 'recover';
      // Only new money counts as a sale. After a reinstall Buy hands back the old purchase, free.
      const item = Object.values(reply.customerInfo.entitlements.active).find(e => e.productIdentifier === this.config.product);
      if (this.config.mode !== 'live' || item?.isSandbox !== false) return { entitlements, disposition: 'test' };
      return { entitlements, disposition: item.originalPurchaseDateMillis < before.checkedAt ? 'already_owned' : 'purchased' };
    } catch (error) {
      const failure = problem(error);
      if (failure === 'cancelled') this.setHold(null);
      if (this.latest.tier !== 'standard' && (failure === 'pending' || failure === 'recover')) this.setHold(failure);
      if (this.blocked) throw this.blocked;
      throw error;
    } finally { this.busy = false; }
  }
}
