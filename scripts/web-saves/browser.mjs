// Run from repo root. The Vite test page supplies the missing paid session and
// selects its storage with the existing test hook. No game or auth boot edits.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { alice, sandbox } from './sandbox.mjs';

const { db, rpc } = await sandbox();
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
const samples = [];
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  async function device() {
    const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
    const page = await context.newPage();
    page.on('pageerror', error => console.error(error.message));
    await context.route('**/*', route => {
      const request = route.request();
      if (!request.url().startsWith(origin)) return route.abort();
      return route.continue();
    });
    await page.exposeFunction('localRpc', async (name, args) => {
      assert.equal(name, 'web_careers');
      const start = performance.now();
      const response = await rpc(alice, args);
      samples.push({ op: args.p_op, ms: Math.round(performance.now() - start),
        request: Buffer.byteLength(JSON.stringify(args)), response: Buffer.byteLength(JSON.stringify(response.data)) });
      return response;
    });
    await page.route(origin + '?e2e', async route => {
      const html = await (await route.fetch()).text();
      await route.fulfill({ contentType: 'text/html', body: html.replace('<script type="module" src="/src/main.ts"></script>', '') });
    });
    await page.goto(origin + '?e2e');
    await page.evaluate(async owner => {
      const { watchTitle } = await import('/src/webSaves/title.ts');
      const { WebRemote } = await import('/src/webSaves/remote.ts');
      const { WebCareerSync } = await import('/src/webSaves/sync.ts');
      const { browserStorage, prefixedStorage } = await import('/src/core/storage/local.ts');
      const { webOwnerPrefix, slotKey } = await import('/src/core/storageKeys.ts');
      const { __setStorage } = await import('/src/core/save.ts');
      const { checksumOf } = await import('/src/core/storage/meta.ts');
      const { saveJson } = await import('/src/core/storage/saveJson.ts');
      const storage = browserStorage();
      const account = prefixedStorage(storage, webOwnerPrefix(owner));
      const remote = new WebRemote({ owner, current: () => true, rpc: window.localRpc });
      window.sync = new WebCareerSync(storage, remote);
      window.watch = () => {
        window.stopWatching = watchTitle(window.sync, states => {
          if (states === 'checking') window.start = performance.now();
          else window.result = { status: states[0].kind, ms: Math.round(performance.now() - window.start) };
        });
      };
      window.seed = async source => {
        const bytes = saveJson(source);
        storage.setItem(slotKey(1), bytes);
        const start = performance.now();
        const result = await sync.attach(1, { owner, checksum: checksumOf(bytes), confirmed: true });
        return { status: result.kind, size: new TextEncoder().encode(bytes).length, attachMs: Math.round(performance.now() - start) };
      };
      window.boot = async () => {
        __setStorage(account);
        await import('/src/main.ts');
      };
    }, alice);
    return page;
  }
  const source = JSON.parse(readFileSync(process.argv[2] ?? 'tests/fixtures/saves/league-career/v32-au-week-19.json', 'utf8'));
  const a = await device();
  const b = await device();
  const attached = await a.evaluate(source => window.seed(source), source);
  assert.equal(attached.status, 'queued');
  console.log('Source', source.clubName, source.season, source.week, attached);
  const run = async (page, online = true) => page.evaluate(async online => {
    const start = performance.now();
    const results = await window.sync.refresh(online);
    return { status: results[0].kind, ms: Math.round(performance.now() - start) };
  }, online);
  await a.context().setOffline(true);
  await a.evaluate(() => window.watch());
  await a.waitForFunction(() => window.result?.status === 'offline');
  assert.equal(samples.length, 0);
  await a.context().setOffline(false);
  await a.waitForFunction(() => window.result?.status === 'synced');
  console.log('automatic reconnect', await a.evaluate(() => { window.stopWatching(); return window.result; }));
  for (const [label, page] of [['unchanged', a], ['restore', b]]) {
    const report = await run(page);
    console.log(label, report);
    assert.equal(report.status, 'synced');
  }
  console.log(samples);
  assert.deepEqual(samples.map(s => s.op), ['list', 'write', 'list', 'list', 'read']);
  for (const page of [a, b]) {
    await page.evaluate(() => window.boot());
    await page.locator('[data-nrl-continue-1]').tap();
    await page.waitForFunction(() => !!window.__nrlState?.());
    const club = await page.evaluate(() => {
      const { clubName, season, week } = window.__nrlState();
      return { clubName, season, week };
    });
    console.log('Continue', club);
    assert.deepEqual(club, { clubName: source.clubName, season: source.season, week: source.week });
  }
} finally {
  await browser.close();
  await server.close();
  await db.close();
}
