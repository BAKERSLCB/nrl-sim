// Native offer (#1961). The private demo retains its existing mock UI.
import type { PurchasesPackage } from '@revenuecat/purchases-capacitor';
import { nativeStore } from '../../commercial/gameStore';
import { problem, type RevenueCatProvider, type StoreProblem } from '../../commercial/revenuecat';
import { track } from '../../analytics';
import { bus } from '../../core/events';
import { el, button, openModal, closeModal } from '../dom';
import { buildPaywall, openPaywall, ensurePaywallStyles, PAYWALL_TEXT, type PaywallOptions } from './paywall';

/** What the money buys, then what it covers. */
export const CAREER_TEXT = {
  includes: [
    'Every season, Local to Premier League',
    'Finals, titles and club history',
    'Your ground and your players',
  ],
  terms: 'Pay once. No subscription. No ads.',
  covers: { ios: 'iPhone only.', android: 'Android only.' },
  keep: 'Restore with the same store account. Careers stay on this device.',
} as const;

const messages: Record<StoreProblem, string> = {
  pending: 'Waiting for store approval. Don’t buy again. Return here or restore once approved.',
  cancelled: 'Purchase cancelled. You can come back any time.',
  changed: 'The offer changed. Check the new price before buying.',
  recover: 'Still locked? Restore purchases or contact support before buying again.',
  busy: 'A store request is still running. Please wait.',
  failed: 'Couldn’t confirm the purchase. Check your connection and restore before trying again.',
};

export function buildCareerOffer(opts: PaywallOptions, close: () => void, store = nativeStore): HTMLElement {
  if (!store) return buildPaywall(opts, close);
  return nativeOffer(store, opts, close);
}

function nativeOffer(store: RevenueCatProvider, { reason, club }: PaywallOptions, close: () => void): HTMLElement {
  const root = el('div', { class: 'nrl-paywall', attrs: { 'data-nrl-paywall': '' } });
  const status = el('p', { class: 'nrl-paywall-status', attrs: { role: 'status', 'data-nrl-paywall-status': '' } });
  const price = el('div', { class: 'nrl-paywall-price', attrs: { 'data-nrl-paywall-price': 'standard' } });
  const props = { entry: reason, route: 'store' } as const;
  let quote: PurchasesPackage | undefined;
  let busy = false;
  const buy = button('Unlock full career', () => void request(false), { class: 'nrl-btn-primary' });
  const restore = button(PAYWALL_TEXT.restore, () => void request(true));
  const declined = button('Store confirmed decline', () => void request(true, true));
  declined.setAttribute('data-nrl-paywall-declined', '');
  declined.hidden = true;
  const retry = button('Retry price', () => void loadPrice());
  buy.setAttribute('data-nrl-paywall-buy', 'standard');
  restore.setAttribute('data-nrl-paywall-restore', '');

  function controls() {
    buy.disabled = busy || !quote || !!store.hold;
    restore.disabled = busy;
    retry.disabled = busy;
    declined.disabled = busy;
    // A button that was just used can go disabled or hidden and drop the focus out of the offer.
    if (root.isConnected && !busy && document.activeElement === document.body) (buy.disabled ? restore : buy).focus({ preventScroll: true });
  }

  async function loadPrice() {
    quote = undefined;
    retry.hidden = true;
    price.textContent = 'Checking price…';
    controls();
    try {
      quote = await store.offer();
      price.textContent = quote.product.priceString;
    } catch {
      price.textContent = 'Price unavailable';
      retry.hidden = false;
    }
    controls();
  }

  async function request(restoring: boolean, confirmedDecline = false) {
    if (busy || (!restoring && buy.disabled)) return;
    if (confirmedDecline && (declined.hidden || store.hold !== 'pending')) return;
    declined.hidden = true;
    busy = true;
    controls();
    status.textContent = restoring ? 'Checking this store account…' : 'Waiting for the store…';
    try {
      if (!restoring) track('purchase_tapped', props);
      const result = restoring ? null : await store.purchase('standard', quote, () => root.isConnected);
      const ent = result ? result.entitlements : await store.restore(confirmedDecline);
      if (result) track('purchase_result', { ...props, outcome: result.disposition === 'purchased' ? 'confirmed' : result.disposition === 'already_owned' ? 'already_owned' : 'test' });
      if (ent.tier === 'standard') {
        if (root.isConnected) close();
        bus.emit('ui:notify', { text: restoring ? PAYWALL_TEXT.restored : PAYWALL_TEXT.unlocked, kind: 'success' });
      } else {
        declined.hidden = store.hold !== 'pending';
        status.textContent = store.hold === 'pending'
          ? 'Still awaiting approval. Only confirm if the store says your payment was declined.'
          : store.hold ? messages[store.hold] : 'No unlock found. Check the store account you bought it with.';
      }
    } catch (error) {
      const why = problem(error);
      if (!restoring) track('purchase_result', { ...props, outcome: why === 'cancelled' ? 'cancelled' : why === 'pending' ? 'unverified' : 'failed' });
      status.textContent = restoring
        ? why === 'cancelled' ? 'Restore cancelled.' : 'Couldn’t check purchases. Reconnect and try Restore purchases again.'
        : messages[why];
      if (why === 'changed') void loadPrice();
    } finally {
      busy = false;
      controls();
    }
  }

  if (club) {
    const later = button('Not now', club.later);
    later.setAttribute('data-nrl-paywall-later', '');
    root.append(el('div', { class: 'nrl-paywall-club' },
      el('img', { attrs: { src: club.jersey, alt: 'Your jersey' } }),
      el('div', {}, el('h2', { class: 'nrl-paywall-brand', text: 'Your club. Your legacy.' }),
        el('p', { class: 'nrl-paywall-lead', text: `${club.from ? 'Your career is saved.' : 'Your first result is saved.'} Keep coaching ${club.name} at ${club.ground} from ${club.from ?? 'Week 2'}.` })), later));
  } else {
    root.append(el('h2', { class: 'nrl-paywall-brand', text: 'Your club. Your legacy.' }),
      el('p', { class: 'nrl-paywall-lead', text: reason === 'title' ? 'Play the finals free or unlock every season.' : PAYWALL_TEXT.demoEnded }));
  }
  const foot = el('div', { class: 'nrl-paywall-foot' }, restore, retry, declined);
  const scope = { 'test-store': 'Test Store · No charge', sandbox: 'Sandbox build · Test accounts only', live: '' }[store.config.mode];
  root.append(el('div', { class: 'nrl-paywall-grid nrl-paywall-career' },
    el('ul', { class: 'nrl-paywall-includes' }, ...CAREER_TEXT.includes.map(text => el('li', { text }))),
    el('div', { class: 'nrl-paywall-tiers' },
      el('div', { class: 'nrl-paywall-tier', attrs: { 'data-nrl-paywall-tier': 'standard' } },
        el('div', { class: 'nrl-paywall-tier-name', text: 'Full career' }),
        el('div', { class: 'nrl-paywall-tier-line', text: CAREER_TEXT.terms }),
        price, buy))),
  // Straight under the button: what the store said matters more than the small print.
  status,
  el('p', { class: 'nrl-paywall-note', text: `${CAREER_TEXT.covers[store.config.platform]} ${CAREER_TEXT.keep}` }), ...(scope ? [el('p', { class: 'nrl-paywall-note', text: scope })] : []), foot);
  if (store.hold) status.textContent = messages[store.hold];
  void loadPrice();
  return root;
}

export function openCareerOffer(opts: PaywallOptions): HTMLElement {
  if (!nativeStore) return openPaywall(opts);
  ensurePaywallStyles();
  const content = buildCareerOffer(opts, closeModal);
  const release = nativeStore.onChange(ent => {
    if (ent.tier === 'standard' && content.isConnected) closeModal();
  });
  const dialog = openModal(content, { region: true, closeButton: true, class: 'nrl-paywall-modal', onRemove: release });
  dialog.classList.add('nrl-paywall-backdrop');
  track('unlock_offer_viewed', { entry: opts.reason });
  return dialog;
}
