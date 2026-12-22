# Progress (src/progress, src/ui/progress)
Reasons to play one more match: mastery, short loops, friendly rivalry. Deliberately left out: loot boxes, payments, streaks, penalties for staying away, countdown offers, notifications, goals that only count hours. After about an hour of driving the results and Today screens show one quiet, dismissable "good place to stop" line.

## Files
| file | what |
|---|---|
| src/progress/store.js | one versioned JSON document, `clean`, `merge`, export/import, adapter for a server |
| observer.js | `Observer(sim, me)`: `event(e)`, `sample(dt)`, `autoEnd()`, `facts()`. Everything below is judged from these facts |
| nudge.js | the one line after a run; personal bests per robot |
| skills.js | driver licence: 6 disciplines, classes 1 to 5 |
| feats.js, mastery.js, looks.js | feats, 5 goals per robot, cosmetics and their unlock rules |
| daily.js, seeded.js | daily drill and match, weekly cup, points, result cards; per-round seeds |
| ghost.js | pose recorder, playback, text code |
| replay.js | 12 s buffer, highlight clips, slow motion and camera path |
| breaks.js, index.js | hour note; `finishRun`, `finishDrill` |
| src/ui/progress/* | screens and drawing. Only `index.js` is meant to be imported by others |

## Hooking it up
Shortest way, once, after `app` is ready (needs `app.playMod`, `app.screens`, `app.finish`):
```js
(await import('./ui/progress/index.js')).install(app);
```
It wraps `Play.create`, `app.screens.results` and `app.finish`. The direct way, if you prefer no wrapping:
```js
import { attach, results, openToday, openLicence, openDrill, status, runItBack, breakNote } from './ui/progress/index.js';
attach(app, play);                               // right after Play.create, before cfg.onReady. Null for spectators. Wraps event, step, draw, dispose of that session
const el = results(app, play, () => screens.results(app, play.sim, play.stats, play.me));   // in finish(); full() must build your detailed screen with .res, .final, .bar
openToday(app); openLicence(app, 'skills' | 'feats' | 'robots' | 'shop'); openDrill(app, 'cycle');
await status()                                   // {today: '1 of 2 done' | null, licence: 'Class 2' | 'New unlock' | null}
play.progress                                    // the Run: .facts(), .out (what it earned), .buffer.best (best clip), .watch(clip, done), .effects
```
Menu entries as modules: `{ id:'today', name:'Today', ic:'watch', load: () => import('./progress/today.js') }`, `{ id:'licence', name:'Licence', ic:'cup', load: () => import('./progress/licence.js') }`; both export `open(app)` and `status()`.

Session config fields this layer adds: `rematch` (ordinary match with the same robots; stored in the records), `start` and `turn` (your start spot, if play.js wants to honour them), `progress` ('drill' | 'daily' | 'practice').

Results: an ordinary match and a rematch get the one-more-match screen (`matchResults`), with your detailed screen behind "Full score". Events, drafts and online rooms keep their screen and get a strip with the line, news and highlight button. Drills of modes/drills.js get news only.

## Rules of the parts
- **Licence:** a class needs 1, 1, 2, 2, 3 results at that grade, from a match or the matching drill. Practice does not count. Classes are never lost. Licence class = the class held in at least 4 of 6 disciplines. Drill limits: bronze = class 2, silver = 3, gold = 4. AUTO counts only when the routine drove (not with "Drive AUTO yourself").
- **Facts to know:** "under defence" = an opponent's centre within 0.72 m in the last 4 s (estimate). "On the move" = above 0.5 m/s at launch. A cycle = start of one volley to the start of the next in TELEOP. FLOWER pulls are POLLEN that leave a FLOWER while yours is the nearest robot within 0.55 m.
- **Daily:** seed from the local date; robot, opponents, level and start side come from hashes, so everybody with the same robot catalogue gets the same. Physics repeats exactly for the same inputs only. Earlier days stay open. Points of a match = own points without foul points received, minus foul points given away.
- **Cup:** five drills with five robots, 0 to 100 points each (gold 85, silver 65, bronze 40). The best of the first three tries counts.
- **Seeded rounds:** `seededDrill(d, seed)` gives every round its own random stream, so round 2 is the same whatever happened in round 1. One exception, from drills.js: Cycle time moves the pile when it would land within 0.75 m of your robot, so where you finish a round can change the next pile.
- **Ghosts:** `SG1.<base64url>.<checksum>`, 2 mm and 0.6 degrees, 20 samples a second thinned to what a straight line does not predict. Contains poses, robot, drill, seed, result and the plate number. `decode` checks every range and throws one plain sentence. Own best per course and up to 24 in total are kept.
- **Highlights:** up to 3 clips per match (own TIPS, late ones first, and balls in at the buzzer). In practice a button offers the last TIP at once. The camera moves at constant speed from the first frame; with reduced motion it stays still.
- **Looks:** plate (on the plates RobotView adds), accent light, trail, TIP effect. ALLIANCE colour stays the ground of every plate, accent colours are never plain red or blue, other robots are never changed. Reduced motion turns trails and TIP effects off.

## Server account later
`Store.useAdapter({load, save})` replaces localStorage (synchronous; keep a local copy). When remote data arrives: `Store.importText` for an exported file, or `Store.merge(a, b)`, which is commutative for classes, feats, goals, bests and results; looks and small flags follow the newer copy. `Store.onChange(f)` tells when to upload. Results are computed in the browser and can be faked, so public rankings must verify them on the server.

## Tests
`node --import ./test/loader.mjs --test test/progress.test.mjs` (logic), `test/progress-sim.test.mjs` (real sim). `test/progress-lab.mjs red1,red2,blue1,blue2 level seed` prints what the observer sees in a bot match; goal limits were set from it.
