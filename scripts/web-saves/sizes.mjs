// Measure locally generated, already serialized League QA snapshots.
// No HTTP traffic. All transaction timings include PGlite binding and roles.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { alice, sandbox } from './sandbox.mjs';
import { checksumOf, factsOf, nextMeta } from '../../src/core/storage/meta.ts';
import { saveJson } from '../../src/core/storage/saveJson.ts';

const { db, rpc } = await sandbox();
try {
  let previous = null;
  for (const file of process.argv.slice(2)) {
    const state = JSON.parse(readFileSync(file, 'utf8'));
    const payload = saveJson(state);
    const meta = nextMeta(previous, payload, factsOf(payload), '0'.repeat(32), Date.now());
    const args = { p_scope: alice, p_op: 'write', p_slot: 1, p_expected: previous?.checksum ?? null,
      p_payload: payload, p_meta: meta };
    const start = performance.now();
    if (!(await rpc(alice, args)).data) throw Error('CAS failed');
    const elapsed = performance.now() - start;
    const sizes = (await db.query(`select pg_column_size(payload) as stored,
      pg_column_size(previous_payload) as backup, pg_column_size(meta) as metadata
      from career_private.slots`)).rows[0];
    console.log({ season: state.season, week: state.week, history: state.history.length,
      bytes: Buffer.byteLength(payload), request: Buffer.byteLength(JSON.stringify(args)),
      gzipRequest: gzipSync(JSON.stringify(args)).length, transactionMs: Math.round(elapsed), ...sizes });
    previous = { ...meta, lastSyncedChecksum: checksumOf(payload) };
  }
} finally { await db.close(); }
