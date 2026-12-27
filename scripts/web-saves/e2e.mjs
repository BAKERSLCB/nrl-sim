// node scripts/web-account-stack.mjs --saves in a separate shell first.
// Real #1971 OTP and cookie, local synthetic grant, real game Careers panel.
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

const source = readFileSync(process.argv[2] ?? 'tests/fixtures/saves/league-career/v32-au-week-19.json', 'utf8');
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
  const page = await browser.newPage({ viewport: { width, height: width === 844 ? 390 : 320 }, hasTouch: true, isMobile: true });
  pages.push(page);
  page.setDefaultTimeout(25000);
  page.on('pageerror', e => errors.push(e.name));
  await page.route('**/*', route => new URL(route.request().url()).origin === site ? route.continue() : route.abort());
  await page.goto(site);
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
// Private Continue isn't wired. Simulate two independent gameplay writes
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

try {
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
} catch (error) {
  for (const page of pages) console.error(await page.evaluate(() =>
    [...document.querySelectorAll('[data-nrl-login-panel], [data-web-saves], .nrl-title-brand')].map(n => n.textContent?.slice(0, 350))));
  throw error;
} finally { await browser.close(); }
