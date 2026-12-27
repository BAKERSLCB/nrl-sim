// Real annual entry, selectors, club games and durable receipts on the smallest landscape phone.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { strict as assert } from 'node:assert';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, OUT_ROOT, IPHONE_UA, closeWeekSummary, openNav, playSkippedWeek, setupStep, skipFromPill } from '../common.mjs';

const save = 'nrl-sim-save-slot-1';
const out = join(OUT_ROOT, 'webkit', 'rep-footy');
const playtest = join(out, 'playtest');
mkdirSync(playtest, { recursive: true });
const phone = { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true, userAgent: IPHONE_UA };
const calls = { 9: '01-first-call', 12: '02-second-call', 15: '03-third-call' };
const coachPick = '04-pick-beach';
const midMatch = '05-resume-coach';
const savePath = name => join(playtest, name + '.json');
const read = page => page.evaluate(() => window.__nrlState());
const current = state => state.competitions.repFooty.at(-1);
const dialog = '[data-rep-dialog]';
function annualSave(coach) {
  const path = coach ? join(out, 'au-season-1-closed.json') : 'tests/fixtures/saves/league-career/v32-au-next-season-choice.json';
  const source = JSON.parse(readFileSync(path, 'utf8'));
  for (const p of source.squad) {
    if (p.deal?.endSeason === 1 && !p.deal.renewal) p.deal.renewal = { salary: p.deal.salary, startSeason: 2, endSeason: 3 };
  }
  Object.assign(source.settings, { tutorialDone: true, textSize: 'larger', muted: true, weekSummary: true, liveRivals: false,
    hintsSeen: [...(source.settings.hintsSeen ?? []), 'expansion-intro'] });
  return JSON.stringify(source);
}

async function resume(page) {
  await page.locator('[data-nrl-continue-1]').tap();
  await page.waitForFunction(() => !!window.__nrlState?.()?.competitions?.leagueCareer);
}
async function checkControls(page) {
  const box = page.locator(dialog);
  await box.evaluate(node => Promise.all((node.closest('.nrl-modal-backdrop') ?? node).getAnimations({ subtree: true })
    .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
  for (const button of await box.locator('button, summary, select').all()) {
    if (!await button.isVisible()) continue;
    await button.scrollIntoViewIfNeeded();
    const issue = await button.evaluate(b => {
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return r.width < 44 || r.height < 44 ? 'below 44px' : !b.contains(hit) ? 'obscured' :
        r.left < 0 || r.right > innerWidth || b.scrollWidth > b.clientWidth + 1 ? 'overflowing' : '';
    });
    assert(!issue, (await button.textContent()) + ' is ' + issue);
  }
}
// Offer the very same synthetic careers in the screens artifact. Check the title
// screen import in an empty browser with no Labs preference or separate clock.
async function checkpoint(page, name) {
  const raw = await page.evaluate(key => localStorage.getItem(key), save);
  assert(raw);
  assert.deepEqual(current(JSON.parse(raw)), current(await read(page)));
  writeFileSync(savePath(name), raw);
}
async function checkImport(browser, name) {
  const page = await browser.newPage(phone);
  try {
    await page.addInitScript(() => localStorage.setItem('nrlsim.iosInstallHintShown', '1'));
    await page.goto(BASE);
    await setupStep(page, 0);
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'), page.locator('[data-nrl-import]').tap(),
    ]);
    await picker.setFiles(savePath(name));
    await resume(page);
    const expected = current(JSON.parse(readFileSync(savePath(name), 'utf8')));
    assert.deepEqual(current(await read(page)), expected);
    await page.locator('[data-hud="advance"]').tap();
    if (name === midMatch) {
      assert.equal(await page.locator('[data-rep-live]').textContent(), 'Resume match');
      await page.locator('[data-rep-live]').tap();
      await page.locator('.nrl-mo-controls [data-pause]').waitFor();
      await page.locator('[data-coach]').waitFor();
    } else {
      await page.locator(dialog).waitFor();
      if (name === coachPick) {
        await page.locator('[data-support="beach"]').tap();
        await page.locator('[data-rep-select]').tap();
        await page.locator('[data-rep-swap]').first().waitFor();
      } else {
        const week = expected.games.at(-1).week;
        const player = page.locator('[data-rep-player]').first();
        assert((await player.textContent()).includes('−' + { 9: 10, 12: 15, 15: 20 }[week] + ' morale'));
      }
    }
    console.log('Imported and opened', name);
  } finally { await page.close(); }
}

export async function runRepFooty(browser) {
  if (!process.env.REP_COACH_ONLY) await playSeries(browser, false);
  // Earn the post with one controlled league title. This squad is too small to supply
  // any representatives. The coach must still get to pick a side and play the game.
  await promisify(execFile)('npx', ['vite-node', 'scripts/qa-league-career.ts', '--controlled-only',
    '--pack', 'au', '--seasons', '1', '--out', out], { timeout: 180000 });
  await playSeries(browser, true);
  const withCalls = !process.env.REP_COACH_ONLY;
  for (const name of [...(withCalls ? Object.values(calls) : []), coachPick, midMatch]) await checkImport(browser, name);
  writeFileSync(join(playtest, 'README.txt'), `Bush v Beach for the Hotplate

Use the build from this run and a free career slot. If you see the new club
form, tap Back first. Tap Import save on the title screen, choose one JSON
file, then Continue the imported career.
Open Play week to try the rep match before playing your club fixture.

${withCalls ? `01 / 02 / 03   Answer the call in weeks 9, 12 or 15. In the later saves Taj
               Scrumworth stayed home earlier. Try keeping him again.
               Check the morale cost and how much the club earns.
` : ''}04             Back Beach to pick the side. Try swapping a player.
05             Resume match as Beach coach with a call already made.

These test careers already have an active series. To play another series,
turn on Rep footy in Developer settings before the next season starts.
If the setting is hidden, tap the BIG COACH logo on the save slots screen
five times in quick succession. Use a test slot and back up any real career.
`);
  return 0;
}

async function watch(page, coach, shot) {
  const tap = sel => page.locator(sel).first().tap();
  const pause = '.nrl-mo-controls [data-pause]';
  await page.locator(pause).waitFor();
  assert.equal(await page.locator('[data-coach]').count(), Number(coach));
  if (coach) {
    const lane = page.locator('.nrl-mo-restart [data-restart-lane="middle"]');
    if (await lane.isVisible()) await lane.tap();
    await page.waitForFunction(() => !/no calls/i.test(document.querySelector('[data-coach]').textContent));
    await tap('[data-coach]');
    await shot('calls');
    await tap('.nrl-mo-calls [data-call]:enabled');
    await page.waitForFunction(() => window.__nrlState().competitions.repFooty.at(-1).games.at(-1).live.calls
      .some(c => c.side === 'away' && !c.call.startsWith('specials-') && !c.call.startsWith('kickoff-')));
  }
  await page.waitForFunction(() => window.__nrlState().competitions.repFooty.at(-1).games.at(-1).live.tick > 0);
  await shot('watching');
  if (!coach) {
    // Interrupt a spectator game between explicit saves. The small clock
    // must survive alongside the last complete career checkpoint.
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('nrl-rep-clock-1'))?.tick >
      window.__nrlState().competitions.repFooty.at(-1).games.at(-1).live.tick);
    const tick = await page.evaluate(() => JSON.parse(localStorage.getItem('nrl-rep-clock-1')).tick);
    await page.reload();
    await resume(page);
    assert(current(await read(page)).games.at(-1).live.tick >= tick);
    await tap('[data-hud="advance"]');
    await tap('[data-rep-live]');
    await page.locator(pause).waitFor();
  }
  await tap(pause);
  await tap('[data-save-exit]');
  await page.locator(pause).waitFor({ state: 'detached' });
  const parked = current(await read(page)).games.at(-1).live;
  assert(parked.tick > 0);
  if (coach) {
    assert(parked.calls.length && parked.calls.every(c => c.side === 'away'));
    await checkpoint(page, midMatch);
  } else assert.equal(parked.calls.length, 0);
  await page.reload();
  await resume(page);
  assert.deepEqual(current(await read(page)).games.at(-1).live, parked);
  await tap('[data-hud="advance"]');
  await checkControls(page);
  assert.equal(await page.locator('[data-rep-live]').textContent(), 'Resume match');
  await shot('resume');
  await tap('[data-rep-live]');
  await page.locator(pause).waitFor();
  await skipFromPill(page);
  await page.locator('[data-rep-return]').waitFor();
  await shot('full-time');
  const state = await read(page);
  const complete = current(state).games.at(-1);
  assert(complete.pending && !complete.live);
  assert(complete.pending.players.every(p => p.xp === undefined));
  const ours = complete.pending.players.filter(p => p.clubId === state.clubId);
  assert.equal(await page.locator('.rep-report-lines .nrl-mo-sheet-line').count(), ours.length);
  assert(await page.locator('[data-rep-return]').evaluate(button => {
    const r = button.getBoundingClientRect(), card = button.closest('.rep-report').getBoundingClientRect();
    return r.height >= 44 && r.top >= card.top && r.bottom <= card.bottom && r.bottom <= innerHeight;
  }), 'Back to Club should be visible before scrolling');
  await tap('[data-rep-return]');
  await page.locator('[data-rep-report]').waitFor({state:'detached'});
  console.log('Resumed', coach ? 'coach' : 'spectator', 'at', parked.tick, '· score', complete.pending.bush, complete.pending.beach);
  return complete.pending;
}

async function checkClubScores(page, shot) {
  const state = await read(page);
  const league = state.competitions.instances.find(i => i.season === state.season && i.definition.format.kind === 'league'
    && i.entrantIds.includes(state.clubId));
  const games = current(state).games.filter(g => g.status === 'played' && g.players.some(p => p.clubId === state.clubId));
  assert(games.length);
  assert.equal(await page.locator('[data-rep-club-score]').count(), games.length);
  const record = page.locator('[data-rep-club-record]');
  const outcomes = [];
  for (const game of games) {
    const f = league.fixtures.find(f => f.slot === game.week && [f.homeId, f.awayId].includes(state.clubId));
    const { homeScore, awayScore } = f.result;
    const [us, them] = f.homeId === state.clubId ? [homeScore, awayScore] : [awayScore, homeScore];
    const line = page.locator('[data-rep-club-score="' + game.week + '"]');
    assert((await line.textContent()).includes(us + '–' + them));
    outcomes.push(us === them ? 'draw' : us > them ? 'win' : 'loss');
  }
  const tally = ['win', 'draw', 'loss'].flatMap(outcome => {
    const n = outcomes.filter(v => v === outcome).length;
    return n ? [n + ' ' + outcome + (n === 1 ? '' : outcome === 'loss' ? 'es' : 's')] : [];
  }).join(' · ');
  assert.equal(await record.locator('span').textContent(), tally);
  await record.evaluate(el => el.scrollIntoView({ block: 'start' }));
  assert(await record.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await shot('club-without-reps');
  console.log('Actual club scores with travellers away', tally);
}

// A club with a transfer can also have a signing fee or release payout.
// For every unchanged rival roster, Saturday income and the trip fee must
// account for the entire movement in cash.
function checkRivalFees(before, after, result) {
  const series = current(after);
  assert.equal(series.tier, 'local');
  let verified = 0;
  for (const id of series.clubs) {
    if (id === before.clubId) continue;
    const club = after.league.clubs.find(c => c.id === id);
    const old = before.league.clubs.find(c => c.id === id);
    if (club.squad.length !== old.squad.length || club.squad.some(p => !old.squad.some(q => q.id === p.id))) continue;
    const income = after.matchIncome.find(m => m.season === before.season && m.fixture.slot === before.week
      && (m.fixture.homeId === id || m.fixture.awayId === id));
    const gate = income.receipt[income.fixture.homeId === id ? 'home' : 'away'].total;
    const sent = result.players.filter(p => p.clubId === id).length;
    assert.equal(club.cash - old.cash - gate, sent * 1000, 'Rep payment for ' + id);
    if (sent) verified++;
  }
  assert(verified > 0);
  console.log('Verified rival club payments after Saturday', before.week, verified);
}

async function playSeries(browser, coach) {
  const page = await browser.newPage(phone);
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', err => { errors.push(err.message); console.error(err); });
  const shot = name => page.screenshot({ path: join(out, (coach ? 'coach-' : '') + name + '.png') });
  const tap = sel => page.locator(sel).first().tap();
  const rival = async (side, label) => {
    const card = page.locator('[data-rep-rival="' + side + '"]');
    await card.scrollIntoViewIfNeeded();
    const portrait = card.locator('img');
    await portrait.evaluate(img => img.decode());
    assert(await portrait.evaluate(img => img.naturalWidth > 0));
    assert(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await shot(label);
    return card.textContent();
  };
  const close = () => page.locator(dialog).getByRole('button', { name: 'Close', exact: true }).tap();
  try {
    await page.addInitScript(([key, initial]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, initial);
      localStorage.setItem('nrl-sim-labs', JSON.stringify({ visible: true, on: { 'rep-footy': true }, hintsSeen: [] }));
      localStorage.setItem('nrlsim.iosInstallHintShown', '1');
    }, [save, annualSave(coach)]);
    await page.addInitScript(closeWeekSummary);
    await page.goto(BASE);
    await resume(page);
    await tap('[data-nrl-league-confirm]');
    await page.waitForFunction(() => window.__nrlState().season === 2);
    if (await page.locator('[data-big3-close]').count()) await tap('[data-big3-close]');
    const season = await read(page);
    assert.equal(season.season, 2);
    assert.equal(current(season).games.length, 0);
    assert.equal(current(season).terms, 2);
    assert.equal(new Set(current(season).clubs).size, 8);
    let keptId;
    assert.equal(current(season).job, coach ? 'title' : undefined);
    console.log('Series opened', season.week, current(season).job);
    for (const week of [9, 12, 15]) {
      while ((await read(page)).week < week) {
        await openNav(page, 'club');
        await playSkippedWeek(page);
      }
      const before = await read(page);
      const game = current(before).games.at(-1);
      assert.equal(game.week, week);
      console.log('Week', week, game.status);
      let incoming, pending, expectedPayment;
      const expectedCost = { 9: 10, 12: 15, 15: 20 }[week];
      if (coach) assert.equal(game.status, 'called');
      if (game.status === 'called') {
        await checkpoint(page, coach ? coachPick : calls[week]);
        if (week === 12) {
          await openNav(page, 'events');
          await tap('[data-rep-open]');
        } else await tap('[data-hud="advance"]');
        await page.locator(dialog).waitFor();
        await shot('week-' + week);
        const confirm = page.locator('[data-rep-confirm]');
        if (week === 12) {
          const memory = await rival('bush', 'rival-memory');
          assert(memory.includes('S2 W9'));
          assert(!memory.includes('You as coach'));
        }
        if (coach) {
          await tap('[data-support="beach"]');
          await tap('[data-rep-select]');
          await shot('first-nine');
          await checkControls(page);
          await tap('[data-rep-swap]');
          await shot('options');
          incoming = await page.locator('[data-rep-add]:enabled').first().getAttribute('data-rep-add');
          await tap('[data-rep-add]:enabled');
          await tap('[data-rep-done]');
          await shot('edited');
        } else if (week === 9) {
          assert(await confirm.isDisabled());
          await tap('[data-support="bush"]');
          assert((await rival('beach', 'rival-beach')).includes('Buckets'));
          await tap('[data-support="beach"]');
          assert((await rival('bush', 'rival-bush')).includes('Spud'));
          await tap('[data-rep-pick="0"]');
          await tap('[data-rep-pick="1"]');
          assert.equal(await page.locator('[data-kept=true]').count(), 1);
          await shot('swap');
          await tap('[data-rep-view]');
          await shot('series');
          await tap('[data-rep-view]');
          assert.equal(await page.locator('[data-rep-pick="1"]').getAttribute('aria-pressed'), 'true');
          await close();
          await tap('[data-hud="advance"]');
          assert(await confirm.isDisabled());
          await tap('[data-support="beach"]');
          keptId = await page.locator('[data-rep-player]').first().getAttribute('data-rep-player');
        }
        if (!coach) {
          const card = page.locator('[data-rep-player="' + keptId + '"]');
          const price = '−' + expectedCost + ' morale';
          assert((await card.textContent()).includes(price));
          await card.locator('[data-rep-pick]').tap();
          assert.equal(current(before).tier, 'local');
          const sent = game.named.filter(p => p.clubId === before.clubId).length - 1;
          assert(sent > 0);
          expectedPayment = sent * 1000;
          const quote = await page.locator('[data-rep-payment]').textContent();
          assert(quote.includes(price));
          assert(quote.includes(sent + ' away · +$' + expectedPayment.toLocaleString('en-US')));
          assert.equal(await card.getAttribute('data-kept'), 'true');
          await shot('keep-' + week);
        }
        await checkControls(page);
        await shot('answer-' + week);
        if (week === 12) {
          await tap('[data-rep-confirm-live]');
          pending = await watch(page, false, shot);
        } else await confirm.tap();
        await page.locator(dialog).waitFor({ state: 'detached' });
        const answered = current(await read(page));
        assert.equal(answered.support, 'beach');
        assert.equal(answered.games.at(-1).status, 'confirmed');
        await page.reload();
        await resume(page);
        assert.deepEqual(current(await read(page)), answered);
        if (coach) {
          assert(answered.games.at(-1).travellers.some(p => p.playerId === incoming && p.side === 'beach'));
          console.log('Earned the job and replaced a player in the Beach side.');
          await openNav(page, 'events');
          await tap('[data-rep-open]');
          await checkControls(page);
          assert.equal(await page.locator('[data-rep-live]').textContent(), 'Coach live');
          await tap('[data-rep-live]');
          pending = await watch(page, true, shot);
        }
      }
      await openNav(page, 'club');
      await playSkippedWeek(page);
      const after = await read(page);
      const result = current(after).games.at(-1);
      assert.equal(result.status, 'played');
      checkRivalFees(before, after, result);
      if (pending) {
        assert.equal(result.bush, pending.bush);
        assert.equal(result.beach, pending.beach);
        assert.equal(result.payment, pending.payment);
        assert.deepEqual(result.players.map(p => p.playerId), pending.players.map(p => p.playerId));
      }
      const summary = page.locator('[data-rep-summary]');
      await summary.waitFor();
      assert((await summary.textContent()).includes(result.bush + '–' + result.beach));
      if (!coach) {
        assert.equal(result.refusal?.playerId, keptId);
        assert.equal(result.refusal?.cost, expectedCost);
        assert.equal(result.payment, expectedPayment);
        assert((await summary.textContent()).includes('Club payment +$' + expectedPayment.toLocaleString('en-US')));
        assert((await summary.textContent()).includes('−' + expectedCost + ' morale'));
        console.log('Week', week, 'matched the call, stored answer and summary at', expectedCost, 'morale and', expectedPayment, 'dollars.');
      }
      await shot('summary-' + week);
      await summary.tap();
      if (coach) {
        await openNav(page, 'events');
        await tap('[data-rep-open]');
        assert.equal(result.payment, 0);
        const memory = await rival('bush', 'rival-memory');
        assert(memory.includes('Last meeting · S2 W9') && memory.includes('You as coach'));
        await checkControls(page);
        assert.equal(await page.locator('[data-rep-leaders="Most games"] b').textContent(), '1');
        assert.equal(await page.locator('[data-rep-club-record]').count(), 0);
        assert.deepEqual(errors, []);
        return;
      }
    }
    await openNav(page, 'events');
    await tap('[data-rep-open]');
    await checkControls(page);
    assert.equal(await page.locator('[data-rep-game] details').count(), 3);
    await shot('all-games');
    await checkClubScores(page, shot);
    await close();
    // Read the complete record from a fresh installation of the saved
    // career. Any lineup notices from the final Saturday have cleared.
    await page.reload();
    await resume(page);
    await openNav(page, 'history');
    await tap('[data-seg="records"]');
    const book = page.locator('[data-rep-records="2"]');
    await book.scrollIntoViewIfNeeded();
    const saved = current(await read(page));
    const caps = new Map();
    for (const match of saved.games) {
      for (const p of match.players) if (p.played) caps.set(p.playerId, 1 + (caps.get(p.playerId) ?? 0));
    }
    const best = Math.max(...caps.values());
    assert.equal(await book.locator('[data-rep-leaders="Most games"] b').textContent(), String(best));
    assert.equal(await book.locator('[data-rep-leaders="Most games"] .rep-leaders > span').count(),
      [...caps.values()].filter(n => n === best).length);
    await shot('records');
    assert.equal(await book.locator('[data-rep-record-side="all"]').getAttribute('aria-pressed'), 'true');
    for (const side of ['bush', 'beach']) {
      await tap('[data-rep-record-side="' + side + '"]');
      await tap('[data-rep-leaders="Most games"] summary');
      const leaders = book.locator('details[open] [data-rep-side]');
      assert(await leaders.count() > 0);
      assert(await leaders.evaluateAll((list, side) => list.every(e => e.dataset.repSide === side), side));
      assert(await book.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await shot('records-' + side);
    }
    await tap('[data-seg="trophies"]');
    await page.locator('[data-hotplate="2"]').scrollIntoViewIfNeeded();
    await shot('history');
    await tap('[data-rep-results="2"]');
    await checkControls(page);
    await checkClubScores(page, name => shot('history-' + name));
    assert.equal(await page.locator('[data-rep-game] details').count(), 3);
    assert.deepEqual(errors, []);
    console.log('All three rep weeks passed at 667 × 375, Larger text.');
    return 0;
  } catch (err) {
    console.error((await page.locator('body').innerText()).slice(-650));
    await shot('failed');
    throw err;
  } finally { await page.close(); }
}
