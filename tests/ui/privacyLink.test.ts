import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRIVACY_URL, privacyHref } from '../../src/ui/privacyLink';

// #455: the privacy page is public/privacy.html, linked from Settings.

describe('the Settings privacy link', () => {
  it('points beside the game on the web, whatever the base', () => {
    expect(privacyHref(false, '/')).toBe('/privacy.html');
    expect(privacyHref(false, '/nrl-sim/')).toBe('/nrl-sim/privacy.html');
    expect(privacyHref(false, '/nrl-sim')).toBe('/nrl-sim/privacy.html');
  });

  it('points at the live page in the apps', () => {
    expect(privacyHref(true, '/')).toBe(PRIVACY_URL);
    expect(PRIVACY_URL).toBe('https://straightcooked.com/privacy');
  });
});

describe('public/privacy.html', () => {
  const html = readFileSync('public/privacy.html', 'utf8');

  it('says what the game collects, where, and who it is not for', () => {
    for (const phrase of ['PostHog', 'EU', 'Free play uses no accounts', 'optional coach name', 'Optional play stats and error reports', 'fixed code', 'free finals trial', 'no ads', "don't sell", 'under 13', 'Privacy Act', 'Effective 24 December 2026', 'unless you agree', 'Share play stats']) {
      expect(html.toLowerCase()).toContain(phrase.toLowerCase());
    }
  });

  it('separates optional stats from web sessions, private saves and mobile purchase checks', () => {
    expect(html).not.toContain('The game itself sets no cookies');
    for (const phrase of ['Guest play and play stats need no cookies', 'essential cookies', '10 minutes', '7 days', '8 days', 'local guest save',
      'Signing in alone does not upload a guest save', 'full save, including names and progress',
      'RevenueCat uses an anonymous purchase ID', 'without a game account']) {
      expect(html).toContain(phrase);
    }
  });

  it('has its privacy contact and no placeholder left', () => {
    expect(html).toContain('mailto:support@straightcooked.com');
    expect(html).not.toMatch(/TODO/);
    const addresses = [...new Set(html.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [])];
    expect(addresses).toEqual(['support@straightcooked.com']);
  });

  it('is a plain page: no scripts, no outside styles, fonts or trackers', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<link[^>]+rel=["']?stylesheet/i);
    expect(html).not.toMatch(/@import|url\(/i);
  });
});
