# Paid web accounts • #1679

27 December 2026 • Draft implementation, disabled by default. [#1679](https://github.com/ch-leon/nrl-sim/issues/1679) remains open. [#1959](https://github.com/ch-leon/nrl-sim/issues/1959) fixes the Australian offer at A$9.99 once on web. [#1961](https://github.com/ch-leon/nrl-sim/issues/1961) owns separate anonymous native purchase and same-store restore.

## What this slice does

The web trial and first build/signing stay guest. Only Unlock offers to create a web account. Sign in from the finals poster, Careers or the offer requests an existing email only. A code proves control of the mailbox. No passwords, redirect, login link, native identity, mobile account prompt or shared purchase. No analytics identification. Signing in never creates a grant. Checkout is closed. The test owner is a synthetic fixture in the disposable database.

All game progress is **still local to the browser**. Web sign-in leaves the guest club in its existing slot. Anyone using the same browser profile can see those device saves. This slice creates no account-specific careers, does not claim or upload the guest slot, and cannot restore it elsewhere. Do not sell access or introduce private saves until account-specific local storage, migration, offline unlock policy and cloud isolation pass #1679. Never use the developer/finals career namespace as an account prefix. It bypasses demo checks.

## Integration handoff

- Web grants produce `source: 'web'`, `tier: 'standard'`, `platforms: ['web']` only while the current session is verified. Every other web answer is demo with no platforms. #1961 owns the shared paid-career gate. It must accept that exact web answer and reject mixed, stub, grandfathered and native ownership on paid web. Native release builds must ignore the web account flag and never accept a web purchase.
- The separate #1679 save adapter expects a server-issued 32-hex opaque partition, a session validity check and a per-request RPC. This account endpoint deliberately supplies none of those yet. A future same-origin adapter must resolve the partition from the authenticated owner and active grant, reject mismatched partitions, and discard in-flight results after any session change. Do not derive a partition from a masked email, form identifier or device slot.
- Before enabling either integration, test the combined branches on the same revision, resolve shared entry point and storage registry conflicts, and run the release profiles and hosted staging checks below.

## Disposable check

Use Node 22, npm ci, Docker Compose v2 and the repo's Chromium. Use a clean checkout with no local provider settings. All container ports and the game bind to 127.0.0.1. This resets only the dedicated big-coach-otp project. Its Postgres storage is temporary. Use reserved example.invalid addresses, never personal mail.

```sh
node scripts/web-account-stack.mjs
```

Wait for the game address, then run in a second shell.

```sh
node scripts/e2e-web-account.mjs
node scripts/e2e-web-account.mjs --club
node scripts/e2e-account-platforms.mjs
npx vitest run tests/commercial tests/ui/paywall.test.ts tests/prologue
```

Open http://127.0.0.1:5179 in landscape and choose Full game, Unlock on web. Read the six digits in [Mailpit](http://127.0.0.1:55424). Return to the same tab. Try a wrong code, reload, switch via Careers and request deletion using a fresh code. The default browser test creates disposable users in local Supabase Auth, inserts a synthetic order via local psql, checks access on reload and account switch, then exercises offline logout, recovery and a deletion request. The club run extends the existing two-seed finals harness through a winning semi, Local setup, the offer, OTP, Not now, reload and logout. The platform probe builds all three asset bundles and checks for a locked web release and anonymous app screens in Chromium. It does not exercise native SDKs. CI unit tests do not need Docker.

Stop the local game with Ctrl+C and run `node scripts/web-account-stack.mjs down`. No hosted keys or accounts are used. Local SMTP has a one-second cooldown for automated checks. The local Auth, PostgREST and mail images are fixtures, not a production distribution.

## Server and ownership contract

- The only application endpoint is same-origin POST /api/web-account. It requires the exact configured origin, JSON and a custom header that cannot be sent by a cross-site form. No CORS or callback endpoints. Query parameters, unexpected fields, arbitrary hosts and unconfigured environments fail closed. Never accept client UUIDs, tokens, grant fields, provider URLs or checkout decisions.
- Send creates an expiring browser-bound challenge. Return and delete use create_user false. Delete uses the authenticated email. The form carries a non-secret challenge identifier. Verification must match the original form, browser cookie and purpose even when several tabs are open. Returning from the mail app preserves the deletion form only for the same challenge. Verification allows five attempts in ten minutes and consumes the challenge under a row lock. The Auth server's response supplies the verified subject and source session. The database checks confirmation, owner, source session and address. No emailed link or token passes through the game URL.
- A successful code mints a random 256-bit opaque browser handle. Only its SHA-256 digest is stored, linked to the Supabase user and source session. No provider refresh or access token is retained or returned to the browser. The server accepts the handle for at most seven days, subject to session/user revocation. Hosted cookies are Secure, HttpOnly, SameSite=Strict and host-only. Loopback testing drops Secure. Responses are private and no-store. No token, email, user ID or ownership in game storage. A non-personal marker in local storage and a host-only fallback cookie retry revocation before session restoration. If neither store accepts writes, stay on the page and reconnect to finish signing out. Offline logout needs reconnection to complete. Guest play and local saves remain available.
- All private tables have RLS and no client policies or schema grants. Only the server role may call the narrowly scoped security-definer RPC. Its search path is empty. Protect the server credential as an admin secret. The game receives a masked hint and a web-only ownership boolean. Login and restore never touch the device entitlement cache. Missing, unavailable and unverified ownership fail closed. Local grandfathering stays independent. The web provider cannot purchase. No live billing integration or payment telemetry.
- A future checkout service must bind a verified web session to an order server-side, confirm the exact product, amount, currency, status and environment via signed events and authenticated reconciliation, deduplicate orders and grants, then write the owner UUID and unique verified order once. Check revocation on every private operation. Never trust an email, client tier, URL or native purchase. Stripe Managed Payments eligibility and commercial approval remain open.
- Recovery is a fresh code to the original mailbox. No merge or rebind by alias, name or receipt. Lost mailboxes go through the provider then reviewed support. Never ask for a code. Deletion requires a fresh code tied to the same browser session. It records a private request and locks all web sessions. It does **not** erase the Auth user, cloud data or receipts automatically. Assign a reviewer to reconcile purchases, revoke provider access, erase eligible data, honour legally required retention and confirm completion before release. Never delete local guest saves automatically.

## Owner gates before any hosted test

- [ ] Confirm project ownership, admin MFA, Sydney region if available, backups, costs, limits and independent staging/production projects. Review and apply the migration only to an approved project. Run deny tests as anon and authenticated roles. Schedule removal of expired challenges and session rows, including during inactivity. Assign deletion queue monitoring and retention deadlines.
- [ ] In [Supabase Auth](https://supabase.com/docs/guides/auth/auth-email-passwordless) enable email confirmation, permit signup for unlock and disable anonymous, manual linking and unneeded providers. Set six digits, 600 seconds validity, at least 60 seconds between sends. Use the [local template](../../supabase/local/otp.html) for both Confirm sign up and Magic link or OTP. No confirmation links. Test new, returning, unconfirmed and blocked accounts.
- [ ] Configure [custom transactional SMTP](https://supabase.com/docs/guides/auth/auth-smtp). The built-in sender is restricted to team addresses. Verify a dedicated sender and SPF, DKIM and DMARC without disturbing support routing. Disable tracking. Exercise mailbox delivery, bounces, spam placement, throttle and outage recovery. Keep newsletter consent separate. Apply server and edge send/verify limits per destination and trusted client IP, check pooled-proxy limits and protect against automation before public traffic.
- [ ] Canonical Site URL https://play.straightcooked.com/ and staging https://nrl-sim-dev.pages.dev/ in separate projects. No extra [redirects](https://supabase.com/docs/guides/auth/redirect-urls) required for typed codes. No wildcard, alias, preview or production localhost. Google remains disabled until same-email linking, non-authoritative addresses and recovery tests pass. Apple web sign-in is deferred. Future OAuth needs separate PKCE and callback review.
- [ ] In Cloudflare Pages server bindings set WEB_ACCOUNT_ORIGIN to the exact environment origin without trailing slash, SUPABASE_URL to the project's HTTPS supabase.co root, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY to that project's corresponding API keys. Keep credential values solely in encrypted server bindings, never VITE, source, logs or reports. Leave previews unbound. Check Functions routing and no-store responses before enabling the opt-in web build with VITE_WEB_ACCOUNTS=1 and VITE_COMMERCIAL=1. Never set those for a launch without separate authorisation.
- [ ] Review disclosures with [#455](https://github.com/ch-leon/nrl-sim/issues/455) before collecting real email. Current public privacy text covers the guest release. Document essential cookies, email processors, retention, deletion, children's safeguards and support. Coordinate safe, fixed-code diagnostics and release drills with [#1952](https://github.com/ch-leon/nrl-sim/issues/1952). Verify no raw errors, secrets, account details or OTPs reach analytics, telemetry or logs.
- [ ] Require independent review, CI, physical iPhone Safari, a second browser, hosted mail, protected storage and sandbox payment proof. Exercise expired sessions, refunds, data removal, offline save conflicts and rollback. No native signup, cross-buy, deployment, real charges or store changes are authorised by this work.
