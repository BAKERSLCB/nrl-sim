// No URL, JWTs, real accounts or network. Simulate #1971's server role
// and browser session lookup inside a transaction on a disposable Postgres.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

// Test-only opaque storage partitions and server-side identities.
export const [alice, bob, unpaid] = ['a', 'b', 'c'].map(n => n.repeat(32));
const user = index => `00000000-0000-4000-8000-00000000000${index}`;

export async function sandbox() {
  const db = new PGlite();
  await db.exec(`
    create role authenticated nologin;
    create role anon nologin;
    create role service_role nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
      deleted_at timestamptz, banned_until timestamptz);
    create table auth.sessions (id uuid primary key, user_id uuid references auth.users on delete cascade, not_after timestamptz);
  `);
  // A reduced replica permits running on main before #1971 lands.
  await db.exec(process.env.ACCOUNT_FIXTURE_SQL
    ? readFileSync(process.env.ACCOUNT_FIXTURE_SQL, 'utf8')
    : `create schema coach_private;
      create table coach_private.sessions (digest text primary key, owner_id uuid references auth.users on delete cascade,
        source_id uuid references auth.sessions on delete cascade, expires_at timestamptz default now() + interval '1 hour');
      create table coach_private.web_grants (owner_id uuid primary key references auth.users on delete cascade,
        verified_order text, revoked_at timestamptz);
      create table coach_private.deletion_requests (owner_id uuid primary key references auth.users on delete cascade);`);
  await db.exec(readFileSync(new URL('./sandbox.sql', import.meta.url), 'utf8'));
  for (const [index, scope] of [alice, bob, unpaid].entries()) {
    const id = user(index);
    await db.exec(`
      insert into auth.users(id) values ('${id}');
      insert into auth.sessions(id,user_id) values ('${id}', '${id}');
      insert into coach_private.sessions(digest,owner_id,source_id) values ('test-${scope}', '${id}', '${id}');
      insert into career_private.partitions values ('${id}', '${scope}');
    `);
    if (scope !== unpaid) await db.query('insert into coach_private.web_grants(owner_id,verified_order) values ($1,$2)', [id, 'test-' + index]);
  }
  async function rpc(subject, args) {
    const { p_scope, p_op, p_slot, p_expected, p_payload, p_meta } = args;
    return db.transaction(async tx => {
      await tx.exec('set local role service_role');
      const result = await tx.query('select public.web_careers($1,$2,$3,$4,$5,$6,$7) as data',
        ['test-' + subject, p_op, p_scope ?? null, p_slot ?? null, p_expected ?? null, p_payload ?? null, p_meta ?? null]);
      return { data: result.rows[0].data, error: null };
    });
  }
  return { db, rpc };
}

if (import.meta.main) {
  const { db, rpc } = await sandbox();
  try {
    const request = (p_op, args = {}) => ({ p_scope: alice, p_slot: 1, p_op, ...args });
    const call = async (...args) => (await rpc(alice, request(...args))).data;
    const write = (value, expected = null) => call('write', {
      p_payload: value, p_expected: expected, p_meta: { checksum: value },
    });
    const [first, second, third] = ['a', 'b', 'c'].map(c => c.repeat(14));
    assert.equal((await rpc(alice, { p_op: 'scope' })).data, alice);
    assert.equal(await write(first), true);
    assert.equal(await write(second), false);
    assert.equal(await write(second, first), true);
    assert.equal(await write(third, first), false);
    assert.equal((await call('backup')).payload, first);
    assert.equal(await write(third, second), true);
    assert.equal((await call('backup')).payload, second);
    assert.deepEqual(await call('list'), [{ slot: 1, meta: { checksum: third } }]);
    assert.equal((await rpc(bob, request('read', { p_scope: bob }))).data, null);
    for (const op of ['read', 'backup', 'list', 'write']) {
      await assert.rejects(rpc(bob, request(op)), { code: '42501' });
      await assert.rejects(rpc(unpaid, request(op, { p_scope: unpaid })), { code: '42501' });
      await assert.rejects(rpc('', request(op)), { code: '42501' });
    }
    await assert.rejects(call('read', { p_slot: 4 }), { code: '22023' });
    await assert.rejects(call('write', { p_payload: 'z'.repeat(2097153), p_slot: 2, p_meta: { checksum: first } }), { code: '23514' });
    for (const role of ['anon', 'authenticated']) {
      for (const statement of ['select * from career_private.slots', "select public.web_careers('test-a','scope')"]) {
        await assert.rejects(db.transaction(tx => tx.exec(`set local role ${role}; ${statement}`)), { code: '42501' });
      }
    }
    // Test RLS separately from the owner checks in the definer.
    for (const index of [0, 1, 2]) {
      await db.transaction(async tx => {
        await tx.query("select set_config('career.owner', $1, true)", [user(index)]);
        await tx.exec('set local role career_writer');
        const rows = (await tx.query('select owner_id from career_private.slots')).rows;
        assert.deepEqual(rows, index === 0 ? [{ owner_id: user(0) }] : []);
      });
    }
    await db.query('update coach_private.web_grants set revoked_at=now() where owner_id=$1', [user(0)]);
    await assert.rejects(call('list'), { code: '42501' });
    await db.query('insert into coach_private.deletion_requests(owner_id) values ($1)', [user(1)]);
    await assert.rejects(rpc(bob, { p_op: 'scope' }), { code: '42501' });
    await db.query('delete from auth.users where id=$1', [user(0)]);
    assert.equal((await db.query('select * from career_private.slots')).rows.length, 0);
    console.log('Passed SQL ownership, isolation, CAS, bounded recovery, limits and deletion');
  } finally { await db.close(); }
}
