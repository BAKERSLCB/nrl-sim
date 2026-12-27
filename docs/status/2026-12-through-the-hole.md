# Through the hole · one man off to the side is no reason to pass

27 December 2026 · Engine revision 63 · Awaiting an OK before it merges

Reported from watched matches: runners get into a hole but always pass it. The
[running on](2026-12-running-on.md) rule covers a defender level with him; this covers a
defender in front who is off to the side.

## The rule

More than 10 m out (`live.finishFromM`), a carrier about to throw an ordinary pass keeps
the ball when exactly one defender is within 8 m in front of him (`live.holeM`) and that man
is more across than ahead. There is no new dice roll, and `live.holeM` at 0 replays the old matches.

## Why this rule

Each ordinary pass thrown with a defender within 4.5 m in front was replayed with the ball
kept. 80 matches, even 60 v 60, no set plays, more than 10 m out:

| Man in front | A man close behind too? | Cases | Metres, keep minus pass |
| --- | --- | ---: | ---: |
| In his path | No | 1,535 | -3.7 ± 0.4 |
| In his path | Yes | 159 | -2.0 ± 1.0 |
| Off to the side, another within 8 m | No | 584 | +0.4 ± 0.5 |
| Off to the side, another within 8 m | Yes | 32 | -2.1 ± 2.1 |
| Off to the side, on his own | No | 162 | +2.9 ± 1.0 |
| Off to the side, on his own | Yes | 57 | +3.4 ± 1.8 |

So the pass is right with a man in his path, and a second man near closes the hole. Whether
a beaten man is behind him makes little difference. Inside 10 m the pass scores far more often
than the run (about 40% against 13%), so the [close-range rule](2026-12-close-range-tries.md) still decides there.

That split was picked from those matches, so the finished rule was measured on 180 others.
It stops 2.8 passes a match (508 cases):

| | Metres gained | Ball lost | Tries |
| --- | ---: | ---: | ---: |
| He passes | 6.9 | 22% | 5% |
| He keeps it | 9.2 (+2.3 ± 0.6) | 9% | 7% |

## What it does to matches

`balance/plans/through-the-hole.json` is running; its table goes here before this merges.
