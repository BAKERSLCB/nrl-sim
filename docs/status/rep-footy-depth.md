# Keeping the Hotplate playable in an older league

26–27 December 2026 · Private AU League trial · [Short squads #1949](https://github.com/ch-leon/nrl-sim/issues/1949) · [Season rules](../specs/rep-footy.md#cover-before-a-new-series)

[Older clubs](#what-happens-as-leagues-age) · [Small squads](#do-short-squads-gain-an-advantage) · [Finals](#a-separate-check-on-titles) · [New coaches](#what-a-new-coach-should-expect) · [Save growth](#save-growth-and-old-records) · [Reproduce](#how-to-repeat-the-checks)

## What to use for the trial

**Let short rivals make up to two paid offers apiece in preseason. Stop
when the seven rivals together can spare 26 players.**
That is enough for two squads of 13 before injuries or refusals. We count
only the seven rivals so that a sale at the coach’s club cannot trigger the
extra offers. Keep the other [new terms](https://github.com/ch-leon/nrl-sim/pull/1979)
and keep the experiment off by default.

- **The series survives.** In 12 long careers run with both rival settings,
  the ordinary draft lost 135 of 291 dates with quick rivals and 144 of 288
  with rivals played out. With extra offers all 288 quick dates and all
  291 played-out dates went ahead. The totals happen to match. The
  same careers can end at different times.
- **A lower target costs fewer fees but leaves seats empty.** With quick
  rivals, targets of 21 and 24 still left 207 and 194 matches short of a
  full bench. A target of 26 brought that down to 11. Playing out rivals
  still left 80 of 291 matches short. In 62 of those 80 only one player
  was missing. Protect 13 fit at each sending club. Allow a short bench
  if availability drops later.
- **Keep the side draw.** On those longer runs Bush won 159 of 288 with
  quick rivals and 153 of 291 with rivals played out. Neither side crossed
  60% over a full group. We checked the early Beach lead separately below.
- **Newer leagues benefit too.** Across the two groups of 48 starts and
  both choices on the call, 95 of 1,713 matches had a short bench, down
  from 355 short benches and one cancellation in the earlier runs.
  No match was called off under the new rule. One of 160 third refusals
  left morale at 10 or below. Median morale after the third refusal was 19
  in each group.

**Watch strong clubs with small squads.** With 13 fit a club can keep
its best players while its opponent sends five. In the 24-career check,
those strong, short clubs won 379 of 498 matched Saturdays with the
series, up from 320 without it. Keep the [existing rule for playing short](../specs/finance-prototype.md#relegation-and-minimum-squads)
and ask coaches whether they deliberately carry fewer players for that
advantage.

**Keep the finals as they are.** The title drop in those 24 careers
didn't repeat on 40 fresh starts. Across 328 shared seasons the club
reached 200 grand finals with the new rule and 199 with the series off.
The longer check below gives the range of results behind that decision.

## What failed

The first [balance checks](rep-footy-tuning.md) covered the three years after
entry. We continued two ordinary careers to Season 11. Each started in Local.
The first coach stayed there and let everyone go. The second won the opening
title, moved to Championship and kept the highest-rated player on each call.
Both used the min-maxer with quick rival results. Both series ran out of
players in Season 7. Every date from there through Season 11 was called off.

| Seed | S2 | S3 | S4 | S5 | S6 | S7–11 |
| --- | --- | --- | --- | --- | --- | --- |
| 48297 · Local | 26, 26, 26 | 23, 24, 25 | 23, 24, 24 | 22, 22, 22 | 18, 18, 18 | 15 cancellations |
| 48298 · Championship | 26, 26, 26 | 26, 26, 26 | 25, 25, 25 | 24, 24, 24 | 21, 21, 21 | 15 cancellations |

Each row gives total travellers on the three dates. The old match sheets and
records were intact. Across the two careers we checked 46 save round trips,
both record lists and every representative's caps, tries and series wins at
each season end. By Season 11, 13 former representatives in the first save
and 10 in the second had retired.

The Local league had seven rivals with 15 players each. They could spare 14
between them. Two starting nines need 18. The coach had only seven fit and
could spare none. Rivals had money and cap room. They had run out of recruits
during the normal draft. Increasing the limit above five would have made
no difference to these clubs.

## Replaying the Season 11 save

We imported that same Local career and entered Season 12 four ways. The
coach used the same spending and lineup policy. The seven rivals could
make extra offers in order of squad size, one per round. The offer round
stopped at a target for the total number they could release. Each hire
had to fit the club's available cash and salary cap.

| Extra offers per club | Target | Signed | Total fees | Week 9 | Week 12 | Week 15 | Club wins from 14 | Title |
| --- | ---: | ---: | ---: | --- | --- | --- | ---: | --- |
| None | — | 0 | $0 | Called off | Called off | Called off | 8 | No |
| One | 21 | 7 | $87,200 | 9 v 11 | 11 v 10 | 10 v 11 | 10 | No |
| Two | 24 | 10 | $122,700 | 12 v 12 | 12 v 12 | 12 v 12 | 7 | No |
| Two | 26 | 12 | $146,200 | 13 v 13 | 13 v 13 | 13 v 13 | 9 | Yes |

The series was enabled under all four policies. The weekly numbers give the
Bush and Beach squad sizes. Every sending club kept
at least 13 fit. The managed club still had seven fit on all three dates.
A short club plays short under the [existing club rule](../specs/finance-prototype.md#relegation-and-minimum-squads). There were
no walkovers in 224 League fixtures and no rep injuries in this one set of
replays. All ten earlier series survived every reload unchanged. One title
here is a reason to look for an advantage across other careers. It tells
us very little on its own.

<details>
<summary>Rosters, contracts, saves and timing</summary>

We compared each annual entry with a second entry from the same close,
with the extra offers disabled. The managed squad, cash, cap, open market,
shortlist and career random state agreed. Every existing contract at
every rival agreed. Every addition had a durable career ID, a catalogue
entry, a one-season salary, a signed club history and an ordinary fee.
Outside the division no roster changed. Declining an offer used no money
or identity. The [regression tests](../../tests/systems/repRecruitment.test.ts)
also cover a career from before the experiment, insufficient cash, cap
pressure, exhausted IDs, a closed demo, a different club order and a
healthy league.

We timed the same Season 12 entry on Node 22.24.0 in Linux. Each option
had a warm-up and 12 timed repetitions in rotating order. The same option
produced identical saved bytes every time. The last column times just the
offer round on the original roster. All timings are process CPU milliseconds,
including garbage collection. Simulations ran alongside these checks.

| Target | Save bytes | Change | Whole entry median | Extra round median |
| --- | ---: | ---: | ---: | ---: |
| None | 1,106,272 | — | 86.6 | 0.1 |
| 21 | 1,111,645 | 5,373 | 81.1 | 1.5 |
| 24 | 1,113,956 | 7,684 | 89.6 | 2.2 |
| 26 | 1,115,545 | 9,273 | 83.1 | 4.1 |

The whole-entry timings overlap. The measurements give an estimate of
the size of an annual operation. They do not measure phone latency.

</details>

## What happens as leagues age

We started in Local, played the opening year and took Championship if
the club won its first title. Every coach stayed in the chosen division.
We tried to play ten further seasons per career, keeping any earlier
dismissal in the figures. The first two seeds repeat the failures above.

We used seeds 48297–48308 with quick rivals. The first four ran again
with rival games played out. Each block of four had two min-maxers, then
two weekly coaches. The first of each pair released everyone. The second
kept the highest-rated player on each call. All four versions of a career
started from the same first-year close. We checked that annual entries
agreed up to the first extra signing.

The targets count potential travellers at the seven rival clubs. **None**
keeps the series and ordinary recruiting. A target of 21 adds up to one
offer per short rival. Targets of 24 and 26 allow two. The fitness check
on the date still applies. One short game can have one or two short sides.
No bench means at least one of them started with just nine.

| Rivals · target | Seasons | Dates | Called off | Short | No bench | Full | Bush / Beach / Draw |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Quick · None | 97 | 291 | 135 | 72 | 37 | 84 | 71 / 85 / 0 |
| Quick · 21 | 97 | 291 | 0 | 207 | 134 | 84 | 142 / 149 / 0 |
| Quick · 24 | 93 | 279 | 0 | 194 | 0 | 85 | 134 / 145 / 0 |
| Quick · 26 | 96 | 288 | 0 | 11 | 0 | 277 | 159 / 129 / 0 |
| Played out · None | 24 | 72 | 33 | 11 | 6 | 28 | 15 / 24 / 0 |
| Played out · 21 | 24 | 72 | 0 | 44 | 32 | 28 | 30 / 42 / 0 |
| Played out · 24 | 24 | 72 | 0 | 44 | 4 | 28 | 30 / 42 / 0 |
| Played out · 26 | 24 | 72 | 0 | 15 | 0 | 57 | 29 / 43 / 0 |

| Rivals · target | Won on rep dates | Other wins | Titles | Sacked | Paid signings | Fees |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Quick · None | 185/291 (63.6%) | 692/1067 (64.9%) | 39/97 (40.2%) | 3 | 0 | $0 |
| Quick · 21 | 199/291 (68.4%) | 691/1067 (64.8%) | 41/97 (42.3%) | 5 | 264 | $3,697,900 |
| Quick · 24 | 193/279 (69.2%) | 683/1023 (66.8%) | 36/93 (38.7%) | 4 | 348 | $4,933,400 |
| Quick · 26 | 202/288 (70.1%) | 686/1056 (65.0%) | 36/96 (37.5%) | 5 | 425 | $5,978,700 |
| Played out · None | 47/72 (65.3%) | 154/264 (58.3%) | 5/24 (20.8%) | 2 | 0 | $0 |
| Played out · 21 | 46/72 (63.9%) | 151/264 (57.2%) | 8/24 (33.3%) | 3 | 61 | $890,100 |
| Played out · 24 | 45/72 (62.5%) | 157/264 (59.5%) | 6/24 (25.0%) | 2 | 87 | $1,269,300 |
| Played out · 26 | 52/72 (72.2%) | 168/264 (63.6%) | 9/24 (37.5%) | 2 | 101 | $1,480,800 |

The three result columns refer to the managed club. The last two columns
are totals for extra contracts at all seven rivals. Rep payments are
separate. Across these runs the trial checked 1,150 save round trips,
including the initial seasons. There were 0 walkovers in
26,824 regular League fixtures.

<details>
<summary>Paired changes, early dismissals and small squads</summary>

Compare the same coach in the same years on each seed. Where a trial
ended early, stop both versions at the earlier date for this comparison.
Each seed supplies one difference. Parentheses give its standard error
across seeds. The first five changes are percentage points. Full and
cancelled use all scheduled dates. Club wins on rep dates count the Saturday game
even if the Hotplate was called off. Cash is the coach's balance at the
last shared close. The four played-out repeats check the other setting on
four of the same seeds.

| Comparison | Seeds | Full | Cancelled | Club wins on rep dates | Other wins | Titles | Final cash |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Quick · 21 vs none | 12 | 0.0 (0.0) | −37.5 (6.8) | +3.9 (1.4) | −0.1 (1.5) | +1.7 (4.6) | +$15,678 ($9,233) |
| Quick · 24 vs none | 12 | +0.3 (0.3) | −34.2 (7.4) | +4.4 (3.1) | +0.8 (1.8) | −0.8 (3.1) | +$24,584 ($8,160) |
| Quick · 26 vs none | 12 | +54.2 (9.6) | −37.0 (6.7) | +5.4 (3.6) | +0.2 (1.9) | −2.6 (2.5) | −$5,683 ($17,327) |
| Quick · 26 vs 24 | 12 | +52.8 (9.3) | 0.0 (0.0) | −0.1 (3.4) | −1.8 (1.6) | −1.3 (3.3) | −$23,510 ($13,583) |
| Played out · 21 vs none | 4 | 0.0 (0.0) | −27.5 (16.0) | −0.8 (3.4) | −0.7 (2.4) | +7.5 (4.8) | +$20,983 ($30,297) |
| Played out · 24 vs none | 4 | 0.0 (0.0) | −27.5 (16.0) | −1.7 (1.7) | +0.7 (0.7) | +2.5 (2.5) | −$5,201 ($3,861) |
| Played out · 26 vs none | 4 | +24.2 (14.4) | −27.5 (16.0) | +4.2 (5.3) | +3.2 (1.9) | +10.0 (5.8) | +$15,337 ($34,654) |
| Played out · 26 vs 24 | 4 | +24.2 (14.4) | 0.0 (0.0) | +5.8 (4.8) | +2.5 (1.7) | +7.5 (4.8) | +$20,538 ($37,838) |

| Rivals · target | Early finishes by seed (seasons played) |
| --- | ---: |
| Quick · None | 48299 (3), 48300 (2), 48308 (2) |
| Quick · 21 | 48299 (3), 48300 (2), 48308 (2) |
| Quick · 24 | 48299 (3), 48300 (2), 48302 (6), 48308 (2) |
| Quick · 26 | 48298 (9), 48299 (3), 48300 (2), 48308 (2) |
| Played out · None | 48299 (2), 48300 (2) |
| Played out · 21 | 48299 (2), 48300 (2) |
| Played out · 24 | 48299 (2), 48300 (2) |
| Played out · 26 | 48299 (2), 48300 (2) |

A dismissal in the tenth measured year counts in the total above.
It still gives ten years of results. For the next table take only
dates present under all four rules. Group them by the number fit at
the coach's club in the **no extra offers** run. A club's actual squad
can change later under any rule. The four middle columns give club
wins. The last two count travellers at the coach's club and the team
it faced on Saturday.

| Rivals | Fit | Dates | None | 21 | 24 | 26 | Our trips at 26 | Opponent trips at 26 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Quick | 0–8 | 95 | 60 | 68 | 71 | 71 | 0 | 351 |
| Quick | 9–13 | 110 | 77 | 83 | 84 | 84 | 0 | 393 |
| Quick | 14–16 | 59 | 33 | 33 | 33 | 32 | 104 | 200 |
| Quick | 17+ | 12 | 4 | 4 | 4 | 4 | 40 | 45 |
| Played out | 0–8 | 21 | 18 | 13 | 12 | 16 | 0 | 74 |
| Played out | 9–13 | 25 | 15 | 19 | 19 | 22 | 0 | 89 |
| Played out | 14–16 | 18 | 9 | 9 | 9 | 9 | 36 | 64 |
| Played out | 17+ | 8 | 5 | 5 | 5 | 5 | 27 | 33 |

</details>

<details>
<summary>Cost, injuries and availability</summary>

| Rivals · target | Seasons with hires | Mean signing fee | Mean rating | Travellers | Rep injuries | Rep weeks | Club injuries | Club weeks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Quick · None | 0 | — | — | 3706 | 14 | 24 | 91 | 94 |
| Quick · 21 | 56 | $14,007 | 39.7 | 6596 | 25 | 50 | 89 | 103 |
| Quick · 24 | 61 | $14,176 | 40.3 | 6865 | 26 | 48 | 99 | 104 |
| Quick · 26 | 69 | $14,068 | 39.9 | 7477 | 25 | 50 | 81 | 78 |
| Played out · None | 0 | — | — | 964 | 5 | 15 | 18 | 24 |
| Played out · 21 | 12 | $14,592 | 41.7 | 1647 | 4 | 12 | 19 | 25 |
| Played out · 24 | 14 | $14,590 | 41.6 | 1762 | 7 | 16 | 24 | 30 |
| Played out · 26 | 15 | $14,661 | 41.9 | 1853 | 9 | 18 | 23 | 20 |

Rep injuries and weeks count the two teams on the match sheets. Club
injuries count our match incidents. Club weeks count each injured player
at the weekly check, which can include an injury from the Hotplate.
The two week columns can overlap. A policy that plays more games also
exposes more players to injury.

</details>

### Checking the side split with both rival settings

Beach won 43 of 72 matches with the final rule in the four longer
played-out careers. That was 59.7%, close to the 60% threshold. With
the ordinary draft Beach won 24 of just 39 matches, or 61.5%. Two
of the four clubs made it past Season 3. To check whether those starts
were unusual we ran the other eight seeds again with played-out rivals.

We also ran all twelve with the series off under both rival settings.
Each pair had the same first-year close apart from that setting.
This table shows the rule with extra offers. A coach can be dismissed
earlier under one setting. The twelve careers in each group include
the earlier runs. Count each once.

| Rivals · starts | Played | Bush | Beach | Draws | Short | Called off | Injuries | Hires | Fees |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Quick · First four | 72 | 34/72 (47.2%) | 38/72 (52.8%) | 0 | 5 | 0 | 8 | 98 | $1,393,200 |
| Quick · Other eight | 216 | 125/216 (57.9%) | 91/216 (42.1%) | 0 | 6 | 0 | 17 | 327 | $4,585,500 |
| Quick · All twelve | 288 | 159/288 (55.2%) | 129/288 (44.8%) | 0 | 11 | 0 | 25 | 425 | $5,978,700 |
| Played out · First four | 72 | 29/72 (40.3%) | 43/72 (59.7%) | 0 | 15 | 0 | 9 | 101 | $1,480,800 |
| Played out · Other eight | 219 | 124/219 (56.6%) | 95/219 (43.4%) | 0 | 65 | 0 | 24 | 339 | $4,674,300 |
| Played out · All twelve | 291 | 153/291 (52.6%) | 138/291 (47.4%) | 0 | 80 | 0 | 33 | 440 | $6,155,100 |

For all twelve with the ordinary draft, Beach won
85/156 (54.5%)
with quick rivals and
71/144 (49.3%)
with rivals played out. The draft and the simulation setting can change
the players available in later seasons. The rule for assigning a player
to a side stayed fixed.

<details>
<summary>How many reserves were missing?</summary>

Use only matches played under the final rule. Count empty places
across both sides together. **Capacity fell** counts short games where
the seven rivals could have supplied 26 at annual entry and could no
longer do so on the date.

| Rivals | Short by 1 | By 2 | By 3+ | Capacity fell | Limit | Kept one | Other | Places unfilled |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Quick | 11 | 0 | 0 | 11 | 10 | 1 | 0 | 11/7488 (0.1%) |
| Played out | 62 | 15 | 3 | 80 | 78 | 2 | 0 | 103/7566 (1.4%) |

The next three columns split the short games by what was possible.
**Limit** means the eight clubs could no longer send 26 while leaving
13 fit and sending at most five each. **Kept one** means the shortfall
follows from the same limits after a refusal. A replacement must come
from another club. **Other** counts the remaining short games. The last
column counts empty places out of every possible starting and reserve
place. The club limits and refusals explain all 114 empty places across the two settings.

</details>

### Do short squads gain an advantage?

A coach with a small squad can keep every star and still meet a depleted
opponent. To check how much that helped, we compared the same twelve
starts per setting across all three versions. We stopped at the
earliest dismissal on each seed. The three columns of wins count Saturday
club wins with the series off, with the series and ordinary draft, and
with the series and extra offers. The last two columns count players away
under the final rule.

| Rivals · fit | Seeds | Dates | Wins off | Ordinary draft | Extra offers | Our trips | Opponent trips |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Quick · All | 12 | 267 | 181 | 170 | 191 | 144 | 954 |
| Quick · Under 9 | 8 | 112 | 78 | 74 | 89 | 0 | 407 |
| Quick · 9–13 | 11 | 89 | 61 | 65 | 72 | 4 | 319 |
| Quick · 14+ | 12 | 66 | 42 | 31 | 30 | 140 | 228 |
| Quick · S7–11 | 8 | 117 | 82 | 77 | 95 | 0 | 424 |
| Played out · All | 12 | 288 | 197 | 194 | 220 | 143 | 1015 |
| Played out · Under 9 | 9 | 105 | 70 | 75 | 85 | 0 | 370 |
| Played out · 9–13 | 10 | 113 | 83 | 80 | 94 | 3 | 405 |
| Played out · 14+ | 12 | 70 | 44 | 39 | 41 | 140 | 240 |
| Played out · S7–11 | 9 | 132 | 88 | 95 | 107 | 0 | 459 |

Group the dates by the managed club's number fit with the series off.
The Season 7–11 rows include all squad sizes and overlap the other rows.
A career can contribute to more than one group.

| Rivals · fit | Seeds | Rep dates | Other dates | Difference | Gained / lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| Quick · All | 12 | −1.7 (5.8) | −0.4 (3.8) | −1.3 (8.1) | 5 / 6 |
| Quick · ≤13 | 11 | +10.2 (5.2) | −3.1 (3.9) | +13.3 (7.6) | 6 / 1 |
| Quick · 14+ | 12 | −16.9 (9.0) | +3.3 (3.8) | −20.3 (10.4) | 3 / 8 |
| Quick · S7–11 | 8 | +10.6 (7.5) | −3.2 (4.1) | +13.8 (9.2) | 4 / 3 |
| Played out · All | 12 | +5.7 (4.8) | −2.3 (4.5) | +8.0 (6.7) | 6 / 5 |
| Played out · ≤13 | 10 | +7.5 (7.0) | +2.5 (3.8) | +5.0 (6.9) | 6 / 2 |
| Played out · 14+ | 12 | −0.3 (8.6) | −3.8 (4.6) | +3.5 (10.1) | 5 / 6 |
| Played out · S7–11 | 9 | +14.4 (7.2) | +7.0 (4.7) | +7.5 (7.9) | 7 / 2 |

These changes compare the final rule with the series off. Rep dates and
other dates are changes in club win rates, in percentage points. Difference
subtracts the change on other dates from that on rep dates. Each career contributes
one paired difference. For every rep date in the group we use the other 11 League
rounds of the same season for comparison. Parentheses give one standard
error over seeds. Gained and lost count the coaches who won more or fewer
games on the group's dates. Tied totals count in neither column.

An extra signing, a new injury or a different result can change the club's
later decisions. This measures the whole career. It cannot isolate the effect
of sitting out one match, or predict what would happen if the coach deliberately
sold a player.

### Checking the pattern on 24 fresh careers

On quick scores, all 201 dates with 13 or fewer fit in the first comparison
also had the club in the top two by strength. Those clubs won 139 times
without the series and 161 times with the final rule. We kept that dividing
line and checked a fresh group of seeds 48309–48332. Each played its first
season normally, then up to ten more with quick rivals. We used the same
coach and release policies as in the earlier group. Each new career played
with the series off and on. The first table counts every season played.

| Series | Seasons | Wins on rep dates | Other wins | Titles | Dismissals |
| --- | ---: | ---: | ---: | ---: | ---: |
| Off | 226 | 442/678 (65.2%) | 1666/2486 (67.0%) | 113/226 (50.0%) | 6 |
| On | 220 | 484/660 (73.3%) | 1583/2420 (65.4%) | 82/220 (37.3%) | 7 |

| Fit on Saturday | Seeds | Dates | Wins off | Wins on | Ours away | Opponent away | Change on rep dates | Change on other dates |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 24 | 639 | 415 | 470 | 288 | 2342 | +8.8 (3.3) | −2.3 (2.4) |
| ≤13 fit | 23 | 498 | 320 | 379 | 4 | 1845 | +10.9 (3.1) | −0.4 (2.7) |
| 14+ fit | 24 | 141 | 95 | 91 | 284 | 497 | −3.7 (6.3) | −3.2 (2.8) |
| Top two · ≤13 | 23 | 498 | 320 | 379 | 4 | 1845 | +10.9 (3.1) | −0.4 (2.7) |
| Top two · 14+ | 24 | 140 | 95 | 90 | 280 | 492 | −4.4 (6.3) | −3.1 (2.8) |
| Under 9 | 21 | 255 | 153 | 190 | 0 | 943 | +15.0 (5.6) | −0.1 (4.0) |
| Seasons 2–4 | 24 | 213 | 148 | 141 | 285 | 770 | −2.5 (5.5) | −3.0 (2.7) |
| Seasons 7–11 | 21 | 294 | 182 | 221 | 0 | 1079 | +11.6 (4.9) | −1.4 (3.6) |

The second table compares the same dates up to the earlier dismissal.
Fitness and ranks come from the series-off version. For example, the club
can have 13 fit in that career and 14 when the series runs, so it can send
a player in a row labelled 13 or fewer. The two changes are
in percentage points with one standard error in parentheses. They average
the change within each seed. Several rows overlap.

23 coaches had dates on both sides of the 13-fit line.
Among them the change in Saturday win rate below or at the line minus
the change above it was +16.8 (6.7) points. Limiting that
comparison to top-two clubs gave +17.6 (6.8) points across
23 coaches. Differences in age, spending, injuries and
opponents can still affect the comparison.

On all 498 dates at or below 13 fit in the series-off career, the club
also ranked in the top two by strength. It gained an average of 10.9
percentage points in Saturday wins across those seeds. We have little
evidence here about weaker clubs. These coaches chose their squads for
the season, so this test cannot say what selling down to 13 would do.

Bush won 348 matches and Beach won 311. The remaining match was a draw.
All 660 went ahead, including 25 with a short bench. There were 59 rep
injuries in 17,134 trips. We checked 1,036 save round trips and counted
no walkovers across 24,976 regular League fixtures in these careers.

<details>
<summary>Checking the effect of recruiting on titles</summary>

After seeing early title changes we ran a third version on the same
24 seeds with the series and ordinary recruiting. We stopped all three at
the first dismissal on each seed. These are shared seasons only.

| Rule | Years | Wins on rep dates | Other wins | First | Titles | Called off |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 208 | 404/624 (64.7%) | 1535/2288 (67.1%) | 112 | 106/208 (51.0%) | — |
| Ordinary draft | 208 | 434/624 (69.6%) | 1514/2288 (66.2%) | 120 | 86/208 (41.3%) | 316 |
| Extra offers | 208 | 458/624 (73.4%) | 1502/2288 (65.6%) | 116 | 78/208 (37.5%) | 0 |

| Change | Club wins on rep dates | Other wins | Regular wins | First | Titles | More / fewer titles | Final cash |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary vs off | +5.3 (3.5) | −1.9 (2.6) | −0.4 (2.4) | −0.2 (6.5) | −8.3 (4.4) | 5 / 11 | +$5,064 ($17,605) |
| Extra offers vs ordinary | +3.7 (1.5) | −0.4 (1.3) | +0.5 (1.2) | −1.1 (4.1) | −5.2 (4.4) | 8 / 13 | −$11,334 ($11,067) |
| Extra offers vs off | +9.0 (3.3) | −2.3 (2.4) | +0.1 (2.1) | −1.3 (6.8) | −13.6 (4.7) | 8 / 14 | −$6,271 ($21,564) |

Regular wins use all 14 rounds. The first five changes are in percentage
points. Each seed supplies one change, with the standard error in parentheses.
The next column counts coaches with more or fewer titles over the shared years. Final
cash compares the last shared close. At that close the best nine with
extra offers differed from the ordinary draft by
+0.18 (0.25) rating points on average.
This check was prompted by the earlier results. It uses the same clubs
again.

</details>

### A separate check on titles

The difference in titles on the 24 starts prompted another test. We
chose 40 fresh starts, seeds 48333–48372, before running it. Each one
played up to ten measured seasons on quick scores in all three versions.
We kept the opening year, coach and release policy the same as in the
previous test. The first two tables use only seasons that all three
versions finished on that seed. A club reaching the grand final counts
in both finals columns.

| Series | Shared seasons | Regular wins | First | Semi-final | Grand final | Titles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 328 | 3068/4592 (66.8%) | 186 | 278 | 199 | 147/328 (44.8%) |
| Ordinary draft | 328 | 3055/4592 (66.5%) | 193 | 276 | 194 | 136/328 (41.5%) |
| Extra offers | 328 | 3089/4592 (67.3%) | 189 | 282 | 200 | 140/328 (42.7%) |

| Change | Regular wins | First | Semi-final | Grand final | Titles | More / fewer titles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary vs off | +1.2 (1.8) | +3.2 (3.5) | +3.6 (4.3) | +0.7 (4.0) | −1.5 (3.8) | 14 / 17 |
| Extra offers vs ordinary | +0.6 (0.8) | −0.2 (2.5) | +1.1 (1.7) | +1.3 (2.1) | +1.8 (2.8) | 15 / 10 |
| Extra offers vs off | +1.9 (1.7) | +2.9 (3.7) | +4.7 (3.5) | +2.1 (4.2) | +0.3 (4.0) | 17 / 15 |

Regular wins use all 14 rounds. The next four columns use the fraction
of seasons that the club finished first, reached each final or took the
title. The changes are percentage points, with a standard error in
parentheses. Each seed contributes one change. The last column counts
coaches with more or fewer titles across their shared seasons.

With 24 starts we had seen 106 titles without the series and 78 with
extra offers in 208 shared seasons. On the 40 new starts the gap was
seven titles in 328 shared seasons, or −2.1 percentage points. That
gives longer careers more weight. Counting each coach equally gives
+0.3 points with a standard error of 4.0. The change from ordinary
recruiting to extra offers was +1.8 points with a standard error of
2.8. Both gains and losses in title rate remain plausible. We kept
the club finals and the match engine unchanged.

Across all three versions we checked for outstanding rep duty after
26,525 weekly advances and at the beginning of 23,342 weeks outside
the call dates. Only a current, confirmed rep booking could leave a
player away. No absence carried into a later club week or the finals.

<details>
<summary>How the finals went and who finished the trial</summary>

| Series | Finals won | Mean margin | Starters | Our rating | Opponent rating | Walkovers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 346/477 (72.5%) | +7.2 | 8.11 | 75.3 | 49.2 | 0 |
| Ordinary draft | 330/470 (70.2%) | +7.4 | 8.07 | 75.4 | 48.8 | 0 |
| Extra offers | 340/482 (70.5%) | +6.5 | 8.02 | 75.6 | 48.8 | 0 |

Each row combines semi-finals and grand finals reached in the shared
seasons. Margin counts points for minus points against. Starters count
the coach’s players at kick-off. The two ratings use each club’s normal
squad strength at the start of that week. Different clubs can reach a
final in each version. The games in each row may therefore differ.

This last table includes every season, even if one of the three careers
ended earlier than the others.

| Series | Seasons | Titles | Sacked | Bush / Beach | Played | Short | Cancelled | Rep injuries / trips |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 334 | 148 | 16 | — | 0 | 0 | 0 | — |
| Ordinary draft | 362 | 143 | 15 | 269 / 273 | 543 | 267 | 543 | 50 / 12,796 |
| Extra offers | 365 | 148 | 11 | 565 / 529 | 1,095 | 42 | 0 | 91 / 28,426 |

We checked 2,482 save round trips. There were no walkovers in 59,416
regular League fixtures.

</details>

## What a new coach should expect

We went back to [the two groups of 48 careers](rep-footy-tuning.md#checks-after-the-changes)
and ran each one with the final rule. Planned starts evenly cover all three
divisions. Earned starts play their first season normally. Half in each
group play out rival games. Each policy kept the same coach, career, division
and rival setting. All 96 series-off result files matched their earlier
versions byte for byte.

**Release** takes the selectors' teams. **Keep** holds back the highest-rated
club player each time. “Before” uses ordinary recruiting. “After”
allows extra offers. Both versions use the same payment rules, limits,
costs and dates.

| Starts | Dates before / after | Short before / after | Called off before / after | After · Bush / Beach / Draw | After · no bench |
| --- | ---: | ---: | ---: | ---: | ---: |
| Planned · release | 432 / 432 | 68 / 17 | 0 / 0 | 214 / 217 / 1 | 0 |
| Planned · keep | 432 / 432 | 87 / 22 | 0 / 0 | 194 / 238 / 0 | 0 |
| Earned · release | 429 / 429 | 103 / 27 | 0 / 0 | 204 / 225 / 0 | 0 |
| Earned · keep | 420 / 420 | 97 / 29 | 1 / 0 | 200 / 219 / 1 | 0 |

**The cancellation on seed 43190.** In Week 12 of Season 4 the coach had
14 fit and kept the only nominee. With ordinary recruiting the match was
called off. Everyone stayed home and nobody paid a cost. With the new rule
the seven rivals sent 26 players. Both sides took 13, Bush won 8–0 and the
coach's nominee lost 10 morale. The club received no fee in either version.

| Starts | Same results / 48 | Full games | Club wins on rep dates | Other wins | Titles | Final cash |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · release | 26 | +11.8 (2.7) | +0.2 (1.4) | +0.3 (0.5) | −2.1 (1.8) | +$1,494 ($3,047) |
| Planned · keep | 21 | +15.0 (2.7) | −0.9 (1.6) | −0.4 (0.9) | 0.0 (2.2) | −$4,939 ($6,571) |
| Earned · release | 17 | +17.6 (2.4) | +1.6 (1.6) | −1.5 (0.7) | +0.7 (2.3) | +$2,571 ($3,059) |
| Earned · keep | 20 | +16.0 (2.4) | −0.2 (1.8) | −1.3 (0.8) | 0.0 (2.8) | +$2,712 ($3,683) |

Each change uses the shared seasons of the same seed, as in the longer
trial. The first count compares all recorded results, including the
calls, injuries and finances. The remaining columns show the change
after introducing the extra offers. Full games, club wins and titles
use percentage points. Parentheses give one standard error.

### The whole series against no series

Here off means playing the ordinary League with no series.

| Starts | Seasons | Club wins on rep dates | Other League wins | First | Titles | Sacked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · off | 144 | 242/432 (56.0%) | 907/1584 (57.3%) | 43 | 38/144 (26.4%) | 6 |
| Planned · release | 144 | 246/432 (56.9%) | 909/1584 (57.4%) | 38 | 39/144 (27.1%) | 5 |
| Planned · keep | 144 | 253/432 (58.6%) | 904/1584 (57.1%) | 43 | 40/144 (27.8%) | 4 |
| Earned · off | 141 | 260/423 (61.5%) | 983/1551 (63.4%) | 67 | 52/141 (36.9%) | 4 |
| Earned · release | 143 | 280/429 (65.3%) | 1000/1573 (63.6%) | 67 | 56/143 (39.2%) | 2 |
| Earned · keep | 140 | 264/420 (62.9%) | 978/1540 (63.5%) | 71 | 59/140 (42.1%) | 5 |

Club win rates include draws in the denominator. The first win column covers
the three Saturdays set aside for Bush v Beach, including cancellations and
the matching dates with the series off. The other column covers the remaining
11 regular rounds. First means top of the ladder. Titles are grand final wins.
The counts include every season played. We checked 2,672 save round trips, including the setup years.

| Change | Pairs | Wins on rep dates | Other wins | Titles | Short games | Final cash |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · Release vs off | 48 | +0.9 (3.3) | +0.1 (1.7) | +0.7 (3.6) | +3.9 (1.1) | +$15,501 ($9,546) |
| Planned · Keep vs off | 48 | +2.5 (3.3) | −0.2 (1.9) | +1.4 (4.0) | +5.1 (1.3) | +$10,685 ($8,961) |
| Planned · Keep vs release | 48 | +1.6 (2.9) | −0.3 (1.6) | +0.7 (4.7) | +1.2 (1.1) | −$4,815 ($8,680) |
| Earned · Release vs off | 45 | +3.5 (3.8) | −0.1 (1.4) | +3.0 (5.3) | +6.2 (1.4) | +$17,680 ($6,250) |
| Earned · Keep vs off | 42 | +1.1 (3.1) | −0.1 (1.3) | +5.6 (7.2) | +6.9 (1.5) | +$16,890 ($6,666) |
| Earned · Keep vs release | 44 | −0.5 (3.5) | +0.6 (1.6) | +4.5 (5.2) | +0.8 (1.4) | +$2,643 ($5,676) |

The changes use complete pairs where both coaches finished three measured
years. A dismissal in the last year counts as a complete trial. The rates
are percentage points. Short games use all scheduled dates. Parentheses
give one standard error, taking one difference per seed.

<details>
<summary>Early finishes</summary>

| Policy | Seed | Seasons played |
| --- | ---: | ---: |
| Earned · off | 43150 | 2 |
| Earned · off | 43176 | 2 |
| Earned · off | 43187 | 2 |
| Earned · release | 43187 | 2 |
| Earned · keep | 43151 | 2 |
| Earned · keep | 43166 | 2 |
| Earned · keep | 43187 | 2 |
| Earned · keep | 43196 | 2 |

</details>

<details>
<summary>Who missed Saturday, injuries and money</summary>

| Starts | Fit | Dates | Wins off | Wins before | Wins after | Ours away | Opponent away |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · release | ≤13 | 93 | 66 | 56 | 57 | 15 | 331 |
| Planned · release | 14–16 | 249 | 125 | 140 | 138 | 589 | 844 |
| Planned · release | 17+ | 90 | 51 | 49 | 51 | 353 | 259 |
| Planned · keep | ≤13 | 93 | 66 | 62 | 62 | 2 | 328 |
| Planned · keep | 14–16 | 249 | 125 | 148 | 140 | 342 | 875 |
| Planned · keep | 17+ | 90 | 51 | 47 | 51 | 256 | 283 |
| Earned · release | ≤13 | 135 | 95 | 97 | 98 | 31 | 485 |
| Earned · release | 14–16 | 237 | 137 | 147 | 154 | 460 | 793 |
| Earned · release | 17+ | 51 | 28 | 26 | 23 | 205 | 169 |
| Earned · keep | ≤13 | 129 | 92 | 92 | 92 | 3 | 473 |
| Earned · keep | 14–16 | 234 | 136 | 144 | 139 | 262 | 811 |
| Earned · keep | 17+ | 51 | 28 | 27 | 30 | 165 | 178 |

Group by fitness in the series-off run, using only dates the three
trials have in common. Trips count the final rule. A later signing or
injury can change who's fit when that date comes around.

| Starts | Per club | Ours | Opponent | Our trips | Unused | Our XP | Our fee per year |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · release | 3.24 | 2.22 | 3.32 | 957 | 80 | 51,806.5 | $11,181 |
| Planned · keep | 3.24 | 1.39 | 3.44 | 600 | 46 | 34,630 | $7,009 |
| Earned · release | 3.24 | 1.62 | 3.43 | 696 | 9 | 37,039 | $5,773 |
| Earned · keep | 3.24 | 1.02 | 3.53 | 430 | 8 | 23,625 | $3,714 |

Per club, Ours and Opponent are averages per scheduled date. Our trips,
unused reserves from our club and XP are totals.

| Starts | Club injuries | Club weeks | Rep injuries | Rep weeks | Our rep injuries | Walkovers | League fixtures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · off | 146 | 154 | 0 | 0 | 0 | 0 | 8064 |
| Planned · release | 140 | 141 | 37 | 75 | 3 | 0 | 8064 |
| Planned · keep | 134 | 142 | 41 | 87 | 3 | 0 | 8064 |
| Earned · off | 140 | 139 | 0 | 0 | 0 | 0 | 7896 |
| Earned · release | 136 | 146 | 45 | 87 | 5 | 0 | 8008 |
| Earned · keep | 113 | 111 | 36 | 75 | 1 | 1 | 7840 |

Club injuries count our match incidents. Club weeks count each injured
squad member at the weekly check. Rep injuries and their duration cover both
representative teams. The week columns can overlap. League fixtures include
every club in the regular rounds.

| Starts | Season cash | Final cash | Payroll | Best nine | Our annual fees | Per rival |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · off | $218,272 | $275,499 | $420,110 | 70.58 | $0 | $0 |
| Planned · release | $228,083 | $290,999 | $419,085 | 70.62 | $11,181 | $16,018 |
| Planned · keep | $223,922 | $286,184 | $421,312 | 70.71 | $7,009 | $16,608 |
| Earned · off | $115,949 | $146,956 | $358,028 | 66.40 | $0 | $0 |
| Earned · release | $128,945 | $164,137 | $359,497 | 67.02 | $5,773 | $11,688 |
| Earned · keep | $129,207 | $165,979 | $359,561 | 66.92 | $3,714 | $12,012 |

Season cash, payroll and best nine are means at season close. Final cash
uses third seasons only. Fees come from the settled travelling lists.
The last column averages the payments across the seven rivals per season.

**The one walkover.** On seed 43194 we replayed all 75 measured weeks
with the coach keeping one player and rivals playing out their games.
The same calls, results and final balances came back. In Season 4,
Round 13, Saltbush lost 24–0 to the Larrikins by forfeit. The minimum
for a rival was 13. Saltbush had 15 fit in Weeks 16–20, 13 in Week 21
and 12 in Week 22. The three injured players were the whole shortfall.
Nobody was away and there had been no rep injury that season.

</details>

<details>
<summary>Club strength, squad limits and the cost of keeping a player</summary>

Rank the eight clubs by the strength of their best nine on each date.
Demand is the average number picked before applying the club limits.
Sent counts actual travellers per club. When demand exceeded the
allowance, we recorded which rule limited it. At 18 fit, the limit of
five and the floor of 13 tie. Results include clubs with nobody away.

| Release · rank | Club-weeks | Demand | Sent | Sent five | Limit | Both | Floor | Club wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · 1–2 | 864 | 7.89 | 3.61 | 375 | 41 | 308 | 455 | 60.4% |
| Planned · 3–6 | 1728 | 2.43 | 3.62 | 485 | 11 | 113 | 208 | 48.0% |
| Planned · 7–8 | 864 | 0.25 | 2.12 | 39 | 0 | 0 | 0 | 43.2% |
| Earned · 1–2 | 858 | 7.89 | 2.91 | 210 | 51 | 96 | 586 | 58.6% |
| Earned · 3–6 | 1716 | 2.34 | 3.80 | 514 | 17 | 18 | 139 | 49.8% |
| Earned · 7–8 | 858 | 0.43 | 2.46 | 42 | 0 | 0 | 0 | 41.6% |

For the managed club, hold the ranks fixed at their value without the
series. Compare the same club on the same date after adding rep footy.
This uses complete three-year pairs. A coach can change the squad in
later seasons.

| Release · ranks in off | Dates | Off wins | Release wins | Ours away | Opponent away |
| --- | ---: | ---: | ---: | ---: | ---: |
| Planned · 1–2 | 323 | 186 | 195 | 664 | 1087 |
| Planned · 3–8 | 109 | 56 | 51 | 293 | 347 |
| Earned · 1–2 | 401 | 254 | 268 | 655 | 1373 |
| Earned · 3–8 | 4 | 1 | 1 | 11 | 12 |

The last table shows the coach keeping the highest-rated nominee home.
Before and after are median morale on either side of the whole week.
That includes Saturday's club result.

| Keep | Cost | Refusals | Before | After | At 10 or less | At 1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned | 10 | 126 | 52 | 42 | 0 | 0 |
| Planned | 15 | 118 | 45 | 31 | 0 | 0 |
| Planned | 20 | 92 | 36 | 19 | 1 | 0 |
| Earned | 10 | 106 | 52 | 42 | 0 | 0 |
| Earned | 15 | 89 | 44 | 30 | 0 | 0 |
| Earned | 20 | 68 | 37 | 19 | 0 | 0 |

</details>

<details>
<summary>The same clubs with quick and played-out rival matches</summary>

For each group we ran its 24 played-out starts a second time with quick
rivals. Each pair shared the same season close before the first measured
entry, apart from that preference. The first two columns show club wins
on the three rep dates each year. Read the next three as played out / quick.

| Starts | Played out | Quick | Other wins | Titles | Seasons |
| --- | ---: | ---: | ---: | ---: | ---: |
| Planned · off | 109/216 (50.5%) | 126/216 (58.3%) | 448 / 424 | 12 / 21 | 72 / 72 |
| Planned · release | 121/216 (56.0%) | 132/216 (61.1%) | 438 / 448 | 14 / 17 | 72 / 72 |
| Planned · keep | 107/216 (49.5%) | 123/216 (56.9%) | 429 / 415 | 15 / 22 | 72 / 72 |
| Earned · off | 116/210 (55.2%) | 134/213 (62.9%) | 492 / 494 | 26 / 26 | 70 / 71 |
| Earned · release | 148/216 (68.5%) | 138/213 (64.8%) | 499 / 483 | 30 / 26 | 72 / 71 |
| Earned · keep | 127/210 (60.5%) | 138/213 (64.8%) | 486 / 482 | 24 / 24 | 70 / 71 |

For each seed, subtract the series-off win rate from the rate with the
series. Do this in each setting. The table below gives the difference
between those changes, played out minus quick. Estimates use complete
three-year sets. Changes and standard errors are in percentage points.
The two settings can already produce different results with the series
off. A change in this table can come from either trial.

| Starts vs off | Pairs | Saturday wins | Other wins | Titles |
| --- | ---: | ---: | ---: | ---: |
| Planned · release | 24 | +2.8 (6.9) | −4.3 (3.5) | +8.3 (8.3) |
| Planned · keep | 24 | +0.5 (6.5) | −1.3 (3.9) | +2.8 (9.6) |
| Earned · release | 21 | +10.6 (5.6) | 0.0 (3.5) | +9.5 (8.3) |
| Earned · keep | 20 | −3.3 (3.7) | −0.3 (3.7) | +1.7 (14.8) |

</details>

### Picking Saturday’s opponent

We repeated [the coaching check](rep-footy-tuning.md#picking-saturdays-opponent) with the
new recruiting rule. Each group includes the 24 starts with quick rival
scores.
On a coaching date, back Bush and take the best unselected Bush player
from the next opponent who can make a legal swap. Start at the back of
the chosen list. Leave our own players alone and keep trying until the
other club hits its limit or no swap works. The preview and the saved
travellers had to agree. Our club still released everyone.

| Starts | Coached dates | Already at limit | Dates changed | Extra opponents / room | Club wins before / after | Bush series wins before / after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned | 153 | 97 | 56 | 134 / 134 | 125/216 / 128/216 | 36/72 / 41/72 |
| Earned | 132 | 99 | 33 | 79 / 83 | 132/213 / 138/213 | 36/71 / 41/71 |

| Starts | Three-year pairs | Club wins on rep dates | Other wins | Titles | Bush match wins | Bush series wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned | 24 | +1.4 (4.4) | −2.7 (2.6) | −1.4 (5.1) | +4.2 (4.9) | +6.9 (9.8) |
| Earned | 23 | +2.9 (2.6) | −1.3 (1.4) | −1.4 (4.4) | +4.8 (2.9) | +7.2 (4.2) |

The first table counts every year. Room means the opponent's allowance
less the players already travelling. Club wins count the Saturday League
games on all three dates each year. Allegiance and position can still
limit a coach's choices. The second compares complete careers with ordinary release
on the same seeds. The changes are percentage points with a standard
error in parentheses. A Bush series win requires more wins than Beach.
Retaining a plate on a tie earns no win. The match rate includes all
scheduled dates. The coach can lose the job and hence the chance to make
the next swap. The comparison includes dates with no choice.

The opponent was already at its limit on 196 of 285 coached dates.
Taking 213 extra opponents across the other 89 dates went with three
more Saturday wins on planned starts and six more on earned starts.
The estimates are too uncertain to justify restricting the coach's
choice further. Watch for coaches doing this repeatedly in the trial.

### Save growth and old records

We continued the original two quick careers under the new rules and
tried both with the series off. Each coach played until dismissal or
Season 30. The first 117 observations on the rep dates matched the
earlier long runs. At every season end we checked both records, including
joint leaders as of each prior season, and each representative’s calls,
games, tries and series wins. A player checked again the next season
counts again.

| Seed · rule | Last year | Save checks | Played / called off | Retired reps | Honours checks | Final size | Rep field |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 48297 · off | 12 | 25 | — | 0 | 0 | 1,249,262 | 0 |
| 48297 · release | 14 | 29 | 39 / 0 | 27 | 835 | 1,505,790 | 174,465 |
| 48298 · off | 27 | 55 | — | 0 | 0 | 1,717,515 | 0 |
| 48298 · keep | 10 | 21 | 27 / 0 | 9 | 433 | 1,316,545 | 124,621 |

Sizes are UTF-8 bytes using the game's [storage format](../../src/core/storage/saveJson.ts).
The rep field is the stored array of series. Separate changes elsewhere
in a career, including recruitment and the number of seasons played, also
affect the final size.

**Storage only.** To compare the same 30 season closes, we repeated seed
48297 twice with the QA runner setting club results to wins. Both clubs
entered Championship in Season 2 and stayed there. These careers do not
contribute to any balance comparison. We checked 122 save
round trips. The series version kept 87 match entries.

| Storage only | S5 | S11 | S20 | S25 | S30 | Rep field at S30 | First over 2 MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| off | 1,035,132 | 1,228,156 | 1,540,097 | 1,664,876 | 1,831,272 | 0 | — |
| release | 1,093,232 | 1,373,970 | 1,841,591 | 2,053,938 | 2,296,471 | 385,536 | 26 |

The final saves differed by 465,199 bytes. The last column shows the
first season with a weekly snapshot above the
2,097,152-byte raw limit in the separate [web-save draft](https://github.com/ch-leon/nrl-sim/pull/1978).
We measured the local state at the end of each week. Browser quota, a
parked live match and the encoded network request have separate sizes.
No career was uploaded.

The controlled series save crossed that limit in Season 26. On a
667 × 375 Chromium phone profile, we enabled rep footy, imported the
Season 30 close and exported it again (2,296,471 bytes). We chose Local
for Season 31. The next export was 2,123,779 bytes. After two
reloads the previous 29 series, their 87 entries and the empty 30th
series were intact. We also compared the club, history, money, squad,
league and random state with the saved copies. Keep the records intact
and recheck eligibility before offering web sync to trial careers.

## Checking the new season on a phone

We loaded the Season 11 close twice on a clean 667 × 375 Chromium phone
using Import save in the unpacked web build. We picked Local again. The
first time we left the settings alone. The second time we tapped the title
logo five times, opened Settings → Developer settings, enabled Rep footy
and reloaded before importing. The ordinary entry recorded 12 arrivals.
The second recorded 24, including the 12 paid signings in the replay
above. The coach's squad, cash, cap, free agents and random state agreed.
Each branch survived another reload with the same rosters and payments.

A separate local build used `VITE_RELEASE=1` and `VITE_DEV_SETTINGS=0`.
On a clean browser, then with both the old experiment preference and the
logo unlock already stored, both annual choices gave the ordinary entry.
The Settings screen stayed closed to experiments. The 10 earlier series
remained available. Neither test published a build.

In another career we started at a Championship call with five players
from each of the two Saturday opponents. Keeping one player dropped the
quote from $7,500 to $6,000. We sent all five, coached the rep match,
returned to the club and reloaded. No wallet had been paid yet. After
Saturday the summary showed $7,500 and the other seven clubs received
$31,500 in total. After subtracting each rival's match income, the
change in every balance matched its number of travellers times $1,500.
There were no transfers at these clubs that week. A second reload kept
the same balances and the same receipt.

## How to repeat the checks

Use a fresh worktree of this branch and the [career runner](https://github.com/ch-leon/nrl-sim/tree/b95f5a100534a1627b32608b3139e2f35288ba55)
from [#1951](https://github.com/ch-leon/nrl-sim/pull/1951). The runner has
no role in the web build. These commands play the new groups of 48 and
repeat the 24 played-out starts under quick results. The runner saves
each career separately under `e2e-output`. The upper index is exclusive.
For a faster run split the first group by adding `--step 3` and first
indices 0, 1 and 2. Use 48, 49 and 50 for the second group. The two
quick repeats already use a step of two.

```sh
git worktree add --detach ../hotplate-cover 4949622a
cd ../hotplate-cover
git restore --source=b95f5a10 --worktree -- scripts/qa-rep-footy.ts \
  src/qa/personas/league.ts src/qa/personas/repFooty.ts \
  src/qa/personas/repFootyReport.ts tests/qa/repFooty.test.ts
npm ci
npx vitest run tests/systems/repRecruitment.test.ts tests/qa/repFooty.test.ts
trial() { npx vite-node scripts/qa-rep-footy.ts -- "$@"; }
trial --count 48 --out e2e-output/hotplate-game
trial --first 48 --count 96 --earned --out e2e-output/hotplate-check
trial --first 1 --step 2 --count 48 --quick-rivals --out e2e-output/hotplate-game-cross
trial --first 49 --step 2 --count 96 --earned --quick-rivals --out e2e-output/hotplate-check-cross
trial --report --count 48 --out e2e-output/hotplate-game
trial --report --first 48 --count 96 --earned --out e2e-output/hotplate-check
trial --report --first 1 --step 2 --count 48 --out e2e-output/hotplate-game \
  --compare-quick e2e-output/hotplate-game-cross
trial --report --first 49 --step 2 --count 96 --earned --out e2e-output/hotplate-check \
  --compare-quick e2e-output/hotplate-check-cross
```

The [previous study](rep-footy-tuning.md#repeating-the-trials) gives the
commands for the controls without extra offers. Keep the directories
separate. The private results archive includes the synthetic Season 11
close, all four Season 12 replays, career samples and the extra scripts
for the coach choices and long careers. To repeat the long comparison
put the supplied scripts in `e2e-output` in the worktree above.

```sh
npx vite-node e2e-output/depth-comparison.ts -- --count 12 --target 0,21,24,26
npx vite-node e2e-output/depth-comparison.ts -- --count 4 --live --target 0,21,24,26
npx vite-node e2e-output/series-off.ts -- --count 12
npx vite-node e2e-output/series-off.ts -- --count 4 --live
npx vite-node e2e-output/depth-comparison.ts -- --first 4 --count 12 --live \
  --target 0,26 --out e2e-output/depth-repeat
npx vite-node e2e-output/series-off.ts -- --extend --live
(cd e2e-output && python3 series-off.py)
npx vite-node e2e-output/club-size.ts -- --first 12 --count 36
npx vite-node e2e-output/depth-comparison.ts -- --first 12 --count 36 \
  --target 0 --out e2e-output/depth-size-standard
(cd e2e-output && python3 club-size.py)
npx vite-node e2e-output/finals.ts
(cd e2e-output && python3 finals.py)
npx vite-node e2e-output/span.ts -- 48297 off
npx vite-node e2e-output/span.ts -- 48297 release
npx vite-node e2e-output/span.ts -- 48298 off
npx vite-node e2e-output/span.ts -- 48298 keep
npx vite-node e2e-output/span.ts -- --storage 48297 off
npx vite-node e2e-output/span.ts -- --storage 48297 release
(cd e2e-output && python3 span.py)
npx vite-node e2e-output/coach-coverage.ts -- 0 96 2
(cd e2e-output && python3 summarise-depth.py)
(cd e2e-output && python3 coach-coverage.py)
npx vite-node e2e-output/walkover.ts
```

The comparison script changes the offer limit only in its own QA process.
When the coaches reach annual entry it checks the same closed save
without extra offers before playing on. No part of this report requires
changing the match engine, the public build or a player's save.
