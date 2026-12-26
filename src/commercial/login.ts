// src/commercial/login.ts — "Already bought? Log in" (commercial foundations 05, #364).
//
// Legacy development rehearsal only. Web OTP has a challenge and a session
// lifecycle in webAccount.ts. Never pass a web identity to the native stores.

import { type EntitlementService, getEntitlementService } from './entitlements';

export type LoginMethod = 'apple' | 'google' | 'email';

export interface LoginResult {
  ok: boolean;
  /** The account's id once signed in. */
  userId?: string;
}

export interface LoginProvider {
  /** Whether signing in works yet. */
  readonly available: boolean;
  signIn(method: LoginMethod): Promise<LoginResult>;
}

/** No accounts yet: signing in never succeeds. */
export const COMING_SOON_LOGIN: LoginProvider = {
  available: false,
  signIn: () => Promise.resolve({ ok: false }),
};

/** Dev builds only: signs in at once as a made-up account. */
export const DEV_FAKE_LOGIN: LoginProvider = {
  available: true,
  signIn: () => Promise.resolve({ ok: true, userId: 'dev-fake-account' }),
};

/** The game's login provider. */
export function loginProvider(): LoginProvider {
  return COMING_SOON_LOGIN;
}

/** Sign in, and on success ask the entitlement service again: the account may own the full game. */
export async function logIn(
  provider: LoginProvider, method: LoginMethod, service: EntitlementService = getEntitlementService(),
): Promise<LoginResult> {
  const res = await provider.signIn(method);
  if (res.ok) await service.refresh();
  return res;
}
