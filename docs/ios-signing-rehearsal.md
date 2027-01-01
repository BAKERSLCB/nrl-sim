# Internal iOS signing rehearsal

Stage two of [#1678](https://github.com/BAKERSLCB/nrl-sim/issues/1678) ends with a verified archive on a disposable runner. No export, artifact, install, distribution, Apple account login or upload. Keep signing disabled until separately authorised. The branch smoke run can only read public policy and exercise the unsigned build and fixtures.

## Before enabling the workflow

1. Confirm the correct team and current membership in [Developer](https://developer.apple.com/account/). Check the existing Big Coach Rugby League app under [App Store Connect](https://appstoreconnect.apple.com/) → TestFlight → iOS → [Build Uploads](https://developer.apple.com/help/app-store-connect/manage-builds/view-builds-and-metadata/). [#2143](https://github.com/BAKERSLCB/nrl-sim/pull/2143) records an upload of 1.0.0 (202612291040). Confirm processing, any subsequent builds and the next unused higher number. Rehearsal does not reserve it.
2. After review and separate merge approval, [protect main](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). Require PRs, the check and webkit checks, no force pushes or deletion and no admin bypass. For one owner use zero mandatory peer approvals, keep independent review and inspect every change before merge. Check all workflows, lockfiles, package sources, build scripts and Xcode phases. They run on trusted main. The build step and importer share a VM. Step-scoped inputs do not isolate a compromised dependency.
3. In Settings → Environments [configure](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) **ios-signing**. Select only the branch `main`, no tags or wildcards. Require the personal repository owner as the sole reviewer, leave Prevent self-review off and disable administrator bypass. Verify these rules before adding secrets. This permits one owner to confirm their own dispatch. Use a second trusted reviewer and adapt the policy check first if dual control becomes necessary. Reject any unexpected request, including from other workflows. A branch rule alone does not bind credentials to one workflow.
4. Review the [signing credentials](https://docs.github.com/en/actions/how-tos/deploy/deploy-to-third-party-platforms/sign-xcode-applications) below. Use environment secrets only. Never use repository secrets, workflow inputs, PR attachments, chat, shared clipboards or public converters for credentials. Do not enable runner debugging.

## Apple signing material, after separate authorisation

Use an existing valid manually managed Apple Distribution identity only if its matching private key is securely in the owner's possession. A downloaded certificate alone cannot sign. A [cloud-managed certificate](https://developer.apple.com/help/account/certificates/cloud-managed-certificates/) does not supply that key. Do not revoke another identity. An Apple Distribution identity is team-wide and sensitive even with tightly scoped profiles.

If needed, use a trusted private device with local OpenSSL, for example an owner-controlled local Linux shell on iPhone. Apple documents [CSR creation on Mac](https://developer.apple.com/help/account/certificates/create-a-certificate-signing-request/). The OpenSSL path is an alternative, not a tested Apple mobile UI. The Apple browser alone cannot generate the matching exportable private key. Work in a private directory outside Git and cloud sync. Use strong unique passwords at the prompts and keep an encrypted owner backup.

```sh
umask 077
openssl req -new -newkey rsa:2048 -sha256 -keyout distribution.key -out distribution.certSigningRequest
```

Supply a common name and email, leaving the challenge password empty. In Certificates, Identifiers & Profiles, the Account Holder or Admin selects Certificates → Apple Distribution and sends **only** the CSR. Download the resulting `.cer` into the same private directory. Keep the encrypted key local.

```sh
openssl x509 -inform DER -in distribution.cer -out distribution.pem
openssl pkcs12 -export -inkey distribution.key -in distribution.pem -out distribution.p12
```

Reuse or generate two [App Store Connect profiles](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/) under Profiles → Distribution. Use the same certificate for both explicit IDs. Verify the existing group `group.au.straightcooked.bigrugbycoach` is authorised on both. No new app record, devices, App Store Connect API key or upload password required.

| Environment secret | Private input |
| --- | --- |
| IOS_TEAM_ID | Ten-character paid team identifier |
| IOS_P12_BASE64 | Password-protected Apple Distribution .p12 |
| IOS_P12_PASSWORD | Export password |
| IOS_APP_PROFILE_BASE64 | Profile for au.straightcooked.bigrugbycoach |
| IOS_WIDGET_PROFILE_BASE64 | Profile for au.straightcooked.bigrugbycoach.widgets |

For the three files, use `openssl base64 -A -in FILE -out FILE.b64` privately. Base64 is reversible. Transfer each single line only to its corresponding environment secret via the owner browser. Check GitHub's 48 KB per-secret limit, clear any clipboard and remove transient copies. Retain the protected original in private custody. Remove secrets if no further runs are authorised.

## Run and stop

Once on the default branch and separately authorised, open Actions → **iOS signed rehearsal** → Run workflow on main. Enter the full reviewed main commit and the confirmed numeric build. Review the unsigned results, verify the actor, workflow and SHA again, then approve only that environment request. A rerun is rejected. Start a fresh dispatch if necessary.

The workflow checks public rules and the actual approval record, then rebuilds on a fresh standard GitHub macOS runner. It uses temporary manual Release settings, a temporary keychain, locked package resolution and both profiles. The final check compares both signatures, signing certificates, embedded profiles, entitlements, versions, free assets and required reasons. Signing failures omit private tool output by design. Stop if any check is missing. Record the run link, commit, toolchain and version only. Physical iPhone testing, upload and store review remain separate gates in the [release checklist](ios-release.md).
