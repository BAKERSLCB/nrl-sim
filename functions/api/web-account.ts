// Same-origin Cloudflare Pages Function. The game never receives a Supabase
// token, a user ID, an OTP challenge address from another tab, or a provider error.
interface Env {
  WEB_ACCOUNT_ORIGIN?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
}
interface Config {
  auth: string;
  rest: string;
  service: string;
  anon: string;
}

const live = 'https://play.straightcooked.com';
const staging = 'https://nrl-sim-dev.pages.dev';
const loopback = 'http://127.0.0.1:5179';

function configuration(origin: string, env: Env): Config | null {
  if (origin !== env.WEB_ACCOUNT_ORIGIN || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const service = env.SUPABASE_SERVICE_ROLE_KEY;
  if (origin === loopback) return { auth: 'http://127.0.0.1:55421', rest: 'http://127.0.0.1:55422', service, anon: '' };
  if ((origin !== live && origin !== staging) || !env.SUPABASE_ANON_KEY ||
      !env.SUPABASE_URL || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.SUPABASE_URL)) return null;
  return { auth: env.SUPABASE_URL + '/auth/v1', rest: env.SUPABASE_URL + '/rest/v1', service, anon: env.SUPABASE_ANON_KEY };
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
}
const randomHandle = () => hex(crypto.getRandomValues(new Uint8Array(32)));
async function digest(value: string | undefined | null) {
  if (!value || !/^[a-f0-9]{64}$/.test(value)) return null;
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

async function post(url: string, key: string, body: object) {
  return fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', ...(key ? { apikey: key, Authorization: 'Bearer ' + key } : {}) },
    body: JSON.stringify(body),
  });
}

export async function onRequest({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/json' });
  const reply = (state: string, status = 200, fields = {}) =>
    new Response(JSON.stringify({ state, ...fields }), { status, headers });
  // Code entry only. There are no OAuth redirects, callback, next or return URLs.
  if (request.method !== 'POST' || url.pathname !== '/api/web-account' || url.search ||
      request.headers.get('Origin') !== url.origin || request.headers.get('X-Coach-Request') !== '1' ||
      request.headers.get('Content-Type') !== 'application/json') return reply('invalid', 403);
  const config = configuration(url.origin, env);
  if (!config) return reply('unavailable', 503);
  const local = url.origin === loopback;
  const prefix = local ? 'local-coach-' : '__Host-coach-';
  function cookie(name: string, handle: string, seconds: number) {
    headers.append('Set-Cookie', prefix + name + '=' + handle + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
      seconds + (local ? '' : '; Secure'));
  }
  const read = (name: string) => request.headers.get('Cookie')?.split(';')
    .map(part => part.trim()).find(part => part.startsWith(prefix + name + '='))?.split('=')[1];
  const browser_hash = await digest(read('session'));
  const challenge_hash = await digest(read('challenge'));
  // Non-secret form identifier. Never expose the cookie or the database key.
  // A second tab may have replaced the browser's shared cookie since Send.
  const flow = await digest(challenge_hash);
  async function rpc(op: string, fields = {}) {
    const result = await post(config!.rest + '/rpc/coach_account', config!.service,
      { op, browser_hash, challenge_hash, ...fields });
    if (!result.ok) throw new Error('Account service unavailable');
    return await result.json() as {state: string; address?: string; hint?: string; owned?: boolean};
  }
  const session = (result: Awaited<ReturnType<typeof rpc>>, activeForm?: string | null) => result.state === 'signed' &&
    typeof result.hint === 'string' && typeof result.owned === 'boolean'
    ? reply('signed', 200, { hint: result.hint, owned: result.owned, ...(activeForm ? {flow: activeForm} : {}) }) : reply('guest');
  const size = Number(request.headers.get('content-length'));
  if (size > 1024) return reply('invalid', 413);
  const body = await request.json().catch(() => null);
  if (!body || Object.keys(body).some(k => !['action','email','intent','code','flow'].includes(k))) return reply('invalid', 400);
  try {
    switch (body.action) {
      case 'status':
        return browser_hash ? session(await rpc('status'), flow) : reply('guest');
      case 'logout':
        if (browser_hash || challenge_hash) await rpc('logout');
        cookie('session', '', 0);
        cookie('challenge', '', 0);
        return reply('guest');
      case 'send': {
        const intent = body.intent;
        if (!['unlock','return','delete'].includes(intent)) return reply('invalid', 400);
        const mail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (intent !== 'delete' && (mail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail))) return reply('invalid', 400);
        const handle = randomHandle();
        const new_hash = await digest(handle);
        const ticket = await rpc('send', { intent, mail, new_hash });
        if (!ticket.address) return reply(ticket.state);
        const sent = await post(config.auth + '/otp', config.anon,
          { email: ticket.address, create_user: intent === 'unlock' });
        if (sent.status === 429) return reply('limited', 429);
        // An unknown address on the returning route must not reveal membership.
        if (!sent.ok && !(intent === 'return' && [400, 422].includes(sent.status))) return reply('unavailable', 503);
        cookie('challenge', handle, 600);
        return reply('code', 200, {flow: await digest(new_hash)});
      }
      case 'verify': {
        const intent = body.intent;
        if (!flow || body.flow !== flow || !['unlock','return','delete'].includes(intent)) return reply('expired');
        if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) return reply('invalid', 400);
        const ticket = await rpc('attempt', {intent});
        if (!ticket.address) return reply('expired');
        const checked = await post(config.auth + '/verify', config.anon,
          { type: 'email', email: ticket.address, token: body.code });
        if (checked.status === 429) return reply('limited', 429);
        if (!checked.ok) return checked.status >= 500 ? reply('unavailable', 503) : reply('invalid');
        // These bytes come exclusively from the pinned Auth endpoint over TLS
        // (loopback for disposable tests). No client-supplied JWT is accepted.
        const proof = await checked.json() as { access_token: string; user: {id: string} };
        const claims = JSON.parse(atob(proof.access_token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));
        if (!claims.session_id || claims.sub !== proof.user.id) return reply('invalid', 403);
        const handle = randomHandle();
        const result = await rpc('finish', { intent, new_hash: await digest(handle),
          verified_user: proof.user.id, verified_session: claims.session_id });
        cookie('challenge', '', 0);
        if (result.state === 'requested') {
          cookie('session', '', 0);
          return reply('requested');
        }
        if (result.state !== 'signed') return reply('expired');
        cookie('session', handle, 7 * 86400);
        return session(result);
      }
      default: return reply('invalid', 400);
    }
  } catch {
    return reply('unavailable', 503);
  }
}
