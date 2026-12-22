# Game layer (src/game)

Rules source: Competition Manual TU14, sections 9-11. Everything runs headless and only uses `sim.rng()`.

| file | what |
|---|---|
| match.js | `Match`: phases, clock, preloads, tips, settle, result, practice reset |
| scoring.js | Table 10-2 / 10-3 points and ranking points; `flowerScore`, `gardenCount`, `isParked`, `hasLeft` |
| rules.js | automatic referee, `PinCounter` (G421) |
| human.js | human players (NECTAR entry) and NECTAR that left the FIELD |
| pilot.js, nav.js | driving skills (planner, collect, shoot, empty a FLOWER, park) that write a command only |
| bots.js | `BotDriver`, `LEVELS`, `STYLES` |
| autos.js | `AUTOS`, `makeAuto(id, sim, robot)` |
| geom.js | plan-view geometry helpers |

## API
- `createSim({... mode, options})` passes options to Match: `playerAuto` (an `AUTOS` id, default `preloads-leave`), `driverAuto` (player drives AUTO; practice convenience, not legal play), `foulsOff`, `practiceFouls`, `playerLoad` (POLLEN on board of the player's robot, default 4; the rest lies ahead of it. Free practice uses 2).
- Robot config for bots: `controller:'bot', bot:{ level:'rookie'|'regional'|'worlds', style:'offense'|'defense', auto?:<AUTOS id> }`. `strength` (0 to 4, `src/game/strength.js`) in place of `level` gives a driver in between, with good and bad days. Live text for the HUD: `robot.bot.goal`; in AUTO also `match.autos[i]?.goal`.
- `match.start()`; practice starts by itself. `match.phase`, `match.clock` (s left in the period, `Infinity` in practice), `match.remaining` (s to 0:00), `match.elapsed`, `match.flowersOpen`.
- `match.score[alliance]` = `{auto:{leave,park,tip}, tele:{tip,cell,flowerBottom,flower,garden,park}, tips, tipsAuto, foulsFor, fouls, total, rp:{swarm,p1,p2 (bool), win (0|1|3), total}}`. It is live; CELL/FLOWER/GARDEN/PARK values are "if the MATCH ended now".
- `match.result` after `post`: `{red, blue, winner:'red'|'blue'|'tie', rp, flowers:[{id,owner,bottom}], cards}`.
- `match.humans[alliance]`: `nectarLeft, allowance, returned, queue, waiting (reason text), by (robot index or 'balls'), refusal ('', early, asked, none), auto`. `match.requestNectar(alliance)` returns false when G426 does not allow it yet; `{force:true}` enters it anyway and costs the MINOR FOUL.
- `match.resetField()`: practice restart without rebuilding the sim. `match.log[]`: every tip, foul, warning, card and phase with match time.
- Events: `phase {phase,clock}`, `score {alliance,total,delta}`, `foul {rule,alliance (offender),to,level,points,robot,text}`, `warning {rule,alliance,robot,text}`, `card {rule,robot,color}`, `pin {pinner,pinned,count}`, `info`, `humanNectar {alliance,ball,left}`, `matchEnd` (= `match.result`).

## Rules as implemented
- 30 s AUTO, 8 s transition (robots disabled), 120 s TELEOP, then `settle` until balls, robots and HIVES rest (0.6 s quiet, 12 s cap).
- TIP: 20 to the HIVE's colour. Complete before TELEOP starts = AUTO; during `settle` = TELEOP. LEAVE and AUTO PARK are read at 0:00 of AUTO, TELEOP PARK at 0:00 of TELEOP, elements after everything rests.
- PARK uses the robot's real parts on the plan against the tape zone. LEAVE needs daylight to the wall (4 mm) and 1 cm of movement.
- GARDEN counts every element at least partly in the infinitely tall zone, also one a robot is holding there (the manual makes no exception).
- Human player: 5 NECTAR, one per own TIP or all from 1:00; 1.3-1.9 s per NECTAR (estimate), placed in the LOADING ZONE, by the wall first and further in when that is taken (G427.C), waits while a robot or another ball is in the way.

### Referee
Contact is judged between the real parts of the robots (one box per collider and wheel, 3 mm tolerance), so an open intake mouth is not robot.

| rule | call |
|---|---|
| G402 | MAJOR once per robot: contact with an opponent while reaching further over the centre line than it does, or taking an element from the opposing side in AUTO. Crossing alone is not called |
| G403/G404 | prevented: robots are disabled |
| G407 | warning for 5+ held longer than 0.5 s; MAJOR + yellow when it happens again, or for 6+ held over 3 s |
| G408, G409 | warning, then yellow card. No points, as in the manual. NECTAR that does not fit into the robot is only pushed: bulldozing, not CONTROL (G407 box, D). Pushing on purpose would count (glossary, CONTROL B), but the sim cannot judge intent |
| G410 | MAJOR per NECTAR (each NECTAR once) in a FLOWER scoring volume before 1:00 |
| G417 | ramming the frame above 1.3 m/s: warning, any repeat MAJOR + yellow. Launching at the opponents' HIVE while it tips, or at the outside of its lower CELL: warning, MAJOR + yellow at the third. Launching into an upward CELL is always allowed |
| G418 | taking NECTAR out of a FLOWER: warning, then MAJOR + yellow |
| G419 | never penalised (needs damage, which the sim does not have); three hard hits give an info line |
| G420 | opponent tipped over: warning; MAJOR + red per robot when the push went on while it was tipping, or the second time |
| G421 | exact count: starts when an opponent that wants to move is held against the push by a wall, the frame, a FLOWER or another robot for 0.3 s; pauses at 2 ft apart or 2 ft moved, ends after 3 s of that or when the pinner is itself pinned for 0.3 s; MAJOR after 3 s and every further 3 s |
| G426, G427 | MINOR per NECTAR. `requestNectar` only accepts what TIPS have earned unless forced. An opponent driving through the drop is not held against the human player |

There are no protected zones in this game: 10.5.3 says so for the GARDENS, and no rule protects the LOADING ZONES. Not judged: G405 (intent), G411 (hoarding), G412-G416, human conduct. Cards do not change the score; `result.disqualified` lists robots with a red card (their team gets 0 points and 0 RP, the partner is unaffected; the results say so). The speed and time limits above are estimates of what a referee would notice. Absent robots leave their 4 POLLEN in the LOADING ZONE (10.3.1), so the FIELD always has 40.

## AI drivers
Decision loop: collect (travel time over TIP weight nearby) -> launch when full, when the load on board finishes the TIP, or when time is short -> park with a level-dependent margin. They plan for the CELL that will be up next (a TIP in progress, or one the partner is about to finish), hold fire when the CELL is already loaded, empty FLOWERS if the spec says `flower.extract` (pose from `flower.tip`/`pos`/`side`; the Robits side wheel only on the mecanum version, because a tank drive hits the ring first), release contact before a PIN counts, and keep off the opponents' NECTAR and (in AUTO) half.
Levels change top speed, aim settling, reaction time and planning, not physics. Shooting places are found by asking the same solver as auto-aim about a grid of poses, per robot spec (computed once, about 0.1 s); on the way there a bot stops early when the solver says the shot already works.
NECTAR into FLOWERS (last 60 s) only for robots whose spec has `flower.score` (placing arm): they fetch an own NECTAR and put one on every FLOWER they do not own yet. Robots without it never try.
Rookies also bump the aim trims (a new random error per volley), carry 3, hesitate and do not use FLOWERS.

## Test
`node --import ./test/loader.mjs test/game-skills.mjs [id ...]`: every robot of index.json alone: launch, empty a FLOWER, pick up from the floor.
`node --import ./test/loader.mjs --test test/game.test.mjs` (rules on stubs). `node --import ./test/loader.mjs test/game-run.mjs --red=worlds,worlds --blue=rookie,regional --specs=vespa,wxyz-ri3d,lambdabot,ph --seed=3 --trace=2` plays a real match and prints a timeline.
