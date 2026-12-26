// Disposable loopback-only Supabase Auth + PostgREST. No hosted project or credentials.
import { randomBytes, createHmac } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, chmodSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const env = { ...process.env, LOCAL_PASSWORD: randomBytes(24).toString('hex'), LOCAL_JWT: randomBytes(48).toString('hex') };
function compose(args, input) {
  const result = spawnSync('docker', ['compose', '-f', 'supabase/local/compose.yaml', ...args], {
    env, input, stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'],
  });
  if (result.status !== 0) throw new Error('Local Compose failed');
}

if (process.argv[2] === 'down') {
  compose(['down']);

} else {
  // Recreating this named project resets its tmpfs database.
  // Bind-mounted public fixtures must be readable by the unprivileged container users.
  for (const file of ['roles.sql','otp.html']) chmodSync('supabase/local/' + file, 0o644);
  compose(['up', '-d', '--force-recreate']);
  for (let i = 0; ; i++) {
    if (await fetch('http://127.0.0.1:55421/health').then(r => r.ok, () => false)) break;
    if (i >= 60) throw new Error('Local Auth did not start');
    await sleep(1000);
  }
  compose(['exec', '-T', 'db', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    readFileSync('supabase/migrations/202612270001_web_accounts.sql'));
  if (process.argv.includes('--saves')) {
    compose(['exec', '-T', 'db', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'],
      readFileSync('scripts/web-saves/sandbox.sql'));
  }
  const payload = [{ alg: 'HS256', typ: 'JWT' }, { role: 'service_role', exp: Math.floor(Date.now()/1000) + 86400 }]
    .map(x => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
  const key = payload + '.' + createHmac('sha256', env.LOCAL_JWT).update(payload).digest('base64url');
  console.log('Local account services ready. Mailpit at http://127.0.0.1:55424');
  const game = spawnSync(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'scripts/web-account-dev.ts'], {
    env: { ...process.env, VITE_WEB_SAVES: process.argv.includes('--saves') ? '1' : '0', VITE_WEB_ACCOUNTS:'1', VITE_COMMERCIAL:'1', LOCAL_COACH_KEY:key },
    stdio: 'inherit',
  });
  process.exitCode = game.status ?? 1;
}
