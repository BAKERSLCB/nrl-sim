# 9. Give each player a way of carrying himself

The rookie is still jumping when the veteran half has turned back to halfway. The prop who flattened their centre wants everyone to know. The captain has gone to get the bloke who dropped the previous pass.

## First pass · 28 December 2026

In the [#2030](https://github.com/ch-leon/nrl-sim/issues/2030) build, follow the same teammate through a try, an error and a held-up call with names hidden. One throws his palms up, grabs his head after a spill and raises both fists after the save. Another taps his chest, puts his hands on his hips after the mistake and brings one fist in after the save. The scorer keeps all eight of his own reactions.

The 88 px match art picks once for each player on the sheet, including reserves. The named captain and veterans aged 30 or over take the quieter part. Players aged 21 or under get the bigger gestures. When age is unavailable or in between, the player's role and stable identity decide. Exhausted players give a nod. A spent defender already bent over catching his breath after a save stays there. Reduce Motion keeps the existing pictures. No extra time, rolls, saved attributes or changes to the highlight rate.

The existing [save cue](06-defence.md) still waits for the named tackler to let go. The outgoing player's mistake clears at interchange. The two-player scenes in [stoppages](15-stoppages.md) are separate work. The looks below remain ideas for later.

## First useful build

Begin with three paired reactions after a try, a mistake and a save. Use age, captaincy, role and stable player identity where available. Pick a small repertoire for each player and use the same identity on a replay and after an interchange. Keep existing scorer actions, the eight cheering options and the face recognisable. Use a quiet alternative when the player is exhausted or needed for the restart.

| Character | With the game going well | When it goes wrong |
|---|---|---|
| Show pony | Ear to the hill, extravagant bow | Looks round to see who noticed |
| Veteran | Points back to the passer | Nods to the youngster to go again |
| Young gun | Both hands up, first into the group | Hands over face, then looks up |
| Enforcer | Stands tall after the hit | Helps a teammate off the deck |
| Pest | Cheeky clap, tiny smirk | Gives the ref a long look |
| Captain | Pulls the line together | Goes to the player who made the error |
| Quiet finisher | Tucks the ball, turns back to halfway | Sets his jaw and gets in position |

Use eyebrow angle and mouth shape at close range. Use head tilt, shoulders and arms at normal zoom. Gritted teeth during a hold, a sharp glance after a missed read and open-mouth effort late in the game should all yield to a required sporting action.

## Boundaries and review

Work in the existing chibi face and effort painters, `tryCheer.ts`, `tryMob.ts` and `walkOff.ts`. Two-player reactions need a real available partner and a reachable position. Leave temperament as personality in the picture. A saved personality stat, a performance modifier or relationship system needs its own design. Coordinate [stoppages](15-stoppages.md) and [defensive celebrations](06-defence.md).

**Done when** a spectator can recognise at least two contrasting players across three different moments. Check a changed captain, a reserve wearing a starter's number, a duplicated surname and a final whistle after a mistake. No celebration from the conceding side.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)
