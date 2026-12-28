# 7. Let the footy tell the story of a kick

A bomb hangs up long enough for the catcher to shuffle backwards, the chasers to close and the hill to look up. When it drops, the catcher's arms come down around the same ball that left the kicker's boot. A spill should change the mood immediately.

## First useful build

Take the existing strike, eyes-up and contest pictures through one complete kick. Use the recorded release, ball centre, height, flight and collision ticks in `src/match/core/ball.ts`, `view/eyesUp.ts`, `bombContest.ts` and `kickLayer.ts`. Let a tight spiral read differently from an end-over-end drop kick. On a grubber, rotate the long axis towards each actual bounce. Match the boot, turf and hands sounds to those contacts. Keep the ball silhouette distinct from grass, socks and posts.

| Then add | Picture | Negative case |
|---|---|---|
| Cross-field contest | Frame the target corner, both chasers, leap and landing | A lone catcher can still take it cleanly |
| 40/20 | Show the bounce and line crossing together | A long kick on the full gets the real ruling |
| Field goal | Deep pocket, closing defender, drop, strike, ball through the posts | A miss stays a miss with no early cheer |
| Short restart | Pack of jumpers, tap or take, one change of ownership | Stay quiet if nobody contests |

## Decisions for another pass

Use the existing chip and field-goal charge-down outcomes first. A banana kick, new wind drift or rebound off the upright needs a real trajectory and ruling before we draw it. Agree on eligible decisions, chase law, metres and possession impact with the rules owner. Compare the current kick distribution and new option with the balance harness. Coordinate [weather](12-weather.md) and [audio #635](https://github.com/ch-leon/nrl-sim/issues/635).

**Done when** a clean catch, a spill, a bouncing kick and a missed goal can be followed at phone scale with sound off. With sound on, the impact belongs to the visible boot, hands or turf. Check seek, mute, pause, ×4 and Reduce Motion. No duplicate strike on resume.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Implementation · 28 December 2026

[First pass #2029](https://github.com/ch-leon/nrl-sim/issues/2029) follows the same oval from the strike. The seam rolls on a punt. Restarts and shots at goal turn end over end. A grubber tips over each time it meets the turf. The marks get smaller as the hops die away. Reduce Motion holds the seam and angle steady.

The camera gives a high ball room above the players on a short screen. Drag, manual zoom and replay keep their own framing. The heads under a bomb use its recorded destination. Two rings mean two named jumpers. The winner needs a real catch. When the ball comes loose, it leaves the hands and follows the recorded bounce. A 40/20 can now reach touch before the ball appears at the tap.

The match mixer plays the boot at launch, a quieter knock for the turf and a different sound for a catch or spill. A goal decision gets the reaction once. Restoring a match in flight rebuilds its picture silently. All the extra flight information comes from the existing kick and rebound. The receiver, the adjudication, the clock and the random draws stay with the match.

An instant replay has its own trail and fade. When live play resumes, an old kick stays off screen and a recent one finishes fading from where it paused. Skip Set can stop on a strike. The ball stays in frame and the next contact is audible without repeating the skipped boot. The interval clears the previous half’s trail.

[Opening a Match Lab link or Flag](https://github.com/ch-leon/nrl-sim/issues/2044) during a kick rebuilds the flight silently before the first frame. Open seed 1 at tick 110, then scrub to the same tick. The wide shot, trail from the boot and landing point should match. At tick 130 the catch is over and the old trail is gone.

For the phone check in the match lab, try seed 1 at ticks 43–120 for the opening catch, 580–645 for a cross-field kick, 3309–3357 for a missed conversion and 3862–3951 for a spill. Seed 2 has a grubber at 2057–2093. Check once at ×1 and again at ×4. The standalone lab publishes the contact cues but has no match mixer of its own. Listen in a watched fixture. Real device checks remain with [#1708](https://github.com/ch-leon/nrl-sim/issues/1708).
