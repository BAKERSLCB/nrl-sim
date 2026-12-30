# Hill of Fame · League Career #822 handover

**Proposal only. Leon has not approved the design. No gameplay has been built for this proposal.** [NRL Sim #822](https://github.com/ch-leon/nrl-sim/issues/822) is open. This branch preserves the design and December 2026 study. It makes no changes to recruitment, balance, game saves or trial payouts.

## Decision for Leon

Should #822 use a fixed collection of 30 cosmetic home-crowd rewards, with the first after one win or two draws and each later reward after three more wins’ worth of results? This would replace the issue’s suggested discounts and gameplay bonuses and put the club reminder on **Club → Supporters**. Keep the answer open until Leon confirms timing, rewards and placement.

- Give two marks for a played win, one for a draw and zero for a loss. Keep excess marks across unlocks, seasons, promotions, relegations and Keep Playing. After reward 30, increase the number on a star every six marks.
- Count the club’s own league, finals and Open Cup results in standard League Career. Use the official knockout winner. Exclude trials, Champions Series, forfeits, byes, cancellations, individual events and Card Week.
- Show progress at full time and on the Supporters tile. Save the match associated with each unlock, and let the coach pin a favourite. A new career starts fresh. Older saves would begin counting at the next eligible result.
- Keep supporters, reputation, income, abilities, scouting, signings, cap, the first Series score and all existing unlocks untouched. Supporter growth can affect recruit quality through [scouting bias](../../../src/systems/freeagency.ts).

## What is preserved

- [Design, study and reproduction commands](win-rewards.md) and [all 30 proposed rewards](hill-of-fame-lineup.md).
- [Interactive comparison](hill-of-fame.html). Open the checked-out file directly in a browser. It works offline and uses recorded match results. It does not read saves.
- [Two-season sample](seasons.csv), [long Local runs](long-local-sample.csv), [promotion runs](promoted-sample.csv) and the [historical simulation driver patch](promotion-policy.patch). Apply the patch only in a disposable export of [the study revision](https://github.com/ch-leon/nrl-sim/commit/762f242a85269bf8004cdf06c2995b01234b72b3). It is stored as supporting evidence.

By Week 8, the early unlock reached **67 of 72** simulated clubs. Waiting for three wins reached **20**. The median first season produced three rewards without the Cup and four with it. Replaying 12 of those starts under two league-choice policies yielded median totals of 10.5 for staying in Local and 9 for accepting promotion. Every automated coach was dismissed by Season 6. No run tested the end of the proposed collection or Keep Playing. Put strong jokes early. These are projections from historical results, with no gameplay effects applied.

## Resume from GitHub

Branch [codex/822-hill-of-fame-docs](https://github.com/ch-leon/nrl-sim/tree/codex/822-hill-of-fame-docs/docs/status/822-hill-of-fame) starts at [1937bc0ec](https://github.com/ch-leon/nrl-sim/commit/1937bc0ecdcc00ce5a5a2b63be2beb6e0854714e). Fetch the branch in a clean clone. Use the commit returned by the following commands to verify the handover against the SHA supplied with it.

```sh
git fetch origin refs/heads/codex/822-hill-of-fame-docs
git rev-parse FETCH_HEAD
git show FETCH_HEAD:docs/status/822-hill-of-fame/README.md
```

**Depends on** existing fixture settlement and Supporters. [#831](https://github.com/ch-leon/nrl-sim/issues/831) fixed the original unlock problem. [#1378](https://github.com/ch-leon/nrl-sim/issues/1378) cleared the grounds and [#824](https://github.com/ch-leon/nrl-sim/issues/824) added stadium growth. Both are closed. Respect [the dock design](../../specs/club-dock.md) and reserve room around [stadium art](../../../src/art/match/stadium.ts).

**Blocked by** Leon’s decision above. Art scope and phone performance for the proposed props remain unverified. No owner or overlapping implementation surfaced during the branch check. **Blocks** implementation of this proposal under #822. The parent [#818](https://github.com/ch-leon/nrl-sim/issues/818) is closed. The broader [#578](https://github.com/ch-leon/nrl-sim/issues/578) is separate.

If approved, update #822 and the relevant spec first. Recheck current main and ownership before starting a separate implementation. Reuse the [fixture commit](../../../src/systems/competitionCalendar.ts) and [played-result checks](../../../src/systems/sponsorFixture.ts). Check the current save version, title grant rules, small-phone layout, duplicate settlement and failed writes. Compare matched games for unchanged offers, prices, rosters, cash, trial receipts and first score. Rerun the study on the implementation. No review, merge or release is requested for this handover.

## Earlier delivery evidence

| Change on main | Checks and caveats |
| --- | --- |
| [#1286](https://github.com/ch-leon/nrl-sim/pull/1286) · d0e139a5 · first career score and Keep Playing | [CI](https://github.com/ch-leon/nrl-sim/actions/runs/48975418866) passed. [QA](https://github.com/ch-leon/nrl-sim/actions/runs/48975433719) passed on the third attempt after merge. |
| [#1346](https://github.com/ch-leon/nrl-sim/pull/1346) · 762f242a · path to the Series | [CI](https://github.com/ch-leon/nrl-sim/actions/runs/48978821056) and [QA](https://github.com/ch-leon/nrl-sim/actions/runs/48978821954) passed. This delivered the career path portion of #578. |
| [#1458](https://github.com/ch-leon/nrl-sim/pull/1458) · 47e49691 · v62 save test after the v63 migration | [PR CI](https://github.com/ch-leon/nrl-sim/actions/runs/49027192199) passed. [PR QA](https://github.com/ch-leon/nrl-sim/actions/runs/49027191435) missed phone limits twice, with merge before the retry finished. [Merged-build QA](https://github.com/ch-leon/nrl-sim/actions/runs/49039508641) passed all three jobs. [Push CI](https://github.com/ch-leon/nrl-sim/actions/runs/49037139406) was cancelled. All 30 WebKit League checks passed against [the dev deployment](https://github.com/ch-leon/nrl-sim/actions/runs/49037139371). |

These results belong to those revisions. They do not certify current main or a future implementation of #822.

## Documentation checks

Recalculated the award weeks, totals and carried marks from all 244 recorded season rows. Checked the 30 reward thresholds and the weekly reach figures for both timing rules. The offline comparison passed 168 combinations at each of 320 and 736 pixels in WebKit. The study patch applied cleanly to a disposable export of the historical QA driver. No new game simulation or game test suite was run for the docs branch. Independent implementation review and gameplay CI remain future work if approved.
