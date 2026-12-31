# iPhone release checklist

[Launch issue #1678](https://github.com/ch-leon/nrl-sim/issues/1678) · Updated 29 December 2026 (Australia)

Keep portal changes with the Account Holder or an authorised delegate. First inspect existing records. Reuse a confirmed match. Resolve conflicts before creating anything or uploading a build. Keep all keys, certificates, profiles, banking details, tester identities and transaction data out of Git.

## 1. Confirm signing access and commercial prerequisites

- [ ] **Account Holder** — In [Apple Developer](https://developer.apple.com/account/), select the correct team. Under Membership details verify active Apple Developer Program membership, expiry, legal entity and Team ID. A Personal Team test install cannot prove distribution access.
- [ ] In [App Store Connect](https://appstoreconnect.apple.com/) select the same provider. Check Users and Access for the release engineer's role and app access. Confirm current programme terms for testing. For paid distribution check that Business → Agreements → [Paid Apps Agreement](https://developer.apple.com/help/app-store-connect/manage-agreements/sign-and-update-agreements/) is active. Resolve tax and banking requirements with Finance. Record statuses and dates only.
- [ ] Confirm seller, primary language, storefronts, [trader status](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/) and any region-specific requirements.

## 2. Build a free internal TestFlight candidate

Leon confirmed the two registered IDs, the group attached to both and the App Store Connect record for **Big Coach Rugby League** on 29 December 2026. This is owner confirmation. Check the actual signing results below. Do not create replacement records.

| Configuration | App | Embedded widget | App Group | Registered URL scheme |
| --- | --- | --- | --- | --- |
| Debug | `au.com.supercooked.bigrugbycoach.dev` | `au.com.supercooked.bigrugbycoach.dev.widgets` | `group.au.com.supercooked.bigrugbycoach.dev` | `bigcoach` |
| Release | `au.straightcooked.bigrugbycoach` | `au.straightcooked.bigrugbycoach.widgets` | `group.au.straightcooked.bigrugbycoach` | `au.straightcooked.bigrugbycoach` |

The project defines the two configurations. Only the containing app registers a scheme. The extension reads the matching scheme for club and match taps. [Apple does not guarantee which app opens when two register the same scheme](https://developer.apple.com/documentation/xcode/defining-a-custom-url-scheme-for-your-app). The installs have independent local saves. Keep Debug installed and export a backup before testing. There is no automatic migration or ownership grant for testers.

### Prepare the synced assets

From the repository root on the candidate commit, with Node 22 and Python 3, run the following commands. Use a clean checkout without private environment files.

```sh
git rev-parse HEAD
npm ci
npm run build:ios:internal
node scripts/ios/check-internal.mjs
```

The last command uses installed Chrome or the binary specified by `CHROMIUM_PATH`. It serves the synced assets in an isolated browser context and blocks external traffic. It simulates the App plugin's installed ID, checks a new local career and Continue, then probes the commercial URL and stored developer settings.

The internal command runs the iOS production asset build with `NRL_CLOSED_TEST=1`. Vite forces `VITE_RELEASE=1`, `VITE_DEV_SETTINGS=0`, `VITE_COMMERCIAL=0`, an empty checkout URL and no analytics key. The command also clears the RevenueCat mode, syncs iOS and checks both source privacy manifests. Expect normal free local play with no purchase, restore, mock unlock, signup or paid demo gate. Running an ordinary build and sync afterwards replaces those assets. Repeat the internal command and check immediately before archiving.

### Upload with one command

`npm run testflight` does the build, archive, checks and upload for a clean commit, on the Mac where Xcode is signed in to the paid team. `npm run testflight -- --no-upload` stops before the upload. `--paid` builds the [real store purchase](specs/native-purchases.md#release-build) instead of the free app. It marks the build **internal testing only**, takes the team from Xcode (or `BIGCOACH_TEAM_ID`), and uses the UTC time as the build number on both targets. TestFlight builds stop working after 90 days. The steps below are the same thing by hand.

### Archive on the authorised Mac

- [ ] Open `npx --no-install cap open ios`. In Xcode select **App**, a generic iOS device and **Release** for Archive. Verify the correct paid team, automatic signing and App Groups on **App** and **BigCoachWidgets**. Keep the team and signing material local. Stop if either target lacks the matching profile or if Xcode proposes a new ID.
- [ ] Both targets currently declare version `1.0.0` and build `1`. Verify the intended version and next unused build in App Store Connect. Set the same marketing version and build number on both targets. Increment both for a replacement. A web commit label is separate from these two values.
- [ ] Use **Product → Archive** or the following local command once signing has been configured. Choose an unused output path.

```sh
archive="$HOME/BigCoach-$(git rev-parse --short HEAD).xcarchive"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" archive
python3 scripts/ios/check-privacy.py "$archive"
app="$archive/Products/Applications/App.app"
widget="$app/PlugIns/BigCoachWidgets.appex"
for target in "$app" "$widget"; do
  codesign --verify --strict "$target"
  codesign -d --entitlements :- "$target"
  plutil -p "$target/Info.plist"
done
```

- [ ] Match both identifiers, versions, build numbers, signed App Group entitlements and both `BigCoachAppGroup` entries to Release. Verify the app's sole `CFBundleURLSchemes` value matches the extension's `BigCoachURLScheme`, and `NSSupportsLiveActivities` is true. Check the embedded widget, privacy report, SDK signatures and Organizer validation. The checker covers shared defaults `1C8F.1` on both plus file timestamps `C617.1` on App. Save redacted evidence by commit and build.
- [ ] Stop before any upload. If separately authorised later, choose **Distribute App → TestFlight Internal Only**. [Apple limits these builds to internal groups](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers). Confirm the processed build shows **Internal**. Check group access and automatic distribution before sharing. A separate build is required for external testers or customers.
- [ ] On an iPhone keep both installs with different disposable clubs. Add each club widget, start a match in each app in turn and tap the widget, lock screen and Dynamic Island where supported. Verify cold and warm opening into the same install and its own career. Check offline launch, interruption, relaunch and same-ID upgrades. TestFlight must leave Debug saves intact.

- [ ] Verify [App.getInfo()](https://capacitorjs.com/docs/apis/app#getinfo) returns the installed ID and CFBundleShortVersionString. The update check uses the AU store per #1187. The test ID skips requests. On an eligible install verify a newer matching result opens the correct listing on tap. Confirm no prompt on missing, mismatched, offline or older results. A first release may have no public result until launch. Keep this follow-up separate from archive validation.

## 3. Prepare the commercial build and first non-consumable

Resolve GST evidence with Finance for paid distribution. Keep sandbox transactions and App Review separate from the free internal test.

- [ ] **#1961 owner** — Verify existing Apple and RevenueCat app and product records first. For an approved new product use [Apps → app → Monetization → In-App Purchases → +](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/create-consumable-or-non-consumable-in-app-purchases/). Choose Non-Consumable, internal reference name and agreed unique product ID. Confirm it before saving because the product ID is immutable.
- [ ] Set approved territories, tax category, Australian consumer price A$9.99, localized name and description. Check the identical product ID maps to an Apple-only lifetime entitlement in the intended offering. Attach a [review screenshot and notes](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-information/) showing the exact item. Verify availability and no missing metadata. The purchase must work in [Apple's sandbox](https://developer.apple.com/help/app-review/before-submitting-for-review/configure-in-app-purchases).
- [ ] Preserve local careers. A free test install or an imported save provides no automatic lifetime entitlement (#835). No game signup or cross-buy. Restore is for ownership on the same Apple Account. It cannot recover a deleted local career.

## 4. Sign, validate and test the commercial candidate

- [ ] **Release engineer** — Confirm the commercial integration on the candidate commit before preparing its assets. Use the approved commercial release configuration from #1961 with Developer Settings disabled and no test purchase provider. The free internal command above disables commerce. Keep the synced files with the exact commit and build configuration. The default test-build command alone is insufficient evidence.
- [ ] Select the same paid team in Signing & Capabilities on both targets. Check the resolved distribution certificates and [App Store profiles](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/) for both IDs using automatic or manual signing. Match marketing versions and increase both build numbers together.
- [ ] Check [current upload minimums](https://developer.apple.com/news/upcoming-requirements/) and [upcoming changes](https://developer.apple.com/app-store/submitting/). Archive the App scheme, Release configuration, generic iOS device. Use [Organizer → Validate App](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases). Inspect the embedded extension, signing, privacy report, required reasons, SDK signatures, export answers and symbol files. Keep the validation result with the Xcode/SDK version and archive ID. A processed App Store Connect build requires a separately authorised upload.
- [ ] **Device QA** — Use the same signed build on a short and a recent iPhone. Record models, OS versions, build, date and redacted results. Verify both landscape directions, offline launch and Continue, save recovery after interruption, same-ID upgrade, widget refresh, Live Activity, support and privacy navigation. Use [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/) if appropriate. No beta approval substitutes for release review.
- [ ] Verify the guest finals, build and signing, dismiss and resume, store-localized price, cancellation, pending transaction, retry, successful purchase, duplicate tap, offline owner, refund, revocation and same-account restore on a second phone or disposable reinstall. Verify a different account cannot inherit ownership. Preserve the original career before any reinstall.
- [ ] **App Manager** — Match disclosures, current rating answers including BIFF, rights, screenshots and in-app purchase labels to that build. Provide review contact and exact paths to the offer and Restore. Retest those steps without a game login. Confirm the first non-consumable and new app version are [in the same submission](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/). Stop for release authorisation before submission or publication.
