# Close-range tries · backing himself

27 December 2026 · Engine revision 61 · Awaiting an OK before it merges

Reported from watched matches: a player 5 m or less from the line, with a gap in front of him,
often passes or offloads when he would most likely have scored.

## What was happening

A carrier decided whether to pass once a defender came within 4.5 m
(`live.engageM`), in any direction, and nothing in that decision looked at the
try line. A defender level with him or behind was enough. In 300 matches, the
nearest defender to a runner with a clear run was in front of him by more than a
metre only 27% of the time. He was the fullback about 2% of the time; mostly he
was a man from the line sliding across.

600 matches on revision 60, even 60 v 60, 60 m field, no set plays. Every pass
thrown inside 10 m in open play was replayed with the ball kept instead.
"Clear" is the rule below. "Scores" means a try before the next play-the-ball.

| Pass thrown | Times a match | Scores from the pass | Scores if he keeps it |
| --- | ---: | ---: | ---: |
| Clear, inside 10 m | 0.64 | 34% | 80% |
| Clear, inside 5 m | 0.40 | 36% | 79% |
| Cover 0.5 to 1 m inside reach | 0.24 | 36% | 50% |
| Cover 1 to 1.5 m inside reach | 0.36 | 28% | 33% |
| Covered by more than that | 3.24 | 34% | 15% |

So passing is right most of the time close in, and wrong when he is clear.

## The rule

Within 10 m of the line (`live.finishFromM`), a carrier about to pass keeps the
ball when no defender could get to him before he is over, with half a metre of
slack (`live.finishSlackM`). It covers the ordinary pass, a wide shift, a shift on
the last and a set play's pass. There is no new dice roll, and `live.finishFromM`
at 0 replays the old matches exactly.

Left alone:

- **An offload in the tackle.** He has already been caught. Close in, the offload
  led to a try 25 to 50% of the time and being held to almost none.
- **A pass the coach steers**, and the dummy-half's pass from the ruck.
