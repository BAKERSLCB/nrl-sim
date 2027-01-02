# Send a free iPhone build to internal TestFlight

[Run the workflow](https://github.com/BAKERSLCB/nrl-sim/actions/workflows/ios-signed.yml) · [Verified run, 2 January 2027](status/2027-01-02-ios-testflight.md) · [Launch checklist](ios-release.md) · [#1678](https://github.com/BAKERSLCB/nrl-sim/issues/1678)

**No personal Mac is needed.** GitHub builds Big Coach Rugby League on hosted macOS. The owner starts each run and separately approves signing after the unsigned checks pass. A merge, tag or branch push cannot deliver this build.

| `upload_internal` | What the owner approves |
| --- | --- |
| `false` (default) | **Sign and discard** uses real signing credentials, verifies the archive and deletes it. No upload key is required and no number is reserved at Apple. |
| `true` | **Sign and upload to TestFlight Internal Only** also sends the verified build to Apple. An existing auto-distribution group may receive it immediately after processing. |

Both choices use the free internal assets. Commerce, mock unlocks and developer controls are disabled. This workflow cannot produce a paid candidate, external beta or customer release. Use the [commercial checklist](ios-release.md#3-prepare-the-commercial-build-and-first-non-consumable) for those steps.

## Before dispatch

1. Confirm authorisation for this run and the intended audience. In [App Store Connect](https://appstoreconnect.apple.com/) select the correct provider → Big Coach Rugby League → TestFlight → iOS. Inspect internal groups and automatic distribution. Stop if the audience is unexpected.
2. Follow [the repo review rules](../AGENTS.md). Check the exact PR head, independent approval, CI and QA. Review the resulting **main** commit and verify its tree against the reviewed changes. Inspect workflow, dependency, build script and Xcode phase changes. Record the full 40-character main SHA. Stop if main moves.
3. Confirm the [protection settings](#protections-and-signing-inputs) and check for any unfinished run. Use [Build Uploads](https://developer.apple.com/help/app-store-connect/manage-builds/view-builds-and-metadata/) with all statuses. Check processing, failed and pending uploads as well as builds already testing. Choose one unused positive number above the highest used or in flight. Keep the same build on both targets. Run one request at a time.
4. The current workflow pins **1.0.0** and accepts at most 12 digits with no leading zero. A UTC timestamp from `date -u +%Y%m%d%H%M` is a candidate only. The script floor of `202612301216` predates the successful **202701021111** upload. Always check Apple again. Never reuse the proof number. Neither the workflow nor GitHub concurrency allocates a number. A marketing version change requires a reviewed update to both targets and the workflow checks.

## Run once

**Browser or phone.** In GitHub Actions → [iOS signed rehearsal](https://github.com/BAKERSLCB/nrl-sim/actions/workflows/ios-signed.yml) → **Run workflow**, choose branch `main`. Paste the reviewed full SHA into `reviewed_sha` and the confirmed number into `build`. Leave `upload_internal` unchecked for rehearsal. Tick it only for an authorised internal upload. Select **Run workflow** once.

**GitHub CLI alternative.** Use the owner's authenticated GitHub CLI in Bash instead of the browser dispatch. The prompts take public build metadata only. See [GitHub CLI dispatch options](https://cli.github.com/manual/gh_workflow_run). Enter exactly `false` for rehearsal or `true` for delivery. This example rejects the known used number and earlier numbers. It cannot check Apple for later ones.

```bash
(
  set -eu
  repo=BAKERSLCB/nrl-sim
  test "$(gh api user --jq .login)" = "${repo%/*}"
  read -r -p 'Reviewed main SHA: ' reviewed_sha
  read -r -p 'Confirmed unused build: ' build
  read -r -p 'Upload to internal TestFlight (true or false): ' upload_internal
  [[ "$reviewed_sha" =~ ^[0-9a-f]{40}$ ]]
  [[ "$build" =~ ^[1-9][0-9]{11}$ ]] && (( build > 202701021111 )) || exit 1
  [[ "$upload_internal" == true || "$upload_internal" == false ]]
  test "$reviewed_sha" = "$(gh api "repos/$repo/commits/main" --jq .sha)"
  gh workflow run ios-signed.yml --repo "$repo" --ref main \
    -f reviewed_sha="$reviewed_sha" -f build="$build" \
    -f upload_internal="$upload_internal"
)
```

If the CLI gives no link, find the existing request in Actions or use this read-only command. Match the start time, SHA and intended job. Never dispatch a second time just to get a link.

```sh
gh run list --repo BAKERSLCB/nrl-sim --workflow ios-signed.yml --branch main \
  --event workflow_dispatch --limit 5 --json databaseId,createdAt,headSha,status,url
```

## Approve and verify

1. Open the specific run. Confirm the workflow, actor, protected main SHA, build number and intended signing job. Wait for **policy** and **unsigned / archive** to pass. Inspect toolchain, free-mode, app/widget, browser and Python results. The [unsigned workflow](../.github/workflows/ios-unsigned.yml) signs nothing.
2. **Owner action required every time.** At [Review deployments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments), select only `ios-signing` for this run. Verify **Sign and discard** or **Sign and upload to TestFlight Internal Only** matches the request, then choose **Approve and deploy**. Reject unexpected requests. The button lets this job use its environment. It does not submit to App Review.
3. A fresh runner checks the actual approval and rebuilds with [the locked preparation script](../scripts/ios/prepare-signing.sh) and `npm run build:ios:internal`. [The signer](../scripts/ios/sign_archive.py) uses a temporary keychain and manually signs the Release app and embedded widget. It checks the signatures, profile bytes, certificate, identifiers, App Group, version/build, URL scheme, Live Activities flag, assets and required reasons. The archive stays on the disposable runner.
4. For delivery, the signer rechecks approval and current main. It uses `xcodebuild -exportArchive` with `method=app-store-connect`, `destination=upload`, both manual profiles, `testFlightInternalTestingOnly=true` and `manageAppVersionAndBuildNumber=false`. The team API key authenticates the export. Check for **Upload command succeeded** and the final archive pass. Rehearsal ends at archive verification.
5. Match the app, version and build in Apple. Check upload **Complete**, successful processing, errors, warnings and any compliance questions. Verify the [Internal indicator](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/) or API `processingState=VALID` and [`buildAudienceType=INTERNAL_ONLY`](https://developer.apple.com/documentation/appstoreconnectapi/buildaudiencetype). Group membership alone cannot establish the audience. Check **Testing** for the intended group. Confirm installation and launch on the [actual iPhone](ios-release.md#device-checks) separately.
6. Record public SHA, run link, toolchain, build number, timestamp, audience and redacted results. Keep private portal evidence out of Git.

## Protections and signing inputs

Settings verified for the January proof. Recheck before use. The [workflow](../.github/workflows/ios-signed.yml) and [policy script](../scripts/ios/signing_gate.py) enforce the owner, first dispatch attempt, protected current main, environment policy and approval. They do not independently inspect every branch rule or prove review quality.

- **Main** requires a PR and GitHub Actions `check` and `webkit`, with zero mandatory GitHub peer approvals. No administrator bypass, force pushes or deletion. Independent review and QA still apply.
- **Environment** `ios-signing` allows only branch `main`, no tags or wildcards. The owner is the sole required reviewer and can approve their own dispatch. Keep bypass disabled. Check the requesting workflow each time. The environment is branch-scoped and the rebuild shares a machine with signing. Review all code that could execute there.
- Use only protected **environment secrets**. No repository secrets, workflow inputs, public converters, attachments, chat or client-side variables for private material. Leave debugging off. The five signing inputs are used in both modes. The three App Store Connect inputs are supplied only for delivery.

| Environment secret | Purpose |
| --- | --- |
| `IOS_TEAM_ID` | Paid Apple Developer team for both targets |
| `IOS_P12_BASE64` | Password-protected Apple Distribution identity with its matching private key |
| `IOS_P12_PASSWORD` | Password for that identity |
| `IOS_APP_PROFILE_BASE64` | App Store Connect distribution profile for `au.straightcooked.bigrugbycoach` |
| `IOS_WIDGET_PROFILE_BASE64` | Separate distribution profile for `au.straightcooked.bigrugbycoach.widgets` |
| `ASC_ISSUER_ID` | Issuer UUID for the correct App Store Connect provider, distinct from the signing team ID |
| `ASC_KEY_ID` | Identifier of that provider's Developer-role team API key |
| `ASC_P8_BASE64` | Matching private API key file for Xcode upload |

Both explicit IDs need **App Groups** with `group.au.straightcooked.bigrugbycoach`. Use distinct unexpired [App Store Connect profiles](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/) for the same single distribution certificate, without device lists or debug entitlements. See [Debug and Release identities](ios-release.md#2-build-a-free-internal-testflight-candidate). The [team API key](https://developer.apple.com/help/app-store-connect/get-started/app-store-connect-api/) is role-limited but covers all apps on its team. Keep it separate from RevenueCat purchase credentials.

## Rotation and recovery

- **Owner maintenance.** Check membership, certificate and both profile expiry dates before a run. Pause dispatches during rotation. Keep encrypted backups in owner custody. A certificate alone cannot sign. Replace an expiring identity with its matching private key and password, regenerate both profiles for the replacement certificate and update the set together. Renew an expiring profile against the current certificate if it is still valid. Recheck both App Groups.
- **API key rotation.** Verify the provider, role and issuer. Replace the matching key ID and private key together. Transfer file inputs as single-line Base64 through a trusted private secret-entry channel. Check the [GitHub secret size limit](https://docs.github.com/en/actions/reference/limits). Base64 is reversible. Never log or print it. Remove transient copies. A sign-only rehearsal checks signing material but cannot test API access. Verify a planned replacement before retiring the old key. If exposure is suspected, stop runs, notify the owner, revoke the affected credential promptly and check dependent apps and profiles before resuming.
- **Gate or signing failure.** Check the failing job and step, first attempt, current SHA, protection, owner review, toolchain, identity, matching profiles and secret names privately. Do not weaken rules or turn on verbose credential logging. A queued job can take time to acquire a runner. If the log reaches **Starting internal upload**, use the reconciliation steps below.
- **Uncertain upload.** If upload started or logs are incomplete, check Apple Build Uploads first, even if GitHub failed. Wait for processing. If already received, investigate the existing build. If the audience is wrong, stop distribution and escalate to the owner. If delivery failed, resolve the cause before selecting a new higher number. Never retry blindly. GitHub **Re-run jobs** is rejected. A replacement needs a fresh authorised dispatch and approval.

### Replacing a distribution identity

Only for an authorised replacement. First check existing consumers. Do not revoke a working identity to free a slot. Apple documents [creating a signing request](https://developer.apple.com/help/account/certificates/create-a-certificate-signing-request/). With local OpenSSL, use a new private directory outside Git and synced storage. Keep private keys encrypted and use strong, unique passwords at the prompts.

```sh
umask 077
openssl req -new -newkey rsa:2048 -sha256 -keyout distribution.key -out distribution.certSigningRequest
```

The Account Holder or Admin submits **only the CSR** to Apple Developer → Certificates → Apple Distribution. Save the returned DER certificate as `distribution.cer` in the same private working directory.

```sh
openssl x509 -inform DER -in distribution.cer -out distribution.pem
openssl pkcs12 -export -inkey distribution.key -in distribution.pem -out distribution.p12
```

Keep the resulting identity private. Update both profiles and the signing inputs as described above. This maintenance procedure is separate from the routine build.
