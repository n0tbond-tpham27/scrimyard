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
| fourtips.js, fourplans.js | the AUTO routine "4 TIPS (alone)" and its places per robot |
| maxtips.js | the AUTO routine "Max tips": what to do next, `FlowerVisit` (one visit to a FLOWER) |
| geom.js | plan-view geometry helpers |

## API
- `createSim({... mode, options})` passes options to Match: `playerAuto` (what the players' robots do in AUTO: an `AUTOS` id, default `drive`), `foulsOff`, `practiceFouls`, `playerLoad` (POLLEN on board of the player's robot, default 4; the rest lies ahead of it. Free practice uses 2).
- **Who drives in AUTO.** `drive` ("Drive it yourself", the first entry of `AUTOS`) means no routine: the person has the robot from the first second. A robot can have a choice of its own, `auto` in its config, which goes before `playerAuto`; so in one match some drive and others watch their routine. `makeAuto('drive')` is null, `match.plan(robot)` says what holds, `match.autos[i]` is the routine or null. AI drivers always run one, also one that takes a robot over in the middle of AUTO (`botAuto`: its routine knows how late it is). In the 8 s of the change-over all robots are off for everybody. Real FTC AUTO is driverless; the choice in the game says so in one sentence.
- The rules know no difference: in AUTO a person can commit G402 like a routine. The page says once a match where the other half begins (`lineHint` in ui/play.js), the FLOWER button only helps on the own half, NECTAR into a FLOWER stays closed until the last 60 s.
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
| G421 | exact count: starts when an opponent that wants to move is held against the push by a wall, the frame, a FLOWER or another robot for 0.3 s; pauses at 2 ft apart or 2 ft moved, ends after 3 s of that or when the pinner is itself pinned for 0.3 s; MAJOR after 3 s and every further 3 s; a PIN that is over is forgotten, so no second counts twice; the pinner is told the seconds left ("You are pinning. Back off: 2 s") |
| G426, G427 | MINOR per NECTAR. `requestNectar` only accepts what TIPS have earned unless forced. An opponent driving through the drop is not held against the human player |

There are no protected zones in this game: 10.5.3 says so for the GARDENS, and no rule protects the LOADING ZONES. Not judged: G405 (intent), G411 (hoarding), G412-G416, human conduct. Cards do not change the score; `result.disqualified` lists robots with a red card (their team gets 0 points and 0 RP, the partner is unaffected; the results say so). The speed and time limits above are estimates of what a referee would notice. Absent robots leave their 4 POLLEN in the LOADING ZONE (10.3.1), so the FIELD always has 40.

## AUTO "Max tips" (maxtips.js, since SIM 5)
Every robot of the player can run it; the AI driver Hard uses it too. All AUTO routines write commands only, as a driver would.

**What next** (`decide`): before every trip it compares all there is on the own side: each FLOWER (four at once) and each ball on the TILES with the ones that lie near it. Balls per second until they are launched count, a TIP is worth 1.5 balls more, a FLOWER 25 % more than the clock says. With balls on board only a detour that brings more than 0.65 balls a second is worth it; otherwise it launches. While the HIVE tips it fills up. If a FLOWER would otherwise not be reached in time any more, it goes first. At the end: a last TIP (20) goes before AUTO PARK (5); a load that cannot be launched any more is taken into TELEOP.
`p.goal` says what it does and why: "Collect (2/4), closer than the FLOWER", "partner at the FLOWER", "Park, no time for the FLOWER". No screen shows it at present.

**With a partner:** `flowerId` of the pilot is the claim. A FLOWER that the partner has claimed, stands at or launches in front of is left to it; the robot takes the other one, or balls from the TILES.

**One visit** (`FlowerVisit`): to a place on the FLOWER's axis with room for the match loader, turn there and not closer, loader down, in, wait until the FLOWER is empty or four are on board, straight back. The wheels are controlled as by the player's FLOWER button (src/ui/flower.js): speed wanted, speed measured, and more power as long as nothing moves. When nothing comes for a second: a short step back and in again. Another robot in the way for 1.2 s, 3 s without getting onto the line, or 3 to 5 s without a ball: launch or collect elsewhere first, back after 4 s.

**Why the old one failed**: the last centimetres sideways. The old drive asked for 0.15 to 0.29 of a full stick there, but a mecanum robot does not move sideways below 0.2 (VESPA, Ri3D) or 0.3 (Chilicola). It stood 5 to 9 cm beside the FLOWER, waited, jumped away after 0.9 s, came back, and after 5 s it struck the FLOWER off the list for 25 s. In 144 AUTOs of the old routine 46 of 254 tries failed: 21 for this reason, 20 ran out of time, 5 for others. 42 times a FLOWER stayed full: 15 times a ball on the TILES was nearer and no time was left afterwards, 13 times after a failed try or the 25 s, 12 times time ran out.
Two switches in pilot.js hold what the routine does better than the drivers did before. `places`: shooting places calculated for the launcher and not for the middle of the robot (VESPA stood at places where the shot was not possible, up to 3.5 s each time), places with little margin avoided. `exact`: power for small moves, square to the frame under the HIVE. Since SIM 6 the AI drivers have `places` and `FlowerVisit` in TELEOP too, `exact` they do not. Also new: the wheel does not run faster than the next shot needs (`warm`; VESPA's heavy wheel took up to 1.5 s to slow down), and a ball that stopped behind the gate is pulled back (`free`; Ri3D).

288 AUTOs with the old and the new routine, same matches (three robots, six starting places, both ALLIANCES, alone or with partner and opponents of one level; points of the ALLIANCE in AUTO):

| | points before -> now | TIPS | tries at a FLOWER that bring all that fits | FLOWER left with 3 or 4 POLLEN |
|---|---|---|---|---|
| Chilicola v2 | 57.1 -> 66.8 (+10 ± 3) | 2.24 -> 2.79 | 67 -> 99 % | 34 -> 1 of 96 |
| VESPA | 54.7 -> 64.9 (+10 ± 2) | 2.10 -> 2.66 | 83 -> 99 % | 20 -> 0 |
| WXYZ Ri3D | 55.8 -> 62.1 (+6 ± 2) | 2.18 -> 2.53 | 88 -> 100 % | 38 -> 1 |
| alone | 49.6 -> 60.0 | 2.08 -> 2.63 | 87 -> 100 % | 22 -> 0 of 72 |
| partner Easy | 47.8 -> 52.1 | 1.86 -> 2.11 | 90 -> 99 % | 16 -> 0 |
| partner Medium | 58.4 -> 65.7 | 2.15 -> 2.57 | 69 -> 98 % | 34 -> 2 |
| partner Hard | 67.5 -> 80.6 | 2.60 -> 3.33 | 64 -> 99 % | 20 -> 0 |

No foul in the 288. In 141 matches it brought more points than before, in 46 fewer. A try takes 2.3 to 3.0 s instead of 3.3 to 5.0 s, the way there included. 5 of 658 tries did not bring everything: twice a robot stood there, once NECTAR came to lie at the bottom, twice balls rolled past the intake. (Before, only "got" was counted, not "robot full at the end"; that makes the old shares 2 to 5 points too low.)
With partner and opponents Hard this is also what the AI driver Hard gains: 13 ± 3 points per ALLIANCE in AUTO, of about 266 in a match at that time. Medium and Easy never use this routine.

`max-tips-4` in autos.js is the old routine, word for word. It is not in the list; src/board/run.js uses it to play leaderboard runs from before SIM 5 again.
`node --import ./test/loader.mjs test/autos/study.mjs --seeds=0-3 --with=alone,worlds` prints the table for any copy of the game (`--app=`). `test/auto-flower.test.mjs` guards it.

## AUTO "4 TIPS (alone)" (fourtips.js, plans in fourplans.js)
A fixed order of trips for a robot without a partner, then a planner for the loose balls. With a partner, or started more than 1.2 m from the plan's place, it is "Max tips"; so it is when the plan cannot be finished any more.
- Stages, one per TIP: preloads; GARDEN and the FLOWER at the rear wall; LOADING ZONE (the 4 POLLEN of the absent partner) and the FLOWER at the red wall; eight balls from the TILES (`trips`: the quickest order for all that is still needed, thought through again after every ball). A stage ends when enough weight is in the CELL or in the air; if a ball missed, `short` sends the robot back.
- What saves time: launching on the way and out of the FLOWER, the wheel brought to its speed before the place is reached (`wheel`: it cannot brake), the lane beside the HIVE at full speed (`across`), and leaning up to 14 cm over the centre line for loose balls while no opponent is near (`over`; balls beyond the line are left alone, G402).
- Places: search in the simulation (separable CMA-ES, start errors of about 1 cm and 1 degree). Four TIPS need 28 launches; the own half has 20 fresh POLLEN, so the last eight come out of earlier TIPS. That takes 16 s (median), and 14.5 s are left. This is the limit, not the launcher.

Held-out matches, same seeds for both routines, alone, AUTO points without fouls:

| | n | TIPS 2 / 3 / 4 | points | "Max tips" there |
|---|---|---|---|---|
| Chilicola v2 | 160 | 1 / 127 / 32 | 70.2 | 23 / 137 / 0, 64.1 |
| Chilicola v2, two opponents Hard | 160 | 0 / 58 / 102 | 79.1 | 8 / 149 / 3, 66.7 |
| VESPA | 120 | 25 / 95 / 0 | 61.8 | 40 / 80 / 0, 60.5 |
| WXYZ Ri3D | 120 | 41 / 79 / 0 | 58.5 | 74 / 46 / 0, 54.7 |

With an intake and a launcher that also take the own NECTAR, Chilicola v2 would get four TIPS in 85 of 160. More grip, a lighter robot or a higher top speed brought nothing that could be measured with the same plan. `test/four-tips.test.mjs` guards it.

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

Points per ALLIANCE and match, both sides alike, matches 1000 to 1053 nobody had looked at while the habits were chosen (54 per level, three public robots, 24 December 2026, SIM 6, Node):

| level | points | of these in AUTO | balls picked up per robot | launches that go in | s stuck | s still | robots parked | fouls in 54 matches |
|---|---|---|---|---|---|---|---|---|
| Easy | 56 ± 2 | 13 | 13 | 47 % | 5.5 | 37 | 87 % | 3 |
| Medium | 210 ± 4 | 39 | 38 | 96 % | 5.5 | 9.9 | 99 % | 1 |
| Hard | 294 ± 4 | 80 | 57 | 96 % | 3.7 | 3.9 | 96 % | 2 |

How they got there (points on the same matches, first 60, Chrome):

| level | 22 December | 23 December, SIM 2 | SIM 6 |
|---|---|---|---|
| Easy | 54 | 55 | 56 |
| Medium | 179 | 200 | 210 |
| Hard | 208 | 266 | 294 |

**SIM 6: what the drivers took over from "Max tips" for TELEOP.** Two things and nothing else, `test/bots/visit.mjs` measures each alone:

| | before | now |
|---|---|---|
| seconds until a full FLOWER is empty, from anywhere (28 tries per robot): Chilicola v2 | 4.3, longest 15.7 | 2.6, longest 4.0 |
| VESPA | 3.2, longest 5.8 | 2.6, longest 3.8 |
| WXYZ Ri3D | 3.1, longest 6.0 | 2.6, longest 3.7 |
| seconds until VESPA has launched three balls, from anywhere (80 tries) | 3.0, longest 10.4 | 2.6, longest 4.4 |

The other two robots launch as before (0 to 0.1 s slower). In whole matches this is little, because FLOWERS are emptied once: the first 6 matches of Medium had 90 visits of 3.3 s that brought 1.0 ball, now 58 of 2.3 s with 1.6 balls. 60 duels of Medium, new against old with the same robots: +4 ± 5 points, 57 % won. 60 duels of Hard with the new AUTO as well (SIM 5 and 6 against the driver of before): +12 ± 6 points, 72 % won. Duels show less than the table above, because both sides want the same balls. The rest of what Medium gained probably came with the solid match loaders (SIM 3, 4). `bot: {own: {visit: false, places: false}}` gives the drivers of before.

"Stuck" = the driver pushes and the robot does not move, which includes the start of every drive and pressing against a FLOWER. "Still" = neither driving nor firing, seconds per robot in TELEOP. On 23 December Hard launched 3 of its 50 balls faster than 0.4 m/s, and 95 % of those went in (before: 1 in 20 matches, 1 in 4 of them in). The CPU time is the same: 0.94 ms a step for a whole match with four drivers on the test machine, of which the drivers 0.12 ms (before 0.15).

A partner that is a person: in 9 matches a Medium bot was labelled a person, so that its Hard partner behaved accordingly. The two were within half a metre of each other for 1.6 s a match instead of 4.6 s, the "person" got 2 balls more, and the points of the ALLIANCE stayed the same (60 duels: +4 ± 6).

What had cost Hard the most, found by following every robot through about 20 matches step by step, and by counting in some hundreds: at least a third of the collecting time went into balls that it never got. It stood in front of balls at the wall, 6 cm off to the side, because "there" and "lined up" did not fit together; it followed rolling balls at a distance; it stopped the intake for any NECTAR nearby and then pushed the POLLEN across the FIELD; VESPA did so for as long as it had NECTAR on board; it planned poses inside the FLOWER ring; it looked for the place where a rolling ball would be behind the wall. And at the end nearly one robot in four was not parked: some reached the LOADING ZONE and backed out of it again in the last second.

**Try something out:** `test/bots/study.mjs worlds 0 10` plays matches and prints where the time went, `fetch.mjs` measures one ball at a time, `cost.mjs` CPU time, `farm.mjs` prints code that plays hundreds of matches in a browser. Habits can be changed per robot: `bot: {level, own: {K: {fly: 0}}}`. Compare with duels (`duelJob`: the same robots on both sides, new against old). Two versions playing themselves are no good test: they fetch the same balls from each other. 60 duels tell differences of about 7 points, no less.

## Test
`node --import ./test/loader.mjs --test test/bots.test.mjs`: how the AI drivers behave, one test per fixed fault.
`node --import ./test/loader.mjs test/game-skills.mjs [id ...]`: every robot of index.json alone: launch, empty a FLOWER, pick up from the floor.
`node --import ./test/loader.mjs --test test/game.test.mjs` (rules on stubs). `node --import ./test/loader.mjs test/game-run.mjs --red=worlds,worlds --blue=rookie,regional --specs=vespa,wxyz-ri3d,lambdabot,ph --seed=3 --trace=2` plays a real match and prints a timeline.
