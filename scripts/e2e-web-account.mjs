// Disposable loopback stack only. No provider secrets, mail or OTPs in output.
import { playFinalsTrial } from './e2e-webkit/match/finalsTrial.mjs';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

const site = 'http://127.0.0.1:5179';
const mail = 'http://127.0.0.1:55424/api/v1/messages';
const sql = text => execFileSync('docker', ['exec', '-i', 'big-coach-otp-db-1', 'psql', '-U', 'postgres',
  '-v', 'ON_ERROR_STOP=1', '-At'], {input:text, encoding:'utf8'}).trim();

const used = new Set();
async function inbox(address) {
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(mail)).json();
    const m = messages.find(x => x.To[0].Address === address && !used.has(x.ID));
    if (m) {
      const item = await (await fetch(mail.replace('/messages','/message/') + m.ID)).json();
      const code = item.Text.match(/\b[0-9]{6}\b/)?.[0];
      if (!code) throw new Error('Expected the six-digit template');
      used.add(m.ID);
      return code;
    }
    await wait(250);
  }
  throw new Error('Local email delivery timed out');
}

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const context = await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
let page = await context.newPage();
page.setDefaultTimeout(15000);
const by = name => page.locator('[data-nrl-' + name + ']').first();
const tap = name => by(name).tap();
const alice = 'a' + randomUUID() + '@example.invalid';
const bob = 'b' + randomUUID() + '@example.invalid';
const call = action => page.evaluate(async body => (await fetch('/api/web-account', {
  method:'POST', headers:{'Content-Type':'application/json','X-Coach-Request':'1'}, body:JSON.stringify(body),
})).json(), action);
// Probe the same service the game uses, after driving the real visible controls.
async function expectWebAccess(owned) {
  const ent = await page.evaluate(async () =>
    (await import('/src/commercial/entitlements.ts')).getEntitlementService().snapshot());
  assert.equal(ent.source, 'web');
  assert.equal(ent.tier, owned ? 'standard' : 'demo');
  assert.deepEqual(ent.platforms, owned ? ['web'] : []);
}
async function requestCode(address) {
  await tap('full-game');
  await tap('web-unlock');
  await by('email').fill(address);
  await tap('send-code');
  await by('otp').waitFor();
  return inbox(address);
}
async function verify(code) {
  await by('otp').fill(code);
  await tap('verify');
  await by('logout').waitFor();
}

let journeys = 0;
async function verifyLocalClub(tab) {
  const item = name => tab.locator('[data-nrl-' + name + ']').first();
  const press = name => item(name).tap();
  const facts = () => tab.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('nrl-sim-save-slot-1'));
    return [s.week, s.clubName, s.prologue.firstSigning, s.prologue.firstFacility];
  });
  await item('clubname').fill('Toowoomba Bandits');
  await item('groundname').fill('The Patch');
  await press('next');
  await press('start');
  for (const step of ['build','sign']) {
    assert.equal(await item('paywall').count(), 0);
    await press('local-' + step);
    await tab.locator('.gf-local-choice').first().tap();
  }
  await press('local-play-on');
  const before = await facts();
  assert.ok(before[0] === 1 && before[1] === 'Toowoomba Bandits' && before[2] && before[3]);
  assert.equal(await item('paywall-buy').count(), 0);
  await press('web-unlock');
  const address = randomUUID() + '@example.invalid';
  await item('email').fill(address);
  await press('send-code');
  await item('otp').fill(await inbox(address));
  await press('verify');
  await item('logout').waitFor();
  await press('paywall-later');
  await tab.reload();
  await press('continue-1');
  await press('local-play-on');
  await item('logout').waitFor();
  assert.deepEqual(await facts(), before);
  await press('logout');
  await item('web-unlock').waitFor();
  assert.deepEqual(await facts(), before);
  journeys++;
}

try {
  if (process.argv.includes('--club')) {
    assert.equal(await playFinalsTrial(browser, site + '/?e2e', verifyLocalClub), 0);
    assert.ok(journeys > 0, 'Need a winning semi to prove club continuity');
    console.log('PASS guest finals through real OTP, Not now, reload, same club, logout');
  } else {
    await context.route('**/*', route => new URL(route.request().url()).origin === site ? route.continue() : route.abort());
    await page.goto(site);
    await by('prologue-start').waitFor();
    assert.equal(await by('email').count(), 0);
    assert.equal(await page.evaluate(() => '__nrlEntitlements' in window), false);
    const expired = 'expired-' + randomUUID() + '@example.invalid';
    const stale = await requestCode(expired);
    sql("update auth.users set confirmation_sent_at=now()-interval '1 day' where email='" + expired + "'");
    await by('otp').fill(stale);
    await tap('verify');
    await page.getByText('Invalid or expired code', {exact:false}).waitFor();
    assert.equal((await call({action:'status'})).state,'guest');
    await page.reload();
    const challenge = page.waitForResponse(r => r.url().endsWith('/api/web-account') && r.request().postDataJSON()?.action === 'send');
    const code = await requestCode(alice);
    const {flow} = await (await challenge).json();
    await by('otp').fill(code === '000000' ? '000001' : '000000');
    await tap('verify');
    await page.getByText('Invalid or expired code', {exact:false}).waitFor();
    await verify(code);
    assert.deepEqual(await call({action:'verify',intent:'unlock',flow,code}), {state:'expired'});
    assert.equal((await call({action:'status'})).owned, false);
    assert.equal(await page.evaluate(() => /coach-session/.test(document.cookie)), false);
    assert.ok((await page.context().cookies()).some(c => c.name.endsWith('coach-session') && c.httpOnly));
    const stored = await page.evaluate(() => JSON.stringify([localStorage,sessionStorage]));
    assert.ok(!stored.includes(alice) && !stored.includes(code) && !stored.includes('access_token'));
    console.log('PASS guest, actual Supabase email, expired and wrong code, single use, private cookie, no grant');
    // A synthetic grant in the disposable database, never through a payment service.
    sql("insert into coach_private.web_grants(owner_id,verified_order) select id, id::text from auth.users where email='" + alice + "'");
    await page.reload();
    // With --saves a returning member lands directly on Careers, including
    // on a browser that has never created a guest club.
    await page.locator('[data-nrl-back],[data-nrl-web-saves]').first().waitFor();
    if (!await by('web-saves').count()) await by('back').tap();
    await tap('login');
    await page.getByText('Web purchase verified').waitFor();
    await expectWebAccess(true);
    assert.equal(await page.evaluate(() => localStorage.getItem('nrl-sim-entitlements-cache')), null);
    await tap('logout');
    await by('email').waitFor();
    await page.reload();
    const second = await requestCode(bob);
    await verify(second);
    await expectWebAccess(false);
    const other = await call({action:'status'});
    assert.ok(other.state === 'signed' && !other.owned && other.hint.startsWith('b'));
    console.log('PASS restore verified grant, logout, switch, no ownership carried over');
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k,v) {
        if (k === 'nrl-sim-web-logout-pending') throw new DOMException('Full','QuotaExceededError');
        set.call(this,k,v);
      };
    });
    await page.context().setOffline(true);
    await tap('logout');
    await page.getByText('Finish signing out', {exact:true}).waitFor();
    assert.ok(await page.evaluate(() => !localStorage.getItem('nrl-sim-web-logout-pending') && document.cookie.includes('coach-logout=1')));
    await page.close();
    // Reload the same browser profile after offline sign-out.
    page = await context.newPage();
    await context.setOffline(false);
    const first = page.waitForRequest(r => r.url().endsWith('/api/web-account'));
    await page.goto(site);
    assert.equal((await first).postDataJSON().action,'logout');
    await page.waitForFunction(() => !document.cookie.includes('coach-logout=1'));
    assert.equal((await call({action:'status'})).state, 'guest');
    assert.equal(sql("select has_function_privilege('authenticated','public.coach_account(text,text,text,text,text,text,uuid,uuid)','execute')"), 'f');
    assert.equal(sql("select has_schema_privilege('anon','coach_private','usage')"), 'f');
    console.log('PASS offline logout with full storage, reload and database privilege checks');
    // Prove a return cannot implicitly create an account. Expire the local
    // challenge independently of the OTP service to exercise our own lifetime.
    const unknown = randomUUID() + '@example.invalid';
    const pending = await call({action:'send', intent:'return', email:unknown});
    assert.equal(sql("select count(*) from auth.users where email='" + unknown + "'"), '0');
    sql("update coach_private.challenges set expires_at=now() where address='" + unknown + "'");
    assert.equal((await call({action:'verify',intent:'return',flow:pending.flow,code:'123456'})).state, 'expired');
    console.log('PASS returning user only, challenge expiry');
    await page.reload();
    await tap('login');
    await by('email').fill(alice);
    await tap('send-code');
    await verify(await inbox(alice));
    await page.getByText('Web purchase verified').waitFor();
    await expectWebAccess(true);
    await tap('delete-account');
    await wait(1500); // Disposable SMTP cooldown is one second.
    await tap('send-code');
    await by('otp').waitFor();
    const deletionCode = await inbox(alice);
    const current = await call({action:'status'});
    assert.ok(current.flow && current.owned);
    for (const attempt of [{intent:'return',flow:current.flow},{intent:'delete',flow}]) {
      assert.equal((await call({...attempt, action:'verify',code:deletionCode})).state,'expired');
    }
    // Simulate leaving the tab for the mailbox and returning to the same form.
    const status = page.waitForResponse(r => r.url().endsWith('/api/web-account') && r.request().postDataJSON()?.action === 'status');
    await page.evaluate(() => {
      for (const value of [true,false]) {
        Object.defineProperty(document,'hidden',{configurable:true,value});
        document.dispatchEvent(new Event('visibilitychange'));
      }
      delete document.hidden;
    });
    await status;
    await by('otp').fill(deletionCode);
    // Hold the verification request so a second tap cannot hide a successful result.
    const pendingVerify = page.waitForRequest(r =>
      r.url().endsWith('/api/web-account') && r.postDataJSON()?.action === 'verify');
    const release = Promise.withResolvers();
    await page.route('**/api/web-account', async route => {
      if (route.request().postDataJSON()?.action === 'verify') {
        await release.promise;
      }
      await route.fallback();
    });
    await tap('verify');
    await pendingVerify;
    try {
      await tap('new-code');
      assert.equal(await by('otp').count(), 1, 'Verification must keep its original form');
    } finally { release.resolve(); }
    await page.getByText('Deletion requested',{exact:true}).waitFor();
    await expectWebAccess(false);
    assert.equal((await call({action:'status'})).state, 'guest');
    assert.equal(sql("select count(*) from coach_private.deletion_requests d join auth.users u on d.owner_id=u.id where u.email='" + alice + "'"), '1');
    console.log('PASS paid recovery, mailbox return, form and intent binding, reauthenticated deletion lock');
  }
} finally { await browser.close(); }
