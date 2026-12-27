import { afterEach, expect, it, vi } from 'vitest';
import { handleSave } from '../../scripts/web-saves/endpoint';
import { factsOf, nextMeta } from '../../src/core/storage/meta';

const site = 'http://127.0.0.1:5179';
const key = 'local-test-key';
const cookie = 'local-coach-session=' + 'a'.repeat(64);
const headers = { Origin: site, 'X-Coach-Request': '1', 'Content-Type': 'application/json', Cookie: cookie };
const p_scope = 'b'.repeat(32);
const p_payload = JSON.stringify({ version: 66, clubName: 'Fixture', season: 1, week: 1 });
const p_meta = nextMeta(null, p_payload, factsOf(p_payload), 'test-device', 1);
const write = { p_op: 'write', p_scope, p_slot: 1, p_payload, p_meta, p_expected: null };
const request = (args: unknown = { p_op: 'scope' }, extra = {}, suffix = '') =>
  new Request(site + '/api/web-saves' + suffix, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(args) });

afterEach(() => { vi.unstubAllGlobals(); });

it('fails closed before any RPC on cross-origin, no cookie, oversized, extra or mismatched inputs', async () => {
  const post = vi.fn();
  vi.stubGlobal('fetch', post);
  for (const req of [
    new Request(site + '/api/web-saves', { headers }),
    request(undefined, { Origin: 'http://127.0.0.1:8888' }),
    request(undefined, { 'X-Coach-Request': '0' }),
    request(undefined, { Cookie: '' }),
    request(undefined, { Cookie: cookie + '; local-coach-logout=1' }),
    request(undefined, { Cookie: cookie + '; ' + cookie }),
    request(undefined, {}, '?foo=1'),
    request({ p_op: 'scope', browser_hash: 'forged' }),
    request({ ...write, owner_id: 'wrong' }),
    request({ ...write, p_slot: 4 }),
    request({ ...write, p_meta: { ...p_meta, week: 2 } }),
    request({ ...write, p_meta: { ...p_meta, paid: true } }),
    request({ ...write, p_expected: '0'.repeat(14) }),
    request({ ...write, p_payload: p_payload + ' ' }),
    request({ ...write, p_payload: 'x'.repeat(2097153) }),
    request({ p_op: 'remove', p_scope, p_slot: 1 }),
  ]) expect((await handleSave(req, key)).ok).toBe(false);
  expect((await handleSave(request('x'.repeat(3145729)), key)).status).toBe(413);
  expect(post).not.toHaveBeenCalled();
});

it('uses a server-only digest and keeps the conditional write result without caching', async () => {
  const post = vi.fn(async (_url: string, _init: RequestInit) => Response.json(false));
  vi.stubGlobal('fetch', post);
  const result = await handleSave(request(write), key);
  expect(await result.json()).toBe(false);
  expect(result.headers.get('Cache-Control')).toContain('no-store');
  const [url, init] = post.mock.calls[0];
  expect(url).toBe('http://127.0.0.1:55422/rpc/web_careers');
  expect(init.redirect).toBe('error');
  expect(JSON.parse(String(init.body))).toEqual({ ...write, browser_hash: expect.stringMatching(/^[0-9a-f]{64}$/) });
  expect(init.body).not.toContain('a'.repeat(64));
});

it('never reflects database or provider errors', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ message: 'sensitive failure' }, { status: 403 }));
  const result = await handleSave(request(), key);
  expect(result.status).toBe(403);
  expect(await result.json()).toBeNull();
});

it('resolves the displayed hint and opaque scope with the same server session', async () => {
  const post = vi.fn(async (url: string, _init: RequestInit) => Response.json(url.endsWith('web_careers')
    ? p_scope : { state: 'signed', owned: true, hint: 't•••@example.invalid', extra: 'omitted' }));
  vi.stubGlobal('fetch', post);
  const response = await handleSave(request(), key);
  expect(await response.json()).toEqual({ scope: p_scope, hint: 't•••@example.invalid' });
  const hashes = post.mock.calls.map(([, init]) => JSON.parse(String(init.body)).browser_hash);
  expect(hashes).toHaveLength(2);
  expect(hashes[0]).toBe(hashes[1]);
});

it('enforces the inclusive UTF-8 career limit separately from the request limit', async () => {
  const post = vi.fn(async () => Response.json(true));
  vi.stubGlobal('fetch', post);
  const raw = p_payload.replace('Fixture', 'Montréal');
  const exact = raw.padEnd(2 * 1024 * 1024 - 1);
  const create = (payload: string) => request({ ...write, p_payload: payload,
    p_meta: nextMeta(null, payload, factsOf(payload), 'device', 1) });
  expect((await handleSave(create(exact), key)).status).toBe(200);
  expect((await handleSave(create(exact + ' '), key)).status).toBe(413);
  expect(post).toHaveBeenCalledTimes(1);
});
