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
Decision loop (`bots.js`): collect -> launch when full, when the load on board finishes the TIP, or when time is short -> park with a level-dependent margin. They plan for the CELL that will be up next (a TIP in progress, or one the partner is about to finish), hold fire when the CELL is already loaded, empty FLOWERS if the spec says `flower.extract` (pose from `flower.tip`/`pos`/`side`; the Robits side wheel only on the mecanum version, because a tank drive hits the ring first), release contact before a PIN counts, and keep off the opponents' NECTAR and (in AUTO) half.
`LEVELS` changes top speed, aim settling, reaction time, planning and how fluently a driver works, not physics. Shooting places are found by asking the same solver as auto-aim about a grid of poses, per robot spec (computed once, about 0.1 s); on the way there a bot stops early when the solver says the shot already works.

**`FEEL` (pilot.js)** holds what a good driver does by feel, `PLAIN` the same for somebody who stops and lines up, `feel(u)` everything in between (habit `hands`):
- rolls through a ball instead of stopping in front of it (`exit`, `line`, `near`), and goes along with a ball that rolls (`ride`);
- leaves balls that another robot reaches first (`race`), and gives one up after 1.8 s without getting closer (`stop`);
- fetches another ball while the HIVE tips (`fill`);
- launches while driving (`fly`, Hard only): a robot with a turret aims all the time and fires when the shot is good from right there. It never slows down for it.

**With a person as partner** (`people`, `wants`, `giveWay`): balls close to the person's robot or ahead of it are the person's, unless the bot is much closer. The bot gives up its own target when the person gets there first, does not shoot from the place where the person stands with a load, plans its way around where the person will be, and steps aside when the person drives at it.

**Defenders** play like everybody else and stand in the way only when it pays: an opponent with 3 or 4 balls, less than a second away, for at most 4 s, and only with one ball or none on board (`GUARD`).

NECTAR into FLOWERS (last 60 s) only for robots whose spec has `flower.score` (placing arm): they fetch an own NECTAR and put one on every FLOWER they do not own yet. Robots without it never try. A robot that takes only POLLEN pushes NECTAR aside with the intake running, which is allowed (G407 box, D). VESPA lets go of NECTAR it has picked up when it is not after a ball.
Easy also bumps the aim trims (a new random error per volley), carries 2, hesitates and does not use FLOWERS.

Points per ALLIANCE and match, both sides alike, 60 matches nobody had looked at while the habits were chosen (numbers 1000 to 1059, Chrome, three public robots, 23 December 2026):

| level | points before | now | difference (95 %) | balls picked up per robot | launches that go in | s stuck | s still | robots parked | fouls in 60 matches |
|---|---|---|---|---|---|---|---|---|---|
| Easy | 54 | 55 | +1 ± 2 | 12 -> 13 | 48 -> 47 % | 6.7 -> 5.4 | 35 -> 38 | 76 -> 90 % | 9 -> 3 |
| Medium | 179 | 200 | +21 ± 4 | 32 -> 37 | 93 -> 95 % | 9.6 -> 7.2 | 10 -> 11 | 80 -> 99 % | 0 -> 0 |
| Hard | 208 | 266 | +58 ± 6 | 39 -> 51 | 93 -> 95 % | 7.5 -> 4.7 | 6.0 -> 4.2 | 73 -> 94 % | 2 -> 2 |

"Stuck" = the driver pushes and the robot does not move, which includes the start of every drive and pressing against a FLOWER. "Still" = neither driving nor firing, seconds per robot in TELEOP. Hard launches 3 of its 50 balls faster than 0.4 m/s, and 95 % of those go in (before: 1 in 20 matches, 1 in 4 of them in). The CPU time is the same: 0.94 ms a step for a whole match with four drivers on the test machine, of which the drivers 0.12 ms (before 0.15).

A partner that is a person: in 9 matches a Medium bot was labelled a person, so that its Hard partner behaved accordingly. The two were within half a metre of each other for 1.6 s a match instead of 4.6 s, the "person" got 2 balls more, and the points of the ALLIANCE stayed the same (60 duels: +4 ± 6).

What had cost Hard the most, found by following every robot through about 20 matches step by step, and by counting in some hundreds: at least a third of the collecting time went into balls that it never got. It stood in front of balls at the wall, 6 cm off to the side, because "there" and "lined up" did not fit together; it followed rolling balls at a distance; it stopped the intake for any NECTAR nearby and then pushed the POLLEN across the FIELD; VESPA did so for as long as it had NECTAR on board; it planned poses inside the FLOWER ring; it looked for the place where a rolling ball would be behind the wall. And at the end nearly one robot in four was not parked: some reached the LOADING ZONE and backed out of it again in the last second.

**Try something out:** `test/bots/study.mjs worlds 0 10` plays matches and prints where the time went, `fetch.mjs` measures one ball at a time, `cost.mjs` CPU time, `farm.mjs` prints code that plays hundreds of matches in a browser. Habits can be changed per robot: `bot: {level, own: {K: {fly: 0}}}`. Compare with duels (`duelJob`: the same robots on both sides, new against old). Two versions playing themselves are no good test: they fetch the same balls from each other. 60 duels tell differences of about 7 points, no less.

## Test
`node --import ./test/loader.mjs --test test/bots.test.mjs`: how the AI drivers behave, one test per fixed fault.
`node --import ./test/loader.mjs test/game-skills.mjs [id ...]`: every robot of index.json alone: launch, empty a FLOWER, pick up from the floor.
`node --import ./test/loader.mjs --test test/game.test.mjs` (rules on stubs). `node --import ./test/loader.mjs test/game-run.mjs --red=worlds,worlds --blue=rookie,regional --specs=vespa,wxyz-ri3d,lambdabot,ph --seed=3 --trace=2` plays a real match and prints a timeline.
