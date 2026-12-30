# Commercial foundations 03: entitlements, the demo gate and the `commercial` flag
**GitHub:** [#362](https://github.com/ch-leon/nrl-sim/issues/362) | **Code:** `src/commercial/` | **Tests:** `tests/commercial/`

NRL Sim will be a premium game: a free demo, then a one-off unlock. This ticket
lays the logic underneath that: who owns what, where the demo ends, and the flag
that keeps all of it out of the live game until it is ready. For the current native test build see [#1961](native-purchases.md).

Everything still undecided is a config value marked `// DECISION (Leon)` in the
code; the table at the end lists them.

## The `commercial` flag (`src/commercial/flags.ts`)

`commercialEnabled()` is true only when:

- the build sets `VITE_COMMERCIAL=1`, or
- it is a dev build (`npm run dev`, `import.meta.env.DEV`) opened with `?commercial=1`.

The GitHub Pages build sets neither, so there the flag is always off. The URL
param does nothing in a production build. Tests force it with `__setCommercial`.

With the flag off, nothing below runs in a way a player can notice: the demo gate
returns before it reads anything, the entitlement service is never built, and no
localStorage key is written (`tests/commercial/demo.test.ts` checks this with a
storage spy over a whole soak season). The one exception is renaming a career already on the
first-run record (see Grandfathering).

`.env` and `.env.*` are git-ignored. Pass native settings through the build-only `NRL_RC_*` inputs. Never commit credentials.

## The model (`src/commercial/entitlements.ts`)

```ts
type Tier = 'demo' | 'standard' | 'allPlatforms';
type Platform = 'web' | 'ios' | 'android' | 'steam';
interface Entitlements {
  tier: Tier;
  platforms: Platform[];   // where standard was bought; all for allPlatforms; none for demo
  source: 'stub' | 'revenuecat' | 'steam' | 'grandfathered' | 'web';
  checkedAt: number;       // ms since epoch
}
```

The model supports three tiers. Only demo and platform-specific standard are offered at launch ([#1959](https://github.com/ch-leon/nrl-sim/issues/1959)).

| Tier | Gets |
|---|---|
| demo | Grand Final Week, the Local build, signing and opening league match. Earlier demo saves keep `DEMO.lastWeek`. |
| standard | The full game on the platform it was bought on. |
| allPlatforms | The full game everywhere, plus cloud saves moving between platforms. |

Store and release builds ask `ownsCareer()` in `gameStore.ts`: `standard`, for exactly this
platform, from its own provider. allPlatforms and `CROSS_BUY_INCLUDED` never unlock there.

Private demos and the stub use `hasFullGame(ent, platform)`: demo never, standard
on its own platforms, allPlatforms everywhere. `CROSS_BUY_INCLUDED` stays off at launch under the
[26 December decision](../hub/marketing.md#pricing). Only Standard is offered for
sale. The web build's own platform is `PLATFORM = 'web'`.

## Providers

```ts
interface EntitlementProvider {
  current(): Promise<Entitlements>;
  refresh(): Promise<Entitlements>;   // after a purchase
  restore(): Promise<Entitlements>;   // the store's Restore purchases
  onChange(cb): () => void;           // answers the provider learns of by itself
}
```

- **`LocalStubProvider`**: the stand-in store. Its tier is kept in the dev-only key
  `nrl-sim-entitlements-stub`; unset, it is `demo` with the flag on and `standard`
  with it off. In the dev build the console has
  `window.__nrlEntitlements.set('standard')` (and `.get()`); the game carries on at
  once, no reload. The hook is not in the production build.
- **`RevenueCatProvider`** uses the Capacitor SDK with anonymous users. Only
  an active, verified, non-expiring entitlement for the selected environment,
  store, platform and product grants standard. See the [configuration and
  test matrix](native-purchases.md). Paid web is separate.

## The service

`gameEntitlements()` selects one service for the gate, offer and title. Private
demos use the stub. SDK builds start from demo and read RevenueCat's native
customer cache, never the editable stub or a prior JS answer. The service keeps
the last verified snapshot on failure. A newer verified answer with no access
relocks the gate after a refund. Careers are unchanged.

## The demo gate (`src/commercial/demo.ts`)

**26 December 2026 · Accepted.** A [Grand Final Week](demo-prologue.md) career
can play its first league match for free once the coach has built and signed. The
commercial switch stays off by default. A club with the Local receipt never
inherits access from an older club with the same name.

`demoAllowsAdvance(state, ent)` checks the switch and platform first. An unowned
Local career can only play Season 1, Week 1, with both saved choices.
Only a private legacy demo without a prologue receipt keeps `DEMO = { season: 1, lastWeek: 3 }`
and stops before Week 4.

It covers every way a week moves on:

- **Advance Week** and **fast forward**: one check at the top of `advanceWeek`
  (`src/core/time.ts`), after the held-week check, so a held week (the last demo
  week's live match, a rival round) always finishes; it never stops mid-match.
  `advanceWeeks` stops at the first refused week, so it says so once.
- **The ▾ runs and Keep advancing**: `advanceUntil` (`src/core/advance.ts`) checks
  before each week and stops cleanly (`stop.kind === 'demo'`) before the first
  refused one, after waiting for a held week to end as usual.
- **The asks** (`src/ui/decisions.ts`): at the demo's end, Advance Week and the ▾
  runs skip the "decisions waiting" list and the long-run confirm and go straight to
  the gate, which says the demo is over.

Blocked, the gate emits `commercial:demoEnded { season, week }` on the bus (the ▾
run emits it in place of its "Stopped after…" toast). Legacy demos open the
paywall on that event. A Local club shows its own offer on a Week 2 advance,
after Round 1 has been saved. Closing the offer leaves the club open.
The same save resumes after ownership changes.

### Grandfathering

**Decision, 27 Dec 2026** ([#835](https://github.com/ch-leon/nrl-sim/issues/835)).
A production or RevenueCat build grants no ownership for old Classic or League
careers, slot/name matches, imports, old caches or local demo purchases. Continue
gates the existing free career while leaving the original and recovery options
available. A Local club always reopens, with Round 1 free. The weekly gate
checks ownership independently. Verified same-store
ownership restores access to that platform. No changes to save formats.

For isolated local demos and browser CI, the previous first-run list and rename
handling remain available, including the three-week legacy allowance. Those
records cannot transfer ownership to a store build.

## Keys this adds (flag on only, except that a rename may update an existing first-run record)

| Key | What |
|---|---|
| `nrl-sim-entitlements-stub` | The stub's tier. Dev only: written by the console hook. |
| `nrl-sim-entitlements-cache` | The service's last good answer. |
| `nrl-sim-commercial-first-run` | Private QA only. Old slot and name record. |
| `nrl-sim-purchase-hold:…` | Unresolved payment marker only. Never ownership. |

None of the existing keys (`nrl-sim-save-slot-1..3`, `nrl-sim-save-v1`,
`nrl-sim-save-corrupt`, `nrl-live-match-<slot>`, `nrlsim.iosInstallHintShown`)
changes, and the save format stays v21.

## DECISION (Leon) switches

| Switch | File | Default | What moving it does |
|---|---|---|---|
| `DEMO` | `src/commercial/demo.ts` | `{ season: 1, lastWeek: 3 }` | Last free week for legacy demo saves. |
| `GRANDFATHER_EXISTING_SAVES` | `src/commercial/gameStore.ts` | Private QA only | Never grants access on store or release builds. |
| `CROSS_BUY_INCLUDED` | `src/commercial/entitlements.ts` | `false` | Private demos only. `true` (Option A) makes standard unlock every platform. |
| `RC_ENTITLEMENT_IDS` | `src/commercial/revenuecat.ts` | `full_career_ios`, `full_career_android`, `full_career_test` | Must match the RevenueCat project's entitlement ids. |

## Out of scope

Web accounts, web checkout, cross-buy and Steam.
