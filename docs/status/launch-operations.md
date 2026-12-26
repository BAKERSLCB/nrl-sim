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
| P0 | #1953 · #1960 | 608493c9 includes the synchronous League failure fix. 198 targeted tests at a1f36f17 | Verify #1961 native events separately, consent withdrawal, EU delivery and alert acknowledgement |
| P0 | #1954 · #1962 | 4305f416 includes retry and settled results. Failed New then Continue at 661e67bf preserved firsts | Verify dashboard filters and build labels on each authorised test surface |
| P0 | #1958 · #1963 | 8f88dfa9 both Settings paths and draft preview | Check mailbox receipt, reply, native handoff and #455 |
| P0 | #1957 · #1964 | 0efbec40 cached web Continue and Squad | Test in-place device upgrade, save compatibility, monitoring and recovery |
| P1 | #1955 · #1965 | 1fb87a5c stale and changed cards withdrawn locally | #449 and #451 required for launch, test audiences only. Validate withdrawal before #452 or #453 |
| P1 | #1956 · #1966 | d4f4f3e3 invalid cooldowns skipped with simulated adapters | Verify idle saved report exit, native bridge and signed devices |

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
  Verify queued opt-out with Android preflight. Confirm iOS scope and the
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
