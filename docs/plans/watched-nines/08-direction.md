# 8. Direct the big moment

The camera should give you just enough room to make your own call. Can the fullback get there? On a break, keep the space between the two players visible until one of them answers it.

## First change · priority 7

Take the existing distinction between clean and half breaks in `view/lineBreak.ts`. Use the real break and live carrier to frame the chase. Include the nearest relevant cover and enough open turf ahead. Favour the ball when a phone cannot fit both players. Ease back into normal framing at the end. Give kicks, replay, the scorer close-up, the whistle, player controls and Reduce Motion priority. Use the same break for [the response in the stands](10-ground.md).

| Beat | Picture and sound | Exit |
|---|---|---|
| Gap opens | Keep the normal shot until the break is genuine | Ordinary half break stays at match speed |
| Cover turns | Widen just enough to read the angle, start the rise on the hill | Pass, kick or fresh possession hands back control |
| Last stride | Leave room at the flag, hold the carrier clear of labels | Let ordinary contact play through |
| Decision | Existing impact emphasis once, then real crowd reaction | Save, try, touch or play on |
| Aftermath | Offer the best available replay | Do not delay the coach's next decision |

## Later sequences

For a Wrecking Ball carry use the short pass, first hit, second join and last drive as beats. For golden point, leave the steps into the pocket audible, dip the bed for the drop and build the roar only after the decision. A bonus-zone run needs the posts in view until the grounding. Keep rare comic effects inside the existing emphasis budget. A single passage should never stack a camera shake, two slowdowns and another forced replay.

**Done when** an actual clean break shows who can stop it without losing the runner on either touchline. Test clear grass, a catch from behind, a pass and a half break. Check ×1, ×2, ×4, a narrow landscape screen, switching Reduce Motion mid-chase and skipping into the next decision. No camera hunting or new time penalty.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Implementation · 27 December 2026

[First pass #2007](https://github.com/ch-leon/nrl-sim/issues/2007) follows a confirmed clean break at the coach's chosen ×1 or ×2. The match view follows the same carrier by shirt and identity, keeps a defender who can still get there and leaves up to nine metres ahead. A pursuer behind the runner has to be facing the chase. On a short phone the ball gets the first claim on space.

A run can widen once per necessary zoom step. It stays wide through the last stride. An early 667 × 320 check caught the camera switching back twice as a pair of boots crossed the edge. Holding the widest framing removes that twitch. Manual control, replay, a kick, the try shot and Reduce Motion take precedence. A pass, a change of possession, contact or the end of open play clears the shot. The view adds no pauses or speed changes.

[Camera and ground tests](../../../tests/match/view/chase.test.ts) · [Seek, resume, speed, replay and skip](../../../tests/match/view/livePlaybackKeyMoments.test.ts)
