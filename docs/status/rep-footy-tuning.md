# Bush v Beach with the revised rules

26 December 2026 · Private AU League trial · [Tuning #1943](https://github.com/ch-leon/nrl-sim/issues/1943) · [Rules](../specs/rep-footy.md)

| Rule | Original series | New series |
| --- | --- | --- |
| Combined club limit | Four | Five |
| Fit players protected at each club | 13 | 13 |
| Keeping the same player home | 10, 20 then 30 morale | 10, 15 then 20 morale |
| Match base per traveller | One quarter | One eighth |
| Eligible clubs | Managed club | Every sending club |
| Local / Championship / Premier | $2,000 / $3,000 / $4,500 | $1,000 / $1,500 / $2,250 |

The [first comparison](https://github.com/ch-leon/nrl-sim/issues/1935) tested
each change separately. Five lets deeper squads fill more of the two benches.
At least 13 must stay fit. A third refusal still hurts without routinely leaving
the player near minimum morale. A smaller fee helps with cover, and all eight
clubs play by the same payment rule. Leave the 50 base XP, +8 morale, match
engine, calendar and player allegiance rule alone. The experiment stays off by default.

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

The automated [terms](../../tests/systems/repTerms.test.ts) and
[payment](../../tests/systems/repPayments.test.ts) tests exercise both deals.
A withdrawal pays the club that supplies the replacement. A player on the bench
for the whole game travels and earns the fee. A rep match called off pays nobody.
A completed rep match still pays if the club game is a walkover. A save failure
cannot grant a second payment. A rival wallet stays within its ordinary bounds.
A paid receipt gives no club a salary cap increase.
