import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { __resetDemo, demoBlocked } from '../../src/commercial/demo';
import { __resetEntitlementService, getEntitlementService } from '../../src/commercial/entitlements';
import { __setCommercial } from '../../src/commercial/flags';
import { bus } from '../../src/core/events';
import { advanceWeeks, clearTickHooks, clearHeldWeek } from '../../src/core/time';
import { registerFixturesSystem } from '../../src/systems/fixtures';
import { getState } from '../../src/core/state';
import { commitFirstChoice, firstChoices } from '../../src/prologue/firstDay';
import { closeTopMost } from '../../src/ui/back';
import { closeModal, dialogOpen } from '../../src/ui/dom';
import { showFirstDay, showLocalOffer } from '../../src/ui/prologue/firstDay';
import { stubDocument, type StubNode } from '../ui/stubDom';
import { localClub, localStore, reopen } from './local';

let reload: ReturnType<typeof vi.fn>;
beforeEach(() => { localStore(); });
// The career saves first; only then the page stands in for the app.
function page() {
  stubDocument();
  reload = vi.fn();
  vi.stubGlobal('location', { reload, pathname: '/', search: '', hash: '' });
  vi.stubGlobal('history', { replaceState: vi.fn() });
}
afterEach(() => {
  closeModal();
  clearHeldWeek();
  clearTickHooks();
  bus.clear();
  __setCommercial(null);
  __resetDemo();
  __resetEntitlementService();
  vi.unstubAllGlobals();
});

const sheet = () => (document.body as unknown as StubNode).querySelector('[data-nrl-local]')!;

// Android Back (and the browser's) closed the full-screen first day like any
// dialog, leaving a locked club playable underneath: signings, builds, a dock.
it('Back on the first day steps back or leaves to the title, never into the locked club', async () => {
  const club = await localClub();
  page();
  const shown = showFirstDay();
  expect(dialogOpen()).toBe(true);

  // On the ground: Back is "‹ Careers".
  expect(closeTopMost()).toBe(true);
  expect(dialogOpen()).toBe(true);
  expect(reload).toHaveBeenCalledOnce();

  // In a list of choices: Back returns to the ground.
  sheet().querySelector('[data-nrl-local-build]')!.click();
  expect(sheet().textContent).toContain('First facility');
  expect(closeTopMost()).toBe(true);
  expect(sheet().textContent).not.toContain('First facility');
  expect(reload).toHaveBeenCalledOnce();

  // No purchase before the free league opener, even if a stray request arrives.
  showLocalOffer();
  expect(sheet().querySelector('[data-nrl-paywall]')).toBeNull();
  closeModal();
  expect(reload).toHaveBeenCalledTimes(2);
  await shown;
  expect(demoBlocked()).toBe(true);
  expect(getState()).toEqual(club);
});

it('enters Week 1 for free, then Back and Not now leave Week 2 open for review', async () => {
  const club = await localClub();
  page();
  const shown = showFirstDay();
  expect(commitFirstChoice(firstChoices(club).builds[0]!).ok).toBe(true);
  sheet().querySelector('[data-nrl-local-sign]')!.click();
  const signing = firstChoices(getState()).signings[0]!;
  sheet().querySelector('[data-nrl-local-sign-' + signing.id + ']')!.click();
  expect(sheet().textContent).toContain(signing.player.name);
  expect(sheet().textContent).toContain('Week 1 is free');
  expect(sheet().querySelector('[data-nrl-paywall]')).toBeNull();
  sheet().querySelector('[data-nrl-local-play-on]')!.click();
  await shown;
  expect(dialogOpen()).toBe(false);
  expect(demoBlocked(reopen())).toBe(false);
  await showFirstDay();
  showLocalOffer();
  expect(dialogOpen()).toBe(false);
  registerFixturesSystem();
  advanceWeeks(1);
  const saved = reopen();
  expect(saved.week).toBe(2);
  await showFirstDay();
  expect(dialogOpen()).toBe(false);
  for (const leave of [() => closeTopMost(), () => sheet().querySelector('[data-nrl-paywall-later]')!.click()]) {
    showLocalOffer();
    expect(sheet().querySelector('[data-nrl-paywall-buy]')!.textContent).toBe('Unlock full career');
    expect(sheet().querySelector('[data-nrl-paywall-later]')!.textContent).toBe('Not now');
    expect(sheet().querySelector('[data-nrl-paywall-replay]')).toBeNull();
    leave();
    expect(dialogOpen()).toBe(false);
    expect(demoBlocked()).toBe(true);
    expect(getState()).toEqual(saved);
  }
  showLocalOffer();
  await getEntitlementService().purchase('standard');
  expect(dialogOpen()).toBe(false);
  expect(demoBlocked()).toBe(false);
  expect(reopen()).toEqual(saved);
  expect(reload).not.toHaveBeenCalled();
});

it('a purchase still opens the club without a reload', async () => {
  await localClub();
  page();
  const shown = showFirstDay();
  await getEntitlementService().purchase('standard');
  await shown;
  expect(dialogOpen()).toBe(false);
  expect(demoBlocked()).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});
