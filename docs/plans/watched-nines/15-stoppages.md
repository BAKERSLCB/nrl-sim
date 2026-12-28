# 15. Tell the little stories between plays

After a dropped bomb the fullback has his head down. His captain goes across, gives him a pat and points back to where he needs him. The whistle goes and they're ready. The match has taken no longer.

## First useful build

Reserve the first pass for two moments with clear owners and spare time. Let an outgoing substitute acknowledge the incoming player if they actually pass each other. Let the captain offer an encouragement after an error when both players are free and close. Use the real interchange IDs and captain on the field. A missed meeting becomes a glance or a nod. Do not move either player's match position to stage a handshake.

## First pass · 28 December 2026 · [#2033](https://github.com/ch-leon/nrl-sim/issues/2033)

When the ref calls play back after a handling error, the skipper can put a palm out and get a nod from the bloke who dropped it. The match remembers who made the mistake through advantage and checks who's leading the side as the scrum forms. Both must be free, within six metres and able to see each other. The exchange lasts at most a second and ends when the scrum binds.

At the gate the man coming off can wave back once his replacement is visible. An injury, a forced swap away from the gate or a change in the sheds gets no wave. Both scenes use the existing 88 px match art and leave the players' feet, the clock and the next decision alone. Reduce Motion leaves them out. The other moments below remain ideas for later.

Try `?artTrial=88#lab?seed=2&tick=3741` with the default sides for the skipper's gesture. For the wave, start the same match with `?artTrial=88#lab?seed=2&legs=late` and look towards the benches during the early interchanges.

| Window | Later possibilities | End immediately on |
|---|---|---|
| Before kickoff | Captain leads out, rookie looks up, prop loosens shoulders, kicker settles | Skip or real restart |
| Ruling or scrum | Trainer with water, half directing the next play, referee dismissing a complaint | Whistle or next choice |
| Bin or injury | Shaking head on the walk off, a teammate helping a player up | Actual removal or restart |
| Conversion | Passer acknowledged, defenders gather, kicker takes his own familiar steps | Strike or skip |
| Full time | Losing player sits, captain thanks the hill, veteran takes a final lap | Report or exit |
| Premiership | Real winning squad, trophy, coach and a quiet shot of the runners-up | Continue or skip |

Build on `runOn.ts`, `walkOff.ts`, `tryMob.ts`, the interchange exit picture and the existing honours data. The sport already has run-outs, walk-offs and scorer reactions. Protect the time available to those actions. A retirement scene needs a confirmed retirement. A trophy lift needs the recorded winner and actual squad, including bench players and the right captain.

**Done when** both first scenes read with names hidden and disappear cleanly at the next action. Compare normal, fast, skip and reduced-motion paths. Test a replacement captain, no partner in reach, a repeated fixture after resume and a final lost by the managed side. No added pause, hidden controls or premature screen change.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)
