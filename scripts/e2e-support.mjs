// Run after npm run build. Block external requests and prevent handing off any email.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { HOST, requireFreePort, startPreview } from './lib/previewServer.mjs';
import { confirmStartingLeague, setupStep } from './e2e-webkit/newClub.mjs';

const port = Number(process.env.E2E_PORT ?? 4235);
const root = 'http://' + HOST + ':' + port + '/';
await requireFreePort(port);
const preview = startPreview({ dist: 'dist', port });
let browser;
try {
  await preview.ready;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 667, height: 375 }, hasTouch: true, serviceWorkers: 'block' });
  await page.route('**/*', route => route.request().url().startsWith(root) ? route.continue() : route.abort());
  await page.goto(root);
  async function checkHelp() {
    const summary = page.locator('.nrl-help summary');
    await summary.tap();
    assert.ok((await summary.boundingBox()).height >= 44);
    const draft = page.locator('[data-support-draft]');
    const url = async () => new URL(await draft.getAttribute('href'));
    assert.equal((await url()).protocol, 'mailto:');
    assert.doesNotMatch((await url()).searchParams.get('body'), /Build/);
    await page.locator('[data-support-include]').check();
    assert.ok((await url()).searchParams.get('body').endsWith(await page.locator('[data-support-preview]').innerText()));
    await draft.evaluate(link => link.addEventListener('click', event => event.preventDefault()));
    await page.context().setOffline(true);
    await draft.tap();
    assert.match(await page.locator('.nrl-help [role=status]').innerText(), /Offline/);
    await page.context().setOffline(false);
  }
  await page.locator('[data-nrl-settings]').tap();
  await checkHelp();
  console.log('Title help passed');
  await page.reload();
  await setupStep(page, 2);
  await page.locator('[data-nrl-start]').tap();
  await confirmStartingLeague(page);
  await page.locator('[data-expansion-work]').tap();
  await page.waitForSelector('.nrl-dock');
  const skip = page.locator('.nrl-tutorial-skip');
  if (await skip.count()) await skip.first().tap();
  await page.locator('[data-nav-gear]').tap();
  await page.locator('.nrl-gear-menu [data-screen=settings]').tap();
  await checkHelp();
  console.log('Career help passed');
} finally {
  await browser?.close();
  if (preview.server.exitCode === null) process.kill(-preview.server.pid);
}
