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
const page = await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
page.setDefaultTimeout(15000);
const by = name => page.locator('[data-nrl-' + name + ']').first();
const tap = name => by(name).tap();
const alice = 'a' + randomUUID() + '@example.invalid';
const bob = 'b' + randomUUID() + '@example.invalid';
const call = action => page.evaluate(async body => (await fetch('/api/web-account', {
  method:'POST', headers:{'Content-Type':'application/json','X-Coach-Request':'1'}, body:JSON.stringify(body),
})).json(), action);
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
    await page.route('**/*', route => new URL(route.request().url()).origin === site ? route.continue() : route.abort());
    await page.goto(site);
    await by('prologue-start').waitFor();
    assert.equal(await by('email').count(), 0);
    assert.equal(await page.evaluate(() => '__nrlEntitlements' in window), false);
    const code = await requestCode(alice);
    await by('otp').fill(code === '000000' ? '000001' : '000000');
    await tap('verify');
    await page.getByText('Invalid or expired code', {exact:false}).waitFor();
    await verify(code);
    assert.deepEqual(await call({action:'verify',code}), {state:'expired'});
    assert.equal((await call({action:'status'})).owned, false);
    assert.equal(await page.evaluate(() => /coach-session/.test(document.cookie)), false);
    assert.ok((await page.context().cookies()).some(c => c.name.endsWith('coach-session') && c.httpOnly));
    const stored = await page.evaluate(() => JSON.stringify([localStorage,sessionStorage]));
    assert.ok(!stored.includes(alice) && !stored.includes(code) && !stored.includes('access_token'));
    console.log('PASS guest, actual Supabase email, wrong code, single use, private cookie, no grant');
    // A synthetic grant in the disposable database, never through a payment service.
    sql("insert into coach_private.web_grants(owner_id,verified_order) select id, id::text from auth.users where email='" + alice + "'");
    await page.reload();
    await by('back').tap();
    await tap('login');
    await page.getByText('Web purchase verified').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('nrl-sim-entitlements-cache')), null);
    await tap('logout');
    await by('email').waitFor();
    await page.reload();
    const second = await requestCode(bob);
    await verify(second);
    const other = await call({action:'status'});
    assert.ok(other.state === 'signed' && !other.owned && other.hint.startsWith('b'));
    console.log('PASS restore verified grant, logout, switch, no ownership carried over');
    await page.context().setOffline(true);
    await tap('logout');
    await page.getByText('Finish signing out', {exact:true}).waitFor();
    await page.context().setOffline(false);
    await page.waitForFunction(() => !localStorage.getItem('nrl-sim-web-logout-pending'));
    assert.equal((await call({action:'status'})).state, 'guest');
    assert.equal(sql("select has_function_privilege('authenticated','public.coach_account(text,text,text,text,text,text,uuid,uuid)','execute')"), 'f');
    assert.equal(sql("select has_schema_privilege('anon','coach_private','usage')"), 'f');
    console.log('PASS offline logout barrier and database privilege checks');
    // Prove a return cannot implicitly create an account. Expire the local
    // challenge independently of the OTP service to exercise our own lifetime.
    const unknown = randomUUID() + '@example.invalid';
    await call({action:'send', intent:'return', email:unknown});
    assert.equal(sql("select count(*) from auth.users where email='" + unknown + "'"), '0');
    sql("update coach_private.challenges set expires_at=now() where address='" + unknown + "'");
    assert.equal((await call({action:'verify',code:'123456'})).state, 'expired');
    console.log('PASS returning user only, challenge expiry');
    await page.reload();
    await tap('login');
    await by('email').fill(alice);
    await tap('send-code');
    await verify(await inbox(alice));
    await page.getByText('Web purchase verified').waitFor();
    await tap('delete-account');
    await wait(1500); // Disposable SMTP cooldown is one second.
    await tap('send-code');
    await by('otp').waitFor();
    await by('otp').fill(await inbox(alice));
    await tap('verify');
    await page.getByText('Deletion requested',{exact:true}).waitFor();
    assert.equal((await call({action:'status'})).state, 'guest');
    assert.equal(sql("select count(*) from coach_private.deletion_requests d join auth.users u on d.owner_id=u.id where u.email='" + alice + "'"), '1');
    console.log('PASS email recovery and reauthenticated deletion request');
  }
} finally { await browser.close(); }
