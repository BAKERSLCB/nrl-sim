# Player positions

2027-01-01 · Implementation for [#2153](https://github.com/BAKERSLCB/nrl-sim/issues/2153)

Players keep a primary role for development, stars, wages and their four displayed stats.
Each extra badge means that the coach can pick that player there with no loss of stats.
A player always takes the assigned shirt’s duties. A lock at five-eighth plays outside
the pack. The nine, the bench and the plays stay the same.

## Generating a player

Roll once per newly generated player, independently of quality. These are population probabilities, not quotas for each squad.

| Player type | Chance | Positions at 100% |
|---|---:|---:|
| Specialist | 60% | Primary only |
| Dual position | 35% | Primary + one |
| Utility | 5% | Primary + two |

Keep the existing primary position. For each extra position, draw from that primary’s row. For a utility, remove the first result and rescale the remaining weights for the second draw. Never follow the first result into a different row. Unlisted combinations have zero generation weight.

| Primary | First option | Second option | Third option | Fourth option |
|---|---|---|---|---|
| Fullback | Wing 40% | Centre 30% | 5/8 25% | Halfback 5% |
| Wing | Centre 55% | Fullback 30% | Second row 10% | 5/8 5% |
| Centre | Wing 40% | Second row 30% | Fullback 20% | 5/8 10% |
| 5/8 | Halfback 40% | Fullback 30% | Centre 20% | Lock 10% |
| Halfback | 5/8 55% | Hooker 25% | Fullback 15% | Lock 5% |
| Hooker | Lock 40% | Halfback 35% | 5/8 15% | Prop 10% |
| Prop | Second row 50% | Lock 40% | Hooker 8% | Centre 2% |
| Second row | Lock 40% | Prop 30% | Centre 25% | 5/8 5% |
| Lock | Second row 40% | Prop 30% | Hooker 20% | 5/8 10% |

A separate seeded draw in [positions.ts](../../src/data/positions.ts) uses the generated
identity or the opening catalogue ID. Cards keep their authored stats. When the player fills an extra role,
a hidden skill in the original 10–25 band that the role uses moves halfway up
to the player's overall. For a forward playing in the halves, Footy IQ closes
one third of any gap below his overall. The profile shows these match values.
Stored ratings, wages and ceilings stay the same.

## Reading the badges

The solid badge is primary. Outlines show extra roles and ↗ marks a learned one.
The player page groups all roles by fit. An 80-rated LK / 5/8 keeps 80 at five-eighth,
plays at 76 at prop and 64 at halfback. Related fit comes only from lock.
[The fit table](BAK-208-tuning.md#21-positional-fit-and-the-lineup-69) lists the pairs.

Auto pick prefers a primary role on equal effective ratings, then compares overall rating. Fresh legs includes a bench player's exact
extra roles alongside his normal group and keeps the energy tiebreak. Swapping
shirts never applies a second penalty to a player's match stats.

## Careers

Old players keep their positions. There is no redraw on load or transfer. Players
with no extra positions can omit the field. Learned prop keeps its original teacher
and season record and counts towards the cap of three. The mission checks for room
and skips anyone already eligible at prop. Future training rewards should reserve
space for an active lesson before granting a role. Prices and sources for any
additional training rewards remain open.

## Evidence

The 90,000 seeded identities in [positions.test.ts](../../tests/data/positions.test.ts)
gave 53,919 specialists, 31,581 dual-position players and 4,500 utilities.
The lineup tests check a lock at five-eighth and the three-man scrum.
