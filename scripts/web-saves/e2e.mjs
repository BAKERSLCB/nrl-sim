// node scripts/web-account-stack.mjs --saves in a separate shell first.
// Real #1971 OTP and cookie, local synthetic grant, real game Careers panel.
import { playFinalsTrial } from '../e2e-webkit/match/finalsTrial.mjs';
import { closeWeekSummary, playPhoneWeek } from '../e2e-webkit/common.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const site = 'http://127.0.0.1:5179';
const mail = 'http://127.0.0.1:55424/api/v1';
const sql = text => execFileSync('docker', ['exec', '-i', 'big-coach-otp-db-1', 'psql', '-U', 'postgres',
  '-v', 'ON_ERROR_STOP=1', '-At'], { input: text, encoding: 'utf8' }).trim();
const email = randomUUID() + '@example.invalid';
const used = new Set();
async function codeFor(address) {
  for (let i = 0; i < 60; ++i) {
    const { messages } = await (await fetch(mail + '/messages')).json();
    const item = messages.find(m => m.To[0].Address === address && !used.has(m.ID));
    if (item) {
      used.add(item.ID);
      const { Text } = await (await fetch(mail + '/message/' + item.ID)).json();
      return Text.match(/\b\d{6}\b/)[0];
    }
    await wait(250);
  }
  throw Error('Local mail not delivered');
}

const divergent = process.argv.includes('--divergent');
const sizeCheck = divergent || process.argv.includes('--save-limit');
const journey = process.argv.includes('--continue');
const quit = process.argv.includes('--quit');
const stress = process.argv.includes('--stress');
const source = readFileSync((journey || stress || quit || sizeCheck ? undefined : process.argv[2]) ?? 'tests/fixtures/saves/league-career/v32-au-week-19.json', 'utf8');
const fixture = JSON.parse(source);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const pages = [];
const errors = [];
const by = (page, name) => page.locator('[data-nrl-' + name + ']').first();
const action = (page, key) => page.locator('[data-save-action="' + key + '"]').first().tap();
const state = (page, slot, kind) => page.locator(`[data-save-slot="${slot}"][data-sync-state="${kind}"]`).waitFor();
const panel = page => by(page, 'web-saves').tap();
const sqlRows = () => sql(`select count(*) from career_private.slots s join auth.users u on u.id=s.owner_id where u.email='${email}'`);
const guest = page => page.evaluate(() => localStorage.getItem('nrl-sim-save-slot-1'));
const status = (page, args) => page.evaluate(async args => (await fetch('/api/web-saves', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Coach-Request': '1' }, body: JSON.stringify(args),
})).status, args);

async function device(width) {
  const context = await browser.newContext({ viewport: { width, height: width === 844 ? 390 : 320 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(25000);
  page.on('pageerror', e => errors.push(e.name));
  await context.route('**/*', route => new URL(route.request().url()).origin === site ? route.continue() : route.abort());
  await page.goto(site + (journey || stress || quit || sizeCheck ? '/?e2e' : ''));
  return page;
}
async function signIn(page, address, first) {
  await by(page, first ? 'full-game' : 'login').tap();
  if (first) await by(page, 'web-unlock').tap();
  await by(page, 'email').fill(address);
  await by(page, 'send-code').tap();
  await by(page, 'otp').fill(await codeFor(address));
  await by(page, 'verify').tap();
  await by(page, 'logout').waitFor();
}
async function careers(page) {
  await page.reload();
  await page.locator('[data-nrl-back],[data-nrl-web-saves]').first().waitFor();
  if (!await by(page, 'web-saves').count()) await by(page, 'back').tap();
  await panel(page);
}
// Simulate two independent gameplay writes for the short conflict regression
// using the real local adapter. All reconciliation and recovery use the UI.
async function change(page, name) {
  await page.evaluate(async name => {
    const { LocalSaveStore, prefixedStorage } = await import('/src/core/storage/local.ts');
    const { nextMeta, factsOf } = await import('/src/core/storage/meta.ts');
    const prefix = Object.keys(localStorage).find(k => k.startsWith('nrl-sim-web:') && k.endsWith('nrl-sim-save-slot-1')).split('nrl-sim-save-slot-1')[0];
    const store = new LocalSaveStore(prefixedStorage(localStorage, prefix), 3);
    const payload = JSON.stringify({ ...JSON.parse(store.read(1)), clubName: name });
    store.write(1, payload, nextMeta(store.storedMeta(1), payload, factsOf(payload), store.deviceId(), Date.now()));
    store.flush();
  }, name);
}

async function continueGame(page, slot = 1) {
  await page.locator(`[data-save-slot="${slot}"] [data-save-action="continue"]`).tap();
  await page.locator('.nrl-dock').waitFor();
  return page.evaluate(() => {
    const s = window.__nrlState();
    return [s.clubName, s.season, s.week, s.prologue?.firstSigning, s.prologue?.firstFacility];
  });
}

async function paidClub(a) {
  await by(a, 'clubname').fill('Toowoomba Bandits');
  await by(a, 'groundname').fill('The Patch');
  for (const step of ['next', 'start']) await by(a, step).tap();
  for (const step of ['build', 'sign']) {
    await by(a, 'local-' + step).tap();
    await a.locator('.gf-local-choice').first().tap();
  }
  await by(a, 'local-play-on').tap();
  const address = randomUUID() + '@example.invalid';
  await by(a, 'web-unlock').tap();
  await by(a, 'email').fill(address);
  await by(a, 'send-code').tap();
  await by(a, 'otp').fill(await codeFor(address));
  await by(a, 'verify').tap();
  await by(a, 'logout').waitFor();
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${address}'`);
  await careers(a);
  const before = await guest(a);
  const s = JSON.parse(before);
  const first = [s.clubName, s.season, s.week, s.prologue.firstSigning, s.prologue.firstFacility];
  assert.ok(first[0] === 'Toowoomba Bandits' && first[2] === 1 && first[3] && first[4]);
  await state(a, 1, 'empty');
  await action(a, 'attach');
  await action(a, 'confirm');
  await state(a, 1, 'synced');
  assert.deepEqual(await continueGame(a), first);
  console.log('PASS finals, Local club, build, sign, unlock OTP, synthetic paid grant, consent and private Continue');
  await a.evaluate(closeWeekSummary);
  await a.locator('.nrl-tutorial-skip').first().tap({ timeout: 4000 }).catch(() => {});
  let denied = false;
  await a.route('**/api/web-saves', route => {
    const op = route.request().postDataJSON();
    if (!denied && op.p_op === 'write' && op.p_meta.week === 2) {
      denied = true;
      return route.fulfill({ status: 503, body: 'null' });
    }
    return route.fallback();
  });
  await playPhoneWeek(a);
  await a.waitForFunction(() => Object.keys(localStorage).some(k => k.startsWith('nrl-sim-web:') &&
    k.endsWith('nrl-sim-save-slot-1') && JSON.parse(localStorage[k]).week === 2));
  await a.locator('[data-playing-save]').filter({ hasText: /^Synced$/ }).waitFor();
  assert.ok(denied, 'the week 2 upload must withstand a 503 and retry');
  assert.equal(await guest(a), before);
  const b = await device(844);
  await signIn(b, address, false);
  await careers(b);
  await state(b, 1, 'synced');
  const second = [...first];
  second[2] = 2;
  assert.deepEqual(await continueGame(b), second);
  assert.equal(await guest(b), null);
  console.log('PASS actual PLAY WEEK, automatic retry after HTTP 503 and returning Continue on another browser at week 2');
  await careers(b);
  await state(b, 1, 'synced');
  assert.deepEqual(await continueGame(b), second);
  assert.equal(await guest(b), null);
  console.log('PASS reload and private Continue without a guest career');
  await b.close();
  journeys++;
}

async function safeguards() {
  const a = await device(844);
  await signIn(a, email, true);
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${email}'`);
  await a.evaluate(raw => localStorage.setItem('nrl-sim-save-slot-1', raw), source);
  await careers(a);
  await action(a, 'attach');
  await action(a, 'confirm');
  await state(a, 1, 'synced');

  const b = await device(568);
  await signIn(b, email, false);
  await b.evaluate(() => {
    // Exercise Chromium's real per-origin Web Storage quota.
    for (const size of [262144, 4096]) {
      for (let i = 0; i < 100; i++) {
        try { localStorage.setItem('pressure-' + size + '-' + i, 'x'.repeat(size)); }
        catch (err) { if (err.name !== 'QuotaExceededError') throw err; break; }
      }
    }
  });
  await careers(b);
  await state(b, 1, 'storage-full');
  assert.equal(await b.locator('[data-save-action="continue"]').count(), 0);
  assert.equal(await guest(b), null);
  await b.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('pressure-')).forEach(k => localStorage.removeItem(k)));
  await action(b, 'retry');
  await state(b, 1, 'synced');
  console.log('PASS actual storage quota, failed restore, free space and retry');

  const peer = await a.context().newPage();
  await peer.goto(site + '/?e2e');
  await panel(peer);
  await state(peer, 1, 'synced');
  const other = JSON.stringify({ ...fixture, clubName: 'Different guest' });
  await a.evaluate(raw => localStorage.setItem('nrl-sim-save-slot-1', raw), other);
  assert.deepEqual((await continueGame(a)).slice(0, 3), [fixture.clubName, fixture.season, fixture.week]);
  await action(peer, 'continue');
  await peer.getByText('This career is open.', { exact: false }).waitFor();
  await action(peer, 'retry');
  await state(peer, 1, 'busy');
  assert.equal(await guest(a), other);
  console.log('PASS account slot instead of different guest, second tab refused before and after refresh');

  await a.context().setOffline(true);
  await a.locator('[data-private-locked][open]').waitFor();
  await a.context().setOffline(false);
  await a.locator('[data-private-locked][open]').waitFor({ state: 'hidden' });
  await a.locator("[data-expansion-work]").tap();
  await a.locator(".nrl-tutorial-skip").first().tap({ timeout: 4000 }).catch(() => {});
  // A private save fails during play. Logout must not offer an unsafe reload.
  await a.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.startsWith('nrl-sim-web:') && key.endsWith('nrl-sim-save-slot-1'))
        throw new DOMException('Full', 'QuotaExceededError');
      set.call(this, key, value);
    };
    window.clearPressure = () => { Storage.prototype.setItem = set; };
  });
  await a.locator('[data-nav-gear]').tap();
  await a.locator('.nrl-gear-menu [data-screen="settings"]').tap();
  await a.locator('.nrl-settings-textsize [data-seg="larger"]').tap();
  await a.locator('[data-playing-save]').filter({ hasText: 'Storage full' }).waitFor();
  await action(peer, 'back');
  await by(peer, 'login').tap();
  await by(peer, 'logout').tap();
  await a.locator('[data-private-locked][open]').waitFor();
  await a.getByText('Return to Careers', { exact: true }).tap();
  await a.locator('[data-private-locked][open]').filter({ hasText: 'Couldn’t save your changes' }).waitFor();
  await a.evaluate(() => window.clearPressure());
  const stranger = randomUUID() + '@example.invalid';
  await peer.reload();
  await signIn(peer, stranger, true);
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${stranger}'`);
  const scope = a.waitForResponse(r => r.url().endsWith('/api/web-saves') && r.request().postDataJSON().p_op === 'scope');
  await a.getByText('Verify account', { exact: true }).tap();
  await scope;
  await a.locator('[data-private-locked][open]').waitFor();
  await careers(peer);
  await state(peer, 1, 'empty');
  assert.equal(await peer.locator('[data-save-action="continue"]').count(), 0);
  assert.equal(await guest(a), other);
  assert.equal(await guest(b), null);
  assert.equal(sqlRows(), '1');
  console.log('PASS offline lock, same account resume, logout, second paid account stays isolated');
  const returned = a.waitForEvent('load');
  await a.getByText('Return to Careers', { exact: true }).tap();
  await returned;
  assert.equal(await a.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('nrl-sim-web:') && k.endsWith('nrl-sim-save-slot-1'));
    return JSON.parse(localStorage[key]).settings.textSize;
  }), 'larger');
  assert.equal(await guest(a), other);
  console.log('PASS locked quit retained unsaved settings across quota error, account switch and retry');
  assert.deepEqual(errors, []);
}

let journeys = 0;
try {
  if (divergent) await divergentRecovery();
  else if (sizeCheck) await sizeBoundary();
  else if (quit) await quitRecovery();
  else if (stress) await safeguards();
  else if (journey) {
    assert.equal(await playFinalsTrial(browser, site + '/?e2e', paidClub), 0);
    assert.ok(journeys > 0);
    assert.deepEqual(errors, []);
  } else await recovery();
} catch (error) {
  if (!sizeCheck) for (const page of pages.filter(p => !p.isClosed())) console.error(await page.evaluate(() =>
    [...document.querySelectorAll('[data-web-saves], .nrl-title-brand')].map(n => n.textContent?.slice(0, 350))));
  throw error;
} finally { await browser.close(); }

async function recovery() {
  const a = await device(844);
  assert.equal(await status(a, { p_op: 'scope' }), 401);
  await signIn(a, email, true);
  assert.equal(await status(a, { p_op: 'scope' }), 403);
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${email}'`);
  await a.evaluate(raw => {
    localStorage.setItem('nrl-sim-save-slot-1', raw);
    localStorage.setItem('nrl-sim-save-slot-2', raw);
  }, source);
  await careers(a);
  await state(a, 1, 'empty');
  await action(a, 'attach');
  await action(a, 'cancel');
  await state(a, 1, 'empty');
  assert.equal(sqlRows(), '0');
  await action(a, 'attach');
  let fail = true;
  await a.route('**/api/web-saves', route => fail && route.request().postDataJSON().p_op === 'write'
    ? route.fulfill({ status: 503, body: 'null' }) : route.fallback());
  await action(a, 'confirm');
  await state(a, 1, 'failed');
  assert.equal(sqlRows(), '0');
  assert.equal(await guest(a), source);
  await a.context().setOffline(true);
  await a.getByText('Offline. Private saves', { exact: false }).waitFor();
  assert.equal(await a.locator('[data-save-slot]').count(), 0);
  fail = false;
  await a.context().setOffline(false);
  await state(a, 1, 'synced');
  assert.equal(sqlRows(), '1');
  await state(a, 2, 'empty');
  console.log('PASS unpaid denied, cancel, one selected guest, failed write, offline privacy and reconnect');

  const b = await device(568);
  await signIn(b, email, false);
  await careers(b);
  await state(b, 1, 'synced');
  const restored = await b.locator('[data-save-slot="1"] strong').innerText();
  assert.ok(restored.includes(fixture.clubName) && restored.includes(`Season ${fixture.season}, week ${fixture.week}`));
  assert.equal(await guest(b), null);
  console.log('PASS second browser restored the same club, season and week', fixture.season, fixture.week);
  await action(a, 'back');
  await action(b, 'back');
  await change(a, 'First device');
  await change(b, 'Second device');
  await panel(a);
  await state(a, 1, 'synced');
  await panel(b);
  await state(b, 1, 'conflict');
  await action(b, 'both');
  await action(b, 'confirm');
  await state(b, 1, 'synced');
  await state(b, 2, 'synced');
  assert.ok((await b.locator('[data-save-slot="1"] strong').innerText()).includes('First device'));
  assert.ok((await b.locator('[data-save-slot="2"] strong').innerText()).includes('Second device'));
  await action(b, 'backup');
  await action(b, 'confirm');
  await state(b, 3, 'synced');
  assert.ok((await b.locator('[data-save-slot="3"] strong').innerText()).includes(fixture.clubName));
  assert.equal(sqlRows(), '3');
  console.log('PASS Keep both and restore previous version to third slot');
  // A tab missed the logout broadcast. Replace only its disposable cookie
  // with another paid user's, deliberately giving both the same masked hint.
  const c = await device(844);
  const other = email[0] + randomUUID() + '@example.invalid';
  await signIn(c, other, true);
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${other}'`);
  const saved = await b.context().cookies();
  const session = (await c.context().cookies()).find(cookie => cookie.name === 'local-coach-session');
  await b.context().addCookies([session]);
  await action(b, 'retry');
  await b.getByText('Couldn’t check your account.', { exact: false }).waitFor();
  assert.equal(await b.locator('[data-save-slot]').count(), 0);
  assert.equal(sql(`select count(*) from career_private.slots s join auth.users u on u.id=s.owner_id where u.email='${other}'`), '0');
  await b.context().addCookies(saved);
  await action(b, 'retry');
  await state(b, 1, 'synced');
  console.log('PASS missed account switch, same masked hint, fresh verification');
  const owner = sql(`select id from auth.users where email='${email}'`);
  sql(`update coach_private.web_grants set revoked_at=now() where owner_id='${owner}'`);
  await action(b, 'retry');
  await b.getByText('Couldn’t check your account.', { exact: false }).waitFor();
  assert.equal(await b.locator('[data-save-slot]').count(), 0);
  console.log('PASS revoked grant hides private careers');
  await action(a, 'back');
  await by(a, 'login').tap();
  await by(a, 'logout').tap();
  await by(a, 'email').waitFor();
  assert.equal(await status(a, { p_op: 'scope' }), 401);
  assert.equal(await guest(a), source);
  assert.deepEqual(errors, []);
  console.log('PASS logout, original guest unchanged');
}

// Exercise real Save & quit under a delayed and failed upload, then force a
// divergent branch with all slots occupied. No local or remote slot deletion.
async function quitRecovery() {
  const a = await device(844);
  await signIn(a, email, true);
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${email}'`);
  await a.evaluate(raw => {
    for (const i of [1, 2, 3]) localStorage.setItem('nrl-sim-save-slot-' + i,
      JSON.stringify({ ...JSON.parse(raw), clubName: 'Guest ' + i }));
  }, source);
  await careers(a);
  for (const i of [1, 2, 3]) {
    await state(a, i, 'empty');
    await a.locator(`[data-save-slot="${i}"] [data-save-action="attach"]`).tap();
    await action(a, 'confirm');
    await state(a, i, 'synced');
  }
  const b = await device(844);
  await signIn(b, email, false);
  await careers(b);
  await state(b, 3, 'synced');
  const copies = page => page.evaluate(() => [1, 2, 3].map(slot => {
    const key = Object.keys(localStorage).find(k => k.startsWith('nrl-sim-web:') && k.endsWith('nrl-sim-save-slot-' + slot));
    return localStorage[key];
  }));
  const original = await copies(b);
  assert.ok(original.every(Boolean));
  const changeSetting = async (page, size) => {
    await page.locator('[data-nav-gear]').tap();
    await page.locator('.nrl-gear-menu [data-screen="settings"]').tap();
    await page.locator(`.nrl-settings-textsize [data-seg="${size}"]`).tap();
    await page.locator('.nrl-settings-modal .nrl-screen-x').tap();
    await page.locator('[data-nav-gear]').tap();
    await page.locator('.nrl-gear-menu [data-screen="quit"]').tap();
  };
  const logout = async page => {
    await by(page, 'login').tap();
    await by(page, 'logout').tap();
    await by(page, 'email').waitFor();
    await page.reload();
  };
  await continueGame(b);
  await b.locator('[data-expansion-work]').tap();
  await b.locator('.nrl-tutorial-skip').first().tap({ timeout: 4000 }).catch(() => {});
  let fail = true;
  const release = Promise.withResolvers();
  await b.route('**/api/web-saves', async route => {
    if (fail && route.request().postDataJSON().p_op === 'write') {
      await release.promise;
      return route.fulfill({ status: 503, body: 'null' });
    }
    return route.fallback();
  });
  const dialog = b.locator('[data-cloud-quit][open]');
  await changeSetting(b, 'large');
  await dialog.getByText(/Waiting for cloud/).waitFor();
  release.resolve();
  await dialog.getByText(/Couldn’t confirm/).waitFor();
  await action(a, 'retry');
  await state(a, 1, 'synced');
  assert.ok((await copies(a))[0] === original[0]);
  assert.equal(JSON.parse((await copies(b))[0]).settings.textSize, 'large');
  console.log('PASS second browser still has the previous version while this device has the new setting');
  fail = false;
  await dialog.getByText('Retry sync', { exact: true }).tap();
  await by(b, 'web-saves').waitFor();
  await action(a, 'retry');
  await state(a, 1, 'synced');
  assert.equal(JSON.parse((await copies(a))[0]).settings.textSize, 'large');
  console.log('PASS retry confirmed by second browser');
  await panel(b);
  await state(b, 1, 'synced');
  await continueGame(b);
  fail = true;
  await changeSetting(b, 'larger');
  await dialog.getByText(/Couldn’t confirm/).waitFor();
  await dialog.getByText('Keep playing', { exact: true }).tap();
  await b.locator('[data-playing-save]').filter({ hasText: 'Cloud sync failed' }).waitFor();
  await b.locator('[data-nav-gear]').tap();
  await b.locator('.nrl-gear-menu [data-screen="quit"]').tap();
  await dialog.getByText(/Couldn’t confirm/).waitFor();
  await dialog.getByText('Quit with local save', { exact: true }).tap();
  await by(b, 'web-saves').waitFor();
  assert.equal(JSON.parse((await copies(b))[0]).settings.textSize, 'larger');
  const local = await copies(b);
  await logout(b);
  assert.equal(await status(b, { p_op: 'scope' }), 401);
  await action(a, 'back');
  await change(a, 'Cloud club');
  await panel(a);
  await state(a, 1, 'synced');
  const cloud = await copies(a);
  assert.ok(local[0] !== cloud[0]);
  fail = false;
  await signIn(b, email, false);
  for (let pass = 0; pass < 2; pass++) {
    await careers(b);
    await state(b, 1, 'conflict');
    await state(b, 2, 'synced');
    await state(b, 3, 'synced');
    assert.equal(await b.locator('[data-save-slot="1"] button').count(), 0);
    await b.getByText(/Keep this browser’s data/).waitFor();
    await action(a, 'retry');
    await state(a, 1, 'synced');
    const deviceRows = await copies(b);
    const cloudRows = await copies(a);
    for (const i of [0, 1, 2]) {
      assert.ok(deviceRows[i] === local[i] && cloudRows[i] === cloud[i]);
      if (i) assert.ok(deviceRows[i] === original[i] && cloudRows[i] === original[i]);
    }
    assert.equal(sqlRows(), '3');
    if (!pass) {
      await action(b, 'back');
      await logout(b);
      await signIn(b, email, false);
    }
  }
  assert.equal(await guest(b), null);
  assert.deepEqual(errors, []);
  console.log('PASS full conflict retained both branches and both other careers across reload, sign-out and return');

  // The remaining slots still work. Lose connectivity during quit, leave
  // the document's writer and retry the queued checkpoint after reconnect.
  await continueGame(a, 2);
  await a.locator('[data-expansion-work]').tap();
  await a.locator('.nrl-tutorial-skip').first().tap({ timeout: 4000 }).catch(() => {});
  await a.route('**/api/web-saves', route => route.request().postDataJSON().p_op === 'write'
    ? route.fulfill({ status: 503, body: 'null' }) : route.fallback());
  await changeSetting(a, 'large');
  await a.locator('[data-cloud-quit][open]').getByText(/Couldn’t confirm/).waitFor();
  await a.context().setOffline(true);
  await a.getByText('Close with local save', { exact: true }).tap();
  await a.getByText(/Career closed on this browser/).waitFor();
  assert.equal(await a.evaluate(async () =>
    (await navigator.locks.query()).held.some(lock => lock.name.includes('save-writer'))), false);
  await a.unroute('**/api/web-saves');
  await a.context().setOffline(false);
  await a.getByText('Return to Careers', { exact: true }).tap();
  await panel(a);
  await state(a, 2, 'synced');
  await action(b, 'retry');
  await state(b, 2, 'synced');
  await state(b, 1, 'conflict');
  const after = await copies(b);
  assert.equal(JSON.parse(after[1]).settings.textSize, 'large');
  assert.ok(after[0] === local[0] && after[2] === original[2]);
  assert.deepEqual(errors, []);
  console.log('PASS offline exit released the writer and the queued save reached another browser after reconnect');
}

function advance(page, raw) {
  // Substitute the next season through the real adapter. Validate it for
  // admission before rehearsing the upload and ordinary browser Continue.
  return page.evaluate(async raw => {
    const { LocalSaveStore, prefixedStorage } = await import('/src/core/storage/local.ts');
    const { nextMeta, factsOf } = await import('/src/core/storage/meta.ts');
    const { saveJson } = await import('/src/core/storage/saveJson.ts');
    const { migrateState } = await import('/src/core/save.ts');
    const state = JSON.parse(raw);
    if (saveJson(state) !== raw || !migrateState(state).ok) throw Error('Expected an admitted QA save');
    const key = Object.keys(localStorage).find(k => k.startsWith('nrl-sim-web:') && k.endsWith('nrl-sim-save-slot-1'));
    const prefix = key.split('nrl-sim-save-slot-1')[0];
    const store = new LocalSaveStore(prefixedStorage(localStorage, prefix), 3);
    const meta = nextMeta(store.storedMeta(1), raw, factsOf(raw), store.deviceId(), Date.now());
    store.write(1, raw, meta, undefined, true, undefined, store.read(1));
    store.flush();
  }, raw);
}

// Pass three adjacent closed-season QA artifacts, generated locally. Only
// aggregate sizes and pass/fail are logged. All accounts and data are disposable.
async function sizeBoundary() {
  const [prior, near, over] = process.argv.slice(3).map(path => readFileSync(path, 'utf8'));
  const limit = 2 * 1024 * 1024;
  const lengths = [prior, near, over].map(raw => Buffer.byteLength(raw));
  assert.ok(lengths[0] < lengths[1] && lengths[1] <= limit && lengths[1] > limit * 0.98 && lengths[2] > limit);
  const a = await device(844);
  await signIn(a, email, true);
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${email}'`);
  await a.evaluate(raw => localStorage.setItem('nrl-sim-save-slot-1', raw), prior);
  await careers(a);
  await action(a, 'attach');
  await action(a, 'confirm');
  await state(a, 1, 'synced');
  const row = () => sql(`select octet_length(payload),octet_length(previous_payload),pg_column_size(payload),
    pg_column_size(previous_payload),s.xmin from career_private.slots s join auth.users u on u.id=s.owner_id
    where u.email='${email}' and slot=1`);
  await action(a, 'back');
  await advance(a, near);
  await panel(a);
  await state(a, 1, 'synced');
  const before = row();
  assert.deepEqual(before.split('|').slice(0, 2).map(Number), [lengths[1], lengths[0]]);
  console.log('PASS near limit, raw bytes and stored column bytes including previous', before.split('|').slice(0, 4).map(Number));
  await action(a, 'back');
  await advance(a, over);
  // Exercise the server limit independently of the client-side preflight.
  const result = await a.evaluate(async () => {
    const key = Object.keys(localStorage).find(k => k.startsWith('nrl-sim-web:') && k.endsWith('nrl-sim-save-slot-1'));
    const meta = JSON.parse(localStorage[key.replace('save-slot-', 'save-meta-')]);
    const body = JSON.stringify({ p_op: 'write', p_scope: key.split(':')[1], p_slot: 1, p_payload: localStorage[key],
      p_meta: meta, p_expected: meta.lastSyncedChecksum });
    const res = await fetch('/api/web-saves', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Coach-Request': '1' }, body });
    return [res.status, new TextEncoder().encode(body).length];
  });
  assert.equal(result[0], 413);
  assert.ok(result[1] < 3 * 1024 * 1024);
  assert.equal(row(), before);
  console.log('PASS over limit, payload and JSON request bytes', lengths[2], result[1]);
  let writes = 0;
  a.on('request', req => {
    if (req.url().endsWith('/api/web-saves') && req.postDataJSON().p_op === 'write') writes++;
  });
  await panel(a);
  await state(a, 1, 'too-large');
  await action(a, 'retry');
  await state(a, 1, 'too-large');
  await careers(a);
  await state(a, 1, 'too-large');
  const overState = JSON.parse(over);
  const loaded = await continueGame(a);
  assert.ok(loaded[0] === overState.clubName && loaded[1] === overState.season && loaded[2] === overState.week);
  await a.locator('[data-playing-save]').filter({ hasText: 'Saved here only' }).waitFor();
  const b = await device(844);
  await signIn(b, email, false);
  await careers(b);
  await state(b, 1, 'synced');
  await action(b, 'backup');
  await action(b, 'confirm');
  await state(b, 2, 'synced');
  const restored = await b.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('nrl-sim-web:') && k.endsWith('nrl-sim-save-slot-1'));
    return [localStorage[key], localStorage[key.slice(0, -1) + '2']];
  });
  assert.ok(restored[0] === near && restored[1] === prior);
  assert.equal(row(), before);
  assert.equal(writes, 0);
  await a.locator('[data-playing-save]').filter({ hasText: 'Saved here only' }).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS oversized Continue after reload, zero client writes, previous and latest recovered byte for byte');
}

// Two admitted QA seasons on opposite sides of the limit. No payloads logged.
async function divergentRecovery() {
  const [near, over] = process.argv.slice(3).map(path => readFileSync(path, 'utf8'));
  assert.ok(Buffer.byteLength(near) <= 2097152 && Buffer.byteLength(over) > 2097152);
  const a = await device(844);
  await signIn(a, email, true);
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${email}'`);
  await a.evaluate(raw => localStorage.setItem('nrl-sim-save-slot-1', raw), source);
  await careers(a);
  await action(a, 'attach');
  await action(a, 'confirm');
  await state(a, 1, 'synced');
  await action(a, 'back');
  await advance(a, near);
  await panel(a);
  await state(a, 1, 'synced');
  const b = await device(568);
  await signIn(b, email, false);
  await careers(b);
  await state(b, 1, 'synced');
  let writes = 0;
  a.on('request', req => {
    if (req.url().endsWith('/api/web-saves') && req.postDataJSON().p_op === 'write') writes++;
  });
  await action(a, 'back');
  await advance(a, over);
  await action(b, 'back');
  await change(b, 'Cloud club');
  await panel(b);
  await state(b, 1, 'synced');
  await panel(a);
  await state(a, 1, 'conflict');
  const card = a.locator('[data-save-slot="1"]');
  await card.getByText('Play local copy only ▸').waitFor();
  assert.equal(await card.locator('[data-save-action="both"]').count(), 0);
  await action(b, 'back');
  await change(b, 'Cloud club II');
  await b.evaluate(raw => {
    for (const slot of [2, 3]) localStorage.setItem('nrl-sim-save-slot-' + slot,
      JSON.stringify({ ...JSON.parse(raw), clubName: 'Other club ' + slot }));
  }, source);
  await careers(b);
  for (const slot of [2, 3]) {
    await state(b, slot, 'empty');
    await b.locator(`[data-save-slot="${slot}"] [data-save-action="attach"]`).tap();
    await action(b, 'confirm');
    await state(b, slot, 'synced');
  }
  await card.locator('button').tap();
  await a.getByText(/A save changed during sync/).waitFor();
  console.log('PASS stale choice refused, no oversized Keep both with free slots');
  const rows = () => sql(`select slot,xmin from career_private.slots where owner_id =
    (select id from auth.users where email='${email}') order by slot`);
  const before = rows();
  assert.equal(sqlRows(), '3');
  const copies = page => page.evaluate(() => [1, 2, 3].map(slot => {
    const key = Object.keys(localStorage).find(k => k.startsWith('nrl-sim-web:') && k.endsWith('nrl-sim-save-slot-' + slot));
    return localStorage[key];
  }));
  const cloud = await copies(b);
  const facts = raw => {
    const { clubName, season, week } = JSON.parse(raw);
    return [clubName, season, week];
  };
  const label = raw => {
    const [club, season, week] = facts(raw);
    return `${club} · Season ${season}, week ${week}`;
  };
  const check = async () => {
    await state(a, 1, 'conflict');
    await state(a, 3, 'synced');
    await card.getByText('This browser only · ' + label(over)).waitFor();
    await card.getByText('Other devices can Continue · ' + label(cloud[0])).waitFor();
    assert.equal(await card.locator('button').count(), 1);
    const local = await copies(a);
    assert.ok(local[1] === cloud[1] && local[2] === cloud[2] && await guest(a) === source);
    assert.equal(rows(), before);
    assert.equal(writes, 0);
  };
  await action(a, 'retry');
  await check();
  // Failure to persist the protection must leave the original bytes and
  // lock available for a fresh attempt. Reload removes this simulated quota.
  await a.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.endsWith('nrl-sim-web-local-only-1')) throw new DOMException('Full', 'QuotaExceededError');
      set.call(this, key, value);
    };
  });
  await card.locator('button').tap();
  await a.getByText(/Browser storage is full/).waitFor();
  assert.ok((await copies(a))[0] === over);
  assert.equal(await a.evaluate(async () =>
    (await navigator.locks.query()).held.some(lock => lock.name.includes('save-writer'))), false);
  console.log('PASS local protection quota failure retained the career and released its writer');
  await careers(a);
  await check();
  const play = async () => {
    assert.deepEqual((await continueGame(a)).slice(0, 3), facts(over));
    await a.locator('[data-playing-save]').filter({ hasText: /Other devices use the cloud copy/ }).waitFor();
  };
  await play();
  await a.locator('.nrl-tutorial-skip').first().tap({ timeout: 1500 }).catch(() => {});
  const close = a.locator('.nrl-modal-backdrop').getByRole('button', { name: 'Close', exact: true }).last();
  if (await close.isVisible()) await close.tap();
  await a.locator('[data-nav-gear]').tap();
  await a.locator('.nrl-gear-menu [data-screen="settings"]').tap();
  await a.locator('.nrl-settings-textsize [data-seg="larger"]').tap();
  await a.locator('.nrl-settings-modal .nrl-screen-x').tap();
  await a.locator('[data-nav-gear]').tap();
  await a.locator('.nrl-gear-menu [data-screen="quit"]').tap();
  const dialog = a.locator('[data-cloud-quit][open]');
  await dialog.getByText(/Saved on this browser only/).waitFor();
  assert.equal(await dialog.getByText('Retry sync').isVisible(), false);
  await dialog.getByText('Quit with local save').tap();
  await by(a, 'web-saves').waitFor();
  await by(a, 'login').tap();
  await by(a, 'logout').tap();
  await by(a, 'email').waitFor();
  await a.reload();
  assert.equal(await status(a, { p_op: 'scope' }), 401);
  const stranger = randomUUID() + '@example.invalid';
  await signIn(a, stranger, true);
  sql(`insert into coach_private.web_grants(owner_id,verified_order) select id,id::text from auth.users where email='${stranger}'`);
  await careers(a);
  await state(a, 1, 'empty');
  assert.equal(await a.locator('[data-save-action="continue"]').count(), 0);
  await action(a, 'back');
  await by(a, 'login').tap();
  await by(a, 'logout').tap();
  await by(a, 'email').waitFor();
  await a.reload();
  await signIn(a, email, false);
  await careers(a);
  await check();
  await play();
  assert.equal(await a.evaluate(() => window.__nrlState().settings.textSize), 'larger');
  await a.context().setOffline(true);
  await a.getByText('Close with local save', { exact: true }).tap();
  await a.getByText(/Career closed on this browser/).waitFor();
  await a.context().setOffline(false);
  await a.getByText('Return to Careers', { exact: true }).tap();
  await panel(a);
  await check();
  await play();
  assert.equal(await a.evaluate(() => window.__nrlState().settings.textSize), 'larger');
  assert.equal(rows(), before);
  assert.equal(writes, 0);
  assert.deepEqual((await continueGame(b)).slice(0, 3), facts(cloud[0]));
  assert.deepEqual(errors, []);
  console.log('PASS full slots, local-only edit, quit, logout, offline close, verified return and separate cloud Continue');
}
