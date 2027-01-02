# Big Coach Android · one Internal draft rehearsal (#1677)

Use **Actions → Android release bundle (Play) → Run workflow** on protected main.
A free closed build still saves the signed artifact. **Upload internal draft** defaults off.
Only Leon can opt in and approve. The extra job stages a draft on an empty Internal
track. It never edits the active closed track, tester lists, countries, pricing or production.
A draft will not reach any testers. Keep the commercial release hold and the existing
12 testers' continuous opt-ins intact. Never move them to Internal for this test.

## Owner setup before first use

1. In Play Console, confirm the app is `au.straightcooked.bigrugbycoach`.
   Compare **App integrity → Upload key certificate → SHA-256** with the trusted
   upload certificate. Use its 64 hex digits without colons. The Play distribution
   certificate is different. Check the existing GitHub secret names
   `ANDROID_UPLOAD_KEYSTORE_BASE64`, `ANDROID_UPLOAD_KEYSTORE_PASSWORD`,
   `ANDROID_UPLOAD_KEY_ALIAS` and `ANDROID_UPLOAD_KEY_PASSWORD`. Never paste the
   keystore, passwords or Google credentials into chat. Keep custody with Leon.
2. In Leon's Cloud project enable Google Play Android Developer API, IAM,
   Security Token Service and IAM Service Account Credentials. Create a dedicated
   service account with no Google Cloud project roles and no keys. Invite it in
   Play Console **Users and permissions** for this app only with **Release apps to
   testing tracks** and the minimum implicit read access. Give no account-wide,
   production, finance, administration, tester or track-management permissions.
   Google scopes this role to the app, so protection of the workflow matters.
3. In GitHub create environment `play-internal-draft`, selected branches only,
   exactly one branch `main`, no tags. Require only BAKERSLCB as reviewer,
   allow self-review for this one-owner dispatch and disable admin bypass.
   Use these environment variables, all non-secret.

   | Variable | Value Leon verifies |
   | --- | --- |
   | PLAY_UPLOAD_CERT_SHA256 | Upload fingerprint from step 1 |
   | PLAY_WORKLOAD_PROVIDER | `projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER` |
   | PLAY_SERVICE_ACCOUNT | Dedicated service account email |
   | PLAY_CLOSED_TRACK | Exact existing closed track API identifier. Do not guess from the display name |
   | PLAY_VERIFIED_INTERNAL_ID | Exact verified Internal API ID, either `internal` or `qa`. Never guess or try both. |

4. Create a dedicated GitHub OIDC provider with issuer
   `https://token.actions.githubusercontent.com`, default provider audience and
   mappings `google.subject=assertion.sub`, `attribute.repository_id=assertion.repository_id`.
   Set this provider condition. Restrict the pool to this provider alone.

   ```text
   assertion.repository_id == '1413662393' &&
   assertion.repository_owner_id == '229525307' &&
   assertion.actor_id == '229525307' &&
   assertion.event_name == 'workflow_dispatch' &&
   assertion.ref == 'refs/heads/main' &&
   assertion.workflow_ref == 'BAKERSLCB/nrl-sim/.github/workflows/android-aab.yml@refs/heads/main' &&
   assertion.environment == 'play-internal-draft' &&
   assertion.run_attempt == '1'
   ```

   Bind **Workload Identity User** on this service account only to
   `principalSet://iam.googleapis.com/projects/NUMBER/locations/global/workloadIdentityPools/POOL/attribute.repository_id/1413662393`.
   Only the isolated owner-approved job requests a ten-minute Android Publisher
   token. Never grant access to a bot or third-party publisher. Remove the binding
   after the proof if no further uploads are approved.

## Confirm Internal before authorising another draft

Google's [track guide](https://developers.google.com/android-publisher/tracks)
lists `qa`. The [API resource](https://developers.google.com/android-publisher/api-ref/rest/v3/edits.tracks)
defines a string ID. On 2 January 2027 [build 10](https://github.com/BAKERSLCB/nrl-sim/actions/runs/53259244753/job/164935906478)
stopped before the bundle POST because the old guard rejected any `internal` entry
in [tracks.list](https://developers.google.com/android-publisher/api-ref/rest/v3/edits.tracks/list).
This proves presence only. It does not establish emptiness, uniqueness or Alpha status.

Confirm the owner has identified the empty Internal track. If its exact ID is
`internal`, change only `PLAY_VERIFIED_INTERNAL_ID` in `play-internal-draft` from
`qa` to `internal` with approval. Keep the separate closed track pin unchanged.
The job requires exactly one matching candidate across both IDs and one completed
closed release with exactly the confirmed code. Both IDs present, duplicates,
missing tracks, a pin mismatch or an occupied target stop the job before upload.
Never re-run the failed job. Reconcile codes and pending changes before a new dispatch.

## Run and verify

1. After review and a separately authorised merge, record the full current main SHA.
   Confirm the exact track identifiers and completed closed code with owner evidence.
   Inspect App bundle explorer for the highest ever uploaded versionCode, including
   inactive, discarded and draft uploads. Verify Internal is empty. Check Publishing
   overview for drafts, pending changes, reviews and managed publishing. Coordinate a
   quiet window with no other open API edits or Console work. **Stop if uncertain.**
   Opening an API edit can invalidate the same account's earlier edit. Committing
   one can invalidate other editors' work. The API cannot prove there are no pending edits.
2. For a signing-only rehearsal select **closed_test**, leave **paid_test** and
   **upload_internal_draft** off, enter a fresh higher version_code and run. Compare
   the signed artifact and certificate. The workflow keeps its existing nine-digit
   code limit. A successful run number is not evidence of a Play version.
3. Only after Leon separately authorises a real draft, repeat the checks and dispatch
   on main with **closed_test** and **upload_internal_draft** enabled, paid off.
   Supply **reviewed_sha**, **highest_code**, **closed_code** and a higher **version_code**.
   At the environment prompt verify the run, commit, version, signer and Console
   state again before approving. Never re-run a job. The checks repeat before upload
   and commit. A pending review causes an error instead of cancelling it.
4. On success inspect Internal for exactly one draft with the expected version and
   check the closed release, tester count, dates and Publishing overview are unchanged.
   Keep the SHA, run URL, AAB digest, upload certificate fingerprint and dated Console proof.
   Do not send for review, start a rollout or promote the free bundle.

On failure stop. Inspect Console, pending edits and App bundle explorer before a new
dispatch. The job tries to delete only its own uncommitted edit on pre-commit failure.
A timeout, interrupted upload or uncertain commit may have reserved a version or left
an edit open. Wait for expiry or owner reconciliation. Never repeat a commit or relax
review safeguards when Play rejects a query flag. Use a new higher code on the next
authorised attempt. An unexpected track ID, occupied Internal or active review needs
a separate decision.

## Offline proof and references

Run `node --test scripts/android/play-draft.test.cjs`. Fixtures use simulated GitHub,
certificate tools, OIDC and Play calls. The isolated proof branch runs these tests
and CLI guards without any signing or publishing job. Real federation, bundle transfer
and Play behaviour still require the owner rehearsal.

- [Google setup](https://developers.google.com/android-publisher/getting_started), [API usage](https://developers.google.com/android-publisher/api_usage) and [permissions](https://support.google.com/googleplay/android-developer/answer/9844686?hl=en)
- [Federation](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines) and [GitHub claims](https://docs.github.com/en/actions/reference/security/oidc)
- [Track IDs and drafts](https://developers.google.com/android-publisher/tracks), [edits](https://developers.google.com/android-publisher/edits) and [commit behaviour](https://developers.google.com/android-publisher/api-ref/rest/v3/edits/commit)
- [Bundletool digest source](https://github.com/Homebrew/homebrew-core/blob/HEAD/Formula/b/bundletool.rb) for 1.18.3
