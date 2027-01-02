# iPhone release checklist

[Launch issue #1678](https://github.com/BAKERSLCB/nrl-sim/issues/1678) · [Run an internal build](ios-signing-rehearsal.md) · [Proof and Business status, 2 January 2027](status/2027-01-02-ios-testflight.md)

Keep portal changes with the Account Holder or an authorised delegate. First inspect existing records. Reuse a confirmed match. Resolve conflicts before creating anything or uploading a build. Keep all keys, certificates, profiles, banking details, tester identities and transaction data out of Git.

## Launch priorities

**Internal delivery works. App Store launch is still blocked.** The free build has no commercial demo limit or purchase flow. The planned launch offers a free guest demo and a single A$9.99 full-career unlock in Australia, valid only on the purchasing platform. Careers stay on the device. Apple cannot promote an Internal Only upload to external testing or release.

| Order | Owner and next action | Evidence needed to finish |
| --- | --- | --- |
| 1 | Device tester — finish the [phone checks](#device-checks) on **1.0.0 (202701021111)**. The owner confirmed the update and launch. | Gameplay, save migration, offline recovery, widget, Live Activity and heat results. |
| 2 | Account Holder and Finance — finish the [paid setup](#1-confirm-signing-access-and-commercial-prerequisites). Start this in parallel with device testing. | Apple accepts the required evidence and banking details. Paid Apps Agreement shows **Active**. |
| 3 | Store and game owners — complete the [Apple unlock and RevenueCat setup](#3-prepare-the-commercial-build-and-first-non-consumable) under [#1961](https://github.com/BAKERSLCB/nrl-sim/issues/1961). | Correct offer, real Apple sandbox purchase and same-account Restore on a signed phone build. |
| 4 | App Manager and QA — finish [listing and commercial device checks](#4-sign-validate-and-test-the-commercial-candidate). | Final assets, live support and privacy links, declarations, review notes and redacted test results match the exact candidate. |
| 5 | Release owner — prepare a **new App Store-eligible upload**. Obtain explicit approval for any external beta, submission and public release. | Eligible processed build, first non-consumable included with the version, App Review approval and a separately authorised release. |

## 1. Confirm signing access and commercial prerequisites

At 12:01 AEST on 2 January the Free Apps Agreement was **Active** and the Paid Apps Agreement was **Pending User Info**. Effective dates alone do not establish activation.

- [ ] Submit the missing ABN/GST registration evidence through Apple Business and verify acceptance. Registration is confirmed separately. Apple still shows **Missing Tax Info**.
- [ ] Complete the U.S. Tax Questionnaire (**Missing Tax Info**) and add the payout bank account (none listed). Resolve remaining prompts and confirm the paid agreement becomes active.
- [ ] If distributing in the EU, complete the requested trader declaration. Confirm the intended territories first.

- [ ] **Account Holder** — In [Apple Developer](https://developer.apple.com/account/), select the correct team. Under Membership details verify active Apple Developer Program membership, expiry, legal entity and Team ID. A Personal Team test install cannot prove distribution access.
- [ ] In [App Store Connect](https://appstoreconnect.apple.com/) select the same provider. Check Users and Access for the release engineer's role and app access. Confirm current programme terms for testing. For paid distribution check that Business → Agreements → [Paid Apps Agreement](https://developer.apple.com/help/app-store-connect/manage-agreements/sign-and-update-agreements/) is active. Record statuses and dates only.
- [ ] Confirm seller, primary language, storefronts, [trader status](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/) and any region-specific requirements.

## 2. Build a free internal TestFlight candidate

Use the [GitHub Actions runbook](ios-signing-rehearsal.md) for the owner-approved Mac-free route. The [January proof](status/2027-01-02-ios-testflight.md) verified both signed Release targets, delivery and internal availability. Reuse the existing Big Coach Rugby League app record, IDs and group. No replacement records are needed.

| Configuration | App | Embedded widget | App Group | Registered URL scheme |
| --- | --- | --- | --- | --- |
| Debug | `au.com.supercooked.bigrugbycoach.dev` | `au.com.supercooked.bigrugbycoach.dev.widgets` | `group.au.com.supercooked.bigrugbycoach.dev` | `bigcoach` |
| Release | `au.straightcooked.bigrugbycoach` | `au.straightcooked.bigrugbycoach.widgets` | `group.au.straightcooked.bigrugbycoach` | `au.straightcooked.bigrugbycoach` |

The project defines the two configurations. Only the containing app registers a scheme. The extension reads the matching scheme for club and match taps. [Apple does not guarantee which app opens when two register the same scheme](https://developer.apple.com/documentation/xcode/defining-a-custom-url-scheme-for-your-app). The installs have independent local saves. Keep Debug installed and export a backup before testing. There is no automatic migration or ownership grant for testers.

### Optional local asset checks

From the repository root on the candidate commit, with Node 22 and Python 3, run the following commands. Use a clean checkout without private environment files.

```sh
git rev-parse HEAD
npm ci
npm run build:ios:internal
node scripts/ios/check-internal.mjs
```

The last command uses installed Chrome or the binary specified by `CHROMIUM_PATH`. It serves the synced assets in an isolated browser context and blocks external traffic. It simulates the App plugin's installed ID, checks a new local career and Continue, then probes the commercial URL and stored developer settings.

The internal command runs the iOS production asset build with `NRL_CLOSED_TEST=1`. Vite forces `VITE_RELEASE=1`, `VITE_DEV_SETTINGS=0`, `VITE_COMMERCIAL=0`, an empty checkout URL and no analytics key. The command also clears the RevenueCat mode, syncs iOS and checks both source privacy manifests. Expect normal free local play with no purchase, restore, mock unlock, signup or paid demo gate. Running an ordinary build and sync afterwards replaces those assets. Repeat the internal command and check immediately before archiving.

### Optional local Mac route

[The local helper](../scripts/ios/testflight.sh) requires an authorised, signed-in Mac. It uses automatic signing and a UTC-minute build number. Check current Apple numbers and possible collisions first. **`npm run testflight` uploads by default.** `npm run testflight -- --no-upload` still signs. A separately approved `--paid` test uses the [native purchase configuration](specs/native-purchases.md#release-build) and is still Internal Only. This helper is separate from GitHub Actions. Never run both for the same request.

For either route, check the Release bundle IDs, identical marketing version and build number, profile and certificate on both targets. Confirm shared group entitlements, app URL scheme, widget destination and Live Activities. Check the packaged privacy manifests for shared defaults `1C8F.1` on both targets plus file timestamps `C617.1` on App. Retain redacted results. The project defaults to version `1.0.0` and build `1`. Archives must override the build number for both targets.

### Device checks

- [x] **Owner-reported update and launch only.** At 12:25 AEST on 2 January 2027, the owner confirmed a successful TestFlight update and launch on a physical iPhone for **1.0.0 (202701021111)**. No independent device instrumentation was used.
- [ ] Verify save migration with a backed-up career. Compare progress before and after an in-place update. Test offline Continue, force-quit and relaunch. Check a fresh install separately on a disposable device or after verifying recovery. Record build, model, OS, date and results. Keep personal screenshots private.
- [ ] Play through a full match and the return to the career. Check heat and responsiveness during extended play. Test purchase and Restore separately on a [commercial candidate](#4-sign-validate-and-test-the-commercial-candidate).
- [ ] On an iPhone keep Debug and TestFlight installed with different disposable clubs. Add each club widget, start a match in each app in turn and tap the widget, lock screen and Dynamic Island where supported. Verify cold and warm opening into the same install and its own career. Check offline launch, interruption, relaunch and same-ID upgrades. TestFlight must leave Debug saves intact.

- [ ] Verify [App.getInfo()](https://capacitorjs.com/docs/apis/app#getinfo) returns the installed ID and CFBundleShortVersionString. The update check uses the AU store per #1187. The test ID skips requests. On an eligible install verify a newer matching result opens the correct listing on tap. Confirm no prompt on missing, mismatched, offline or older results. A first release may have no public result until launch. Keep this follow-up separate from archive validation.

## 3. Prepare the commercial build and first non-consumable

The [RevenueCat integration](specs/native-purchases.md) is present in source. The successful free upload used store mode `off`. Product configuration, transactions and ownership behaviour still need store proof.

- [ ] Reconcile existing records before creating anything. The proposed product `career_lifetime_ios` and entitlement `full_career_ios` require dashboard confirmation. Map the Apple non-consumable to the Lifetime package in the intended offering. Verify the paid target's In-App Purchase capability, RevenueCat store credentials, purchase key, notifications, restore/transfer policy and sandbox access. Do not reuse the signing workflow's upload key as a purchase key.
- [ ] **#1961 owner** — Verify existing Apple and RevenueCat app and product records first. For an approved new product use [Apps → app → Monetization → In-App Purchases → +](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/create-consumable-or-non-consumable-in-app-purchases/). Choose Non-Consumable, internal reference name and agreed unique product ID. Confirm it before saving because the product ID is immutable.
- [ ] Set approved territories, tax category, Australian consumer price A$9.99, localized name and description. Check the identical product ID maps to an Apple-only lifetime entitlement in the intended offering. Attach a [review screenshot and notes](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-information/) showing the exact item. Verify availability and no missing metadata. The purchase must work in [Apple's sandbox](https://developer.apple.com/help/app-review/before-submitting-for-review/configure-in-app-purchases).
- [ ] Use the [native sandbox procedure](specs/native-purchases.md#private-build) with the confirmed product, correct public SDK key and signed Release ID. Verify Apple's sandbox sheet and the matching RevenueCat transaction and entitlement. Do not make a real charge. A Test Store mock alone cannot establish this.
- [ ] Preserve local careers. A free test install or an imported save provides no automatic lifetime entitlement (#835). No game signup or cross-buy. Restore is for ownership on the same Apple Account. It cannot recover a deleted local career.

## 4. Sign, validate and test the commercial candidate

- [ ] **App Manager** — Open both support and privacy URLs on a signed-out phone. Verify live, relevant pages, an accessible in-app privacy link, working support mailbox and review contact. Obtain sign-off on the [privacy draft](../public/privacy.html). Reconcile App Privacy answers, consent and age handling with actual data flows from saves, purchase SDKs, diagnostics, analytics and any push services. Check minors' privacy and tracking requirements against the shipping configuration.
- [ ] Verify rights for fictional teams, marks, player likenesses, audio and imagery. Answer the age-rating questionnaire from actual BIFF frequency and intensity, language and gambling references. Confirm the current export compliance answer against the shipping binary and SDKs. The [project plist](../ios/App/App/Info.plist) declares no non-exempt encryption.
- [ ] Check name, description, category, localisations and screenshots in each required iPhone size. Use actual gameplay from the candidate. Explain the free guest demo and the paid continuation. Remove placeholder links and controls. Verify text size, contrast, VoiceOver navigation where supported, safe areas and touch targets on the device.

- [ ] **Release engineer** — Confirm the commercial integration on the candidate commit before preparing its assets. Use the approved commercial release configuration from #1961 with Developer Settings disabled and no test purchase provider. The free internal command above disables commerce. Keep the synced files with the exact commit and build configuration. The current GitHub workflow always builds free and can upload only to internal testing. A paid, App Store-eligible delivery path still needs separate implementation or an authorised Xcode distribution run.
- [ ] Select the same paid team in Signing & Capabilities on both targets. Check the resolved distribution certificates and [App Store profiles](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/) for both IDs using automatic or manual signing. Match marketing versions and increase both build numbers together.
- [ ] Check [current upload minimums](https://developer.apple.com/news/upcoming-requirements/) and [upcoming changes](https://developer.apple.com/app-store/submitting/). Archive the App scheme, Release configuration, generic iOS device. Use [Organizer → Validate App](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases). Inspect the embedded extension, signing, privacy report, required reasons, SDK signatures, export answers and symbol files. Keep the validation result with the Xcode/SDK version and archive ID. A processed App Store Connect build requires a separately authorised upload.
- [ ] **Device QA** — Use the same signed build on a short and a recent iPhone. Record models, OS versions, build, date and redacted results. Verify both landscape directions, offline launch and Continue, save recovery after interruption, same-ID upgrade, widget refresh, Live Activity, support and privacy navigation. Use [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/) if appropriate. No beta approval substitutes for release review.
- [ ] As a fresh guest, finish the finals, build the club, sign players and play Round 1 for free. Verify the saved result appears before the Week 2 advance shows the offer. Choose Not now, reload and resume the same career. Verify the storefront price, cancellation, a pending transaction, network loss and retry, a successful purchase, duplicate taps, offline ownership, refunds, revocation and same-account Restore on a second phone or disposable reinstall. Verify a different account cannot inherit ownership. Preserve the original career before any reinstall.
- [ ] **App Manager** — Provide review contact details and a reproducible path from fresh launch through the free finals and Round 1 to the Week 2 offer, including how to dismiss it, resume the career and find Restore. Test these notes on the actual candidate without signing into a game account. Include a path for returning testers to back up a local save before purchase or Restore.

### Submission and release

- [ ] Use a new higher build number and a reviewed commercial configuration. Confirm the processed upload is [App Store eligible](https://developer.apple.com/documentation/appstoreconnectapi/buildaudiencetype). Never try to promote **202701021111** or another Internal Only build by changing its group. External TestFlight is optional and requires separate approval and any applicable beta review.
- [ ] With explicit submission approval, select that eligible build and include the first non-consumable [in the same submission as the app version](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/). Resolve any App Review issues. Choose manual release to retain the publication decision. Only publish after approval from Apple **and** explicit owner authorisation for the public release.
