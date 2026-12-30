import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { confirmStartingLeague, BASE, OUT_ROOT, IPHONE_UA, log, checkPublicClubForm } from '../common.mjs';

export async function runClubSetup(browser) {
  const out = join(OUT_ROOT, 'webkit', 'club-setup');
  mkdirSync(out, { recursive: true });
  const report = [];
  for (const [width, height] of [[667, 375], [844, 390], [1280, 800]]) {
    const tag = `${width}x${height}`;
    const context = await browser.newContext({
      viewport: { width, height }, serviceWorkers: 'block',
      ...(width < 1000 ? { hasTouch: true, isMobile: true, userAgent: IPHONE_UA } : {}),
    });
    const page = await context.newPage();
    const retiredSetupRequests = [];
    page.on('request', request => {
      if (/\/(?:towns|uk)-[^/]+\.js(?:\?|$)/.test(request.url())) retiredSetupRequests.push(request.url());
    });
    const club = page.locator('[data-nrl-clubname]');
    const ground = page.locator('[data-nrl-groundname]');
    const click = sel => page.locator(sel).click();
    try {
      await page.goto(BASE);
      await club.waitFor();
      if (await page.locator('[data-nrl-town]').count()) throw new Error('Town step still exists');
      if (await club.inputValue() !== 'Cavehole Crushers' || await ground.inputValue() !== 'Cavehole Oval') {
        throw new Error('Club and ground defaults do not show on opening');
      }
      await club.fill('Test Club');
      await ground.fill('Test Oval');
      await page.locator('[data-nrl-coachname]').fill('Coach Test');
      await page.screenshot({ path: join(out, `${tag}-club.png`) });
      await checkPublicClubForm(page);
      await click('[data-nrl-start]');
      await confirmStartingLeague(page, click);
      await click('[data-expansion-work]');
      const state = await page.evaluate(() => window.__nrlState());
      if (state.clubName !== 'Test Club' || state.coachName !== 'Coach Test' || state.groundName !== 'Test Oval') {
        throw new Error('Club names were not saved');
      }
      if (state.pack !== 'au' || state.competitions.world.profile.id !== 'au-career-3x8'
        || state.league.clubs.length !== 24 || state.home || state.league.clubs.some(club => club.home)
        || retiredSetupRequests.length) {
        throw new Error('New Game did not start its one Australian competition without a town');
      }
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Horizontal overflow');
      report.push({ tag, ok: true });
    } catch (error) {
      await page.screenshot({ path: join(out, `${tag}-failure.png`) }).catch(() => {});
      report.push({ tag, ok: false, error: error.message });
    } finally { await context.close(); }
  }
  // The Android WebView resizes to these heights with Gboard open (#2097).
  // Check the visible scroller as well as the viewport: a zero-height panel
  // can still give its hidden input a perfectly good bounding box.
  for (const [width, height, ime, scale] of [[534, 320, 100, 1.3], [863, 412, 151, 1]]) {
    const tag = `keyboard-${width}x${ime}`;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    const club = page.locator('[data-nrl-clubname]');
    const coach = page.locator('[data-nrl-coachname]');
    const ground = page.locator('[data-nrl-groundname]');
    const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const checkRow = async (field, focused = true) => {
      await paint();
      await page.waitForFunction(([box, focused]) => {
        const row = box.closest('.nrl-title-field').getBoundingClientRect();
        const panel = box.closest('.nrl-title-details').getBoundingClientRect();
        return (!focused || box === document.activeElement) && box.offsetHeight >= 44
          && row.top >= Math.max(0, panel.top) - 1 && row.bottom <= Math.min(innerHeight, panel.bottom) + 1
          && row.left >= 0 && row.right <= innerWidth + 1;
      }, [await field.elementHandle(), focused], { timeout: 3000 });
    };
    try {
      await page.goto(BASE);
      await club.waitFor();
      if (scale > 1) await page.evaluate(scale => {
        document.documentElement.style.setProperty('--nrl-text-scale', String(scale));
        document.documentElement.dataset.textSize = 'larger';
      }, scale);
      await club.tap();
      await page.setViewportSize({ width, height: ime });
      await checkRow(club);
      await page.keyboard.press('Enter');
      await checkRow(coach);
      await page.keyboard.type('S');
      await page.locator('[data-nrl-coachname-why]').filter({ hasText: 'At least 2 characters' }).waitFor({ timeout: 3000 });
      await checkRow(coach);
      await page.screenshot({ path: join(out, `${tag}-validation.png`) });
      await page.keyboard.type('am');
      if (await coach.inputValue() !== 'Sam' || await coach.evaluate(box => box.selectionStart) !== 3) throw new Error('Wrong name or caret');
      await page.setViewportSize({ width, height }); // Android Back keeps focus
      await checkRow(coach);
      await page.setViewportSize({ width, height: ime });
      await checkRow(coach);
      await page.keyboard.press('Enter');
      await checkRow(ground);
      await page.keyboard.press('Enter');
      await paint(); // Done blurs before the IME restores the viewport.
      await page.setViewportSize({ width, height });
      await checkRow(ground, false);
      if (await ground.evaluate(box => box === document.activeElement) || !await page.locator('[data-nrl-start]').isVisible()) throw new Error('Done did not restore setup');
      report.push({ tag, ok: true });
    } catch (error) {
      await page.screenshot({ path: join(out, `${tag}-failure.png`) }).catch(() => {});
      report.push({ tag, ok: false, error: error.message });
    } finally { await context.close(); }
  }
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
  for (const result of report) log(`${result.ok ? 'ok' : 'FAIL'} club setup ${result.tag}${result.error ? `: ${result.error}` : ''}`);
  return report.filter(r => !r.ok).length;
}
