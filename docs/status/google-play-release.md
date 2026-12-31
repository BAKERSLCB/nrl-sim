# Google Play launch check · #1677

**Hold production.** Checked 27 December 2026 Australian time. Alpha 9
(0.1.0, code 9) was confirmed live on 20 December at 21:50 UTC,
[run 50629971637](https://github.com/ch-leon/nrl-sim/actions/runs/50629971637),
commit `cc476c4a8b5285487bbcadd06eb5017a578da8b1`. Current tester count,
physical updates and production access remain unverified.

## Build checks

- [x] The [Play workflow](../../.github/workflows/android-aab.yml) sets release
  flags. Tags and non-closed dispatches stop before signing. #1959 and #1961
  require verified production billing before enabling public distribution.
  [Reproduce the local checks](../android-test-build.md#play-store-bundle-closed-testing).
- [x] Private `.test` APKs keep developer tools. The explicit free closed test
  disables developer controls, commerce and reporting per the 20 December
  decision. Verify its synced assets before signing. Do not promote it.
- [ ] The **paid_test** switch builds the production profile (30 December). Tags stay
  held until that build is verified on a phone. Check the production Android ID, store
  mode, public key, mapped one-time product and platform entitlement together.
  Reject Test Store, sandbox, local stub, cross-buy, absent or mismatched config.
  Prove a cold start from clean and seeded storage with no tester grants,
  overrides, Labs, test careers or five-tap entry. Preserve build and support
  details. #835 keeps prior free saves readable and gates continuation.
- [ ] Record commit, CI run, AAB hash, [upload and Play signer fingerprints](https://developer.android.com/studio/publish/app-signing),
  version above **all** uploaded codes and package `au.straightcooked.bigrugbycoach`.
  Recheck bundletool manifest, permission justifications, billing version,
  SDK Index, R8 mapping, [target API](https://support.google.com/googleplay/android-developer/answer/11926878)
  and [16 KB compatibility](https://developer.android.com/guide/practices/page-sizes)
  after adding native dependencies.

## Owner gates

- [ ] **Leon · Console.** Verify account type, identity, device and contact tasks,
  package registration and payments profile. For affected personal accounts
  created after 13 November 2023, retain proof of at least 12 actual testers
  continuously opted in for the previous 14 days at application, participation,
  feedback, fixes and retests. Record the separate [production access decision](https://support.google.com/googleplay/android-developer/answer/14151465).
- [ ] **Payments · #1961.** On Play-installed, authorised [license tester accounts](https://developer.android.com/google/play/billing/test)
  with test payment instruments, verify a single localized non-consumable
  (A$9.99 in Australia). Exercise cancel, failure, lost network, double tap,
  pending completion/cancellation, acknowledgement, refund, reconnect and
  same-account restore without recharge. Check a different account cannot
  restore. Keep redacted evidence. Restoring purchase does not restore saves.
- [ ] **Privacy · #455, #1952.** Reconcile [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
  and [privacy policy](https://support.google.com/googleplay/android-developer/answer/10144311)
  with all active versions. Verify retention, deletion, encryption, processors,
  IP-derived location, optional play stats and diagnostics (#1953, #1954),
  [purchase history and SDK identifiers](https://www.revenuecat.com/docs/platform-resources/google-platform-resources/google-plays-data-safety).
  Verify opt-out during failures. Review Android OS backup and device transfer
  separately from local saves. Do not assume uninstall erases all OS backups.
  No push planned in this profile. If included later, revisit #449, Firebase
  package, permission, denial, token removal and disclosures.
- [ ] **Leon · [App content](https://support.google.com/googleplay/android-developer/answer/9859455).**
  Recheck ads and advertising ID, health and financial forms. Check IARC
  against BIFF including optional stylised human punching, knockdowns, penalties,
  language, alcohol references and IAP. Decide the actual [audience](https://support.google.com/googleplay/android-developer/answer/9867159)
  and [Families](https://support.google.com/googleplay/android-developer/answer/9893335)
  duties separately. PG tone cannot determine the rating or age declarations.
- [ ] **Brand owner · #398.** Check [rights](https://support.google.com/googleplay/android-developer/answer/9888072)
  for title, kits, imagery, sound and promotional assets. Resolve possible name
  matches in `src/content/au.ts` before publication, preserving save IDs if
  renaming. These leads need clearance, not a presumption of infringement.
  [Cairns Cyclones](https://www.qrl.com.au/news/2019/09/05/former-hero-steve-singleton-returns-to-play-for-yarrabah/),
  [Ballarat Bushrangers](https://aaaplay.org.au/activity/reclink-footy-ballarat-bushrangers/?archive_page=1),
  [Mackay Marlins](https://www.trl.com.au/wp-content/uploads/2018-TRL-Queensland-State-Championships-Draw-2.pdf#page=2),
  [Shellharbour Scorpions](https://footballsouthcoast.com/2022/07/12/julie-porter-cup-semi-final-review/).
- [ ] **Marketing and support · #1958.** Confirm Big Coach Rugby League,
  studio identity, fiction, free demo and platform-only offer in all locales.
  Check [listing assets](https://support.google.com/googleplay/android-developer/answer/9866151),
  512×512 icon, 1024×500 graphic and current screenshots. Verify
  [privacy](https://straightcooked.com/privacy) and [support](https://straightcooked.com/support)
  without login, offline fallback, return and support@straightcooked.com inbox.

## Device and reviewer route

1. **QA · #1328 and #1708.** Update an existing Play career without uninstalling.
   Record club, slot, week, balance and result before and after. Force-stop,
   relaunch offline, Continue, play two weeks and test Back. Check a fresh
   install too. Test Pixel 8 Pro at 1× and 2×, low-memory phone, supported
   WebView floor and Android 16+ tablet. Confirm the [game orientation exception](https://developer.android.com/about/versions/16/behavior-changes-16)
   on installed builds. Check cutouts, resizing, large text, TalkBack,
   touch targets and network interruption. Attach build IDs, video and logcat.
2. **Reviewer rehearsal.** Landscape, no app account. Decline optional stats.
   Play the semi, inspect Squad and Matchday, answer the event and play or
   skip the match. Win to reach the final or leave after a loss. Follow the
   board and Mick to the Local club. Check the offer at a Week 2 advance, defer,
   Continue and restore. Supply a verified repeatable [review access route](https://support.google.com/googleplay/android-developer/answer/15748846)
   for paid areas without charging the reviewer. Hold until confirmed.
3. **Release owner · #1957.** Retain Device Catalog, [pre-launch report](https://support.google.com/googleplay/android-developer/answer/9842757)
   and [vitals](https://developer.android.com/google/play/vitals) evidence per build and device.
   Resolve crashes, ANRs and inaccessible paths. Rehearse a higher-code fix
   preserving saves. [Staged percentages](https://support.google.com/googleplay/android-developer/answer/6346149)
   apply to updates. Limit the first release to approved markets and obtain
   explicit rollout approval.
