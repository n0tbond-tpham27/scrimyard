# After a match (src/progress, src/ui/progress)
The results screen with "Run it back", one true line about what you improved or nearly beat, highlights, and after about an hour of driving one quiet, dismissable "good place to stop" line. The licence, feats, robot goals, workshop looks, drills, daily tasks and weekly cup that used to be here were removed on 25 December 2026, with what they had saved. Ghosts stayed (below).

## Files
| file | what |
|---|---|
| src/progress/store.js | bests per robot and small flags, `biobuzz-drive.progress.v1`. Version 2 deletes what version 1 had saved for the removed parts |
| observer.js | `Observer(sim, me)`: `event(e)`, `sample(dt)`, `autoEnd()`, `facts()` |
| nudge.js | the one line after a match; personal bests per robot |
| replay.js | 12 s buffer, highlight clips, slow motion and camera path |
| breaks.js, index.js | hour note; `finishRun` |
| src/ui/progress/* | screens and drawing |

## Ghosts
A ghost is a run as a short text, `SG1.…` (src/progress/ghost.js: where the robot drove, 20 times a second, no physics). It is stored on the device under `biobuzz-drive.ghosts.v1` (ghostStore.js); ghosts saved by older versions inside the progress document are taken over the first time. The screens are src/ui/progress/ghosts.js.
- Practice: "Record run" starts from a reset field, "Save run" keeps it and it drives along. Two minutes at most. Resetting the field starts it again.
- Race to 3 TIPS (leaderboard): your fastest run with this robot on this field drives along, or the ghost you chose with "Race". A faster run replaces it.
- Sharing: pause in Practice, or the race results, then "Ghosts": Race, Share, Delete, Add a friend's. A code of an older drill still works and plays its rounds one after another.

## Hooking it up
`install(app)` once, after `app` is ready (needs `app.playMod`, `app.screens`). It wraps `Play.create` and `app.screens.results`. `play.progress` is the Run: `.facts()`, `.out`, `.buffer`, `.watch(clip, done)`.

An ordinary match and a rematch get the one-more-match screen (`matchResults`), with the detailed screen behind "Full score". Events, drafts and online rooms keep their screen and get a strip with the line and the highlight button.

## Facts to know
- "Under defence" = an opponent's centre within 0.72 m in the last 4 s (estimate). A cycle = start of one volley to the start of the next in TELEOP. FLOWER pulls are POLLEN that leave a FLOWER while yours is the nearest robot within 0.55 m.
- Up to 3 clips per match (own TIPS, late ones first, and balls in at the buzzer). In practice a button offers the last TIP at once. With reduced motion the camera stays still.

## Tests
`node --import ./test/loader.mjs --test test/progress.test.mjs` (logic), `test/progress-sim.test.mjs` (real sim). `test/progress-lab.mjs red1,red2,blue1,blue2 level seed` prints what the observer sees in a bot match.

## Looks (src/progress/looks.js, src/ui/looks)
Number plate style, accent light, trail and TIP effect, chosen on the Looks page (from Robots, or from You / Extras). All free from the start: nothing is locked or counted.
The choice is stored in this browser under `biobuzz-drive.looks.v1`; a choice from the old save is taken over once.
Looks never change physics, size or collision, and a plate keeps the ALLIANCE colour and a white number. Trail, TIP effect and accent light are off in the plain picture; trail and TIP effect also when the device asks for less motion.
On a server, the others in a match see your looks: the browser sends four ids, the server keeps only ids from the list. In rooms without a server, and on one shared device, others do not see them.
## Old saves and the data file
Before a newer version writes over an older progress, records or tournament save for the first time, the old text is copied once to the same key with `.old` (`src/shared/keep.js`; looks: `.look`, ghosts: `.ghosts` in `biobuzz-drive.progress.v1.old`). Settings, Game: "Save my data to a file" holds every `biobuzz-drive.` key except the two of the online account (`.server`, `.online`). Films of matches (IndexedDB) are not in the file.
