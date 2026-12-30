import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { advanceToMatch, holdDate, confirmStartingLeague, buildListView, closeWeekSummary, OUT_ROOT, BASE, IPHONE_UA, log, toGrounds, openNav, waitForClubForm } from '../common.mjs';

/**
 * The Coach calls page (MATCHDAY ▸ Game plan ▸ Coach calls, #1377): a new club opens
 * it from the Game plan's link and sees the four groups, at least one locked; then the
 * Coach's Office tile in Build opens it too (See coach calls). At phone landscape
 * (667×375 and 844×390): nothing wider than
 * the screen, the body scrolls, and See coach calls is a 44px tap. Any seed: a new
 * club never has a Coach's Office. A few seconds.
 */
export async function runCoachCalls(browser, sizes) {
  const started = Date.now();
  const OUT = join(OUT_ROOT, 'webkit', 'coach-calls');
  mkdirSync(OUT, { recursive: true });
  let failed = 0;
  for (const [w, h] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });
    await ctx.addInitScript(closeWeekSummary);
    await ctx.addInitScript(buildListView); // reads the List rows
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    try {
      await page.goto(BASE);
      await waitForClubForm(page);
      await page.locator('[data-nrl-start]').tap();
      await confirmStartingLeague(page);
      await page.locator('[data-expansion-work]').tap();
      await openNav(page, 'calls');
      await page.locator('[data-coach-calls] [data-calls-group]').first().waitFor();
      const p = await page.evaluate(() => {
        const sheet = document.querySelector('[data-coach-calls]');
        const groups = [...sheet.querySelectorAll('[data-calls-group]')];
        const scroll = sheet.querySelector('.nrl-calls-scroll');
        const r = sheet.getBoundingClientRect();
        return {
          groups: groups.map((g) => g.getAttribute('data-calls-group')).join(','),
          locked: groups.filter((g) => g.hasAttribute('data-locked') && g.querySelector('.nrl-calls-state')?.textContent === 'Locked').length,
          marked: document.querySelector('.nrl-nav > .nrl-btn[data-screen="lineup"]')?.getAttribute('aria-current'),
          wide: Math.max(document.documentElement.scrollWidth, sheet.scrollWidth) > innerWidth + 1 || r.right > innerWidth + 1 || r.left < -1,
          scrolls: scroll.scrollHeight > scroll.clientHeight ? getComputedStyle(scroll).overflowY : 'fits',
        };
      });
      if (p.groups !== '0,1,2,3') throw new Error(`groups ${p.groups}`);
      // Set plays are called from the tray but not unlocked here (#326): the page's footnote says where they come from.
      if (!/^Set plays come from Matchday ▸ Plays/.test(await page.locator('[data-coach-calls] [data-calls-plays]').textContent())) throw new Error('no "Set plays come from Matchday ▸ Plays" footnote');
      if (p.locked < 3) throw new Error(`${p.locked} locked groups shown, want 3 for a new club`);
      if (p.wide) throw new Error('the page is wider than the screen');
      if (p.scrolls !== 'fits' && p.scrolls !== 'auto') throw new Error(`the body overflows without scrolling (${p.scrolls})`);
      await page.screenshot({ path: join(OUT, `page-${w}x${h}.png`) });
      await toGrounds(page);
      await openNav(page, 'build');
      const see = page.locator('.nrl-build-row [data-see-calls]');
      await see.scrollIntoViewIfNeeded();
      const box = await see.boundingBox();
      if (!box || box.height < 44 - 0.5) throw new Error(`See coach calls is ${box?.height}px tall`);
      await see.tap();
      await page.locator('[data-coach-calls] [data-calls-group]').first().waitFor();
      if (await page.locator('.nrl-placebar-cancel:visible').count()) throw new Error('See coach calls started placing a Coach’s Office');
      log(`ok  coach calls ${w}x${h}`);
    } catch (err) {
      log(`FAIL coach calls ${w}x${h} — ${err.message}`);
      await page.screenshot({ path: join(OUT, `failure-${w}x${h}.png`) }).catch(() => {});
      failed++;
    } finally { await ctx.close(); }
  }
  log(`    coach calls (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  return failed + await checkKickoff(browser);
}

// #2067: hold the first live frame long enough to tap Coach at 00:00, then follow the kick.
async function checkKickoff(browser) {
  const out = join(OUT_ROOT, 'webkit', 'kickoff-possession');
  mkdirSync(out, { recursive: true });
  let failed = 0;
  for (const [width, height, seed] of [[533, 320, 552321272], [956, 440, 552321272], [533, 320, 36], [956, 440, 115]]) {
    const name = `${width}x${height}-${seed}`;
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });
    await ctx.addInitScript(closeWeekSummary);
    const page = await ctx.newPage();
    const issues = [];
    page.on('pageerror', e => issues.push(e.message));
    try {
      await holdDate(page, seed);
      await page.goto(BASE);
      await waitForClubForm(page);
      await page.locator('[data-nrl-start]').tap();
      await confirmStartingLeague(page);
      await page.locator('[data-expansion-work]').tap();
      await page.evaluate(() => {
        window.__nrlState().settings.coachCalls = true;
        const observer = new MutationObserver(() => {
          if (!document.querySelector('.nrl-mo-coach')) return;
          observer.disconnect();
          window.__nrlGame.scene.getScene('Match').playback.hold();
        });
        observer.observe(document.body, { childList: true, subtree: true });
      });
      await advanceToMatch(page);
      const coach = page.locator('.nrl-mo-coach');
      for (const stage of ['lineup', 'received']) {
        await page.locator('.nrl-mo-tackle').waitFor();
        await coach.tap();
        await page.locator('.nrl-mo-tray-title').waitFor();
        const read = await page.evaluate(() => {
          const s = window.__nrlGame.scene.getScene('Match'), pb = s.playback;
          return { tick: pb.tick, phase: pb.controlPhase, holder: pb.controlPicture.ball.holder?.side, coach: s.callSide,
            chip: document.querySelector('.nrl-mo-tackle').textContent, tray: document.querySelector('.nrl-mo-tray-title').textContent };
        });
        log(`kickoff ${name} ${stage} ${JSON.stringify(read)}`);
        await page.screenshot({ path: join(out, `${name}-${stage}.png`) });
        const expected = read.holder === read.coach ? 'Your ball' : 'Their ball';
        // When the kicker can choose a kick, Coach names that decision instead of naming the side.
        const choice = stage === 'lineup' && read.holder === read.coach && read.tray === 'Kick-off';
        if (stage === 'lineup' && (read.phase !== 'restart' || read.tick !== 0)) issues.push('missed kick-off');
        if (!read.holder || (!choice && read.tray !== expected) || !read.chip.startsWith(expected)) issues.push(stage + ' possession mismatch');
        if (stage === 'received') break;
        await coach.tap();
        await page.evaluate(() => {
          const s = window.__nrlGame.scene.getScene('Match'), pb = s.playback;
          const receive = () => {
            if (pb.controlPhase !== 'play' || !pb.controlPicture.ball.holder) return;
            s.events.off('postupdate', receive);
            pb.hold();
            window.__received = true;
          };
          s.events.on('postupdate', receive);
          pb.release();
        });
        await page.waitForFunction(() => window.__received);
      }
    } catch (e) {
      issues.push(e.message);
      await page.screenshot({ path: join(out, `${name}-failure.png`) }).catch(() => {});
    } finally {
      await ctx.close();
    }
    if (issues.length) {
      failed++;
      log(`FAIL kickoff ${name}: ${issues.join('; ')}`);
    } else log(`ok  kickoff ${name}`);
  }
  return failed;
}
