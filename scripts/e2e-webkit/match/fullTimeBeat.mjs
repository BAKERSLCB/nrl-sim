// #1728: full time in a real career match on a phone. A watched match shows the winners and the losers
// on a clear pitch before the card; a tap goes straight to it; a Skip has no wait; and the week that is
// saved during the wait is the week the card shows, so closing the app there loses nothing.
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { confirmStartingLeague, closeWeekSummary, holdDate, OUT_ROOT, BASE, IPHONE_UA, log, waitForClubForm } from '../common.mjs';

const WON = ['celebrate', 'fistPump', 'point'];
const LOST = ['handsOnHead', 'handsOnHips', 'armsFolded'];

/** The new career's seed. Its first match is decided, so there are winners and losers to look for. */
const CAREER = 552321272;

/** In the page: play up to just before the whistle (or to mid-match, to Skip from), and note each frame what is on screen. */
function toTheWhistle(skip) {
  const s = window.__nrlGame.scene.getScene('Match'), pb = s.playback;
  if (skip) while (pb.runner.tick < 3000) pb.runner.step();
  else {
    const ahead = pb.factory(pb.opts.seed);
    while (!ahead.finished) ahead.step();
    while (pb.runner.tick < ahead.tick - 20) pb.runner.step();
  }
  // The picture each man is given: what he is doing, whichever renderer draws him.
  const doing = {};
  for (const side of ['home', 'away']) pb.view.s.players[side].forEach((a, slot) => {
    const paint = a.paint;
    a.paint = (p) => { doing[`${side}/${slot}`] = p.action; paint.call(a, p); };
  });
  window.__whistle = [];
  s.events.on('postupdate', () => {
    const cam = s.cameras.main, density = cam.width / innerWidth;
    const left = cam.clampX(cam.scrollX) + (cam.width - cam.width / cam.zoom) / 2;
    const top = cam.clampY(cam.scrollY) + (cam.height - cam.height / cam.zoom) / 2;
    const men = [];
    for (const side of ['home', 'away']) s.players[side].forEach((a, slot) => {
      const x = ((a.sprite.x - left) * cam.zoom) / density, y = ((a.groundY - 24 - top) * cam.zoom) / density;
      const man = pb.runner.cur.players.find((q) => q.side === side && q.slot === slot);
      // A sin-binned man sits it out with his arms folded, whoever won.
      if (man && !man.binned && !man.absent && a.sprite.visible && a.sprite.alpha > 0.9 && x > 20 && x < innerWidth - 20 && y > 70 && y < innerHeight - 10) men.push({ side, doing: doing[`${side}/${slot}`] });
    });
    const card = document.querySelector('.nrl-ft-card');
    window.__whistle.push({ at: performance.now(), over: pb.finishEmitted, card: !!card && card.getClientRects().length > 0, men });
  });
  if (skip) pb.skip();
  else pb.runner.play();
}

/** In the page: the week as it stands for the club. */
function week() {
  const s = window.__nrlState();
  return JSON.parse(JSON.stringify({ week: s.week, season: s.season, cash: s.cash, ladder: s.league.ladder, squad: s.squad, stats: s.stats }));
}

async function toTheMatch(page, club) {
  await holdDate(page, CAREER); // the same club and the same match every run
  await page.goto(BASE);
  await waitForClubForm(page);
  if (club) await page.locator('[data-nrl-clubname]').fill(club);
  await page.locator('[data-nrl-start]').tap();
  await confirmStartingLeague(page);
  await page.locator('[data-expansion-work]').tap();
  await page.evaluate(() => { window.__nrlState().settings.coachCalls = false; });
  await page.locator('.nrl-dock [data-hud="advance"]').tap();
  for (let i = 0; i < 2; i++) {
    const ask = page.locator('[data-confirm-advance], [data-ask-proceed]');
    if (await ask.count()) await ask.first().tap();
  }
  await page.waitForSelector('.nrl-mo-controls');
}

/** #2108: reuse the tapped result after all timing checks. Leave during the first replay. */
async function checkHighlights(page, OUT, check) {
  const highlights = page.locator('.nrl-ft-watch');
  await page.waitForFunction(() => window.__nrlState().week === 2);
  const settled = await page.evaluate(week);
  const result = await page.locator('.nrl-mo-ft').elementHandle();
  const award = await page.locator('.nrl-ft-potm').textContent();
  await highlights.tap();
  await page.waitForSelector('.nrl-ft-highlights:not([data-loading])');
  check(await page.evaluate(() => {
    const pb = window.__nrlGame.scene.getScene('Match').playback;
    const play = pb.fullTimeHighlights.clips[0];
    return pb.replay.snaps.some(s => s.tick === play.tick &&
      s.events.some(e => e.kind === play.kind && e.side === play.side && e.slot === play.slot));
  }), 'the replay missed the play of the match');
  await page.screenshot({ path: join(OUT, 'play-of-the-match.png') });
  await page.locator('.nrl-highlights-back').tap();
  check(await result.isVisible(), 'did not return to the same result');
  check(await page.locator('.nrl-ft-potm').textContent() === award, 'the award changed');
  check(isDeepStrictEqual(await page.evaluate(week), settled), 'highlights changed the week');
  await page.locator('.nrl-mo-ft [data-report]').tap();
  await page.locator('.nrl-rp-back').tap();
  await page.waitForFunction(() => !document.body.classList.contains('nrl-match-active'));
  check(await highlights.count() === 0, 'the last match kept its highlights button');
}

export async function runFullTimeBeat(browser) {
  let failed = await checkReportLayout(browser);
  for (const [W, H, how] of [[844, 390, 'watched'], [667, 375, 'closed'], [667, 375, 'tapped'], [844, 390, 'skipped'], [1280, 720, 'mouse']]) {
    const OUT = join(OUT_ROOT, 'webkit', `full-time-beat-${how}`);
    rmSync(OUT, { recursive: true, force: true });
    mkdirSync(OUT, { recursive: true });
    const phone = { viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: IPHONE_UA };
    let ctx = await browser.newContext(phone);
    await ctx.addInitScript(closeWeekSummary);
    let page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    const problems = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    const check = (ok, what) => { if (!ok) problems.push(what); };
    let again;
    try {
      await toTheMatch(page);
      if (how === 'mouse') {
        // The saved match carried on at a desktop: a mouse over the pitch, and hover styles a touch screen never shows.
        const parked = await ctx.storageState();
        await ctx.close();
        ctx = await browser.newContext({ viewport: { width: W, height: H }, storageState: parked });
        await ctx.addInitScript(closeWeekSummary);
        page = await ctx.newPage();
        page.setDefaultTimeout(30000);
        page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
        await holdDate(page, CAREER);
        await page.goto(BASE);
        await page.locator('[data-nrl-continue-1]').click();
        await page.waitForSelector('.nrl-mo-controls');
      }
      await page.evaluate(toTheWhistle, how === 'skipped');
      await page.waitForFunction(() => window.__whistle.some((r) => r.over), null, { polling: 16 });
      let stored;
      if (how === 'mouse') {
        check(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches), 'this browser has no hover to check');
        const over = () => page.evaluate(([x, y]) => {
          const at = document.elementFromPoint(x, y);
          return { through: at.matches('.nrl-ft-through:hover'), fill: getComputedStyle(at).backgroundColor };
        }, [W / 2, H / 2]);
        await page.mouse.move(W / 2, H / 2);
        await page.waitForTimeout(500);
        const beat = await over();
        await page.screenshot({ path: join(OUT, 'beat.png') });
        await page.mouse.down();
        await page.waitForTimeout(100);
        const pressed = await over();
        await page.mouse.up();
        for (const [when, seen] of [['under the pointer', beat], ['under a press', pressed]]) {
          check(seen.through && seen.fill === 'rgba(0, 0, 0, 0)', `${when} the pitch is covered in ${seen.fill}`);
        }
      }
      if (how === 'tapped') {
        // A quick double tap where Back to club is about to be: the first opens the card, the second must not press it.
        const at = await page.evaluate(() => {
          const wrap = document.querySelector('.nrl-mo-ft');
          wrap.removeAttribute('data-beat');
          const b = wrap.querySelector('[data-back-to-club]').getBoundingClientRect();
          wrap.setAttribute('data-beat', '');
          return [b.left + b.width / 2, b.top + b.height / 2];
        });
        await page.waitForTimeout(200);
        await page.touchscreen.tap(...at);
        await page.waitForTimeout(80);
        await page.touchscreen.tap(...at);
      }
      if (how === 'watched') { await page.waitForTimeout(700); await page.screenshot({ path: join(OUT, 'beat.png') }); }
      if (how === 'closed') { await page.waitForTimeout(700); stored = await ctx.storageState(); check(!(await page.locator('.nrl-ft-card').isVisible()), 'the save was read after the card had opened'); }
      await page.locator('.nrl-mo-ft [data-back-to-club]').waitFor();
      await page.waitForTimeout(900);
      check(await page.locator('.nrl-ft-card').isVisible(), 'the card did not stay up');
      await page.screenshot({ path: join(OUT, 'card.png') });
      const { rows, score } = await page.evaluate(() => {
        const s = window.__nrlGame.scene.getScene('Match').playback;
        return { rows: window.__whistle, score: (s.whistle ?? s.runner.cur).score };
      });
      const over = rows.findIndex((r) => r.over), card = rows.findIndex((r) => r.card);
      const wait = Math.round(rows[card].at - rows[over].at);
      if (how === 'watched' || how === 'closed') check(wait > 1700 && wait < 3500, `the card opened ${wait} ms after the whistle`);
      if (how === 'tapped' || how === 'mouse') check(wait < 1500, `the card opened ${wait} ms after the whistle, ended early`);
      const take = page.locator('.nrl-ft-take');
      check(await take.count() === 1 && await take.isVisible(), 'missing Mick’s take');
      const words = await take.locator('.nrl-ft-take-text').innerText();
      const fits = () => take.evaluate(row => {
        const copy = row.querySelector('.nrl-ft-take-text'), face = row.querySelector('img');
        const card = row.closest('.nrl-ft-card'), actions = card.querySelector('.nrl-ft-actions');
        const box = row.getBoundingClientRect(), bounds = card.getBoundingClientRect();
        return face.naturalWidth > 0 && copy.innerText.trim() && copy.getBoundingClientRect().height <= 2 * parseFloat(getComputedStyle(copy).lineHeight) + 1 &&
          box.left >= bounds.left && box.right <= bounds.right && box.bottom <= actions.getBoundingClientRect().top;
      });
      check(await fits(), 'Mick’s face or text does not fit');
      if (how === 'skipped') {
        await page.locator('.nrl-ft-ladder').waitFor();
        await page.waitForFunction(() => document.querySelector('.nrl-ft-chips')?.textContent.includes('Ladder'));
        check(await fits() && words === await take.locator('.nrl-ft-take-text').innerText(), 'take changed or overflowed beside the ladder');
        await page.waitForTimeout(500);
        await page.screenshot({ path: join(OUT, 'take-ladder.png') });
      }
      log(`Mick’s take ${how} ${W}x${H} · ${words}`);
      if (how === 'skipped') check(wait < 150, `the card opened ${wait} ms after a Skip`);
      // Both sides are there to see and reacting: just before the card, or behind it once the camera is there after a tap or a Skip.
      const winner = score.home === score.away ? null : score.home > score.away ? 'home' : 'away';
      const last = rows[how !== 'watched' && how !== 'closed' ? rows.length - 1 : Math.max(over + 1, rows.findIndex((r) => r.at > rows[card].at - 300))].men;
      const won = last.filter((m) => m.side === winner), lost = last.filter((m) => m.side !== winner);
      if (winner) {
        check(won.length >= 3 && won.every((m) => WON.includes(m.doing)), `the winners in view are doing ${won.map((m) => m.doing).join(', ') || 'nothing: none are in view'}`);
        check(lost.length >= 1 && lost.every((m) => LOST.includes(m.doing)), `the losers in view are doing ${lost.map((m) => m.doing).join(', ') || 'nothing: none are in view'}`);
      }
      log(`full-time-beat ${how} ${W}x${H}: card after ${wait} ms, ${score.home}–${score.away}, ${won.length} winners and ${lost.length} losers in view`);
      if (how === 'skipped') check(await page.locator('.nrl-ft-watch').count() === 0, 'skip offered watched highlights');
      if (how === 'tapped') await checkHighlights(page, OUT, check);
      if (stored) {
        await page.waitForFunction(() => window.__nrlState().week === 2);
        const shown = await page.evaluate(week);
        again = await browser.newContext({ ...phone, storageState: stored });
        await again.addInitScript(closeWeekSummary);
        const reopened = await again.newPage();
        await holdDate(reopened, CAREER);
        reopened.on('pageerror', (e) => problems.push(`pageerror after reopening: ${e.message}`));
        await reopened.goto(BASE);
        await reopened.locator('[data-nrl-continue-1]').tap();
        await reopened.waitForFunction(() => window.__nrlState?.().week !== undefined);
        await reopened.waitForSelector('.nrl-dock');
        await reopened.screenshot({ path: join(OUT, 'reopened.png') });
        const kept = await reopened.evaluate(week);
        for (const k of Object.keys(shown)) check(isDeepStrictEqual(kept[k], shown[k]), `closed during the wait, the club came back with a different ${k}`);
        check(!(await reopened.evaluate(() => document.body.classList.contains('nrl-match-active'))), 'closed during the wait, the match came back');
      }
    } catch (err) {
      problems.push(`threw: ${err.message.split('\n')[0]}`);
      await page.screenshot({ path: join(OUT, 'failure.png') }).catch(() => {});
    }
    await again?.close();
    await ctx.close();
    log(`${problems.length ? 'FAIL' : 'ok '} full-time-beat ${how} ${W}x${H}${problems.length ? ` — ${problems.join('; ')}` : ''}`);
    failed += problems.length ? 1 : 0;
  }
  return failed;
}

// #2063: measure real touch targets across the delayed ladder, including the chip-only layout.
async function checkReportLayout(browser) {
  const out = join(OUT_ROOT, 'webkit', 'report-layout');
  mkdirSync(out, { recursive: true });
  let failed = 0;
  for (const [width, height, larger] of [[533, 320], [533, 320, true], [667, 375], [844, 390, true], [956, 440]]) {
    const name = `${width}x${height}${larger ? '-larger' : ''}`;
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });
    await ctx.addInitScript(closeWeekSummary);
    const page = await ctx.newPage();
    const shot = (stage) => page.screenshot({ path: join(out, `${name}-${stage}.png`) });
    const issues = [];
    page.on('pageerror', e => issues.push(e.message));
    try {
      await toTheMatch(page, 'Wollongbar Wanderers RLF');
      await page.locator('.nrl-mo-controls [data-pause]').tap();
      await page.locator('.nrl-mo-sheet [data-skip]').tap();
      await page.locator('.nrl-ft-actions').waitFor();
      if (larger) await page.evaluate(() => {
        document.documentElement.dataset.textSize = 'larger';
        document.documentElement.style.setProperty('--nrl-text-scale', '1.3');
      });
      await page.waitForTimeout(1000); // card entered, score counted up, ladder still pending
      const targets = () => page.locator('.nrl-ft-actions button').evaluateAll(buttons => buttons.map(b => {
        const r = b.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height];
      }));
      const before = await targets();
      await shot('pending');
      await page.locator('.nrl-ft-chips').filter({ hasText: /ladder/i }).waitFor();
      const after = await targets();
      await shot('settled');
      if (before.length !== 2 || before.some((box, i) => box.some((v, k) => Math.abs(v - after[i][k]) > 1))) issues.push('targets moved');
      const [x, y, w, h] = before[0];
      const report = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-report]'), [x + w / 2, y + h / 2]);
      if (!report) throw new Error('original Report tap misses');
      const split = await page.locator('.nrl-ft-club').first().evaluate(club => {
        const name = club.firstChild;
        const range = document.createRange();
        return [...name.textContent.matchAll(/[A-Za-z]+/g)].some(match => {
          const start = match.index;
          range.setStart(name, start);
          range.setEnd(name, start + match[0].length);
          return range.getClientRects().length > 1;
        });
      });
      if (split) issues.push('club name split mid-word');
      await page.touchscreen.tap(x + w / 2, y + h / 2);
      await page.locator('.nrl-rp-scroll').waitFor();
      await shot('report');
      const scoring = await page.locator('.nrl-rp-scroll').evaluate(box => {
        const details = [...box.querySelectorAll('.nrl-rp-detail:not(.nrl-rp-detail-more)')];
        const reachable = details.map(line => {
          line.scrollIntoView({ block: 'start' });
          const r = line.getBoundingClientRect();
          return line.contains(document.elementFromPoint(r.left + 4, r.top + 6));
        });
        return { height: box.clientHeight, reachable };
      });
      log(`report-layout ${name} ${JSON.stringify({ before, after, scoring })}`);
      if (scoring.height < 88 || scoring.reachable.length !== 2 || !scoring.reachable.every(Boolean)) issues.push('scorers squeezed or unreachable');
      await shot('scrolled');
      await page.locator('.nrl-report [data-back-to-club]').tap();
      await page.locator('.nrl-mo-ft').waitFor({ state: 'detached' });
      if (await page.evaluate(() => window.__nrlState().week !== 2)) issues.push('unexpected week after Back');
    } catch (e) {
      issues.push(e.message);
      await shot('failure').catch(() => {});
    } finally {
      await ctx.close();
    }
    if (issues.length) {
      failed++;
      log(`FAIL report-layout ${name}: ${issues.join('; ')}`);
    }
  }
  return failed;
}
