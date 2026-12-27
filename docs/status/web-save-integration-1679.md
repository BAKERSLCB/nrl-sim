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
3. [Careers panel #1975](https://github.com/ch-leon/nrl-sim/pull/1975)
   at `124e0c22da894876de8c6fe97775bd23e4b01fd7` adds the endpoint, consent
   and recovery. Replay only `2ffae325` and `124e0c22` after the dependencies.
4. [Private Continue #1976](https://github.com/ch-leon/nrl-sim/pull/1976)
   at `c9e5b83afd39c82e4323abb6e9b381e4b7524dcb` adds the account writer.
   Replay only `ca170007` and `c9e5b83a` after #1975.
5. Review this quit and recovery change from `c9e5b83a` onward. Hold the
   stacked drafts. Once the dependencies land, replay only this change on
   refreshed main and repeat review, CI, QA and browser checks. Never merge
   a stacked PR into its dependency branch.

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

## Play a private career

With the same stack, run `node scripts/web-saves/e2e.mjs --continue` for the
real guest demo through week 2 and `node scripts/web-saves/e2e.mjs --stress`
for a second tab, logout, account isolation and actual Web Storage pressure.
The original fixture test still simulates the two diverging writes for
repeatable Keep both and backup checks.

- Create a Local club after the finals, build and sign, then verify a code at
  Play Week 1. The test inserts a synthetic order in disposable SQL. It reloads
  to refresh the grant. No checkout or client ownership override exists.
- In Careers → Cloud saves, explicitly copy the selected career. Tap Continue
  under its club and week. Play guest is a separate action. A paid account on
  a fresh browser can reach Cloud saves without creating a new guest club.
- Continue acquires the owner and slot Web Lock, re-lists through the scoped
  endpoint and checks the selected checksum again. Unsupported locks, busy
  writers and unverified saves fail closed. A parked match can resume only on
  the device holding it. A loading failure requires a fresh title. The boot
  loop cannot fall through to another club.
- The account view is bound once until reload. The normal League loader,
  writer, match checkpoints, save approval and pagehide all use that view.
  The player stays in ordinary League mode with the existing purchase check.
  The private view prevents writes into other slots.
- Local saves queue a coalesced upload after 600 ms. Play never downloads into
  a running career. Conditional writes use the last acknowledged checksum.
  A newer save during upload keeps its payload and advances only the known
  common base. Failure retries after 2, 8 and 30 seconds. Tap the error to
  retry. Save & quit checks the local checkpoint, then requests an immediate
  sync. Automatic return to Careers requires cloud acknowledgement of the
  current bytes. While waiting, the player can keep playing or quit with a
  local save. After a failure they can also retry. For a local exit, reopen
  Cloud saves here and wait for Synced before switching devices.
  After several remote updates a shared base may no longer be provable.
  This still requires Keep both, even for a device that looks unchanged.
  With all three slots full, the local version stays in this browser and
  the cloud version stays on the server. Ordinary conflicts wait for space.
  [Oversized conflicts](web-saves-1679.md#divergent-oversized-recovery)
  can continue locally with verified ownership, including with all slots full.
  Keep the browser data. Removing a guest club cannot free account space.
  The pilot has no account-slot deletion or replacement action. If a free
  slot becomes available, Check again enables Keep both.
- On hidden, logout or network loss the game is covered. The browser retains
  its writer until leaving or closing with a local save offline. The latter
  releases the writer without reloading an unavailable site. Resume requires
  the same partition. Return to Careers checks the local save before reloading.
  If storage is full, the locked page stays open for retry. A new login cannot
  redirect the prior account's writes. This pilot requires online access to
  resume. Clearing site data can still erase unsynced changes.

## Quit and recovery drill

For [#1957](https://github.com/ch-leon/nrl-sim/issues/1957), run
`node scripts/web-saves/e2e.mjs --quit` against the disposable stack. Keep
the [release recovery check](https://github.com/ch-leon/nrl-sim/pull/1964)
separate. That check covers shipped guest storage and offline startup.

- Before this change, blocking the upload let Save & quit return immediately.
  A second browser still saw the old text size. The drill now holds the write,
  returns HTTP 503 and checks that only the first browser has the change.
  Retry must make it visible on the second browser.
- Fail another upload. Keep playing, then quit locally and sign out. Change
  the other browser's copy with the fixture adapter. Sign back in twice.
  Compare all three local payloads on both browsers after each refresh and
  check the server row count. Both versions and both unrelated slots survive
  byte for byte. The storage logic already passed this check on #1976.
- Use an unaffected slot, disconnect during quit and close locally. Verify
  the writer was released. After reconnect, check the queued save arrives
  on the second browser without replacing either branch of the conflict.

## Evidence and limits

- The local Chromium test plays Grand Final Week, creates Toowoomba Bandits,
  builds a facility and signs a player. An independent session restores the
  same club, signing and facility at week 2 via the real Continue path.
  Filling localStorage on restore leaves the remote save intact. Freeing space
  allows a retry. A stale tab cannot acquire a second writer. A different
  guest in the same numbered slot is untouched. Offline, reconnect, sign-out
  and a second paid account exercise the in-game privacy cover.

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
- Next, review shared-profile retention, local deletion and claim reset.
  Check real Safari storage limits and eviction, two physical devices and
  interrupted live matches. The browser contexts here both run Chromium.
  A reviewed hosted endpoint, approved payment sandbox and end-to-end paid
  second-device trial are still separate gates.
