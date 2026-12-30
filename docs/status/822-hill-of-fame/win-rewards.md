# How often should the club earn a win reward?

**Proposal for [League Career #822](https://github.com/ch-leon/nrl-sim/issues/822)** · 13 December 2026 · **Proposal only · Unapproved and unbuilt**

[Handover and current integration notes](README.md) · All measurements and game references below describe the December 2026 study build, commit `762f242a`.

Give the club its first keepsake after a win or two draws. Then let three wins earn each new one. In 72 simulated Local careers, this gave 67 clubs their first reward by Week 8 and 70 clubs at least two by season end. Waiting three wins for the first reward would have reached 20 by Week 8.

## What the coaches would see

A win fills two marks, a draw fills one and a loss leaves the marks where they are. The first keepsake takes two marks. Each later one takes six more. Carry every spare mark across rewards, seasons and divisions. A club with five marks that wins earns the keepsake and starts the next one at 1/6. There is nothing to spend or claim.

For one newcomer in the sample, the first three league games were losses. The first win came in Week 9, then a draw in Week 11. With this rule, that club would have unlocked its first regular in Week 9, another in Week 20, and taken 3/6 into Season 2. The original three-win interval would have made the coach wait until Week 17 for the first one.

## The Hill of Fame

Give the regulars on the hill names, habits and a bit of history. Show one line at full time, for example **Nan’s Good Sheet · 4/6 · One win away**. On the night you earn it, replace that line with a small reveal. No extra tap to get back to the game. If a title or a Cup award lands on the same night, give it the headline.

Repeat the same progress on the Supporters tile. The study used **Office → Supporters**. Use **Club → Supporters** under the [approved dock design](https://github.com/ch-leon/nrl-sim/blob/762f242a/docs/specs/club-dock.md). Keep the supporter count and Snags visible. This would meet the intent of #822’s club-home reminder without adding a pinned control to the grounds. Put the collection inside Supporters. Show the opponent, season, week and score for each unlock. Use the newest at home unless the coach has pinned a favourite.

Keep the display visible even at a ground without a Grandstand. Reserve the fence or grass bank for the regulars so that [stadium upgrades in #824](https://github.com/ch-leon/nrl-sim/issues/824) can still show what the coach built. Keep the scoreboard and title trophy clear. A static prop can be drawn once per match and should still read on a small phone.

| Wins if there are no draws | Proposed reward | What changes on match day |
| ---: | --- | --- |
| 1 | One-Eyed Kev | Kev waves an **I WAS IN LINE** sign from nowhere near the line. |
| 4 | Nan’s Good Sheet | A crooked **WE LOVE YOU, [CAPTAIN]** banner hangs on the fence. Keep the name of the captain when it was earned. Use **SKIP** if none was set. |
| 7 | The Ute Choir | The utes on the hill light up after a home try. Use a steady glow with reduced motion. |
| 10 | The Away End | A single plastic chair and a hand-painted **VISITORS** sign. |
| 13 | The Pie Van Stand | A cardboard pie van appears behind the home end. Its hand-painted chalkboard says **SOLD OUT** at kick-off. |

Aim for [30 named rewards](hill-of-fame-lineup.md). The 30th lands at 88 wins without draws. After that, add a numbered star to the club sign every six marks. The whole track continues in Keep Playing. Every new career starts from zero and gets the same named rewards in order. These are visual changes only. The current league titles, promotions and Champions Series remain the bigger events.

## What the numbers say

Each cell gives **without Open Cup / with Open Cup**, with 36 careers in each group. Week numbers are calendar weeks. The first week is the median for clubs that earned a reward in Season 1. Both seasons were played in Local. The last column includes partial progress carried over the break.

| Rule | First reward week | Median rewards in Season 1 | Clubs earning at least two in Season 1 | Median total after two seasons |
| --- | ---: | ---: | ---: | ---: |
| Every two wins | 8 / 8 | 4 / 5 | 36 / 34 | 7 / 9 |
| Every three wins | 11 / 9 | 3 / 3 | 31 / 30 | 5 / 6 |
| Every four wins | 12 / 11 | 2 / 2 | 25 / 28 | 3 / 4 |
| **First win, then every three** | 5 / 5 | 3 / 4 | 36 / 34 | 5 / 7 |

Just the 14 regular rounds produced a median of three rewards in each group under the proposed rule. Including finals, the 36 careers without the Cup ranged from two to four. Including finals and Cup ties, the other 36 ranged from one to five. There is no target the coach has to hit to stay in a league, and a bad season never erases progress.

## Which rewards will coaches see?

Put the best jokes in **the first ten**. The later ones are for long-running clubs. The coach gets the benefit of each unlock straight away and never needs to finish a set.

I took the first four seeds and all three coaching styles from the Cup group and replayed those same 12 starts under two policies for up to ten seasons. The normal simulator chooses Local each year. For the second run I changed only a copy of the simulation driver to choose the highest division earned and to identify Series fixtures separately. The two runs had identical Season 1 results for every club. Five pairs never changed leagues and had identical match histories throughout.

| League choice | Seasons played | Median unlocks before dismissal | Range | Coaches who unlocked number 10 |
| --- | ---: | ---: | ---: | ---: |
| [Stay in Local](long-local-sample.csv) | 51 | 10.5 | 7–17 | 8 of 12 |
| [Take promotion when available](promoted-sample.csv) | 49 | 9 | 7–17 | 5 of 12 |

Seven of the 12 promotion runs reached Championship. One reached Premier. None reached the Champions Series. Both policies ended in board dismissal between Seasons 3 and 6 for every automated coach. That limits what the sample can tell us about human careers and Keep Playing. It gives us a reason to show Kev early. It gives us little evidence about the ideal length of the end of the collection.

These are matched reruns of existing starts. Do not add them to the 72 first-season careers. The projection excluded every trial and forfeit. The underlying simulations reported no errors. No balance settings, players, coaching capabilities or promotion requirements were changed.

## Existing rules to preserve

- [Season-one unlocks](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/systems/unlocks.ts) already open the Video Room and Physio Centre after the first eligible win or by League Round 2. The Coach’s Office opens after the first eligible home match. The [League tests](https://github.com/ch-leon/nrl-sim/blob/762f242a/tests/systems/leagueUnlocks.test.ts) cover the old issue [#831](https://github.com/ch-leon/nrl-sim/issues/831). Leave these routes intact for a struggling team.
- [Dummy-Half Pizza](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/data/sponsors.ts) becomes available to approach after three played league or finals wins. Its quest excludes the Cup. [Match income](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/data/financeRules.ts) already pays an extra 10% of match base for a played win and 5% for a draw. The [first Open Cup tie win](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/systems/competitionCalendar.ts) puts the Noggin Bucket in the Kit Bag. The [league titles](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/systems/leagueTitleRewards.ts) already bring the Scrum Cap, the Milk-Crate Pennant and the Big Tin Lid. Keep those wins special.
- [Supporters represent reputation](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/systems/supporters.ts). Reputation, Scout Office and Academy levels all affect [recruit quality](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/systems/freeagency.ts). Extra funds, facility discounts or club currencies can make scouting or signing easier. Leave all of them, attendance, coach calls, set plays, salaries, cap, XP, roster draws, fees and trial payments alone. Keep the first Champions Series score fixed.
- Count the coach’s own played League, finals and Open Cup matches in standard League Career. Use the official winner when the scoreboard is level in a knockout. Exclude trials, the Champions Series, byes, forfeits, cancellations, individual events and Card Week. Watching, skipping and fast-forwarding the same game should agree.
- Count a result once [where it is committed](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/systems/competitionCalendar.ts#L248-L289), using the same checks for the club and played results as [the sponsor quest](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/systems/sponsorQuests.ts). Save the award and progress together. A failed write must not announce a permanent unlock. Reloading, retrying or revisiting a report must never add another one. The title rewards read earned items and title history. Use that same approach for display, backed by a small saved record for each earned regular. Keep this separate from Cup money, quest counts and gear grants. Do not consume a random draw. For older saves start with the next eligible fixture, since older seasons do not retain a full set of Cup and finals results.

## Evidence and limits

These are projected unlocks calculated from saved match results. The game did not grant any new rewards. This rerun includes the merged career score, career path and #1310 economy changes. The sample used [the existing League persona harness](https://github.com/ch-leon/nrl-sim/blob/762f242a/src/qa/personas/league.ts) on [762f242a](https://github.com/ch-leon/nrl-sim/commit/762f242a85269bf8004cdf06c2995b01234b72b3). Each group used the same 12 seeds and three coach policies on Normal with missions enabled. Across 144 Local seasons, 2,016 regular matches, 138 finals and 133 Cup ties were eligible. All seasons completed, with zero forfeits or reported harness problems. Excluded 288 trials.

The two groups can make different career decisions and play different matches. This sample tests reward timing. It cannot predict all human careers, higher leagues or long-term performance. An implementation should compare matched saves for identical rosters, recruit offers, prices, finances, match results and trial receipts, and verify tiny phone layouts, recovery after a failed write, season rollover, league changes and Keep Playing.

[Season results and proposed unlock weeks](seasons.csv) include each eligible match in calendar order. R means regular, F means finals and C means Cup. The number is the calendar week. The last letter is W, D or L. For example, R9W is a win in the regular season in Week 9.

### Reproduce the sample

Use a disposable checkout of `762f242a85269bf8004cdf06c2995b01234b72b3` with the dependencies from its lockfile. Run `npm ci` before the commands below.

```sh
npm run soak -- --personas newcomer,casual-weekly,min-maxer --career-mode league --missions --difficulties normal --seasons 2 --seeds 12 --jobs 4 --json /tmp/822-regular.json
npm run soak -- --personas newcomer,casual-weekly,min-maxer --career-mode league --missions --difficulties normal --seasons 2 --seeds 12 --jobs 4 --bonus-events cup --json /tmp/822-cup.json
```

For the two long runs, use the command below on the unmodified game, then on a disposable export of the same commit with the [simulation policy change](promotion-policy.patch) applied using `git apply /path/to/promotion-policy.patch` at the root of that disposable checkout. Give each run its own output path. The change only touches the QA driver.

```sh
npm run soak -- --personas newcomer,casual-weekly,min-maxer --career-mode league --missions --difficulties normal --seasons 10 --seeds 4 --jobs 3 --bonus-events cup --json /tmp/822-long.json
```
