// Web accounts are separate from both the store identity and local guest saves.
// Only the same-origin Pages function can issue or redeem an account cookie.
import { APP_PLATFORM } from '../platform';
import { releaseBuild } from '../labs/flags';
import { browserStorage } from '../core/storage/local';
import { WEB_LOGOUT_KEY } from '../core/storageKeys';

export const WEB_ACCOUNTS = APP_PLATFORM === 'web' && import.meta.env.VITE_WEB_ACCOUNTS === '1';
// A commercial build without an account backend must stay locked. The old
// rehearsal is limited to explicit development and browser-test builds.
export const WEB_BOUNDARY = APP_PLATFORM === 'web' && (WEB_ACCOUNTS || releaseBuild() ||
  import.meta.env.VITE_APP_ENV === 'prod' || !(import.meta.env.DEV || import.meta.env.VITE_APP_ENV === 'dev' ||
    import.meta.env.VITE_E2E_ADVANCE_PROBE === '1'));

export type Intent = 'unlock' | 'return' | 'delete';
export type AccountAction = {action: 'status' | 'logout'} |
  {action: 'send'; intent: Intent; email: string} | {action: 'verify'; code: string};
type Member = {state: 'signed'; hint: string; owned: boolean};
type Status = 'guest' | 'unavailable' | 'limited' | 'code' | 'invalid' | 'expired' | 'requested' | 'switch';
export type AccountResult = Member | {state: Status};

async function request(action: AccountAction): Promise<AccountResult> {
  if (!WEB_ACCOUNTS) return {state:'unavailable'};
  const response = await fetch('/api/web-account', {
    method:'POST', credentials:'same-origin', cache:'no-store', redirect:'error',
    headers:{ 'Content-Type':'application/json', 'X-Coach-Request':'1' },
    body:JSON.stringify(action), signal:AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (response.ok && result.state === 'signed' && typeof result.hint === 'string' && typeof result.owned === 'boolean')
    return {state:'signed', hint:result.hint, owned:result.owned};
  if (['guest','limited','code','invalid','expired','requested','switch'].includes(result.state))
    return {state:result.state};
  return {state:'unavailable'};
}

// A closed checkout boundary. No quote, provider request or client-side grant.
export const webCheckout = { available: false } as const;

export class WebAccount {
  private member: Member | null = null;
  private generation = 0;
  private listeners = new Set<() => void>();
  private locking = false;
  private unknown = false;
  private invalidations?: BroadcastChannel;
  needsCheck(): boolean { return this.unknown; }
  constructor(private readonly send = request) {}

  current(): Member | null { return this.member; }
  listen() {
    if (typeof BroadcastChannel === 'undefined') return;
    this.invalidations = new BroadcastChannel('coach-web-session');
    this.invalidations.onmessage = () => this.invalidate();
  }
  watch(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  private set(member: Member | null) {
    this.member = member;
    for (const listener of this.listeners) listener();
  }
  invalidate(unknown = false) { this.generation++; this.unknown = unknown; this.set(null); }

  // Keep just a logout barrier across offline reloads. No account, token or
  // ownership facts are stored in the game, including the shared store cache.
  pendingLogout(): boolean {
    try { return this.locking || browserStorage()?.getItem(WEB_LOGOUT_KEY) === '1'; }
    catch { return this.locking; }
  }
  async run(action: AccountAction): Promise<AccountResult> {
    const logout = action.action === 'logout' || this.pendingLogout();
    if (logout) {
      this.locking = true;
      try { browserStorage()?.setItem(WEB_LOGOUT_KEY, '1'); } catch { /* retain the in-page barrier */ }
      this.invalidate();
      this.invalidations?.postMessage('clear');
    }
    const turn = ++this.generation;
    let result: AccountResult;
    try { result = await this.send(logout ? {action:'logout'} : action); }
    catch { result = {state:'unavailable'}; }
    if (turn !== this.generation) return {state:'unavailable'};
    if (result.state === 'requested' || (action.action === 'verify' && result.state === 'signed'))
      this.invalidations?.postMessage('clear');
    this.unknown = result.state === 'unavailable';
    if (logout) {
      if (result.state !== 'guest') return {state:'unavailable'};
      this.locking = false;
      try { browserStorage()?.removeItem(WEB_LOGOUT_KEY); } catch { /* safe to retry */ }
      this.set(null);
    } else if (result.state === 'signed') this.set(result);
    else if (['guest','requested','switch','unavailable'].includes(result.state)) this.set(null);
    return result;
  }
}

export const webAccount = new WebAccount();

export async function startWebSession(): Promise<void> {
  if (!WEB_ACCOUNTS) return;
  webAccount.listen();
  const restore = () => { void webAccount.run({action:'status'}); };
  window.addEventListener('storage', event => {
    if (event.key === WEB_LOGOUT_KEY) webAccount.invalidate();
  });
  // Recheck long-running foreground sessions as well as browser resumes.
  window.setInterval(() => {
    if (!document.hidden && webAccount.current()) restore();
  }, 5 * 60 * 1000);
  window.addEventListener('online', restore);
  window.addEventListener('offline', () => webAccount.invalidate(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && webAccount.current()) webAccount.invalidate(true);
    else if (!document.hidden && (webAccount.needsCheck() || webAccount.pendingLogout())) restore();
  });
  await webAccount.run({action:'status'});
}
