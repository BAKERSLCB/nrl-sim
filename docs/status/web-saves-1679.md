# Paid web saves rehearsal · 26 December 2026

[Launch issue #1679](https://github.com/ch-leon/nrl-sim/issues/1679) stays open.
This draft is disconnected from every game build. Only the local test harness
constructs a session. It uses synthetic League careers, a disposable in-memory
PostgreSQL database (PGlite), two mock paid users and an unpaid user. No production
credentials, deployed migration or client ownership flag. A second disposable
run used the actual local Auth and PostgREST stack from #1971.

## Session boundary with [#1971](https://github.com/ch-leon/nrl-sim/pull/1971)

Checked against auth draft `0db68159`. Auth owns login, revocation and the
server-side grant. Keep its account endpoint separate from save uploads. A
future same-origin save handler must repeat the exact origin, JSON, custom
header, no-store and redirect checks. Allow only explicit fields and operations.
Take the browser handle only from the HttpOnly cookie and supply its digest to
the service-role RPC. Never accept a digest, UUID or ownership claim from the
browser. The server-only `scope` operation resolves a random stable storage
partition for the paid session. It has no authority by itself. A stale tab must
send its original partition on every save call so a switched cookie fails closed.

At unlock, offer the selected **ordinary career** with its club, season, week and
destination account. Only after confirmation call `attach` with that partition,
slot and the checksum shown. Read from the unprefixed store, never Finals,
playtest or other slots. Keep the original guest bytes and a local owner claim.
An interrupted copy can be retried by that account. This conservatively reserves
the guest slot until the claim is cleared through a future explicit reset.
Guest demo progress never enters the queue. Existing older League saves go through
`migrateState` for admission and retain exact bytes for normal Continue.

Pass the raw browser store and `new WebRemote(session)` to `WebCareerSync`.
`WebSession` supplies one opaque partition, a same-origin transport bound to that session,
and a generation check `current()`. Invalidate it **before** logout, entering play,
switching accounts or losing the verified grant. Stop the title listener and
discard its view. A request already sent may still commit for its original owner.
The server checks the session, source session, user, deletion requests and
unrevoked web grant for every operation. The fixture supplies synthetic orders.
Browser roles have no SQL access. A private lookup consults account tables.
The save writer role has no table ownership or RLS bypass. No unconditional remote deletes.
Deleting the test auth user cascades through both copies and the grant.

Use an owner-prefixed physical view of the frozen keys for the paid career,
its metadata, recovery, parked match and writer locks. Do **not** call
`setCareerNamespace` with an account prefix. The existing commercial gate treats
a custom namespace as an exemption. The browser test injects the physical view
with the existing test hook solely to exercise the real title and Continue.
The production bridge and account switch teardown still need joint review.
Same-origin storage is readable by someone with browser access. Prefixes isolate
application state and do not encrypt data on shared devices.

## What sync does

- The queue is the durable owner slot itself. Recompute its checksum on every
  pass. An absent or different acknowledged checksum means work remains.
  Offline saves coalesce without duplicating a megabyte of payload in localStorage.
  A missing or failed sidecar never establishes permission to replace a different
  existing remote save. No network work runs inside synchronous autosave.
- Mount `watchTitle` after gameplay closes and metadata flushes. Show its states
  with `syncMessage`. It checks on mount and connectivity changes, with three
  delayed retries after 2, 8 and 30 seconds. A request times out after 15 seconds.
  Every pass re-lists metadata. A lost acknowledgement can resolve by checksum
  without another upload or rotating recovery again. No automatic cloud deletion
  on local absence. Deletion needs a separate stale-device policy before release.
- Use existing slot leases and verified writes. A parked match blocks sync.
  The existing resolver suggests a direction. Replacement also needs a shared
  base, and an automatic pull needs a direct successor. Clock skew, gaps across
  multiple remote writes and competing changes can require an explicit choice.
  Version, checksum and League admission failures stop transfer. Checksums are
  for change detection. Authentication and RLS enforce ownership.
- An update compares the stored checksum and rotates exactly one previous
  payload and sidecar in the same SQL statement. A first insert only succeeds in
  an empty slot. `keepBoth` copies the device branch into a verified free local
  and cloud slot before installing the chosen cloud branch. `restoreBackup`
  creates a distinct queued career in a free slot. Full slots, changed sources,
  quota failure or interrupted confirmation can leave an extra copy. Keep both
  originals available and re-list. No ordinary file transfer.

## Measurements

AU Normal, seed 573, week 25 saves with full history, serialized by `saveJson`.
The production QA simulation reached four seasons (100 intervals, 65 matches)
before board dismissal stopped entry to season 5. To measure longer careers the
second run controlled sporting results, completing 275 intervals and 26 round
trips. It used the actual career systems and checked save admission.

| Season | History rows | Payload bytes | JSON update bytes | Stored payload bytes | Transaction ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1, simulated | 1 | 668,058 | 768,915 | 97,131 | 42 |
| 2, simulated | 2 | 962,479 | 1,108,862 | 127,942 | 9 |
| 3, simulated | 3 | 977,551 | 1,126,408 | 131,018 | 8 |
| 4, simulated | 4 | 994,132 | 1,145,431 | 134,160 | 19 |
| 10, controlled | 10 | 1,143,868 | 1,316,696 | 160,133 | 15 |
| 11, controlled | 11 | 1,181,285 | 1,359,181 | 166,121 | 14 |

Single local samples including role setup. The first transaction inserts.
Season 11 added 177,896 bytes of JSON wrapping (15.1%). The metadata column
used 227 bytes and the season 10 recovery payload used 160,133 bytes.
`pg_column_size` excludes indexes, dead tuples, WAL, row and page overhead.
No transport compression assumed. Gzipping that request separately yielded
94,438 bytes. The sandbox payload guard is 2 MiB per slot and 4 KiB per sidecar.

For 1,000 accounts filling three slots with a recovery each, the alternatives are 7.09 GB
raw at season 11 sizes, or about 0.98 GB at the measured column compression
before database overhead. The fixture ceiling is 12 MiB of raw payload per
account. Ten changed snapshots per account per day cost about 13.6 GB/day
of uncompressed inbound JSON at that size. One full restore per account costs
about 1.36 GB outbound. These are alternative sizing scenarios. Hosted disk, egress, pricing and quotas are unverified.
Three local copies plus a retained guest save use about 4.73 MB before other
keys. Test a full Safari origin and shared-device usage before setting limits.

Two isolated Chromium contexts at 844×390 both tapped Continue and loaded
QA AU League at season 4 week 25 and again at season 11 week 25. Offline
attachment caused zero RPCs. The online event started the upload. The
older v32 fixture also continued at season 1 week 19 after migration.

### Pre-host size check

The pilot accepts up to **2,097,152 raw UTF-8 bytes per save** (2 MiB)
and **3,145,728 bytes for the entire JSON request body** (3 MiB) on
the wire. Escaping, metadata and the write envelope count against the
second limit. Either limit can independently prevent an upload. Browser
storage quota is separate. The original 1,181,285-byte season 11 save
leaves 915,867 bytes under the raw limit. For a richer sample, a controlled AU scouting
stress run completed 48 seasons, 1,200 intervals and 100 save round trips
with no reported problems. These are generated QA careers. The crossing
season depends on play and is not a forecast.

| Closed week 25 | History rows | Save bytes | Headroom or excess |
| --- | ---: | ---: | ---: |
| Season 11 | 11 | 1,364,868 | 732,284 under |
| Season 27 | 27 | 2,046,949 | 50,203 under |
| Season 28 | 28 | 2,087,882 | 9,270 under |
| Season 29 | 29 | 2,138,870 | 41,718 over |
| Season 48 | 48 | 2,964,142 | 866,990 over |

In disposable PostgreSQL 16 the season 28 payload occupied 304,561 column
bytes and its season 27 backup occupied 297,923. The season 29 JSON request
took 2,458,134 bytes, still below the separate 3 MiB request limit. A direct
same-origin write returned HTTP 413. The original row and backup stayed
unchanged. The game made zero oversize write requests across Check again,
reload and Continue here. A second Chromium session recovered the last good
save and restored its backup to a free slot, both byte for byte.

- Oversized changes remain on the originating browser. The panel checks
  the server-side owner, writer lock and shared base again before Continue
  here. A divergence still needs conflict review. The cloud contains the
  last accepted checkpoint. Another device cannot see a local-only change.
- A full browser store needs local space. Do not clear site data. Network
  failures can retry. An occupied destination needs a different free slot.
  None of these is fixed by increasing the payload cap.
- Use the existing season 11 alternatives of 7.09 GB raw or about 0.98 GB
  measured compressed-column storage per 1,000 full accounts, three slots
  plus one backup each. Do not add those figures together. Both exclude
  overhead. Hosted disk and egress still need measurement.

Run the browser commands with the [disposable account stack](web-save-integration-1679.md)
started with `--saves`. Keep all generated files local.

```sh
npx vite-node scripts/qa-league-career.ts -- --pack au --seasons 48 --controlled-only --recruitment-stress scouts --out e2e-output/rich
node scripts/web-saves/e2e.mjs --save-limit e2e-output/rich/au-season-{27,28,29}-closed.json
node scripts/web-saves/e2e.mjs --divergent e2e-output/rich/au-season-{28,29}-closed.json
```

### Local Supabase cross-check

A separate run used #1971's unmodified account handler and migration, GoTrue,
Mailpit, PostgreSQL 16 and PostgREST in an isolated loopback Compose project.
The test driver held the cookies, redeemed two codes for one reserved test
address, added a synthetic order via local SQL and bound a separate session to
each Chromium context through a test bridge. No auth or payment UI was involved.
The unpaid request failed. Both sessions resumed season 11 week 25 through the
game's Continue button. A different paid account could neither list the first
partition nor see its careers. Two concurrent conditional writes returned one
success and one rejection. The previous payload matched byte for byte. After
logout the original session could no longer access the RPC. The project was
torn down after testing.

The local Supabase run measured 527 ms to attach, 634 ms to sync on reconnect,
52 ms for an unchanged check (one 195-byte response), and 562 ms to restore.
The write and read requests took 255 ms and 115 ms inside the test bridge.
These samples include local automation overhead under concurrent test load.
They do not predict phone latency or hosted throughput. Paint status first,
keep validation out of gameplay and profile long tasks on target phones.

## Reproduce the in-memory checks from the repository root

Use the normal project install and a local Chromium. The nested install is
only for the disposable SQL tests. Keep the generated snapshots local.

```sh
npm ci --prefix scripts/web-saves --ignore-scripts
node scripts/web-saves/sandbox.mjs
npx vitest run tests/webSaves tests/core/{storageKeys,saveStore,saveRecovery,slotInspection,writerSession,nativeMirror}.test.ts
npx vite-node scripts/qa-league-career.ts -- --pack au --seasons 11 --controlled-only --out e2e-output/long
npx vite-node scripts/web-saves/sizes.mjs -- e2e-output/long/au-season-{10,11}-closed.json
node scripts/web-saves/browser.mjs e2e-output/long/au-season-11-closed.json
node scripts/web-saves/browser.mjs
```

For the simulated sample run the same QA command without `--controlled-only`
and with a different output directory. The harness exits nonzero on dismissal
after writing the fourth closed season. The no-argument browser command uses
the checked-in v32 League fixture. To exercise the account DDL as well,
set `ACCOUNT_FIXTURE_SQL` to a local copy of #1971's
`supabase/migrations/202612270001_web_accounts.sql` for the sandbox command.
The loopback cross-check used a separate test driver outside the game and
is not part of the in-memory command.

## Launch checklist in order

### Divergent oversized recovery

The local pilot offers **Play local copy only** for a valid over-limit
conflict, even with all three slots occupied. The panel identifies the club,
season and week on this browser and the checkpoint other devices can Continue.
The owner needs to be online to open a private career. The game takes the
account writer lock and checks the session, paid partition and both checksums
again. If either copy changed, review the new pair before playing.

An owner-scoped marker keeps the slot local across smaller saves, reload,
logout and reconnect. The game skips publication, saves locally and offers
a local exit. Disconnection covers the game and allows a local checkpoint
and close. Verify the same account after reconnecting to resume. Keep this
browser’s site data. No other device can recover these edits. An exact match
ends protection. Once a recovered branch fits, Keep both can use a free
slot with the owner's explicit consent.

For the disposable drill above, start with season 28 synced. Stage season 29
locally while another browser changes the cloud copy. Check a stale choice
with free space, fill both remaining slots, then retry and reload. Edit the
local career through Settings, quit, sign out and back in, close offline and
reopen. Verify the edit, zero upload requests from the recovering browser,
unchanged server rows including the backup, unchanged unrelated careers and
guest, and Continue on the other browser at the displayed cloud checkpoint.
Repeat on physical Safari and a second device before launch.

### Remaining launch work

1. Agree the above session contract with the auth owner. Decide the physical
   storage bridge, guest claim reset, offline paid re-entry and logout handling
   for unsynced changes. Keep owner data out of guest and other account views.
2. Replace the test grant only after server verification of a paid web purchase.
   Repeat the disposable Supabase test via the actual save endpoint including
   body limits, token expiry, RLS, concurrent writes and revoked grants. Keep sandbox checkout,
   interrupted redirects, idempotent payment and refund handling with auth.
3. Wire the web title, status, selected-career consent, Keep both, recovery,
   and explicit deletion. Handle three full slots, parked matches, two tabs
   without Web Locks and storage failures. Update privacy, retention and data
   deletion guidance before collecting any player data.
4. Prove guest finals → unlock → play a week → second-device Continue on physical
   iPhone Safari and another browser, with network loss, real quota pressure and
   a sandbox purchase. Check native packages remain local-only. Complete CI,
   QA and independent review. Production-origin verification needs separate
   deployment approval.
