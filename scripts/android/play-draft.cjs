// #1677. Only Leon's first-party pipeline. No key files, track selector or rollout mode.
'use strict';
const repo = 'BAKERSLCB/nrl-sim';
const owner = 229525307;
const environment = 'play-internal-draft';
const app = 'au.straightcooked.bigrugbycoach';
const scope = 'https://www.googleapis.com/auth/androidpublisher';
// Google's Tracks guide names qa. Run 53259244753 observed internal in tracks.list.
// Neither ID authorizes a fallback to the other.
const internalIds = new Set(['qa', 'internal']);

class Stop extends Error { constructor(label) { super(label); this.safeMessage = label; } }
function requireThat(ok, label) {
  if (!ok) throw new Stop(label);
}
function code(value) {
  requireThat(/^[1-9][0-9]{0,8}$/.test(String(value)), 'Invalid version code');
  return Number(value);
}
function dispatch(e) {
  requireThat(e.UPLOAD === 'true' && e.FREE === 'true' && e.PAID === 'false', 'Free opt-in only');
  requireThat(e.GITHUB_EVENT_NAME === 'workflow_dispatch' && e.GITHUB_REPOSITORY === repo &&
    e.GITHUB_REPOSITORY_ID === '1413662393' && e.GITHUB_ACTOR_ID === String(owner) &&
    e.GITHUB_TRIGGERING_ACTOR === 'BAKERSLCB' && e.GITHUB_RUN_ATTEMPT === '1' &&
    e.GITHUB_REF === 'refs/heads/main' && e.GITHUB_REF_PROTECTED === 'true' &&
    e.GITHUB_SHA === e.REVIEWED_SHA && /^[0-9a-f]{40}$/.test(e.GITHUB_SHA) &&
    e.RUNNER_DEBUG !== '1', 'Owner, protected main, reviewed SHA and first attempt required');
  requireThat(code(e.CODE) > code(e.HIGHEST) && code(e.HIGHEST) >= code(e.CLOSED), 'Check Console codes');
}
async function approval(e, get) {
  const main = await get('branches/main');
  requireThat(main.protected === true && main.commit.sha === e.REVIEWED_SHA, 'Main moved or unprotected');
  const path = 'environments/' + environment;
  const env = await get(path);
  const rule = env.protection_rules.filter(r => r.type === 'required_reviewers');
  const policy = await get(path + '/deployment-branch-policies');
  const reviews = await get('actions/runs/' + e.GITHUB_RUN_ID + '/approvals');
  requireThat(env.name === environment && Number.isInteger(env.id) &&
    env.deployment_branch_policy.custom_branch_policies === true &&
    env.deployment_branch_policy.protected_branches === false &&
    policy.total_count === 1 && policy.branch_policies.length === 1 &&
    policy.branch_policies[0].type === 'branch' && policy.branch_policies[0].name === 'main' &&
    rule.length === 1 && rule[0].prevent_self_review === false && rule[0].reviewers.length === 1 &&
    rule[0].reviewers[0].type === 'User' && rule[0].reviewers[0].reviewer.id === owner &&
    reviews.some(r => r.state === 'approved' && r.user.id === owner &&
      r.environments.some(item => item.id === env.id)), 'Missing single-owner approval or main-only policy');
}

// Use the GitHub OIDC token only for the dedicated workload pool provider.
async function access(e, send) {
  requireThat(/^projects\/\d+\/locations\/global\/workloadIdentityPools\/[\w-]+\/providers\/[\w-]+$/.test(e.PROVIDER) &&
    /^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(e.SERVICE_ACCOUNT), 'Check federation settings');
  const audience = '//iam.googleapis.com/' + e.PROVIDER;
  const oidc = await send('GET', e.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=' +
    encodeURIComponent('https:' + audience), e.ACTIONS_ID_TOKEN_REQUEST_TOKEN);
  requireThat(oidc.value, 'Missing OIDC token');
  const exchange = await send('POST', 'https://sts.googleapis.com/v1/token', null, {
    audience, grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
    subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt', subjectToken: oidc.value,
    requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
    scope: 'https://www.googleapis.com/auth/cloud-platform',
  });
  requireThat(exchange.access_token, 'Federation failed');
  const oauth = await send('POST', 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' +
    e.SERVICE_ACCOUNT + ':generateAccessToken', exchange.access_token, { scope: [scope], lifetime: '600s' });
  requireThat(oauth.accessToken, 'Missing delegated token');
  return oauth.accessToken;
}

function checkTracks(e, tracks) {
  requireThat(Array.isArray(tracks), 'Missing Play tracks');
  const closed = tracks.filter(t => t.track === e.CLOSED_TRACK);
  const candidates = tracks.filter(t => internalIds.has(t.track));
  requireThat(candidates.length === 1, 'Missing or ambiguous Internal identifier');
  const [target] = candidates;
  requireThat(target.track === e.VERIFIED_INTERNAL_ID, 'Internal identifier differs from owner pin');
  // Protobuf JSON can omit an empty repeated field. Reject null and malformed values.
  requireThat(target.releases === undefined ||
    (Array.isArray(target.releases) && target.releases.length === 0), 'Expected empty Internal track');
  requireThat(closed.length === 1 && Array.isArray(closed[0].releases) && closed[0].releases.length === 1 &&
    closed[0].releases[0].status === 'completed' &&
    Array.isArray(closed[0].releases[0].versionCodes) && closed[0].releases[0].versionCodes.length === 1 &&
    closed[0].releases[0].versionCodes[0] === e.CLOSED, 'Closed test changed');
  for (const t of tracks) for (const release of t.releases ?? []) {
    requireThat(release.status === 'completed' && release.versionCodes.length > 0, 'Pending or unexpected release');
    for (const v of release.versionCodes) requireThat(code(v) <= code(e.HIGHEST), 'Higher track code found');
  }
  return target.track;
}

async function run(mode, e, io) {
  if (!mode || e.UPLOAD === 'false') return 'No upload requested';
  requireThat(mode === 'check' || mode === 'stage', 'Unexpected mode');
  dispatch(e);
  if (mode === 'check') return 'Free draft inputs checked';
  requireThat(internalIds.has(e.VERIFIED_INTERNAL_ID), 'Invalid owner pin for Internal');
  requireThat(e.CLOSED_TRACK?.trim() && !/^(qa|internal|production|beta)$/i.test(e.CLOSED_TRACK) &&
    !e.CLOSED_TRACK.includes(':'), 'Specify the existing closed track ID');
  const get = path => io.send('GET', 'https://api.github.com/repos/' + repo + '/' + path, e.GH_TOKEN);
  await approval(e, get);
  const bundle = io.verify(e);
  const token = await access(e, io.send);
  const path = '/androidpublisher/v3/applications/' + app + '/edits';
  const host = 'https://androidpublisher.googleapis.com';
  const api = (method, suffix, body, media = false) =>
    io.send(method, host + (media ? '/upload' : '') + path + suffix, token, body, media);
  const edit = await api('POST', '', {});
  requireThat(typeof edit.id === 'string' && /^[A-Za-z0-9_-]+$/.test(edit.id), 'Missing edit ID, inspect Console');
  const id = '/' + edit.id;
  let committing = false;
  try {
    const tracks = (await api('GET', id + '/tracks')).tracks;
    const internal = checkTracks(e, tracks);
    for (const type of ['bundles', 'apks']) {
      const list = await api('GET', id + '/' + type);
      for (const existing of list[type] ?? []) {
        requireThat(code(existing.versionCode) <= code(e.HIGHEST), 'Stale highest code, inspect Console');
      }
    }
    await approval(e, get);
    const uploaded = await api('POST', id + '/bundles?uploadType=media', bundle, true);
    requireThat(uploaded.versionCode === code(e.CODE) && uploaded.sha256 === e.BUNDLE_SHA,
      'Play returned a different bundle');
    const release = { status: 'draft', versionCodes: [e.CODE] };
    const updated = await api('PUT', id + '/tracks/' + internal, { track: internal, releases: [release] });
    requireThat(updated.track === internal && updated.releases.length === 1 &&
      updated.releases[0].status === 'draft' && updated.releases[0].versionCodes.length === 1 &&
      updated.releases[0].versionCodes[0] === e.CODE, 'Unexpected draft response');
    await api('POST', id + ':validate');
    await approval(e, get);
    committing = true; // Never retry or delete when the outcome could be unknown.
    const committed = await api('POST', id + ':commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW&changesNotSentForReview=true');
    requireThat(committed.id === edit.id, 'Unconfirmed commit');
    return 'Internal draft staged. Inspect Console. No rollout requested.';
  } catch (error) {
    if (committing) throw new Stop('Commit outcome unconfirmed. Inspect Console. Do not retry.');
    try { await api('DELETE', id); }
    catch { throw new Stop('Edit cleanup unconfirmed. Inspect Console. Do not retry.'); }
    throw error;
  }
}

async function send(method, url, token, body, media) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = media ? 'application/octet-stream' : 'application/json';
  // Never include authentication headers, response bodies or redirect locations in logs.
  const result = await fetch(url, {
    method, headers, redirect: 'error', signal: AbortSignal.timeout(media ? 150000 : 20000),
    body: media ? body : JSON.stringify(body),
  });
  requireThat(result.ok, 'API request refused (HTTP ' + result.status + ')');
  if (method !== 'DELETE') return result.json();
}

function verify(e, child = require('node:child_process').spawnSync,
                fs = require('node:fs'), crypto = require('node:crypto')) {
  const file = e.RUNNER_TEMP + '/aab/big-coach-play.aab';
  const bytes = fs.readFileSync(file);
  requireThat(crypto.createHash('sha256').update(bytes).digest('hex') === e.BUNDLE_SHA, 'Bundle digest mismatch');
  function command(name, args, signing = false) {
    const result = child(name, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    // A self-signed Play upload certificate may give strict exit bit 4 (untrusted chain).
    // Never accept unsigned entries (16), disabled algorithms or a different leaf.
    requireThat(result.status === 0 || (signing && result.status === 4), 'Verification failed: ' + name);
    return result.stdout;
  }
  const verified = command('jarsigner', ['-J-Duser.language=en', '-verify', '-strict', file], true);
  requireThat(/jar verified\b/i.test(verified) && !/unsigned|disabled algorithm/i.test(verified), 'Unsigned bundle');
  const pem = command('keytool', ['-printcert', '-rfc', '-jarfile', file])
    .match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
  requireThat(pem?.length === 1, 'Require a single upload certificate');
  const cert = new crypto.X509Certificate(pem[0]);
  requireThat(/^[A-Fa-f0-9]{64}$/.test(e.CERT_SHA) &&
    cert.fingerprint256.replaceAll(':', '') === e.CERT_SHA.toUpperCase() &&
    !/Android Debug/i.test(cert.subject) &&
    Date.parse(cert.validFrom) <= Date.now() && Date.now() < Date.parse(cert.validTo), 'Unexpected upload certificate');
  const attr = name => command('java', ['-jar', e.RUNNER_TEMP + '/bundletool.jar', 'dump', 'manifest',
    '--bundle=' + file, '--xpath=/manifest/@' + name]).trim();
  requireThat(attr('package') === app && attr('android:versionCode') === e.CODE, 'Package or version mismatch');
  const assets = 'base/assets/public/';
  const files = command('unzip', ['-Z1', file]).trimEnd().split('\n');
  const asset = name => command('unzip', ['-p', file, assets + name]);
  requireThat(new Set(files).size === files.length && asset('android-profile.txt') === 'closed' &&
    asset('native-store-mode.txt') === 'off' && files.includes(assets + 'index.html') &&
    !files.some(f => /posthogClient-|\/sw\.js$/i.test(f)), 'Unexpected build profile or analytics');
  const js = asset('assets/*.js');
  requireThat(js && !/["'](?:phc|test|goog|appl)_[a-zA-Z0-9_-]+["']/.test(js), 'Unexpected SDK configuration');
  return bytes;
}

module.exports = { run, verify };
if (require.main === module) {
  run(process.argv[2], process.env, { send, verify }).then(console.log).catch(error => {
    // Only our fixed validation messages may reach the logs.
    console.error(error.safeMessage || 'Stopped. Inspect Play Console and the run before retrying.');
    process.exitCode = 1;
  });
}
