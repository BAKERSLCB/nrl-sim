import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { campaignPreview } from '../../src/ui/campaignPreview';
import { closeModal } from '../../src/ui/dom';
import { StubNode, stubDocument } from './stubDom';

const now = 1_800_000_000_000;
const appBase = new URL('https://example.test/');
const message = { enabled: true, audience: 'test', id: 'round-1', expiresAt: now + 3600_000,
  title: 'Club bulletin', body: 'We saved you a seat.', cta: { kind: 'action', action: 'settings', label: 'Settings' } };
const card = () => (document.body as unknown as StubNode).querySelector('.nrl-announcement');
function storage() {
  const values = new Map<string, string>();
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, value: string) => { values.set(k, value); } };
}
function harness(seen = storage()) {
  const observe = vi.fn(), openAction = vi.fn(), openLink = vi.fn();
  const flags = { online: true, optedIn: true, testAudience: true };
  const preview = campaignPreview({ appBase, seen, sessionStore: storage(), surface: () => 'title',
    openAction, openLink, approvedLinks: ['https://example.test/waitlist'], observe,
    online: () => flags.online, optedIn: () => flags.optedIn, testAudience: () => flags.testAudience });
  return { ...preview, observe, openAction, openLink, flags };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  stubDocument();
  vi.stubGlobal('HTMLElement', StubNode);
  vi.stubGlobal('window', { location: { origin: appBase.origin } });
});
afterEach(() => { closeModal(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('refuses absent, stale, future, expired, off, live, malformed and unapproved messages', () => {
  const h = harness();
  for (const raw of [undefined, {}, { ...message, audience: 'live' }, { ...message, enabled: false },
    { ...message, id: '../bad' }, { ...message, expiresAt: now },
    { ...message, cta: { kind: 'link', label: 'Open', url: 'https://example.test/waitlist?user=123' } }]) {
    expect(h.update(raw, now)).toBe(false);
  }
  expect(h.update(message, now - 900_000)).toBe(false);
  expect(h.update(message, now + 1)).toBe(false);
  expect(h.observe).not.toHaveBeenCalled();
  expect(card()).toBeNull();
});
it.each(['online', 'testAudience', 'optedIn'] as const)('checks %s again before dispatch', key => {
  const h = harness();
  h.flags[key] = false;
  expect(h.update(message, now)).toBe(false);
  h.flags[key] = true;
  expect(h.update(message, now)).toBe(true);
  h.flags[key] = false;
  card()!.querySelector('.nrl-btn-primary')!.click();
  expect(h.openAction).not.toHaveBeenCalled();
  expect(h.observe).toHaveBeenLastCalledWith(message.id, 'withdrawn');
});
it('withdraws on an off refresh and rejects a stale button', () => {
  const h = harness();
  expect(h.update(message, now)).toBe(true);
  const button = card()!.querySelector('.nrl-btn-primary')!;
  h.update({ enabled: false }, now);
  expect(card()).toBeNull();
  button.click();
  expect(h.openAction).not.toHaveBeenCalled();
  expect(h.observe.mock.calls).toEqual([[message.id, 'shown'], [message.id, 'withdrawn']]);
});
it('expires a visible announcement even if a refresh never arrives', () => {
  const h = harness();
  expect(h.update(message, now)).toBe(true);
  vi.advanceTimersByTime(900_000);
  expect(card()).toBeNull();
  expect(h.observe).toHaveBeenLastCalledWith(message.id, 'withdrawn');
});
it('separates dismissal and link taps and caps campaign across tabs and session across IDs', () => {
  const seen = storage();
  const h = harness(seen);
  expect(h.update(message, now)).toBe(true);
  card()!.querySelector('.nrl-announcement-close')!.click();
  expect(h.observe).toHaveBeenLastCalledWith(message.id, 'dismissed');
  expect(h.update({ ...message, id: 'other' }, now)).toBe(false);
  stubDocument();
  const next = harness(seen);
  expect(next.update(message, now)).toBe(false);
  const cta = { kind: 'link', label: 'Read', url: 'https://example.test/waitlist' };
  expect(next.update({ ...message, id: 'other', cta }, now)).toBe(true);
  card()!.querySelector('.nrl-btn-primary')!.click();
  expect(next.observe).toHaveBeenLastCalledWith('other', 'clicked');
  expect(next.openLink).toHaveBeenCalledWith(cta.url);
});
it.each([
  { title: '' }, { body: 'Replacement' }, { cta: { ...message.cta, action: 'bad' } },
  { cta: { ...message.cta, label: 'Changed' } }, { image: { src: 'promo/new.png' } },
])('withdraws on invalid or changed content under the same ID %j', change => {
  const h = harness();
  const current = { ...message };
  expect(h.update(current, now)).toBe(true);
  const button = card()!.querySelector('.nrl-btn-primary')!;
  expect(h.update({ ...message }, now)).toBe(true);
  expect(card()!.querySelector('.nrl-btn-primary')).toBe(button);
  Object.assign(current, change);
  expect(h.update(current, now)).toBe(false);
  expect(card()).toBeNull();
  button.click();
  expect(h.openAction).not.toHaveBeenCalled();
  expect(h.observe.mock.calls).toEqual([[message.id, 'shown'], [message.id, 'withdrawn']]);
});
