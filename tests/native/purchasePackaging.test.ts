import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import config from '../../capacitor.config';

it('links App and Purchases exactly once on both platforms, including the generated Swift package', () => {
  for (const shell of [config.android, config.ios]) {
    for (const name of ['@capacitor/app', '@revenuecat/purchases-capacitor']) {
      expect(shell?.includePlugins?.filter(p => p === name)).toEqual([name]);
    }
  }
  const swift = readFileSync('ios/App/CapApp-SPM/Package.swift', 'utf8');
  for (const name of ['CapacitorApp', 'RevenuecatPurchasesCapacitor']) {
    for (const method of ['package', 'product']) {
      expect(swift.split('.' + method + '(name: "' + name + '"')).toHaveLength(2);
    }
  }
});

it('rejects missing or unsafe native release assets, including a Test Store key in a lazy chunk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'store assets '));
  const stamp = join(dir, 'native-store-mode.txt');
  const assets = join(dir, 'assets');
  const run = () => spawnSync('sh', ['scripts/check-native-store.sh', dir], { encoding: 'utf8' });
  try {
    mkdirSync(assets);
    expect(run().status).not.toBe(0);
    writeFileSync(stamp, 'off');
    expect(run().status).not.toBe(0);
    writeFileSync(join(assets, 'main.js'), 'export default {}');
    for (const mode of ['private-demo', 'test-store', 'unknown']) {
      writeFileSync(stamp, mode);
      expect(run().status).not.toBe(0);
    }
    for (const mode of ['sandbox', 'live', 'off']) {
      writeFileSync(stamp, mode);
      expect(run().status).toBe(0);
    }
    for (const quote of ["'", '"']) {
      const marker = 'test_' + 'fixture';
      writeFileSync(join(assets, 'lazy.js'), 'const key=' + quote + marker + quote);
      const result = run();
      expect(result.status).toBe(1);
      expect(result.stderr + result.stdout).not.toContain(marker);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
