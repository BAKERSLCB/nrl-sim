# Web career storage · loopback integration

27 December 2026. This is a local development exercise for
[#1679](https://github.com/ch-leon/nrl-sim/issues/1679). No checkout, hosted
save handler, production entitlement, changes to native saves or cross-buy.

## Review and landing order

1. [Web account draft #1971](https://github.com/ch-leon/nrl-sim/pull/1971)
   at `03097012c081462b4256f6854c62f2b53f0779e5` owns login, the session cookie
   and verified grants. Its account handler and migration run unchanged.
2. [Storage draft #1972](https://github.com/ch-leon/nrl-sim/pull/1972)
   at `63399cd0492fd8e7add5f035d5770afab0bacb3d` supplies the local queue,
   conditional remote store and isolated SQL. Its patch was replayed on #1971
   as `9bc53cd3035fafba3104ed68b4b304664610bdd4` on this integration branch.
3. Review only the commits after `9bc53cd3` for this slice. Hold the draft.
   After both dependencies land, replay only those integration commits against
   refreshed main, reconcile any session contract changes and rerun every check.

## Try it

Use Node 22, the ordinary project install, Docker Compose v2, a clean local
checkout and Chromium. Start with `node scripts/web-account-stack.mjs --saves`.
As with the account pilot this recreates the disposable big-coach-otp project.
Do not use a shared project or real data. In another shell run
`node scripts/web-saves/e2e.mjs` for the checked-in League fixture, or append a
locally generated QA snapshot path. The [measurement report](web-saves-1679.md)
has the season 11 generation command. Run `node scripts/e2e-web-account.mjs`
for the account regression. Stop the local server and run
`node scripts/web-account-stack.mjs down` when finished.

The test opens the real game, uses Get the full game → Unlock on web and an
email code from local Mailpit. Only local SQL supplies the synthetic grant.
A guest cannot read an account partition. Once verified, open Careers →
Cloud saves. Confirm a single named guest career or cancel. The source,
other slots and Finals stay in place. A local copy only enters an empty
same-numbered account slot. Check again to retry a failed sync. A conflict
offers Keep both, showing both clubs and weeks before asking to move one
copy to an empty slot. Check backup previews the previous version and binds
confirmation to its checksum. No free slot means no destructive fallback.

The existing title's Continue still opens the guest career. Private careers
can be inspected, synced and recovered here. The test simulates the two
gameplay writes via the existing local adapter. No test hook changes the
production storage selection or unlock gate. No release build includes the
panel. Neither the existing login nor ownership alone starts an upload.

## Evidence and limits

- At 844×390 and 568×320, two independent Chromium contexts restored QA AU
  League season 11 week 25 through the same-origin endpoint. Cancel, one
  selected slot, HTTP 503, reconnect, both conflict branches, previous-version
  restore, revoked grant and logout passed. Guest bytes were unchanged.
  A third browser supplied a different paid account with the same masked
  address. Switching the cookie without a tab notification hid all private
  slots on refresh until the account was reverified. The server returns the
  hint and partition from the same session. The panel pins the partition for
  each verified account generation and drops stale responses.
- The [original measurements](web-saves-1679.md) used a closed week 25 with
  11 history rows and controlled match results. The 1,181,285-byte career
  needs about 1.36 MB per JSON update. Latest plus one equal-sized recovery
  costs about 2.36 MB per slot, 7.09 MB per three-slot account or 7.09 GB per
  1,000 full accounts before overhead. The measured compressed season 10 and
  11 columns total 326,254 bytes per slot, excluding metadata, indexes, page
  overhead, WAL and retained backups. Provider pricing and usable quotas remain
  open. The rehearsal caps payloads at 2 MiB and HTTP requests at 3 MiB.
- The only route is the opt-in development server on 127.0.0.1:5179. The
  server accepts exact-origin JSON POSTs, hashes its HttpOnly session cookie
  and calls a fixed local PostgREST RPC. The browser can't supply the digest,
  SQL role, owner UUID or grant. A random partition is only a consistency check.
  The RPC verifies the session and purchase on each call. Offline or unverified
  sessions hide private saves. Prefixes do not secure a shared browser profile
  against someone who can inspect its storage.
- Next, integrate private gameplay storage and writer locks, choose offline
  access, retention, local deletion and claim-reset policies and verify
  physical Safari quota pressure. A reviewed hosted endpoint, approved
  payment sandbox and full paid second-device Continue remain separate gates.
