import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { PLAY_APP_ID, playProfile } from '../scripts/playProfile';

const closed = {
  VITE_APP_ENV: 'android-play', VITE_RELEASE: '1', VITE_DEV_SETTINGS: '0', VITE_COMMERCIAL: '0',
};

it('blocks unverified public builds, including the old free default, mock and supposed production keys', () => {
  for (const env of [
    { VITE_APP_ENV: 'android-play' }, closed, { VITE_RELEASE: 'yes' },
    { VITE_APP_ENV: ' PROD ', VITE_COMMERCIAL: '1' },
    { ...closed, VITE_COMMERCIAL: '1', NRL_RC_PUBLIC_KEY: 'goog_example' },
  ]) expect(() => playProfile(env, false, true)).toThrow(/Play release/);
});

it('builds the paid app only when asked by name, with nothing for testers or developers in it', () => {
  // Fixture identifiers only.
  const paid = { ...closed, VITE_COMMERCIAL: '1', NRL_RC_MODE: 'live', NRL_RC_APP_ID: PLAY_APP_ID,
    NRL_RC_PRODUCT_ID: 'career', NRL_RC_PUBLIC_KEY: 'goog_' + 'fixture' };
  expect(playProfile(paid, false, true)).toBe('paid');
  expect(() => playProfile(paid, true, true)).toThrow();
  expect(() => playProfile(paid, false, false)).toThrow();
  for (const override of [
    { NRL_RC_MODE: 'sandbox' }, { NRL_RC_MODE: '' }, { VITE_RELEASE: '0' }, { VITE_DEV_SETTINGS: '1' }, { VITE_COMMERCIAL: '0' },
    { VITE_APP_ENV: 'prod' }, { NRL_RC_APP_ID: PLAY_APP_ID + '.test' }, { NRL_RC_PUBLIC_KEY: '' }, { NRL_RC_PUBLIC_KEY: 'test_' + 'fixture' },
    { VITE_WEB_CHECKOUT_URL: 'https://example.org' }, { VITE_E2E_ADVANCE_PROBE: '1' }, { VITE_CALLER_C: '1' }, { NRL_MATCH_PREVIEW_LENGTH: '60' },
  ]) expect(() => playProfile({ ...paid, ...override }, false, true), JSON.stringify(override)).toThrow();
  expect(readFileSync('android/app/build.gradle', 'utf8')).toContain('applicationId "' + PLAY_APP_ID + '"');
});

it('blocks development-only URL overrides even with the release switches set', () => {
  expect(() => playProfile(closed, true, false)).toThrow(/production Vite/);
  expect(() => playProfile(closed, false, false)).toThrow(/production Vite/);
  expect(playProfile({ VITE_APP_ENV: 'android-test' }, false, false)).toBe('private');
});

it('keeps tester tools private and requires a clean closed-test build', () => {
  expect(playProfile({ VITE_APP_ENV: 'android-test', VITE_COMMERCIAL: '1' }, false, true)).toBe('private');
  expect(playProfile(closed, true, true)).toBe('closed');
  for (const override of [
    { NRL_MATCH_PREVIEW_LENGTH: '60' }, { VITE_CALLER_C: '1' }, { VITE_E2E_ADVANCE_PROBE: '1' },
    { VITE_COMMERCIAL: '1' }, { VITE_DEV_SETTINGS: '1' }, { VITE_RELEASE: '0' },
    { VITE_POSTHOG_KEY: 'unexpected' }, { VITE_WEB_CHECKOUT_URL: 'https://example.org' },
    { NRL_RC_MODE: 'test-store' }, { NRL_RC_PUBLIC_KEY: 'test_example' },
    { VITE_REVENUECAT_KEY: 'test_example' }, { VITE_OTHER: 'test_example' },
  ]) expect(() => playProfile({ ...closed, ...override }, true, true)).toThrow();
});

it('checks synced files, including a stale lazy chunk, before upload-key signing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'play-profile-'));
  const write = (name: string, value: string) => writeFileSync(join(dir, name), value);
  const accepted = (flag = '1', env = {}) => spawnSync('sh', ['scripts/check-play-profile.sh', dir], {
    env: { PATH: process.env.PATH, NRL_CLOSED_TEST: flag, ...env },
  }).status === 0;
  try {
    mkdirSync(join(dir, 'assets'));
    write('assets/index.js', 'ok');
    expect(accepted()).toBe(false);
    write('android-profile.txt', 'private');
    expect(accepted()).toBe(false);
    write('android-profile.txt', 'closed');
    expect(accepted('0')).toBe(false);
    expect(accepted()).toBe(true);
    write('native-store-mode.txt', 'private-demo');
    expect(accepted()).toBe(false);
    write('native-store-mode.txt', 'off');
    write('assets/lazy.js', "const sdk = 'test_example'");
    expect(accepted()).toBe(false);
    const paid = { NRL_RC_MODE: 'live', VITE_RELEASE: '1', VITE_COMMERCIAL: '1' };
    write('android-profile.txt', 'paid');
    write('native-store-mode.txt', 'live');
    expect(accepted('0', paid)).toBe(false);
    write('assets/lazy.js', 'ok');
    expect(accepted('0', paid)).toBe(true);
    expect(accepted('0')).toBe(false);
    expect(accepted('1', paid)).toBe(false);
    write('native-store-mode.txt', 'sandbox');
    expect(accepted('0', paid)).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('declares a landscape game for Android 16 large screens', () => {
  const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  expect(manifest).toMatch(/<application[^>]*android:appCategory="game"/);
  expect(manifest).toMatch(/<activity[^>]*android:screenOrientation="sensorLandscape"/);
});
