# Bush v Beach with the revised rules

26–27 December 2026 · Private AU League trial · [Tuning #1943](https://github.com/ch-leon/nrl-sim/issues/1943) · [Rules](../specs/rep-footy.md)

| Rule | Original series | New series |
| --- | --- | --- |
| Combined club limit | Four | Five |
| Fit players protected at each club | 13 | 13 |
| Keeping the same player home | 10, 20 then 30 morale | 10, 15 then 20 morale |
| Match base per traveller | One quarter | One eighth |
| Eligible clubs | Managed club | Every sending club |
| Local / Championship / Premier | $2,000 / $3,000 / $4,500 | $1,000 / $1,500 / $2,250 |

## What we kept and why

The [first comparison](https://github.com/ch-leon/nrl-sim/pull/1951) varied
the club limit, morale cost and fee one at a time. This test uses them together.

- **Keep the fifth place and leave 13 fit.** On the same 48 established
  starts, releasing everyone left 68 of 432 matches with a short bench.
  The original rules gave 120. The limit of five only helps clubs with cover.
  On the 48 new starts, one or both teams still lacked reserves in 103
  of 429 matches under release.
- **Keep the smaller repeat costs.** None of the 157 third refusals ended
  the week at 10 morale or less. Median morale fell from 36 to 19 on the established
  starts and from 37 to 19 on the new starts. The original third refusal left 83 of 99 at 10 or less.
- **Pay an eighth to every sending club.** Releasing everyone paid the
  managed club $11,222 a year on established starts, down from $22,378.
  On the new starts it paid $5,832. Adding rival fees changed
  no reported game or season result across the 144 planned runs. The
  phone test below checks where the money went.
- **Leave the 50 base XP, +8 morale, match engine and side draw alone.**
  Neither keeping a star nor releasing everyone gave a clear title
  advantage across both groups. Across the four full groups, the largest
  win share was Beach’s 229 of 432 games (53.0%) on the planned keep runs. That
  stays below the 60% trigger.

Keep the experiment off by default. One call fell through at Week 12
of Season 4 on seed 43190. The coach held back the club's only nominee.
The seven rivals already had all 21 of their available places spoken for.
The [next check](https://github.com/ch-leon/nrl-sim/issues/1949) follows
ageing squads and tests paid preseason cover.

## A series keeps its deal

Save v70 records one set of terms when a series starts. The original v67–69
series keeps a limit of four, costs of 10, 20 then 30, and a quarter of the match
base for the managed club only. The next series uses the new terms. An upgrade
does not change allegiance, grant a job retroactively or pay any back fees.

We loaded 25 actual saves produced by the earlier phone builds. Nine came from
[v67](https://github.com/ch-leon/nrl-sim/pull/1936), three from
[v68](https://github.com/ch-leon/nrl-sim/pull/1939) and thirteen from
[v69](https://github.com/ch-leon/nrl-sim/pull/1942). All loaded without repairs.
The series contents apart from the new terms marker, squad, money at every
club and random state survived. Then we imported six of those saves on a
667 × 375 phone at Larger text and played the club interval. We checked again
after reloading. In each case the old and upgraded builds agreed on the rep
score, match sheet, receipts, every club balance and random state.

| Save before import | Bush–Beach | Managed payment | Refusal |
| --- | ---: | ---: | ---: |
| v67 · Week 15 call | 0–4 | $2,000 | 30 |
| v68 · edited Beach team | 6–7 | $0 | None |
| v69 · coached match in progress | 8–16 | $0 | None |
| v69 · coached result awaiting Saturday | 8–16 | $0 | None |
| v69 · spectator in progress | 0–31 | $4,000 | None |
| v69 · spectator result awaiting Saturday | 0–31 | $4,000 | None |

In the new Local phone trial the quote, saved answer and weekly summary agreed
for all three games. Keeping Taj Scrumworth cost 10, 15 then 20 morale and the
other traveller brought in $1,000 each time. The club won once and lost twice.
Watching the second game after a reload gave Bush 4, Beach 22. In the second
career we earned the job, changed the Beach side and restored a defensive call.
Beach won 10–6. All five saves from the two journeys reopened through Import save.
On the three Local dates and the coached date we checked all seven rival wallets
after Saturday. We deducted each club's match income and checked that the remaining
change equalled its fee times its travellers. All seven rival rosters stayed intact on each of those dates.

The automated [terms](../../tests/systems/repTerms.test.ts) and
[payment](../../tests/systems/repPayments.test.ts) tests exercise both deals.
A withdrawal pays the club that supplies the replacement. A player on the bench
for the whole game travels and earns the fee. A rep match called off pays nobody.
A completed rep match still pays if the club game is a walkover. A save failure
cannot grant a second payment. A rival wallet stays within its ordinary bounds.
A paid receipt gives no club a salary cap increase.

## Did coaching and career records change the games?

Before combining those adjustments, we repeated the [original 48 starts](https://github.com/ch-leon/nrl-sim/pull/1951)
after adding the job, live matches, rival coach, honours and save v70. We
kept the four-player limit and the original fee for the managed club. We used the
smaller refusal costs. The QA coach accepted the selectors' team and let
Play Week run every match.

All 144 career results matched their earlier counterparts. Off and release agreed with the original
runs. Keep agreed with the earlier trial at 10, 15 and 20. We compared every
reported week and season, including how many were fit or away, club
results, rep scores, assignment XP, injuries and money. We also compared save counts
and walkovers. The save version changed, so the comparison excludes the
starting save fingerprint and the description of the rules. It checks what
happens when nobody edits a team or makes a live call.

## Checks after the changes

We compared release, keep and series off in two groups of careers.
Release accepts the selectors' teams. Keep holds back the highest-rated
club player on each call. The same player can be refused again. Both let
Play Week run the match. The [original trial](https://github.com/ch-leon/nrl-sim/pull/1951)
describes the QA coaches, first changes and separate bench experiment.

- **Planned** uses seeds 43101–43148 to cover every division. One or two
  controlled title seasons establish the club. The next three seasons run
  normally. We hold the division fixed.
- **Earned** starts fresh careers on 43149–43196. The first year in Local plays
  normally. 12 won the title and chose Championship. Of the coaches
  who stayed in Local, 8 led the ladder without a title and
  28 did neither.

Each group has 48 careers. The manager, division and rival setting stayed
the same across policies on each seed. Half used quick rival scores and half
played out the matches. Every policy matched the same closed career before
annual entry. Keep the estimates for the two groups separate. These trials
use the revised terms **before** the [follow-up on thin leagues](https://github.com/ch-leon/nrl-sim/issues/1949).

### Club results

| Starts | Seasons | Club wins on rep dates | Other League wins | First | Titles | Sacked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · off | 144 | 242/432 (56.0%) | 907/1584 (57.3%) | 43 | 38/144 (26.4%) | 6 |
| Planned · release | 144 | 245/432 (56.7%) | 905/1584 (57.1%) | 42 | 42/144 (29.2%) | 6 |
| Planned · keep | 144 | 257/432 (59.5%) | 910/1584 (57.4%) | 45 | 40/144 (27.8%) | 3 |
| Earned · off | 141 | 260/423 (61.5%) | 983/1551 (63.4%) | 67 | 52/141 (36.9%) | 4 |
| Earned · release | 143 | 273/429 (63.6%) | 1023/1573 (65.0%) | 70 | 55/143 (38.5%) | 4 |
| Earned · keep | 140 | 265/420 (63.1%) | 998/1540 (64.8%) | 68 | 59/140 (42.1%) | 5 |

Club win rates include draws in the denominator. The first win column covers
the three Saturdays set aside for Bush v Beach, including cancellations and
the matching dates with the series off. The other column covers the remaining
11 regular rounds. First means top of the ladder. Titles are grand final wins.
The counts include every season played. We checked 2,672 save round trips,
including the setup years.

| Change | Pairs | Wins on rep dates | Other wins | Titles | Short games | Final cash |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · Release vs off | 48 | +0.7 (3.2) | −0.1 (1.7) | +2.8 (3.8) | +15.7 (2.8) | +$14,007 ($8,574) |
| Planned · Keep vs off | 48 | +3.5 (3.5) | +0.2 (1.9) | +1.4 (4.2) | +20.1 (3.0) | +$15,624 ($10,856) |
| Planned · Keep vs release | 48 | +2.8 (3.2) | +0.3 (1.4) | −1.4 (5.0) | +4.4 (1.7) | +$1,617 ($8,257) |
| Earned · Release vs off | 45 | +2.2 (3.3) | +1.1 (1.5) | +2.2 (5.7) | +24.0 (3.1) | +$14,680 ($6,053) |
| Earned · Keep vs off | 42 | +1.6 (3.3) | +1.0 (1.3) | +4.8 (6.3) | +24.1 (3.3) | +$12,920 ($7,262) |
| Earned · Keep vs release | 44 | +0.5 (2.9) | +0.3 (1.6) | +3.8 (6.1) | +0.8 (2.6) | −$76 ($6,819) |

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

### The match and the cost to the clubs

| Starts | Bush | Beach | Draw | Cancelled | Margin | Games short | Bush short | Beach short |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · release | 205 | 226 | 1 | 0 | 10.0 | 68/432 (15.7%) | 38 | 41 |
| Planned · keep | 203 | 229 | 0 | 0 | 10.2 | 87/432 (20.1%) | 67 | 41 |
| Earned · release | 211 | 218 | 0 | 0 | 9.2 | 103/429 (24.0%) | 88 | 42 |
| Earned · keep | 206 | 212 | 1 | 1 | 9.1 | 97/419 (23.2%) | 84 | 45 |

A full team has nine starters and four reserves. A match with two short
sides counts once. Margin is the mean absolute difference in points.
The short rate here uses played games.

| Starts | Per club | Ours | Opponent | Our trips | Unused | Our XP | Our fee per year |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · release | 3.21 | 2.22 | 3.28 | 960 | 80 | 51,941.5 | $11,222 |
| Planned · keep | 3.20 | 1.39 | 3.40 | 602 | 45 | 34,800 | $7,035 |
| Earned · release | 3.17 | 1.64 | 3.34 | 703 | 9 | 37,336.5 | $5,832 |
| Earned · keep | 3.17 | 1.02 | 3.43 | 429 | 8 | 23,622.5 | $3,696 |

Per club, Ours and Opponent are averages per scheduled date. Our trips,
unused reserves from our club and XP are totals.

| Starts | Club injuries | Club weeks | Rep injuries | Rep weeks | Our rep injuries | Walkovers | League fixtures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · off | 146 | 154 | 0 | 0 | 0 | 0 | 8064 |
| Planned · release | 149 | 150 | 37 | 77 | 3 | 0 | 8064 |
| Planned · keep | 146 | 141 | 32 | 72 | 1 | 0 | 8064 |
| Earned · off | 140 | 139 | 0 | 0 | 0 | 0 | 7896 |
| Earned · release | 133 | 136 | 40 | 82 | 4 | 0 | 8008 |
| Earned · keep | 123 | 119 | 31 | 62 | 1 | 1 | 7840 |

The one walkover involved two rivals outside the rep dates on seed
43194. The same career in the [preseason comparison](https://github.com/ch-leon/nrl-sim/issues/1949)
produced the same weekly and seasonal results.

Club injuries count our match incidents. Club weeks count each injured
squad member at the weekly check. Rep injuries and their duration cover both
representative teams. The week columns can overlap. League fixtures include
every club in the regular rounds.

| Starts | Season cash | Final cash | Payroll | Best nine | Our annual fees | Per rival |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · off | $218,272 | $275,499 | $420,110 | 70.58 | $0 | $0 |
| Planned · release | $228,051 | $289,506 | $419,089 | 70.63 | $11,222 | $15,855 |
| Planned · keep | $227,321 | $291,123 | $420,876 | 70.70 | $7,035 | $16,402 |
| Earned · off | $115,949 | $146,956 | $358,028 | 66.40 | $0 | $0 |
| Earned · release | $128,328 | $161,511 | $359,407 | 67.05 | $5,832 | $11,431 |
| Earned · keep | $128,957 | $163,021 | $359,542 | 66.93 | $3,696 | $11,736 |

Season cash, payroll and best nine are means at season close. Final cash
uses third seasons only. Fees come from the settled travelling lists.
The last column averages the payments across the seven rivals per season.

**Does paying rivals change results?** We repeated the planned starts with
only the managed club receiving a fee. The figures below show the effect
of extending the fee to every club. Identical means every reported season
and week agreed, including injuries, call-ups and results. The cash column
shows the coach’s balance. The phone checks and settlement tests verify
individual rival balances separately.

| Policy | Identical runs | Pairs | Club wins on rep dates | Other wins | Titles | Final cash |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 48 | 48 | 0.0 (0.0) | 0.0 (0.0) | 0.0 (0.0) | $0 ($0) |
| Release | 48 | 48 | 0.0 (0.0) | 0.0 (0.0) | 0.0 (0.0) | $0 ($0) |
| Keep | 48 | 48 | 0.0 (0.0) | 0.0 (0.0) | 0.0 (0.0) | $0 ($0) |

Rival balances are outside these comparisons. A rival could make a
financial decision later in its career that this three-year check misses.

### Keeping one player home

| Keep | Cost | Refusals | Before | After | At 10 or less | At 1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned | 10 | 125 | 52 | 42 | 0 | 0 |
| Planned | 15 | 116 | 45 | 31 | 0 | 0 |
| Planned | 20 | 89 | 36 | 19 | 0 | 0 |
| Earned | 10 | 107 | 52 | 42 | 0 | 0 |
| Earned | 15 | 90 | 44 | 30 | 0 | 0 |
| Earned | 20 | 68 | 37 | 19 | 0 | 0 |

Before and after show median morale at the start and end of the week.
The club result, pay and morale drift also affect the comparison. A morale of 10 or below is
a diagnostic for very low morale. The game uses a continuous modifier.

<details>
<summary>Cover and the strongest clubs</summary>

Rank each club by strength of its best nine before the call. Demand is
the number chosen without a club limit or fitness floor. The three columns
before win rate give the binding limit when the club could send fewer
than this. With 18 fit the limits coincide.

| Release · ranks | Dates | Demand | Away | Sent 5 | Limit | Both | Floor | Won |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · 1–2 | 864 | 7.89 | 3.59 | 376 | 41 | 308 | 455 | 61.1% |
| Planned · 3–6 | 1728 | 2.43 | 3.55 | 480 | 10 | 112 | 232 | 48.2% |
| Planned · 7–8 | 864 | 0.26 | 2.14 | 45 | 0 | 0 | 0 | 42.2% |
| Earned · 1–2 | 858 | 7.89 | 2.90 | 212 | 50 | 93 | 591 | 58.2% |
| Earned · 3–6 | 1716 | 2.35 | 3.69 | 506 | 17 | 17 | 174 | 49.8% |
| Earned · 7–8 | 858 | 0.41 | 2.42 | 51 | 0 | 0 | 1 | 42.1% |

Now group the managed club by fitness in the off run. A later squad can
differ under release. Use complete pairs only.

| Release vs off | Fit in off | Dates | Off wins | Release wins | Ours away | Opponent away |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned | ≤13 | 93 | 66 | 56 | 17 | 323 |
| Planned | 14–16 | 249 | 125 | 140 | 589 | 834 |
| Planned | 17+ | 90 | 51 | 49 | 354 | 260 |
| Earned | ≤13 | 131 | 94 | 96 | 32 | 455 |
| Earned | 14–16 | 223 | 133 | 142 | 436 | 727 |
| Earned | 17+ | 51 | 28 | 26 | 205 | 168 |

No call counts dates when the coach had no nominee. No cover counts
those no-call dates when the club had 13 fit or fewer. The last two
columns give counts in ascending order. Each match played contributes
two reserve counts.

| Starts | No call | No cover | Our players away, 0 to 5 | Side reserves, 0 to 4 |
| --- | ---: | ---: | ---: | ---: |
| Planned · release | 97 | 97 | 97 / 51 / 53 / 144 / 64 / 23 | 4 / 8 / 32 / 35 / 785 |
| Planned · keep | 102 | 102 | 144 / 64 / 153 / 52 / 19 / 0 | 7 / 14 / 24 / 63 / 756 |
| Earned · release | 157 | 157 | 157 / 62 / 57 / 96 / 46 / 11 | 17 / 24 / 34 / 55 / 728 |
| Earned · keep | 154 | 154 | 217 / 48 / 98 / 43 / 14 / 0 | 18 / 18 / 29 / 64 / 709 |

</details>

<details>
<summary>Results by division and rival setting</summary>

| Starts · division | Seasons | Club wins on rep dates | Other wins | Titles | Bush / Beach | Short | Cancelled |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · release · Championship | 48 | 82/144 (56.9%) | 314/528 (59.5%) | 20 | 69 / 75 | 41 | 0 |
| Planned · release · Local | 48 | 94/144 (65.3%) | 339/528 (64.2%) | 18 | 61 / 82 | 23 | 0 |
| Planned · release · Premier | 48 | 69/144 (47.9%) | 252/528 (47.7%) | 4 | 75 / 69 | 4 | 0 |
| Planned · keep · Championship | 48 | 81/144 (56.2%) | 320/528 (60.6%) | 14 | 69 / 75 | 45 | 0 |
| Planned · keep · Local | 48 | 100/144 (69.4%) | 335/528 (63.4%) | 21 | 58 / 86 | 35 | 0 |
| Planned · keep · Premier | 48 | 76/144 (52.8%) | 255/528 (48.3%) | 5 | 76 / 68 | 7 | 0 |
| Earned · release · Championship | 36 | 62/108 (57.4%) | 267/396 (67.4%) | 16 | 53 / 55 | 19 | 0 |
| Earned · release · Local | 107 | 211/321 (65.7%) | 756/1177 (64.2%) | 39 | 158 / 163 | 84 | 0 |
| Earned · keep · Championship | 36 | 69/108 (63.9%) | 252/396 (63.6%) | 17 | 53 / 55 | 18 | 0 |
| Earned · keep · Local | 104 | 196/312 (62.8%) | 746/1144 (65.2%) | 42 | 153 / 157 | 79 | 1 |

| Starts · rivals | Seasons | Club wins on rep dates | Other wins | Titles | Short | Cancelled |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned · release · Played out | 72 | 119/216 (55.1%) | 440/792 (55.6%) | 15 | 39 | 0 |
| Planned · release · Quick | 72 | 126/216 (58.3%) | 465/792 (58.7%) | 27 | 29 | 0 |
| Planned · keep · Played out | 72 | 115/216 (53.2%) | 441/792 (55.7%) | 14 | 47 | 0 |
| Planned · keep · Quick | 72 | 142/216 (65.7%) | 469/792 (59.2%) | 26 | 40 | 0 |
| Earned · release · Played out | 72 | 146/216 (67.6%) | 512/792 (64.6%) | 31 | 53 | 0 |
| Earned · release · Quick | 71 | 127/213 (59.6%) | 511/781 (65.4%) | 24 | 50 | 0 |
| Earned · keep · Played out | 70 | 134/210 (63.8%) | 508/770 (66.0%) | 30 | 45 | 1 |
| Earned · keep · Quick | 70 | 131/210 (62.4%) | 490/770 (63.6%) | 29 | 52 | 0 |

The two rival settings here use different seeds. The [first comparison](https://github.com/ch-leon/nrl-sim/pull/1951)
repeats the same starts under the other setting.

</details>

### Picking Saturday’s opponent

We tested a coach trying to leave Saturday’s opponent short. We replayed
the 24 planned starts with quick rival scores. The one change was how we
selected the team when we held the job.
On a coaching date, back Bush and take the best unselected Bush player
from the next opponent who can make a legal swap. Start at the back of
the chosen list. Leave our own players alone and keep trying until the
other club hits its limit or no swap works. The preview and the saved
travellers had to agree. Our club still released everyone.

| Starts | Coached dates | Already at limit | Dates changed | Extra opponents / room | Club wins before / after | Bush series wins before / after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned | 156 | 101 | 55 | 132 / 132 | 126/216 / 129/216 | 36/72 / 40/72 |

| Starts | Three-year pairs | Club wins on rep dates | Other wins | Titles | Bush match wins | Bush series wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planned | 24 | +1.4 (4.6) | +0.3 (2.2) | −4.2 (5.4) | +5.6 (3.5) | +5.6 (7.9) |

The first table counts every year. Room means the opponent's allowance
less the players already travelling. Club wins count the Saturday League
games on all three dates each year. Allegiance and position can still
limit a coach's choices. The second compares complete careers with ordinary release
on the same seeds. The changes are percentage points with a standard
error in parentheses. A Bush series win requires more wins than Beach.
Retaining a plate on a tie earns no win. The match rate includes all
scheduled dates. The coach can lose the job and hence the chance to make
the next swap. The comparison includes dates with no choice.

Taking 132 more opponents gave the club three more Saturday wins in 216
chances. The uncertainty is larger than the observed difference. Keep the
current rule for this trial. Watch how often a human coach will trade a
better rep player for a weaker club opponent.

## Repeating the trials

Use the game at [`1279ae51`](https://github.com/ch-leon/nrl-sim/commit/1279ae51) and the
[career runner](https://github.com/ch-leon/nrl-sim/commit/b95f5a10) from [#1951](https://github.com/ch-leon/nrl-sim/pull/1951).
The phone rounding change in [#1950](https://github.com/ch-leon/nrl-sim/pull/1950) affects
display only. These commands use a new worktree so development files stay intact.

```sh
git worktree add --detach ../hotplate-terms 1279ae51
cd ../hotplate-terms
git restore --source=b95f5a10 --worktree -- scripts/qa-rep-footy.ts \
  src/qa/personas/league.ts src/qa/personas/repFooty.ts \
  src/qa/personas/repFootyReport.ts tests/qa/repFooty.test.ts
npm ci
trial() { npx vite-node scripts/qa-rep-footy.ts -- "$@"; }
trial --count 48 --out e2e-output/hotplate-final
trial --count 48 --managed-only --out e2e-output/hotplate-verified
trial --first 48 --count 96 --earned --out e2e-output/hotplate-fresh
trial --count 48 --report --out e2e-output/hotplate-final
trial --count 48 --report --out e2e-output/hotplate-final \
  --compare-managed e2e-output/hotplate-verified
trial --first 48 --count 96 --earned --report --out e2e-output/hotplate-fresh
```

The managed-only group originally ran on [`da078bd0`](https://github.com/ch-leon/nrl-sim/commit/da078bd0)
before rival payments were added. The flag above switches them off in the QA
process. The upper bound for `--count` is exclusive. To run three processes
on the first group, add `--step 3` with first indices 0, 1 and 2. For earned
starts use 48, 49 and 50. Use a separate output directory for each revision
and policy change. The coaching check follows the manual selection rule above.

To reproduce the intermediate check on coaching and records, use
[`76e8569d`](https://github.com/ch-leon/nrl-sim/commit/76e8569d8a63c6461bef96c625da405472e3f569)
with the [earlier QA runner](https://github.com/ch-leon/nrl-sim/commit/2ac16d5a0995f6454eea707b99c0c3595041db7d).
Restore the same five paths as above from `2ac16d5a`. Run the first group of
48 careers in a separate directory, `e2e-output/hotplate-integrated`.
The later runner at `b95f5a10` reads those files for the report.
