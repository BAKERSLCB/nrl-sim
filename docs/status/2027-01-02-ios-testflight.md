# Big Coach Rugby League · internal TestFlight proof

**2 January 2027, AEST** · [Launch issue #1678](https://github.com/BAKERSLCB/nrl-sim/issues/1678) · [Repeat the build](../ios-signing-rehearsal.md) · [Launch checklist](../ios-release.md)

**Free internal delivery verified. The owner confirmed the iPhone update and launch.** No personal Mac was needed. This build has commerce disabled and cannot be promoted to external testing or the App Store.

| Evidence | Result |
| --- | --- |
| Reviewed source | [`5754b0dfa5899052ea0c8b9450d6a099e40cb40b`](https://github.com/BAKERSLCB/nrl-sim/commit/5754b0dfa5899052ea0c8b9450d6a099e40cb40b), version **1.0.0 (202701021111)** |
| [Run 53227847160](https://github.com/BAKERSLCB/nrl-sim/actions/runs/53227847160) | Three green jobs. [Policy](https://github.com/BAKERSLCB/nrl-sim/actions/runs/53227847160/job/164833624294) checked protected main and the environment rules. The owner approved this run. |
| [Unsigned Release](https://github.com/BAKERSLCB/nrl-sim/actions/runs/53227847160/job/164833659650) | Standard GitHub macOS ARM64 runner, Xcode 27.1 (27A9275), iPhoneOS SDK 27.1. App and widget, packaged assets, free mode, privacy manifests and ten Python tests passed. Browser probes passed for New Club → reload → Continue at 844×390, stored developer settings at 667×375 and commercial/developer URL overrides at 568×320. |
| [Signed Release and upload](https://github.com/BAKERSLCB/nrl-sim/actions/runs/53227847160/job/164838127698) | Fresh runner verified approval, rebuilt, signed and checked both targets, rechecked approval and uploaded with Xcode. Upload command succeeded at 11:45 AEST. |
| App Store Connect verification (private) | Upload `COMPLETE`, build processing `VALID`, no errors or warnings, audience `INTERNAL_ONLY`. The existing owner-only **Tester** group received this exact build automatically and showed **Testing**. No tester identities or portal captures are needed here. |
| Physical iPhone · owner report | At **12:25 AEST on 2 January 2027**, the owner confirmed updating to **1.0.0 (202701021111)** through TestFlight and launching the app successfully. The update and launch were not independently instrumented. |

## Still open

- [ ] Complete the [device checks](../ios-release.md#device-checks) for full gameplay, save migration, offline Continue, force-quit and relaunch, widgets, Live Activities and heat during extended play.
- [ ] Complete the [commercial and review checks](../ios-release.md). This run exercised neither the paid demo boundary nor a store transaction. No external beta, App Review submission or public release occurred.

At **12:01 AEST** the owner verified these Business statuses. Recheck the portal before relying on them.

| Item | Status |
| --- | --- |
| Free Apps Agreement | Active |
| Paid Apps Agreement | Pending User Info |
| Banking | No bank account listed |
| Australian ABN/GST evidence | Missing Tax Info. Registration confirmed separately. Proof still to be submitted and accepted by Apple. |
| U.S. Tax Questionnaire | Missing Tax Info |
| EU trader declaration | Requested if distributing in the EU |

Implementation history covers [unsigned checks #2152](https://github.com/BAKERSLCB/nrl-sim/pull/2152), [protected signing #2158](https://github.com/BAKERSLCB/nrl-sim/pull/2158) and [opt-in delivery #2159](https://github.com/BAKERSLCB/nrl-sim/pull/2159). All three merged. The one-off authorisation covered this proof only.
