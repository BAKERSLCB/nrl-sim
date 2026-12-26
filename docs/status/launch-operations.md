# Big Coach Rugby League · launch operations

**HOLD** · [#1952](https://github.com/ch-leon/nrl-sim/issues/1952) · 26 Dec 2026 UTC
· source [10fc5108](https://github.com/ch-leon/nrl-sim/commit/10fc51085c2e1d39c1f3bd5b9cc3678f36d268b2).
Read-only Cloudflare Pages inventory on 26 Dec UTC confirmed dev's canonical SHA
and **zero deployments** for the production project. No production release tag found. A successful build is distinct from a live
observation. Keep each build's row when adding its successor. Record full SHA,
title label, version/build, origin or track, UTC time, test device, reviewer
and evidence link. Leave unknown facts blank.

| Surface and build | Configured or recorded | Verified here | Still blocked |
|---|---|---|---|
| Dev web 10fc5108 | Cloudflare Pages, dev/web, token from secret if present | GitHub push succeeded and Cloudflare canonical SHA matched at 13:26 UTC | title SHA on device, EU ingestion and routing |
| GitHub Pages 10fc5108 | pages/web, tester only | push deployment succeeded | browser and ingestion unverified |
| Prod web | prod/web on approved tag | play.straightcooked.com mapped, zero Pages deployments | uptime, offer, auth, sync, ingestion, restore and rollback |
| Web release rehearsal 2026-12-26 10fc5108 | local, prod flags, no analytics key | Chromium 156 online start, cached offline reopen, Continue and Squad passed | same-build only, no device update or production traffic |
| Android APK 10fc5108 | android-test/android, tester build, PR key omitted | push APK workflow succeeded | install, WebView events, offline update, crash diagnostics |
| Play Alpha 0.1.0 (8) | historical per [#1677](https://github.com/ch-leon/nrl-sim/issues/1677) | no device proof here | v6 → 8 update unverified |
| Play Alpha 9 | Live historically on 2026-12-20 at 21:50 UTC per Leon. Source `cc476c4a8b5285487bbcadd06eb5017a578da8b1` | [Bundle run 50629971637](https://github.com/ch-leon/nrl-sim/actions/runs/50629971637/job/156226325873) succeeded | Current track and opt-ins unverified. Check duration, access approval, upgrade from 8, signed flags, vitals and device saves. Leave manual tester count untouched. |
| Play production | android-play/android. Closed-test flag forces reporting off. Stamp alone does not prove public track | no candidate | signed version code, sandbox checkout and same-store restore |
| iOS dev | development bundle ID, platform ios. No distinct iOS environment stamps in appEnv.ts | source only | signing, phone, WebView, diagnostics |
| iOS production | no verified archive | none | App Store Connect record, production identity, signing, TestFlight, device and store proof |
| iPhone Home Screen | web origin, separate from native iOS | none | installed web push, denial, offline Continue and update |

## Dashboard rows for #1952

Append missing issue IDs only. Preserve existing notes, statuses and manual
tester count. All six are on launch hold. Review CI and QA at the current PR
head before changing any status. The earlier runs below remain historical.

| Priority | Work | Local test evidence | Next gate |
|---|---|---|---|
| P0 | #1953 · #1960 | fdaafa2f covers synchronous League failure, purchase and restore codes. 198 targeted tests passed | Verify #1961 native events separately, consent withdrawal, EU delivery and alert acknowledgement |
| P0 | #1954 · #1962 | 98b90699 clarifies the successful retry test. Injected slot 2 quota error, then Continue preserved slot 1 milestones | Verify dashboard filters and build labels on each authorised test surface |
| P0 | #1958 · #1963 | 8f88dfa9 both Settings paths and draft preview | Check mailbox receipt, reply, native handoff and #455 |
| P0 | #1957 · #1964 | 0efbec40 cached web Continue and Squad | Test in-place device upgrade, save compatibility, monitoring and recovery |
| P1 | #1955 · #1965 | 1fb87a5c stale and changed cards withdrawn locally | #449 and #451 required for launch, test audiences only. Validate withdrawal before #452 or #453 |
| P1 | #1956 · #1966 | 2b60a85e invalid cooldowns skipped with simulated adapters | Verify idle saved report exit, native bridge and signed devices |

## Integration rehearsal · 26 December 2026 UTC

The nine patches below applied cleanly to detached main 10fc5108. The
combined test tree was `0b45a38845722267d6c0861579c5040d1b40a278`.
414 tests in 36 files passed, including analytics, commercial, prologue,
storage keys, League validation, support and privacy. Game and tools
TypeScript checks passed. Browser runs used Chromium 156, loopback services
and intercepted traffic on the same runtime code. Policy, script success
wording and key declaration order were refined during the pass.

| Check | Verified locally | Boundary or next action |
|---|---|---|
| #1962 retry and finals | Both passed on 4305f416 and in composition. The retry harness deliberately failed slot 2 with a quota error. Continue kept slot 1 milestones byte-identical with one start overall. Refusal and reload sent nothing. Opt-in yielded entered, decision_made, resumed | Recheck EU dashboard filters by build and platform with authorised test data only |
| #1974 withdrawal | Failed consent write loaded no SDK. Failed transport, in-flight withdrawal and another tab’s refusal produced no late attempts through reconnect and reload | Verify physical WebViews and collector delivery independently |
| #1960 failure handling | Quota, corrupt load, failed restore and verified-but-locked purchase use fixed codes. Tests reject arbitrary codes and strip error text, names and receipt content | The native offer and web account panel bypass the old paywall hooks. Check adapter coverage and alert acknowledgement |
| #1971 + #1967 web | Local Supabase, Mailpit and the game gate agreed for guest and verified fixture ownership, switch, logout, recovery and deletion lock. Signing in granted nothing by itself | No public email, checkout or cloud proof. Verify staging isolation, web recovery and deletion with the owner |
| Android and iOS | Test web assets showed guest play and Restore with no web login or account request even when the web flag was set. Mock Android bridge passed pending, purchase, refund, cold start and restore | The original platform script requested a commercial release and stopped at the intended build hold. Reconcile test flags before relying on that script. Signed store checks still required |
| #455 policy | Draft separates optional analytics, voluntary support, email verification, three essential cookie lifetimes, optional private-save transfer and mobile transaction checks | Confirm studio copy, provider handling, retention, minors, store disclosures and effective date before enabling anything |

The earlier provider mismatch is resolved in this combination. The release
gate accepts one platform and its matching provider only. #1972 and
#1975–77 are a separate cloud pilot. Applying the follow-up changes from
03097012 to 8ff3799d still conflicts in `src/ui/title.ts` and
`docs/hub/roadmap.md`. The web and native owners need to retain the web-only
cloud option and mobile guest offer, then recheck signed-out access, writer
locks and conflicting saves. The #1966 key and test now apply cleanly.

### Hosted runs sampled at 23:51 UTC

Counts are successful jobs at sampling time. A queued workflow can have
running jobs. Require the check and WebKit aggregates, all four WebKit
shards and full QA on each final SHA. #1967 also had a successful
[APK build](https://github.com/ch-leon/nrl-sim/actions/runs/52023705464)
and [Android launch and Continue](https://github.com/ch-leon/nrl-sim/actions/runs/52023705431)
in progress. The #1964 row identifies the input before this document update.
Follow [current #1964 checks](https://github.com/ch-leon/nrl-sim/pull/1964/checks)
and the PR description for its replacement runs.

| PR | Tested revision | CI | QA |
|---|---|---|---|
| [#1960](https://github.com/ch-leon/nrl-sim/pull/1960) | [fdaafa2f](https://github.com/ch-leon/nrl-sim/commit/fdaafa2fd8696130a5f585d4fe3cf91286f4c59a) | [queued · 6 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52022595053) | [queued · 0 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52022596383) |
| [#1962](https://github.com/ch-leon/nrl-sim/pull/1962) | [98b90699](https://github.com/ch-leon/nrl-sim/commit/98b906996ba2e03a00125299aa53184bd3eea0f7) | [queued · 0 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52027416417) | [pending · 0 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52027418015) |
| [#1963](https://github.com/ch-leon/nrl-sim/pull/1963) | [8f88dfa9](https://github.com/ch-leon/nrl-sim/commit/8f88dfa923b404e4065b27cd578b62dc3915d882) | [queued · 9 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52021645528) | [success · 4 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52021945048) |
| [#1964](https://github.com/ch-leon/nrl-sim/pull/1964) | [c92ed22d](https://github.com/ch-leon/nrl-sim/commit/c92ed22ddf4f39e0d65511a000a18935d95a14ea) | [queued · 2 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52022126214) | [queued · 3 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52022127088) |
| [#1965](https://github.com/ch-leon/nrl-sim/pull/1965) | [1fb87a5c](https://github.com/ch-leon/nrl-sim/commit/1fb87a5cb0336216dd2096868cbb9b3f6e50bb37) | [queued · 10 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52021644377) | [in progress · 3 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52021954549) |
| [#1966](https://github.com/ch-leon/nrl-sim/pull/1966) | [2b60a85e](https://github.com/ch-leon/nrl-sim/commit/2b60a85ec2391be5bbdf8a807500deb3f18ffb7e) | [queued · 0 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52027538928) | [pending · 0 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52027539895) |
| [#1967](https://github.com/ch-leon/nrl-sim/pull/1967) | [c15ca217](https://github.com/ch-leon/nrl-sim/commit/c15ca217987a3c1d2a5987c9144f75c90390868c) | [queued · 1 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52023705438) | [queued · 0 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52023721257) |
| [#1971](https://github.com/ch-leon/nrl-sim/pull/1971) | [03097012](https://github.com/ch-leon/nrl-sim/commit/03097012c081462b4256f6854c62f2b53f0779e5) | [queued · 3 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52023612426) | [queued · 1 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52023609183) |
| [#1974](https://github.com/ch-leon/nrl-sim/pull/1974) | [47bb854c](https://github.com/ch-leon/nrl-sim/commit/47bb854c4a5d7ea150b3cdeb25fcceea6d433af4) | [queued · 2 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52023710720) | [queued · 0 passed](https://github.com/ch-leon/nrl-sim/actions/runs/52023705456) |

## Independent evidence and dependencies

- **P0 reliability** [#1960](https://github.com/ch-leon/nrl-sim/pull/1960)
  c9b0ec36. Local Chromium, prod stamp and release mode, intercepted SDK.
  Title exceptions, corrupt load, quota deduplication, unchanged slot bytes,
  refusal, withdrawal, DNT, Labs, automated test query and collector failure
  passed. Locked purchase, restore and terminal match failures tested with
  substitutes. Silent hangs and real deliveries remain open (#1953, #1708).
- **P0 visibility** [#1962](https://github.com/ch-leon/nrl-sim/pull/1962)
  5ea58b59. Local dev/web trial entry, Squad, Matchday, decision and reload
  passed with intercepted SDK, including no send on refusal. No native or
  dashboard evidence. #450, #1230 and #1663 are implementation history.
- **P0 support** [#1963](https://github.com/ch-leon/nrl-sim/pull/1963)
  dbb31218. Chromium 667×375, both Settings panels and offline email preview
  passed. No handoff, actual mail, acknowledgement or reply tested (#1958).
- **Decided** #1959 costs A$9.99 once per purchasing platform. Under #835
  free testers receive no automatic paid access. Preserve all local saves.
  Test an existing free save through the locked and restored states.
- **P0 launch blockers** #1328 physical phone acceptance, #1961 real provider,
  #1677 Android and #1678 iOS guest play and same-store restore. #1679 web
  stays guest until paid unlock. Verify authenticated server entitlement,
  offline retry, conflict copies, second browser and bounded backup recovery.
  Keep local-first saves. Never charge a real account in a drill.
- **P0 release** [#1964](https://github.com/ch-leon/nrl-sim/pull/1964)
  f85ade1f. Repeated the full cached Continue drill on this exact web build.
  Title SHA matched before and after the offline reopen.
- **P1 local controls** [#1965](https://github.com/ch-leon/nrl-sim/pull/1965)
  8162c479. Chromium fixture at the title dismissed a withdrawn announcement
  and refused a stale link. The club route preserved local saves and RNG.
  [#1966](https://github.com/ch-leon/nrl-sim/pull/1966) 761b19ca tested the
  proposed review eligibility and cooldown with substitutes only. Both disconnected.
- **Launch requirements, test only** #451 announcements and #449 push
  remain required. Prove withdrawal with isolated testers before #452
  targeting. #449 requires separate opt-in and physical devices. #453 needs
  verified sender and unsubscribe proof. Use #1955 to review test isolation
  across these channels. #1956 follows safe report exit and signed store
  integration. No launch approval implied by priority.

## Combined review before approval

- Keep #1967 native store handling separate from the stub offer. Verify
  restore failure, cancellation, pending and verified-but-locked outcomes
  independently. Preserve #1962 dismissal on both routes. Keep native guest
  play and defer web sign-in until unlock. Recheck #1968 archive
  privacy manifests and #1969 bundle identity. Verify iOS environment stamps
  separately under #1678.
- Compare the combined policy to the built game and studio copy (#455).
  Distinguish optional play stats and fixed failure codes from support email,
  optional trial coach name, store checks and web account or sync processing.
  Recheck queued opt-out on a signed Android build. Confirm iOS scope and the
  effective date before publishing. Do not infer live consent from test data.

## Owner checklist

1. Confirm the existing EU project 339394, cookieless setting, IP discard,
   retention, volume cap, alert recipient and backup. Check a permitted dev
   probe against title build, platform and environment. Record first/last UTC,
   fingerprint, count and acknowledgement. Exclude probes and test builds.
   Repeat only with authorised labelled cohorts. A disabled build must send
   nothing. Verify existing dashboards before adding views.
2. Check Play vitals and Apple crash reports by exact version first. If
   coverage is insufficient, evaluate [mobile Crashlytics](https://firebase.google.com/products/crashlytics)
   (listed at no cost for mobile). It [collects by default](https://firebase.google.com/docs/crashlytics/customize-crash-reports?platform=android).
   Require default-off consent, withdrawal, no custom identity/logs, correct
   app registration and disclosure review before adding it. Only an isolated
   signed debug candidate on a consenting tester's device may rehearse a crash.
3. Verify support inbox and store URLs. Reconcile public and studio privacy
   copies, store disclosures, data location, deletion, retention, minors and
   contact details (#455). Set budget warnings and a hard approved spend limit
   for each vendor. Review daily at launch, weekly thereafter. Confirm any
   account cost separately.
4. Identify release owner and backup, verify sandbox products and signing,
   document actual track evidence and obtain Leon's separate release decision.

## Release and incident drill · #1957

1. Record source and prior known-good artifact. Require current independent
   review, CI check, all WebKit shards and aggregate, QA, and the phone matrix.
   On a clean checkout run
   `VITE_DEV_SETTINGS=0 VITE_RELEASE=1 VITE_APP_ENV=prod npm run build`
   without provider keys, then `node scripts/e2e-release-recovery.mjs`.
   This local-only check expects the current non-commercial entry. Recheck
   the entry when commercial is enabled. Pair with `npm run e2e:analytics`
   for failed-write injection using only the intercepted client.
2. On disposable devices record the last saved season, week, result and
   resources. Force-close, update in place, reopen offline and compare.
   Try interrupted write and recovery. Never clear player data. With paid
   web, replay a stale cloud copy and verify both branches survive.
3. Start with isolated QA, then an approved limited cohort per platform,
   then expansion only after a recorded health review. For production web,
   propose a five-minute external GET of the approved origin, plus an
   isolated browser title/build check with analytics disabled. Verify
   two consecutive failures from a second network before paging. Run
   Continue privately on disposable local data. No monitor configured here.
4. On a new blocked start, confirmed loss, entitlement failure or crash
   regression hold expansion immediately. Proposed incident lead Leon or
   delegate acknowledges in 15 minutes, escalates to backup if missed and
   records scope and timestamps. Withdraw affected presentation config,
   verify offline defaults, and never change ownership, saves or simulation.
5. Before [web rollback](../deployment.md), test the previous artifact
   against copies written by the new build. If incompatible, hold and fix
   forward. After approval verify the deployed SHA and installed update
   prompt. For native, pause rollout where available and ship a compatible
   higher build after review. Already installed binaries remain in use.
6. Repeat the failing path and offline Continue. Verify alert recovery and
   support handoff, log resolution and follow-ups. Any player notice needs
   approval. A live incident drill, alert acknowledgement and staged recovery
   remain unverified.
