# Running on · a beaten man is no reason to pass

27 December 2026 · Engine revision 62 · Awaiting an OK before it merges

Reported from watched matches: a player makes a half break, and with the defender
already behind him he still throws the pass early. The [close-range rule](2026-12-close-range-tries.md)
only covers the last 10 m.

## What was happening

A carrier decides whether to pass once a defender is within 4.5 m
(`live.engageM`) in any direction, so a man he had just beaten set it off.

80 matches on revision 61, even 60 v 60, no set plays. Each ordinary pass thrown more than
10 m out, with nobody eligible in front within 4.5 m, was replayed with the ball kept.

| Nearest defender | Times a match | Metres gained, pass | Metres gained, keep | Ball lost, pass | Ball lost, keep |
| --- | ---: | ---: | ---: | ---: | ---: |
| Level or behind (96 cases) | 1.20 | 6.3 | 12.9 (+6.6 ± 1.3) | 25% | 9% |

With the nearest man in front of him (241 cases), keeping it gained nothing
(-0.2 ± 0.8 m). Neither did it on a wide shift (275 cases, -0.6 ± 0.8 m).

## The rule

A carrier about to throw an ordinary pass keeps the ball when the nearest defender
is level with him or behind (`live.runOnAheadM`, 0.5 m), and nobody in front is
within 4.5 m. There is no new dice roll, and `live.runOnOn` at 0 replays the old matches.

**Tried and dropped:** ignoring the beaten man altogether, so he decides again when
the next man closes. Tries fell from 4.4 to 4.2 a match over 300 matches, with more
passes thrown, because he often passed anyway, only later.

## What it does to matches

`balance/plans/run-on.json` is running; its table goes here before this merges.
