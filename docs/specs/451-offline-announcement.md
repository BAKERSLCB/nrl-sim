# Launch announcement: offline UI (#451)

This slice is a local presentation component, not a launch or targeting change.
The app's title and match routes do not import or call it. Nothing appears in a
normal build. No incoming provider, analytics, remote fetch, player preference
or career save is added.

A future caller may create one `createAnnouncementPresenter` per game tab. It
provides the trusted app base URL, the current idle surface, a typed game-screen
opener, and an HTTPS-link opener. Pass a message to `show` only at the idle title
or between matches. Call `surfaceChanged` as the route stops being idle; report
`unavailable` while loading, during a match, or while the player is answering an
onboarding prompt. The presenter also refuses to replace a shared dialog or
navigation sheet and checks the original surface again just before dispatching.

Example offline message:

```ts
{
  title: 'Club bulletin',
  body: 'There is a new guide to explore.',
  image: { src: 'promo/guide.png', alt: 'Club guide badge' }, // optional
  cta: { kind: 'action', action: 'guide', label: 'Open the guide' },
}
```

Title/body/label are text only. Optional art is app-relative raster content under
`promo/` including on Pages subpaths. It does not accept a remote URL, URL
parameters, or traversal; invalid or missing art leaves the copy and button in
place. At the title, Settings is the only in-game action; between matches the
caller may also route the Guide or League action. A link CTA sends only a valid
HTTPS destination without credentials to the injected opener. Qualification of
the live message source and any external navigation UI belong to the future
integration, not to this component. No live link is opened by the test fixture.

The modal uses the game UI and supports touch, its Close button, Escape, focus
return and a keyboard-scrollable body. It fits the safe area, including asymmetric
notches, and fits narrow portrait windows without
overriding the existing rotate guard for a phone held upright. A successfully displayed announcement
uses one dedicated browser session marker so a reload does not show a second
message. With session storage blocked, the limit still holds within the document.
No save slot, sim state or RNG is used.

## Offline verification

Run `node scripts/e2e-announcement.mjs --webkit` with Playwright WebKit, or set
`CHROMIUM_PATH` and run `node scripts/e2e-announcement.mjs`. The test injects
fixtures into a fresh local title and a disposable League career. It intercepts
the local test image and blocks all outbound requests. Production wiring, provider
selection, live targeting, analytics and physical-phone verification are out of
scope. [Issue #451](https://github.com/ch-leon/nrl-sim/issues/451) remains open.

## Withdrawal rehearsal · #1955 and #1957

`campaignPreview` wraps this presenter only in tests. No startup import, provider,
SDK, token or live audience. The host supplies a test audience check, a separate
opt-in, online status, an exact list of approved links and a disposable store
outside the career. Pass the host's actual fetch time to `update`, never the time
a cached value was read. Pass null on failure. Call `withdraw` on opt-out or
offline, and `surfaceChanged` on navigation. An active card expires at the
earlier of the supplied expiry or 15 minutes after fetch. An invalid refresh
withdraws it. A campaign ID denotes immutable content. Use a new ID for edits.
The original once-per-session cap remains. The fixture also records one local
seen mark per ID. No production key or device history has been enabled.

The browser drill above now injects a test-only fixture at the title, withdraws
it and attempts to activate its detached link. The unit tests cover refusal,
expiry, taps, dismissal and repeated impressions. Real device storage, cross-tab
races, host wiring, background expiry and provider delivery still need proof.
See [campaign operations](../qa/campaign-operations.md).
