# Native store review requests · #1956

Proposed policy for signed candidates. The helper is disconnected from the
game. There is no native adapter and no prompt in current builds. Keep web
feedback in Help & Support (#1958).

## Eligibility

- From the return to the club after a report, wait for an idle screen and a
  verified save. Never from a match, finals demo, pending save, error, checkout,
  overlay or explicit “rate” button.
- Require at least three completed career matches, regardless of result.
  Use settled career history, excluding forfeits and replays. Never ask how
  a player feels first. No incentive, review gate or purchase condition.
- Pass only eligibility and native platform to the local policy. The native
  bridge receives only the platform. Record an attempt timestamp locally before
  dispatch, outside saves. Proposed minimum interval 120 days per installation,
  including suppressed requests. No logging of a rating, answer or user.
  If storage is unavailable, corrupt or in the future, skip.
- The platform decides whether to show anything. A resolved call proves no
  display or rating. Treat failure silently and leave the club interactive.
  A separate manual store link needs a verified listing ID.

## Integration and evidence still required

1. Confirm report exit, no pending dialogs and durable save signal. Count
   real completed career fixtures without storing new career data. Connect
   an authorised bridge only on native builds. Test replay, force-close,
   cancellation, failure, backgrounding and double callbacks.
2. Use [Apple's review guidance](https://developer.apple.com/app-store/ratings-and-reviews/)
   and StoreKit in the active scene. Verify development UI on a real iPhone
   and keep production evidence separate. [TestFlight does not display the request](https://developer.apple.com/documentation/storekit/requestreviewaction).
3. Use [Google Play In-App Review](https://developer.android.com/guide/playcore/in-app-review)
   with the current Activity on an approved test track. Respect system quotas.
   Leave the system card untouched. Record version, device, track and time.
4. Proposed release owner or delegate checks both store queues daily at launch.
   Route lost-access or missing-save reports to the incident owner immediately.
   Use a private support thread for details. Link duplicate reports internally
   by version and symptom. Draft public replies without identifying data,
   obtain approval before replying, then recheck the affected release.
