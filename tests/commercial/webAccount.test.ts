import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/api/web-account';
import { WebAccount, type AccountResult, webAccount } from '../../src/commercial/webAccount';
import { CACHE_KEY, EntitlementService, STUB_KEY, WebEntitlementProvider } from '../../src/commercial/entitlements';
import { WEB_LOGOUT_KEY } from '../../src/core/storageKeys';
import { stubLocalStorage } from './memStorage';

const signed = {state:'signed', hint:'m•••@example.invalid', owned:true} as const;
afterEach(() => {
  webAccount.invalidate();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('web access and session boundary (#1679)', () => {
  it('does not read or seed the device cache, purchase, or trust a fake tier', async () => {
    const store = stubLocalStorage({[CACHE_KEY]:JSON.stringify({tier:'allPlatforms', platforms:['web']}), [STUB_KEY]:'standard'});
    const web = new EntitlementService(new WebEntitlementProvider());
    expect(web.snapshot()).toMatchObject({source:'web',tier:'demo'});
    expect((await web.purchaseWithResult('standard')).outcome).toBe('failed');
    expect(web.snapshot().tier).toBe('demo');
    expect(store.writes).toEqual([]);
  });
  it('drops a late owner reply after logout and never carries it to another identity', async () => {
    const storage = stubLocalStorage();
    let finish!: (value: AccountResult) => void;
    const account = new WebAccount(vi.fn()
      .mockResolvedValueOnce(signed)
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({state:'guest'})
      .mockResolvedValueOnce({...signed,owned:false,hint:'b•••@example.invalid'}));
    await account.run({action:'status'});
    const stale = account.run({action:'status'});
    const logout = account.run({action:'logout'});
    expect(account.current()).toBeNull();
    await logout;
    await account.run({action:'verify',intent:'return',flow:'abc',code:'123456'});
    finish(signed);
    await stale;
    expect(account.current()?.owned).toBe(false);
    expect(storage.map.size).toBe(0);
  });
  it('blocks automatic session restore until offline logout completes', async () => {
    const storage = stubLocalStorage();
    const owner = new WebAccount(vi.fn().mockResolvedValueOnce(signed).mockRejectedValueOnce(new Error()));
    await owner.run({action:'status'});
    await owner.run({action:'logout'});
    expect(owner.current()).toBeNull();
    expect(storage.map.get(WEB_LOGOUT_KEY)).toBe('1');
    const send = vi.fn().mockResolvedValue({state:'guest'});
    await new WebAccount(send).run({action:'status'});
    expect(send).toHaveBeenCalledWith({action:'logout'});
    expect(storage.map.size).toBe(0);
  });
});

const origin = 'https://play.straightcooked.com';
const env = { WEB_ACCOUNT_ORIGIN:origin, SUPABASE_URL:'https://fixture.supabase.co',
  SUPABASE_ANON_KEY:'example-public', SUPABASE_SERVICE_ROLE_KEY:'example-server' };
function run(body: object, opts: {origin?:string; path?:string; cookie?:string; host?:string} = {}) {
  return onRequest({env, request:new Request((opts.host ?? origin) + (opts.path ?? '/api/web-account'), {
    method:'POST', headers:{Origin:opts.origin ?? origin, 'Content-Type':'application/json','X-Coach-Request':'1',
      Cookie:opts.cookie ?? ''}, body:JSON.stringify(body),
  })});
}

describe('web account Pages handler', () => {
  it('denies alternate origins, query callbacks, unexpected parameters and forged ownership', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    const body = {action:'status'};
    expect((await run(body,{origin:'https://nrl-sim.pages.dev'})).status).toBe(403);
    expect((await run(body,{path:'/api/web-account?next=https://example.org'})).status).toBe(403);
    expect((await run({...body,owner_id:'from-browser'})).status).toBe(400);
    expect((await run({...body,redirectTo:origin})).status).toBe(400);
    const host = 'https://preview.pages.dev';
    expect((await run(body,{host,origin:host})).status).toBe(503);
    expect(http).not.toHaveBeenCalled();
  });
  it.each(['unlock','return','delete'])('only the unlock route permits creation (%s)', async intent => {
    const email = 'test@example.invalid';
    const http = vi.fn().mockResolvedValueOnce(Response.json({state:'code',address:email}))
      .mockResolvedValueOnce(Response.json({}));
    vi.stubGlobal('fetch', http);
    const result = await run({action:'send',intent,email});
    expect(JSON.parse(http.mock.calls[1]![1].body)).toEqual({email,create_user:intent === 'unlock'});
    expect(result.headers.get('Set-Cookie')).toMatch(/^__Host-coach-challenge=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=600; Secure$/);
    expect(result.headers.get('Cache-Control')).toContain('no-store');
    expect(await result.json()).toEqual({state:'code', flow:expect.stringMatching(/^[a-f0-9]{64}$/)});
  });
  it('never returns Auth tokens or a raw server failure to the browser', async () => {
    const http = vi.fn().mockResolvedValueOnce(Response.json({...signed, refresh_token:'private',id:'private'}))
      .mockRejectedValueOnce(new Error('private'));
    vi.stubGlobal('fetch',http);
    const opts = {cookie:'__Host-coach-session=' + 'a'.repeat(64)};
    expect(await (await run({action:'status'},opts)).json()).toEqual(signed);
    expect(await (await run({action:'status'},opts)).json()).toEqual({state:'unavailable'});
  });
  it('requires a browser challenge, limits retries and requires fresh proof for deletion', async () => {
    const http = vi.fn().mockResolvedValueOnce(Response.json({state:'code',address:'a@example.invalid'}))
      .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({state:'expired'}));
    vi.stubGlobal('fetch',http);
    const verify = {action:'verify',intent:'return',flow:'abc',code:'123456'};
    expect(await (await run(verify)).json()).toEqual({state:'expired'});
    expect((await run({action:'delete'})).status).toBe(400);
    expect(await (await run(verify,{cookie:'__Host-coach-challenge=' + 'a'.repeat(64)})).json()).toEqual({state:'expired'});
    expect(http).not.toHaveBeenCalled();
    const sent = await run({action:'send',intent:'return',email:'a@example.invalid'});
    const cookie = sent.headers.get('Set-Cookie')!.split(';')[0]!;
    const {flow} = await sent.json();
    expect(await (await run(verify,{cookie})).json()).toEqual({state:'expired'});
    expect(http).toHaveBeenCalledTimes(2);
    expect(await (await run({...verify,flow},{cookie})).json()).toEqual({state:'expired'});
    expect(JSON.parse(http.mock.calls[2]![1].body)).toMatchObject({op:'attempt',intent:'return'});
    expect(http).toHaveBeenCalledTimes(3);
  });
});
