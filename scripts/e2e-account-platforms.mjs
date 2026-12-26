// Build real web and native web assets. No accounts, backend, devices or store traffic.
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';

const host = '127.0.0.1';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  for (const platform of ['web', 'android', 'ios']) {
    const web = platform === 'web';
    const outDir = mkdtempSync(join(tmpdir(), 'coach-' + platform + '-'));
    // Misconfigure the web accounts flag on both native shells deliberately.
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js','build','--outDir',outDir], {
      env: {...process.env, VITE_COMMERCIAL:'1', VITE_RELEASE:'1', VITE_APP_ENV:'prod', VITE_DEV_SETTINGS:'0',
        VITE_WEB_ACCOUNTS:web ? '0':'1', NRL_NATIVE:web ? '0':'1', NRL_PLATFORM:web ? '':platform},
    });
    const server = await preview({preview:{host,port:4186,strictPort:true},build:{outDir}});
    const page = await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    try {
      let calls = 0;
      await page.route('**/*', route => {
        if (route.request().url().includes('/api/web-account')) calls++;
        return new URL(route.request().url()).hostname === host ? route.continue() : route.abort();
      });
      if (web) await page.addInitScript(() => {
        localStorage.setItem('nrl-sim-entitlements-stub','standard');
        localStorage.setItem('nrl-sim-entitlements-cache', JSON.stringify({tier:'allPlatforms',platforms:['web']}));
      });
      const by = k => page.locator('[data-nrl-' + k + ']').first();
      await page.goto('http://127.0.0.1:4186/?commercial=1&store=web');
      await by('prologue-start').waitFor();
      assert.equal(await by('login').count(), web ? 1 : 0);
      await by('full-game').tap();
      await by('paywall').waitFor();
      assert.equal(await by('paywall-login').count(),0);
      assert.equal(await by('paywall-web').count(),0);
      assert.equal(await by('paywall-buy="allPlatforms"').count(),0);
      if (web) {
        assert.equal(await by('paywall-buy').count(),0);
        assert.equal(await by('login-go').count(),0);
        await page.getByText('Web unlock unavailable').waitFor();
      } else await by('paywall-restore').waitFor();
      assert.equal(calls,0);
      console.log('PASS', platform, web ? 'no mock purchase or grant' : 'guest, no login or web links, restore present');
    } finally {
      await page.close();
      await server.close();
    }
  }
} finally { await browser.close(); }
