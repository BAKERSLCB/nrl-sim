# Big words: one word at a time

**Status: approved by Leon, 30 December 2026. On for every match.** He loved the mock-up, asked for offloads
back and wanted the ball runner's name in the game. The old pop-ups stay as a switch to compare with:
Developer settings → Experiments → Old match pop-ups. The match lab keeps them too, as it is there to show everything.
It relates to [#1574](https://github.com/ch-leon/nrl-sim/issues/1574), which is about keeping words
clear of the action. The view only: the sim, its dice and the recorded events do not change.

## Why

Leon likes the pop-ups in the gridiron fork ("really easy to notice things") and thinks this game
has too many. The fork's lettering helps, but most of the difference is how little it says.

Pop-ups in a watched match, twelve matches (seeds 1 to 12, lab teams, traits on), counted
from the events as the view tells them:

| | Old pop-ups | Big words |
|---|---|---|
| Words a match | about 76 | about 38: 19 big, 19 small |
| Share of watching time with one up, at 1× | 22% | about 14% |

A clean line break comes about four times a match. Half breaks stay quiet in both looks, unless the
coach's own called play made it.

## Rules

- **Big word.** One at a time, beside the score bug. It drops to the foot of the pitch when the
  ball or its carrier is under it. Points, the ball lost or won in the contest, the whistle and a clean break
  earn one. Conversions keep their banner. A try stays up 2.4 s, the rest 1.5 s. A lower-ranked word never cuts off a try.
- **Colour.** Orange under the letters is good for the coached side, blue is bad. It goes by who the
  moment suits, so your own knock-on is blue and theirs is orange. Tags follow the same rule in
  yellow and pale blue.
- **Name line.** The surname, and the skill if one did it, on a small chip with the club's colour.
- **Runner's name.** The surname of whoever has the ball, either side, small under his boots and the sprint
  bar. It waits until he has had the ball 0.3 s, so quick hands do not flicker, and goes while a big word has his
  name. None in the air, in a replay or once the match has stopped. It follows Text size.
- **Tags.** Big hit, bust, offload, regather, run down, an injury, or a skill by name. Small, over the man
  whose it was, two at most. A set play's result and a gassed player get one on the coached side only.
- **Quiet.** Steps, fends, darts, kicks, scrums, touch, handovers, taps and interchanges: the
  picture already shows them. So are advantage, play on, tackle zero, ball watching and chasing.
- **Said once.** The try and line-held banners wait for the word to clear, or for a replay to end; a quick
  conversion brings the try's forward and joins it. The
  field-goal, penalty-goal, sin-bin, goal-line-stand and set-play result banners give way to the word,
  and a screen reader still hears them. The CALLED banner stays, and a call that paid off is
  said by the result chip over COACH alone. With coach calls off there is no chip, so a restart
  kick that pays off gets a tag.

The words are the ones in `popups.ts`. The table is in `src/match/view/bigWords.ts` and the drawing
in `bigWordLayer.ts`.

## What goes quiet

About 38 of the 76 pop-ups a match, same twelve matches. Nobody was coaching in them, so the rows
marked "not counted" come from the rules. Per match:

| Quiet | About | Still shown by |
|---|---|---|
| Step, dart, fend | 13 | the move itself; a skill still gets its name on a tag |
| Conversion, over or missed | 6.5 | its banner |
| Kicks (chip, grubber, cross-field, bomb) | 5 | the ball |
| Cut-out pass | 1.5 | the ball; a skill still gets its tag |
| Loose ball | 3 | the ball |
| Scrum, handover, touch, drop-out taken | 5 | the players setting up |
| Chasing, quick play-the-ball | 2 | nothing else on the pitch |
| Penalty choice, advantage, play on, bench, back from the bin, a missed dive at the legs | 2 | mostly commentary |
| Quick tap, a plain dead ball, ball watching | none seen | the players; mostly commentary |
| Special moves (Posts Charge, Flat Chat, The Big One, Line Him Up) | not counted | the player's card, for either side |
| A coach's call, a set play's name | not counted | the CALLED banner for the coach's own set play; commentary for the rest |
| The rival's cooked man, and how his set play ended | not counted | commentary |

## Open questions

- Not checked on a physical phone.
