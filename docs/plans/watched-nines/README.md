# Watching your Nines side

**28 December 2026 · First passes for all sixteen briefs.** [Tracker #2003](https://github.com/ch-leon/nrl-sim/issues/2003) · [Roadmap](../../hub/roadmap.md) · [Existing player art](../2026-12-chibi-art-and-animation.md)

The winger has one hand up. Your half shows the ball and goes himself. The fullback gets across and saves it. Watch again. Were you screaming for the pass before the half even turned? That's the test. You should be able to read a choice, see what it cost and recognise your own players in the passage.

These are sixteen design briefs. Each describes a first useful change, a direction for later work and what to watch to judge it. The tracker and linked PRs record delivery. The descriptions below include work beyond this first pass.

## First ten changes

| Priority | What to watch | Work |
|---|---|---|
| 1 | Who won the first impact and where did the defender plant? | [Tackles #2004](https://github.com/ch-leon/nrl-sim/issues/2004) |
| 2 | Is the defence ready by the time the hooker collects? | [Ruck #2004](https://github.com/ch-leon/nrl-sim/issues/2004) |
| 3 | Who wants it even when the pass never comes? | [Support #2005](https://github.com/ch-leon/nrl-sim/issues/2005) |
| 4 | Who sees the overlap and who has to chase? | [Defence #2005](https://github.com/ch-leon/nrl-sim/issues/2005) |
| 5 | Did he step, fend or tear free? | [Skills #2006](https://github.com/ch-leon/nrl-sim/issues/2006) |
| 6 | How did he get it down at the flag or under the posts? | [Finishes #2006](https://github.com/ch-leon/nrl-sim/issues/2006) |
| 7 | Can the covering defender get there? | [Camera #2007](https://github.com/ch-leon/nrl-sim/issues/2007) |
| 8 | Which defender deserves to see that again? | [Stops and replays #2008](https://github.com/ch-leon/nrl-sim/issues/2008) |
| 9 | Did the hill and the bench see the chance before the result? | [Anticipation #2007](https://github.com/ch-leon/nrl-sim/issues/2007) |
| 10 | Which call or piece of training showed up, and how did it end? | [Coaching #2009](https://github.com/ch-leon/nrl-sim/issues/2009) |

The camera and spectators share the same clean break, so 7 and 9 travel together. Review each change against its own issue. Leave rule changes, new saves and wider season features for separate decisions.

## The next six

| Brief | What to watch | Work |
|---|---|---|
| [7. Kicking](07-kicking.md) | Follow the seam from the boot. Does the knock come as the ball touches the turf? | [Kicks #2029](https://github.com/ch-leon/nrl-sim/issues/2029) |
| [9. Personality](09-personality.md) | Watch the same bloke after a try, a spill and a save. What changes when he’s spent? | [Reactions #2030](https://github.com/ch-leon/nrl-sim/issues/2030) |
| [11. Venues](11-venues.md) | Find the ground name on the rail or stand. Who’s at home? | [Grounds #2031](https://github.com/ch-leon/nrl-sim/issues/2031) |
| [12. Weather](12-weather.md) | Compare what the boots and shorts leave behind after the same landing. | [Rain #2032](https://github.com/ch-leon/nrl-sim/issues/2032) |
| [15. Stoppages](15-stoppages.md) | Who meets the player who spilled it? Who waves as he comes off? | [Between plays #2033](https://github.com/ch-leon/nrl-sim/issues/2033) |
| [16. Rare bits of cheek](16-cheek.md) | Watch the receiver’s boots when he goes up for a bomb. | [High catches #2034](https://github.com/ch-leon/nrl-sim/issues/2034) |

## Find the play

Open [Stampton’s try](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=13&tick=7403). You should see the scorer in the corner before you press Play. Then follow the two teammates on either side. In [the next passage](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=18&tick=3264), pause on the tackle at 3277. The camera should let the runner settle in view.

These Match Lab examples use the default sides, clear weather, 88 px players and rules revision 64. Start at `?artTrial=88#lab?seed=1&tick=110` or change the seed and tick. Start a few ticks early at ×1. To see the contact again, pause and step forward. One tick is a twentieth of a second.

On a small landscape phone, leave the tools collapsed to watch the chase at 268 or the fend at 437. Try [Addison’s knock-on](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=1&tick=7972) at ×4. Follow the loose ball just before the whistle and look for the call clear of the controls. At the [rainy change of ends](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=1&tick=3945&wx=rain) you should see Goalby holding the ball as the teams fade back in.

The five speeds sit below Play and Step. Tap **+** for the full tools and stats, then **–** to return to the same view. Opening the tools keeps play running if you have not paused it.

| Lab seed | Tick | Where to look |
|---|---|---|
| 1 | 129, 268 | Watch Toby Cobbleton ask over his shoulder and Levi Fonoti point. On the break, find Cash Leggett in pursuit. |
| 1 | 313, 1581 | Compare how much time the markers have on the slow and quick play-the-ball. |
| 1 | 437, 503 | Follow Nash Fonoti's free hand on the fend. On the next drive watch the boots and the defender's grip. |
| 1 | 2190, 4068 | Hunter Faleolo gets through a shoulder. Xavier Stampton changes direction off a planted foot. |
| 2 | 275, 289 | Watch the held-up decision, then look for the first defender once the pile clears. |
| 2 | 2102, 5389 | Nate Hetaraka dives near the camera. Wade Trylingham finishes at the opposite flag. |
| 1 | 5787 | Compare a grounding at the posts with both corner finishes. |
| 1 | 43–120, 580–645 | Compare the restart with the spinning cross-field kick. |
| 1, 2 | 155, 422 | Add `&wx=rain` to the Lab route for Wade Fullbrook’s tackle on seed 1 and Wiremu Goalby’s slide on seed 2. |
| 2 | 3741 | Look for the skipper and his teammate as they get ready to pack down. |
| 4, 1 | 1102, 2127 | Wade Fullbrook gets wings on seed 4 and rocket boots on seed 1. |

In a **watched career**, keep the speed at ×1 or ×2. On a clean break, check the last defender, then the front row and bench. Wait for a stoppage to replay a confirmed stop. Try a hit-up and a shift, then look for the verdicts in Match Report. A call must have a recorded result to appear. Training credit also needs the right pupil and a confirmed action.

## Sixteen plans

| On the field | Around the match |
|---|---|
| [1. Skill moves](01-skills.md) | [9. Emotion and personality](09-personality.md) |
| [2. Contact and momentum](02-contact.md) | [10. Crowd, bench and officials](10-ground.md) |
| [3. The ruck](03-ruck.md) | [11. Venues and club growth](11-venues.md) |
| [4. Support and defensive communication](04-support.md) | [12. Weather and wear](12-weather.md) |
| [5. Try finishes](05-finishes.md) | [13. Broadcast and replay](13-broadcast.md) |
| [6. Defensive heroes](06-defence.md) | [14. Coaching and training](14-coaching.md) |
| [7. Kicking and the oval ball](07-kicking.md) | [15. Between plays](15-stoppages.md) |
| [8. Camera and big moments](08-direction.md) | [16. Rare bits of cheek](16-cheek.md) |

## How to judge a change

Start with a full match at normal speed and sound off. Pick the moment before the popup. Who's available, who's committed and where's the ball? Check an ordinary carry between the highlights. With two short halves and five tackles to work with, a quiet second is worth protecting.

1. **Compare the same play.** Record revision, seed, teams, tick, settings and viewport. Use Match Lab for the players and a watched career for the camera, bench, report and controls. On [the starting revision](https://github.com/ch-leon/nrl-sim/commit/0e3eca3b90c029b262ec3d5894e47416fe2c6976), `#lab?seed=1` shows group contact at 147, the roll sequence at 157, pickup at 172 and a big hit at 319. Re-find the events if main changes.
2. **Show both endings.** Include a stopped runner, a call that fails, a decoy and a clean win. Reverse the direction, seek into the action, pause and repeat at ×2 and ×4. Test a mid-play change to Reduce Motion. Keep one ball and the same people, score, clock and possession.
3. **Keep the match playable.** Check a small landscape phone and a larger view, with commentary and coaching controls. Check frame cost, texture reuse, skip, restore, replay and the next restart. Log actual device evidence separately from browser emulation. Keep screenshots in review artifacts.
4. **Protect the rules.** The simulation owns identities, positions, timing, choices and results. Use current or already witnessed events only. Keep simulation random draws, headless results and career settlements unchanged. Any new law or balance change needs a separate issue, [rules spec](../../specs/BAK-208-match-rules-and-skills.md) and [balance plan](../../../balance/README.md).

The work builds on the [earlier seven plays](../../project/records/workspace-pages/match-sim-improvements-seven-plays-to-review.md) and [big moments](../../specs/match-big-moments.md). Keep outstanding phone, accessibility and performance findings visible in their original issues.
