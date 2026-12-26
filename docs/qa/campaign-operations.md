# Campaign operations · #1955

Draft only. Nothing is scheduled. Prelaunch the only promotional call to action
is the waitlist. No channel permission follows from analytics, a purchase, a
save or another channel. An in-game preview, a push and an email each require
their own decision. No credentials, recipient lists or save data in the repo.

## Proposed lifecycle for owner review

| Moment | Audience and message | Destination and expiry |
|---|---|---|
| Waitlist | Approved source tag, unticked email form and double confirmation. “We’ve kept you a seat in the sheds.” | Approved waitlist only. Remove at launch |
| Welcome | Once after confirmed signup, identify sender and explain frequency | Preferences and unsubscribe. Suppress if confirmation is withdrawn |
| Launch | Confirmed launch-news list or opted-in push, only for an available platform | Approved store listing or game root, 7 days |
| Update | Use existing What's New for routine updates. Optional bulletin for a material change | Local Guide or approved changelog, 7 days |
| Return | Opted-in general season bulletin. “Training’s back. Someone’s found the cones.” | Title only, 72 hours. No individual inactivity inference |
| Cross-game | Only an explicitly confirmed studio-wide list | Approved landing page, 7 days. Exclude game-only subscribers |

## Controls

1. Record owner, purpose, ID, audience, locale, platform, build, consent source,
   copy, exact HTTPS destination or allowed action, start/end UTC, budget and
   off switch. Never use a save as a segment. Proposed cap one marketing contact
   per channel per seven days, one popup per ID per device and one per session.
   For push, suppress outside 09:00–19:00 recipient local time or if unknown.
2. Use disposable local fixtures first. Separate test projects, test topics
   and controlled mailboxes from real recipients. Check recipients against an
   explicit allowlist and suppress on any missing boundary. Do not sync a
   production audience into QA. Verify opt-out, offline, expiry, dismissal,
   click, blocked destination, failure, relaunch and withdrawal. No live test.
3. Before real integration, confirm #455 disclosures, retention and deletion.
   #449 needs current Android registration, the one web worker on the approved
   origin, physical Android and installed iPhone tests and separate signed
   iPhone/APNs evidence. #453 needs verified domain, list, sender details,
   double opt-in and suppression proof. #451 uses Remote Config for content.
   #452 stays presentation-only and defaults off. No change to sim, RNG,
   billing, ownership or saves. No automatic push prompt.
4. On opt-out stop queued sends, revoke the registration where supported
   and suppress future mail immediately. On a bad message pause delivery,
   disable the bulletin, invalidate stale content and neutralise the target.
   Check a fresh and returning test session. Already delivered email or push
   cannot be recalled. Do not retry a failed send until deduplication,
   eligibility, expiry and consent have been checked again.
5. Record approvals independently for publication and sending. Keep any
   external reply, make-good or follow-up for owner approval.

## Measurement

Use fixed approved source slugs in aggregate landing reports. Confirmed
waitlist signups / landing visits by source, then store-reported installs /
listing visits and opted-in launch counts separately. Never match email or
push tokens to PostHog or infer an individual install. Track accepted sends /
eligible recipients, confirmed deliveries / accepted sends, unique clicks /
confirmed deliveries and failures / attempts in the channel that can observe
them. Label unavailable data and zero denominators. In-game use opted-in
popup clicks or dismissals / shown by approved ID. Keep withdrawal separate.
Compare same-length windows by platform and build. Report aggregate offer and
verified unlock trends separately from campaign response. No causal claim.
