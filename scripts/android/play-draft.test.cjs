'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { run, verify } = require('./play-draft.cjs');
const sha = 'b'.repeat(40);
const fingerprint = 'A'.repeat(64);
function fixture(change = {}) {
  const env = {
    UPLOAD: 'true', FREE: 'true', PAID: 'false', GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_REPOSITORY: 'BAKERSLCB/nrl-sim', GITHUB_REPOSITORY_ID: '1413662393',
    GITHUB_ACTOR_ID: '229525307', GITHUB_TRIGGERING_ACTOR: 'BAKERSLCB', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_REF: 'refs/heads/main', GITHUB_REF_PROTECTED: 'true', REVIEWED_SHA: sha, GITHUB_SHA: sha,
    GITHUB_RUN_ID: '123', CLOSED: '41', HIGHEST: '42', CODE: '43', CLOSED_TRACK: 'fixture-closed', VERIFIED_INTERNAL_ID: 'qa',
    CERT_SHA: fingerprint, BUNDLE_SHA: 'b'.repeat(64), RUNNER_TEMP: '/fixture',
    PROVIDER: 'projects/123/locations/global/workloadIdentityPools/fixture/providers/github',
    SERVICE_ACCOUNT: 'fixture@fixture.iam.gserviceaccount.com',
    ACTIONS_ID_TOKEN_REQUEST_URL: 'https://fixture.invalid/?x=1',
    ...change.env,
  };
  const calls = [];
  let mainReads = 0;
  const send = async (method, url, token, body, media) => {
    calls.push({ method, url, body });
    if (url.endsWith('/branches/main')) return {
      protected: true, commit: { sha: ++mainReads === change.moveAt ? 'other' : sha },
    };
    if (url.endsWith('/environments/play-internal-draft')) return {
      id: 4, name: 'play-internal-draft',
      deployment_branch_policy: { custom_branch_policies: true, protected_branches: false },
      protection_rules: [{ type: 'required_reviewers', prevent_self_review: false,
        reviewers: [{ type: 'User', reviewer: { id: 229525307 } }] }],
    };
    if (url.endsWith('/deployment-branch-policies')) {
      return { total_count: 1, branch_policies: [{ name: 'main', type: 'branch' }] };
    }
    if (url.endsWith('/approvals')) return change.denied ? [] :
      [{ state: 'approved', user: { id: 229525307 }, environments: [{ id: 4 }] }];
    if (url.startsWith('https://fixture.invalid/')) return { value: 'fixture' };
    if (url.startsWith('https://sts.googleapis.com/')) return { access_token: 'fixture' };
    if (url.endsWith(':generateAccessToken')) {
      assert.equal(body.scope.join(), 'https://www.googleapis.com/auth/androidpublisher');
      return { accessToken: 'fixture' };
    }
    assert.ok(url.startsWith('https://androidpublisher.googleapis.com/'));
    assert.ok(url.includes('/applications/au.straightcooked.bigrugbycoach/edits'));
    if (url.endsWith('/edits')) return { id: '123' };
    if (url.endsWith('/tracks')) return { tracks: change.tracks ?? [
      { track: 'qa', releases: change.occupied ? [{ status: 'draft' }] : [] },
      { track: 'fixture-closed', releases: [{ status: 'completed', versionCodes: ['41'] }] },
    ] };
    if (url.endsWith('/bundles')) return { bundles: [{ versionCode: change.duplicate ? 43 : 42 }] };
    if (url.endsWith('/apks')) return {};
    if (url.endsWith('?uploadType=media')) {
      assert.equal(media, true);
      assert.equal(body, 'AAB');
      if (change.uploadFails) throw new Error('timeout');
      return { versionCode: Number(env.CODE), sha256: change.badHash ? 'mismatch' : env.BUNDLE_SHA };
    }
    if (url.endsWith('/tracks/' + env.VERIFIED_INTERNAL_ID)) {
      assert.equal(method, 'PUT');
      assert.deepEqual(body, { track: env.VERIFIED_INTERNAL_ID, releases: [{ status: 'draft', versionCodes: [env.CODE] }] });
      return change.wrongEcho ? { ...body, track: 'qa' } : body;
    }
    if (url.endsWith(':validate')) return {};
    if (url.includes(':commit?')) {
      assert.ok(url.endsWith('?changesInReviewBehavior=ERROR_IF_IN_REVIEW&changesNotSentForReview=true'));
      if (change.commitFails) throw new Error('timeout');
      return { id: '123' };
    }
    if (method === 'DELETE' && url.endsWith('/edits/123')) return {};
    throw new Error('Unexpected API request');
  };
  function inspect(e) {
    const child = (name, args) => {
      const last = args.at(-1);
      if (name === 'jarsigner') return { status: change.unsigned ? 16 : 4, stdout: 'jar verified, with signer errors.' };
      if (name === 'keytool') return { status: 0, stdout: '-----BEGIN CERTIFICATE-----x-----END CERTIFICATE-----' };
      if (name === 'java') return { status: 0, stdout: last.endsWith('package')
        ? change.package || 'au.straightcooked.bigrugbycoach' : change.version || '43' };
      if (args[0] === '-Z1') return { status: 0, stdout: 'base/assets/public/index.html\n' + (change.analytics || '') };
      const asset = { 'android-profile.txt': change.profile || 'closed', 'native-store-mode.txt': change.store || 'off',
        '*.js': change.js || 'game' };
      return { status: 0, stdout: asset[last.split('/').at(-1)] };
    };
    const crypto = {
      createHash: () => ({ update: () => ({ digest: () => 'b'.repeat(64) }) }),
      X509Certificate: class {
        fingerprint256 = fingerprint;
        validFrom = '2000-01-01';
        validTo = '2099-01-01';
        subject = 'Fixture';
      },
    };
    return verify(e, child, { readFileSync: () => 'AAB' }, crypto);
  }
  return { calls, invoke: (mode = 'stage') => run(mode, env, { send, verify: inspect }) };
}

test('default and build input check never contact the API', async () => {
  for (const [mode, UPLOAD] of [['stage', 'false'], ['check', 'true']]) {
    const f = fixture({ env: { UPLOAD } });
    await f.invoke(mode);
    assert.equal(f.calls.length, 0);
  }
});
test('exact approved dispatch writes one draft only', async () => {
  const f = fixture();
  await f.invoke();
  assert.equal(f.calls.filter(c => c.method === 'PUT').length, 1);
  assert.equal(f.calls.filter(c => c.url.includes('?uploadType')).length, 1);
  assert.ok(f.calls.at(-1).url.includes(':commit?'));
});
const alpha = { track: 'alpha', releases: [{ status: 'completed', versionCodes: ['9'] }] };
const pinned = { CLOSED_TRACK: 'alpha', CLOSED: '9', VERIFIED_INTERNAL_ID: 'internal' };
for (const id of ['qa', 'internal']) {
  for (const target of [{ track: id }, { track: id, releases: [] }]) {
    test('one empty ' + id + ' with releases ' + (target.releases ? 'empty' : 'omitted'), async () => {
      const f = fixture({ env: { ...pinned, VERIFIED_INTERNAL_ID: id }, tracks: [alpha, target] });
      await f.invoke();
      const writes = f.calls.filter(c => c.method === 'PUT');
      assert.equal(writes.length, 1);
      assert.ok(writes[0].url.endsWith('/tracks/' + id));
      assert.equal(writes[0].body.track, id);
      assert.ok(f.calls.at(-1).url.includes(':commit?'));
    });
  }
}
const empty = { track: 'internal' };
const qa = { track: 'qa' };
for (const [name, tracks, pin] of [
  ['old pin against internal', [empty, alpha], 'qa'],
  ['internal pin against qa', [qa, alpha]],
  ['both IDs', [qa, empty, alpha]],
  ['both IDs with qa pin', [empty, qa, alpha], 'qa'],
  ['duplicate internal', [empty, empty, alpha]],
  ['duplicate qa', [qa, qa, alpha], 'qa'],
  ['no Internal', [alpha]],
  ['form factor only', [{ track: 'wear:internal' }, alpha]],
  ['occupied Internal', [{ ...empty, releases: alpha.releases }, alpha]],
  ['draft Internal', [{ ...empty, releases: [{ status: 'draft' }] }, alpha]],
  ['null releases', [{ ...empty, releases: null }, alpha]],
  ['malformed releases', [{ ...empty, releases: '' }, alpha]],
  ['missing Alpha', [empty]],
  ['duplicate Alpha', [empty, alpha, alpha]],
  ['changed Alpha', [empty, { ...alpha, releases: [{ status: 'completed', versionCodes: ['8'] }] }]],
  ['pending Alpha', [empty, { ...alpha, releases: [{ status: 'inProgress', versionCodes: ['9'] }] }]],
  ['multiple Alpha releases', [empty, { ...alpha, releases: [...alpha.releases, ...alpha.releases] }]],
  ['multiple Alpha codes', [empty, { ...alpha, releases: [{ status: 'completed', versionCodes: ['9', '8'] }] }]],
  ['malformed Alpha code list', [empty, { ...alpha, releases: [{ status: 'completed', versionCodes: '9' }] }]],
]) test('track guard stops before upload: ' + name, async () => {
  const f = fixture({ env: { ...pinned, VERIFIED_INTERNAL_ID: pin ?? 'internal' }, tracks });
  await assert.rejects(f.invoke());
  const play = f.calls.filter(c => c.url.startsWith('https://androidpublisher.googleapis.com/'));
  assert.deepEqual(play.map(c => c.method), ['POST', 'GET', 'DELETE']);
  assert.ok(play[0].url.endsWith('/edits') && play[1].url.endsWith('/edits/123/tracks') &&
    play[2].url.endsWith('/edits/123'));
});
test('a different track in the response cannot be committed', async () => {
  const f = fixture({ env: pinned, tracks: [empty, alpha], wrongEcho: true });
  await assert.rejects(f.invoke(), /Unexpected draft response/);
  assert.equal(f.calls.at(-1).method, 'DELETE');
  assert.ok(!f.calls.some(c => c.url.includes(':commit?')));
});
for (const [name, env] of Object.entries({
  paid: { PAID: 'true' }, private: { FREE: 'false' }, rerun: { GITHUB_RUN_ATTEMPT: '2' },
  actor: { GITHUB_ACTOR_ID: '1' }, tag: { GITHUB_REF: 'refs/tags/v1' }, stale: { REVIEWED_SHA: 'stale' },
  duplicate: { CODE: '42' }, malformed: { CODE: '43\n' }, unknown: { HIGHEST: '' }, debug: { RUNNER_DEBUG: '1' },
})) test('refuse before networking: ' + name, async () => {
  const f = fixture({ env });
  await assert.rejects(f.invoke());
  assert.equal(f.calls.length, 0);
});
for (const [name, change] of Object.entries({
  target: { env: { VERIFIED_INTERNAL_ID: 'alpha' } }, production: { env: { VERIFIED_INTERNAL_ID: 'production' } },
  noPin: { env: { VERIFIED_INTERNAL_ID: '' } }, mixedCase: { env: { VERIFIED_INTERNAL_ID: 'Internal' } },
  closedInternal: { env: { CLOSED_TRACK: 'internal' } }, closedQa: { env: { CLOSED_TRACK: 'qa' } },
  denied: { denied: true }, moved: { moveAt: 1 }, wrongCert: { env: { CERT_SHA: '0'.repeat(64) } },
  wrongFile: { env: { BUNDLE_SHA: 'a'.repeat(64) } }, unsigned: { unsigned: true }, package: { package: 'wrong' },
  version: { version: '42' }, dev: { profile: 'private' }, mock: { store: 'private-demo' },
  analytics: { analytics: 'posthogClient-x.js' }, sdk: { js: '"test_fixture"' },
})) test('reject before OIDC: ' + name, async () => {
  const f = fixture(change);
  await assert.rejects(f.invoke());
  assert.ok(f.calls.every(c => c.url.startsWith('https://api.github.com/')));
});
for (const [name, change] of Object.entries({
  occupied: { occupied: true }, existing: { duplicate: true }, closed: { env: { CLOSED: '40' } },
  beforeUpload: { moveAt: 2 }, upload: { uploadFails: true }, hash: { badHash: true }, beforeCommit: { moveAt: 3 },
})) test('abandon only our edit: ' + name, async () => {
  const f = fixture(change);
  await assert.rejects(f.invoke());
  assert.equal(f.calls.at(-1).method, 'DELETE');
  assert.equal(f.calls.filter(c => c.url.includes(':commit?')).length, 0);
  const uploads = f.calls.filter(c => c.url.includes('?uploadType')).length;
  assert.equal(uploads, ['upload', 'hash', 'beforeCommit'].includes(name) ? 1 : 0);
});
test('unknown commit result never triggers another write', async () => {
  const f = fixture({ commitFails: true });
  await assert.rejects(f.invoke(), /Do not retry/);
  assert.ok(f.calls.at(-1).url.includes(':commit?'));
  assert.equal(f.calls.filter(c => c.url.includes(':commit?')).length, 1);
});

test('a new dispatch with a newly reconciled code is allowed after a failure', async () => {
  const first = fixture({ uploadFails: true });
  await assert.rejects(first.invoke());
  const next = fixture({ env: { CODE: '44', HIGHEST: '43', GITHUB_RUN_ID: '124' }, version: '44' });
  await next.invoke();
  assert.ok(next.calls.at(-1).url.includes(':commit?'));
});
