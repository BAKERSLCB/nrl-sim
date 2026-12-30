# Native full-career purchase · test checklist

[Launch blocker #1961](https://github.com/ch-leon/nrl-sim/issues/1961) ·
[Leon’s decision, 27 December 2026, #1959](https://github.com/ch-leon/nrl-sim/issues/1959)

**Leon made this the top priority on 30 December 2026.** The code is in. Nothing
sells until the products and keys below exist. The Australian consumer price is
A$9.99 once per platform. The finals and Round 1 with your own club are free.
A Week 2 advance shows the offer. Unlocking keeps that club. No subscription, second tier, account,
cross-buy, paid random rewards or external checkout link on native. Restoring
ownership does not download careers. [Paid web and cloud saves](https://github.com/ch-leon/nrl-sim/issues/1679)
are separate. Under [Leon’s updated #835 decision](https://github.com/ch-leon/nrl-sim/issues/835),
a former tester keeps the save, not a purchase. Continue on an existing free
League career shows the offer before play. Close it to return to the slot menu
and export the original. Restore or buy, then continue the same save. Only a
private QA build honours the old slot and name rule. Classic retirement and
original recovery are unchanged.

## Shared access check

For paid continuation, accept only a standard unlock for exactly one platform.
On native that answer comes from the verified RevenueCat provider for the
installed store. On web it comes from the current server-verified web account
([#1971](https://github.com/ch-leon/nrl-sim/pull/1971)). The web account pilot
also disables private tester grants on localhost. A missing or invalid session,
a different account without ownership, or a mixed-platform answer keeps
the career locked. This check cannot grant access to cloud saves.

## Owner checklist

1. In [RevenueCat](https://app.revenuecat.com/), find the existing project and
   check its team, apps, API keys, active offerings and products. Confirm access
   to edit the catalog and view sandbox customers. If there is no match, stop
   and confirm ownership with Leon before creating anything. Do not change the
   current offering of a live app. Use an isolated test configuration.
2. Compare Apps & providers with [Play Console](https://play.google.com/console/)
   and [App Store Connect](https://appstoreconnect.apple.com/). Check the signed
   artifact as well. Gradle specifies `au.straightcooked.bigrugbycoach` and adds
   `.test` to debug. Xcode's Release configuration names `au.straightcooked.bigrugbycoach` and
   Debug keeps a separate test ID ([iPhone release](../ios-release.md)). **Remote project,
   identifiers, roles, agreements and products are unverified.**
3. Confirm this proposed catalog with Leon. Reuse existing identifiers when
   possible. Set the corresponding product ID at build time. Align any different
   entitlement or offering names in `src/commercial/revenuecat.ts` before testing.

| Environment | One-time product ID | Only entitlement granted | Public SDK key prefix |
|---|---|---|---|
| RevenueCat Test Store | `career_lifetime_test` | `full_career_test` | `test_` |
| App Store sandbox | `career_lifetime_ios` | `full_career_ios` | `appl_` |
| Google Play licence test | `career_lifetime_android` | `full_career_android` | `goog_` |

4. **Start with [Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store).**
   Under Apps & providers → Test configuration, reuse the project’s Test Store.
   In Product catalog → Products set up the test lifetime product. Attach it
   to its test entitlement. Under Offerings set the test build's current offering
   to `career` with a single **Lifetime** package (`$rc_lifetime`). Map the
   corresponding product for each app in that package as it becomes available.
   No subscription, web product or alternative tier. Use the Test Store public
   key from Project settings → API keys in a debug build only. Verify success,
   failure and cancel in the simulated sheet and check sandbox CustomerInfo.
   This cannot establish store pricing, real restoration or signed distribution.
5. **Apple.** Confirm paid team access, Paid Apps Agreement, tax, banking,
   app record, sandbox tester and product permissions. Only on the paid target,
   enable In-App Purchase in Xcode and confirm provisioning. In App Store Connect
   add or verify a non-consumable with the approved identifier, localization,
   availability and Australian price. Set up the [in-app purchase key](https://www.revenuecat.com/docs/service-credentials/itunesconnect-app-specific-shared-secret/in-app-purchase-key-configuration)
   directly in RevenueCat, including issuer and key ID. Check any App Store
   Connect API key needed for import, credentials status and server notifications.
   Use a signed development sandbox or TestFlight with no local StoreKit file.
6. **Google.** Confirm developer verification, merchant profile, agreements,
   tax, banking, package and tester access. In Monetize → Products configure one
   [one-time product](https://www.revenuecat.com/docs/getting-started/entitlements/android-products)
   with a buy option and approved AU price. **Mark it non-consumable in
   RevenueCat** or Play may allow repeat purchases. HybridCommon 22.2.1 maps
   every Play INAPP to CONSUMABLE in JavaScript. Verify the dashboard separately.
   Enable the Play Developer API and Pub/Sub. Grant the [service account](https://www.revenuecat.com/docs/service-credentials/creating-play-service-credentials)
   the documented app, financial data and order permissions. Upload its JSON
   directly to RevenueCat, validate credentials and check real-time notifications.
   Use an opted-in internal tester who is also a licence tester.
7. Import or match both real products, check the table and one-to-one entitlement
   attachments. Check Project settings → General → Handling multiple app user IDs,
   including any sandbox override. RevenueCat [aliases anonymous IDs on restore](https://www.revenuecat.com/docs/projects/restore-behavior).
   Retain anonymous SDK IDs. No login, custom ID, automatic restore or project-wide
   transfer-policy change. Test the same store account, another account and
   another platform independently.
8. Confirm A$9.99 in both Australian checkout sheets, local labels elsewhere,
   tax treatment and net proceeds after fees. **No published price edits,
   charges, uploads, submission, release or live switch without separate approval.**

## Private build

Use Node 22 and `npm ci`. [Capacitor Purchases](https://www.revenuecat.com/docs/getting-started/installation/capacitor)
is pinned in the lockfile. Capacitor sync links Gradle and SwiftPM. Do not add
another iOS Purchases package. Use an isolated checkout with no deployment
credentials. Set these environment variables only for the selected Vite build.

| Name | Value |
|---|---|
| `VITE_COMMERCIAL` | `1` in this test build only |
| `NRL_RC_MODE` | `test-store` first, then `sandbox` on a verified store test track. `live` only for a [release](#release-build) |
| `NRL_RC_APP_ID` | Exact installed ID, including `.test` or `.dev` only for Test Store |
| `NRL_RC_PRODUCT_ID` | Confirmed product for that environment |
| `NRL_RC_PUBLIC_KEY` | Corresponding **public** app SDK key supplied by the owner |

Never put server API secrets, service accounts, signing files or private keys
in source, chat, Vite variables, logs or CI artifacts. Do not use a `VITE_RC_*`
prefix. Leave `VITE_RELEASE`, `VITE_APP_ENV` and `NRL_CLOSED_TEST` unset for
this local test. Build one target at a time because both share `dist/`.

- Android uses `npm run build:android && npx cap sync android`. For Test Store
  use `./android/gradlew -p android assembleDebug` and the debug package.
- iOS uses `npm run build:ios && npx cap sync ios`. Resolve SwiftPM in Xcode.
  First use the Debug simulator. Do not put the Test Store key in Release.
- For native sandbox repeat with the store-specific key and signed ID. **An
  SDK key does not force sandbox billing.** Confirm the Apple sandbox prompt
  or Google test payment method before proceeding. Cancel if unclear.
  Never use a real payment method. The app accepts only sandbox answers.
- Ordinary builds leave the feature off. Local dev, the developer demo, browser
  CI and explicit `android-test` / `ios-test` demo builds use a local mock.
  Never distribute those as store builds. The Vite build stamps the selected
  mode. Gradle preReleaseBuild and the Xcode app target’s release/archive phase
  check the synced assets for a missing stamp, a private demo, Test Store mode
  or an embedded Test Store key. A sandbox build is for controlled testers only.
  To stop a test, remove test variables, rebuild and re-sync. Preserve app data.

## Release build

`NRL_RC_MODE=live` with `VITE_RELEASE=1` and the store's own public key makes the build
the public gets. Each needs the other: a paid release cannot carry a test store, and a
test build cannot carry `live`. Prove this build on a phone before submitting it.

- **iPhone.** On the Mac, set `NRL_RC_PRODUCT_ID` and `NRL_RC_PUBLIC_KEY`, then run
  `npm run testflight -- --paid`. TestFlight never charges.
  That upload is for internal testing only. The App Store submission needs its own upload.
- **Android.** Set the repository variables `NRL_RC_PRODUCT_ID_ANDROID` and
  `NRL_RC_PUBLIC_KEY_ANDROID` (the public `goog_` key, not a secret). Run Actions →
  Android release bundle (Play) with **paid_test** and a version code. **Google charges
  anyone on a test track who isn't a [licence tester](https://developer.android.com/google/play/billing/test).**
  Keep the tester list and the licence list the same.

Asking for either build uploads or publishes nothing to the public. A `vX.Y.Z` tag still
stops before signing, so it can't ship the whole game free.
App Review also buys through the sandbox, so `live` accepts a sandbox purchase and records
it as `test`, never as a sale. A tester who bought free in TestFlight can stay unlocked
after updating to the public app. RevenueCat's sandbox access setting controls that.

An Australian price other than A$9.99 hides Buy. Change `priceFor` in
`src/commercial/revenuecat.ts` before any discount or price change.

## What to verify on each build

Record commit SHA, version/build, OS and physical device, installed ID, storefront,
mode, package/product/entitlement, localized label, time and sanitized sandbox
transaction reference in the private QA record. Keep receipts and account details
out of the PR. Use disposable saves for reinstall and separate clean profiles for
each case. Check both the app and dashboard. A browser mock cannot pass these rows.

| Test | Expected | Test Store | Signed iPhone | Physical Android |
|---|---|---|---|---|
| Fresh guest, finals and free Round 1 | No early offer. A Week 2 advance shows one local price. Not now and reload preserve the save. | Pending | Pending | Pending |
| Cancel, error, missing SKU, offline, price change | No unlock or silent substitution. Retry price or restore. Verify same club, money, roster, facility and week. | Pending | Pending | Pending |
| Pending approval, duplicate taps, background and resume | One request. Stay gated until verified. Check Ask to Buy and slow Play test cards where available. | Simulated cases only | Pending | Pending |
| Successful purchase | Same club opens and advances. Check AU price and a second region on real stores. | Pending | Pending | Pending |
| Returning owner and offline cold start | Native customer cache keeps access. No second payment. Test upgrade from an existing save. | Pending | Pending | Pending |
| Reinstall, then user-initiated Restore | Same account restores access only. Empty and failed checks differ. Other store does not grant access. | Limited simulation | Pending | Pending |
| Existing free save on a paid update | Continue shows the offer and leaves the save alone. **Export original** opens the share sheet and the shared file imports again. | Pending | Pending | Pending |
| Refund or revocation | Fresh verified answer re-locks the gate and preserves the career. Buy works again. If it stays off, RevenueCat still lists the refunded payment and `accept` needs to allow for that. | Pending | Pending | Pending |

At boot, on foreground and on reconnect, read SDK customer information. A
[trusted response](https://www.revenuecat.com/docs/customers/trusted-entitlements)
must match the configured SKU, active lifetime entitlement, environment and
store. Do not import JS ownership caches. A separate local marker scoped to
the app, mode and product pauses repeat purchases while a payment is pending
or interrupted. It cannot unlock anything. On reopen, recheck ownership and
use Restore. An empty restore cannot clear a pending payment. Only if the store
has confirmed a decline, use **Store confirmed decline** to check again.
A new purchase still needs a separate tap after a clean result.
If a payment is recorded without access, contact support instead. Check real
offline and background behaviour, including an anonymous reinstall.

## Optional gifts · proposal only

A future Settings → Support ID action could fetch the SDK’s current anonymous
App User ID on demand, explain what it identifies, and offer an explicit Copy
button. The player chooses whether to share it privately with support. Do not
auto-send it or include it in analytics, screenshots, save exports or crash logs.
The ID is not proof of payment. An owner-issued promotional grant would follow
that identity and may disappear on anonymous reinstall. The current strict
store validator deliberately ignores promotional entitlements. No grant, custom
code path or Settings data collection is included here.

For durable one-time gifts, first confirm availability, redemption and same-store
restore using [Apple offer codes](https://developer.apple.com/news?id=gf6mgrs6)
or [Google Play promotions](https://support.google.com/googleplay/android-developer/answer/6321495).
Any gift needs separate owner action.

## Privacy and evidence

Verify actual network traffic, SDK privacy manifests, Apple privacy answers,
Play Data safety and player disclosures with [#455](https://github.com/ch-leon/nrl-sim/issues/455).
The SDK needs an anonymous purchase identity and store transaction data.
Diagnostics are disabled and automatic device identifier collection is turned
off. Check retention, deletion, minors, support and consent disclosures.
Analytics uses existing outcome codes only. No real revenue is reported here.
Keep [#1952](https://github.com/ch-leon/nrl-sim/issues/1952) alert routing separate.

Local checks: `npx vitest run tests/commercial tests/prologue`,
`node scripts/e2e-revenuecat.mjs` (Chromium, real JS plugin with an intercepted
bridge, empty key), and `npm run e2e:webkit -- --prologue-only` (local stub).
