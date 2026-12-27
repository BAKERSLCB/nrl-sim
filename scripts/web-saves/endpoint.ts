// Local rehearsal only. #1971 owns the HttpOnly cookie and revocable session.
// This route is never included in a hosted Functions deployment.
import { bytes, MAX_REQUEST_BYTES, MAX_SAVE_BYTES } from '../../src/webSaves/limits';
import { checksumOf, factsOf, parseMeta } from '../../src/core/storage/meta';

const origin = 'http://127.0.0.1:5179';
const hex = /^[0-9a-f]{14}$/;
const reply = (status: number, data: unknown = null) => Response.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' },
});

async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > MAX_REQUEST_BYTES) throw new RangeError();
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, data = '';
  for (;;) {
    const part = await reader.read();
    if (part.done) return JSON.parse(data + decoder.decode());
    size += part.value.byteLength;
    if (size > MAX_REQUEST_BYTES) { void reader.cancel(); throw new RangeError(); }
    data += decoder.decode(part.value, { stream: true });
  }
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function valid(input: unknown): input is Record<string, unknown> {
  if (!object(input)) return false;
  const { p_op, p_scope, p_slot, p_expected, p_payload, p_meta } = input;
  const keys = Object.keys(input).length;
  if (p_op === 'scope') return keys === 1;
  if (typeof p_scope !== 'string' || !/^[0-9a-f]{32}$/.test(p_scope)) return false;
  if (p_op === 'list') return keys === 2;
  if (p_slot !== 1 && p_slot !== 2 && p_slot !== 3) return false;
  if (p_op === 'read' || p_op === 'backup') return keys === 3;
  if (p_op !== 'write' || keys !== 6 || (p_expected !== null &&
    (typeof p_expected !== 'string' || !hex.test(p_expected)))) return false;
  if (typeof p_payload !== 'string' || !object(p_meta)) return false;
  const fields = ['club', 'season', 'week', 'updatedAt', 'revision', 'checksum', 'deviceId', 'saveVersion', 'lastSyncedChecksum'];
  if (Object.keys(p_meta).some(k => !fields.includes(k))) return false;
  const raw = JSON.stringify(p_meta);
  const meta = parseMeta(raw);
  if (!meta || bytes(raw) > 4096 || !Number.isSafeInteger(meta.updatedAt) || meta.updatedAt < 0 ||
    !Number.isSafeInteger(meta.revision) || meta.revision < 0 || !meta.deviceId ||
    (meta.lastSyncedChecksum ?? null) !== p_expected || meta.checksum !== checksumOf(p_payload)) return false;
  const facts = factsOf(p_payload);
  return !!facts.club && facts.club === meta.club && Number.isSafeInteger(facts.season) && facts.season === meta.season &&
    Number.isSafeInteger(facts.week) && facts.week === meta.week && Number.isSafeInteger(facts.saveVersion) &&
    facts.saveVersion >= 28 && facts.saveVersion === meta.saveVersion;
}

export async function handleSave(request: Request, serviceKey: string): Promise<Response> {
  if (!serviceKey || request.method !== 'POST' || request.url !== origin + '/api/web-saves' ||
    request.headers.get('Origin') !== origin || request.headers.get('Content-Type') !== 'application/json' ||
    request.headers.get('X-Coach-Request') !== '1') return reply(403);
  const cookies = (request.headers.get('cookie') ?? '').split(';').map(s => s.trim());
  if (cookies.includes('local-coach-logout=1')) return reply(401);
  const handles = cookies.filter(s => s.startsWith('local-coach-session='));
  const handle = handles[0]?.slice('local-coach-session='.length);
  if (handles.length !== 1 || !handle || !/^[a-f0-9]{64}$/.test(handle)) return reply(401);
  let input: unknown;
  try { input = await readBody(request); }
  catch (err) { return reply(err instanceof RangeError ? 413 : 400); }
  if (object(input) && input.p_op === 'write' && typeof input.p_payload === 'string' &&
    bytes(input.p_payload) > MAX_SAVE_BYTES) return reply(413);
  if (!valid(input)) return reply(400);
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(handle));
    const browser_hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
    const signal = AbortSignal.timeout(12000);
    const rpc = (name: 'coach_account' | 'web_careers', args: Record<string, unknown>) =>
      fetch('http://127.0.0.1:55422/rpc/' + name, {
        method: 'POST', redirect: 'error', signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + serviceKey },
        body: JSON.stringify({ ...args, browser_hash }),
      });
    const response = await rpc('web_careers', input);
    if (!response.ok) return reply([401, 403].includes(response.status) ? 403 : 503);
    const data: unknown = await response.json();
    if (input.p_op !== 'scope') return reply(200, data);
    // Never pair the tab's cached hint with a different cookie's partition.
    // Both lookups use the digest from this one HTTP request.
    const status = await rpc('coach_account', { op: 'status', challenge_hash: null });
    if (!status.ok) return reply(503);
    const account: unknown = await status.json();
    if (!object(account) || account.state !== 'signed' || account.owned !== true ||
      typeof account.hint !== 'string' || typeof data !== 'string' || !/^[0-9a-f]{32}$/.test(data)) return reply(403);
    return reply(200, { scope: data, hint: account.hint });
  } catch { return reply(503); }
}
