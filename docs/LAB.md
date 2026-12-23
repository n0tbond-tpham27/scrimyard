# Robot lab
"Which upgrade brings the most points?" A team types in its robot as 19 numbers it can measure. The page says what each realistic step is worth per match, with a range, and what thousands of simulated matches say about the game. Entry: Garage, below the name of the robot (one entry only), and links that end in `#lab=<code>`.

| file | what |
|---|---|
| src/lab/design.js | the numbers: names, limits, how to measure each, start values, the realistic steps, the code for sharing |
| src/lab/drive.js | how quickly the simulated robots start and turn for each brake setting of robot.js, and back. Written by `test/lab/drive.mjs` |
| src/lab/robot.js | a robot of the full simulation that behaves as the numbers say (`labSim`). Used by the match farm and by "Check it" |
| src/lab/data.js | factors and results. **Written by `test/lab/build.py`, do not edit** |
| src/lab/model.js | the cycle model: points, gains with ranges, curves, time, partners |
| src/lab/words.js | every sentence that depends on numbers |
| src/lab/duel.js, worker.js | "Check it with full matches": the same matches with both robots in the background |
| src/lab/store.js | up to 12 robots on this device (`biobuzz-drive.lab.v1`). Nothing leaves it |
| src/ui/lab/* | the page. Loaded only when opened; needs neither physics nor 3D |

## Why a model and not matches
One match takes 20 to 40 s of one core, and single matches differ by about 13 points up or down. To see a step of 3 points in pairs of matches takes hundreds of pairs, for every step again. So the matches are played beforehand, with the full physics:
- **The study** (`plan.js`, `study`): four robots per match, every number of every robot drawn by lot, independent of the others. So every match says something about every number, and nothing goes together by chance. Some are also told where to launch from and when to leave for PARK.
- **The robots** are the three bodies of the game with changed parts: gear ratio, a limit on how fast stick commands build up and on turning, balls held, a stop at each ball, intake width, feed, turret. The launcher itself is made nearly perfect, then a lot decides by the hit rate of the distance; misses go wide, short or long. AI drivers stay those of the game, between strength 2 and 4.
- `test/lab/bench.mjs` drives such a robot by hand and compares: top speed, half a turn, time between balls, hits.

**The model** (`mech.py`, the same in `model.js`): seconds per ball (way, stop, width, starts, driver) and seconds per load (way, aiming, launching) give launches in 120 s; hit rate and crowding give balls in the CELL; balls, AUTO, NECTAR, PARK give points. It is fitted to balls and points together.

Three things the data taught it:
- **Starts and turns are what the simulated robot really does**, not what its brakes are set to (`drive.js`, measured by `test/lab/drive.mjs`): with a brake of 1.6 s a robot with 2.6 m/s needs 2.0 s to 90 % of its speed, without any brake 1.2 s. `export.mjs` puts the measured seconds into the table, `simOf` goes the way back.
- **Run-up** (`runup`): top speed times seconds to full speed, halved, is the way a robot needs to come to full speed. Each metre of it costs about 1 s per ball. This is why the study shows fast robots behind those with 1.6 to 2.3 m/s.
- **FLOWERS** bring less to a NECTAR robot the more robots take POLLEN out of them, and are shared with NECTAR robots of the opponents. POLLEN taken out of FLOWERS feeds everybody (`feed`): in matches without any such robot both sides make fewer points.

Typical error for the points of an ALLIANCE in matches left out (4,133 matches): always the average 21.5, linear 14.4, squares and pairs 13.9, boosted trees 14.3, **cycle model 12.9**. With 100 matches the cycle model was at 13.7, with 1,000 at 13.0, with 3,000 at 12.9 (before the last term, `feed`): more matches would not make it better, the rest is the luck of single matches and what the model leaves out.

## Ranges
90 %. From 60 further fits on matches drawn again, plus the error on robots that the model has not seen (`check`: 40 robots, each as it is and with one big step up, 16 pairs each, same seed, partner and opponents). `data.error` holds both; the page prints them under "How far to trust this".

| check, 1,280 matches | |
|---|---|
| typical difference between model and matches | 5.6 points |
| of it luck of the 16 pairs | 3.6 points |
| left for the model itself (`off`) | 4.2 points for one big step |
| what happened against what was said (slope) | 0.93 ± 0.12 |
| inside the 90 % range | 37 of 40 |

The steps of the check are big (`STEPS` in plan.js: 0.8 m/s, 2 balls, 20 more hits in 100). For a smaller step the page takes the same share of the 4.2 points as the step is of the big one (`BIG` in model.js). That is an assumption, not measured. The worst miss: robot 27 of the check (fast, slow to start, learns to empty FLOWERS) lost 15 points where the model said 0.

The cards of "The game" do not use the model: they are averages over all robots of the study, with everything else taken out by a linear fit, and ranges from matches drawn again. They hold for the average robot of the study, which is weaker than most robots that people will type in.

## Checked by hand (23 December 2026)
Full matches that are not part of the fit, average ± standard error:

| question | full matches | model (90 % range) |
|---|---|---|
| a plain robot with plain robots around it | 111 ± 3 (19 matches) | 114 (108 to 120) |
| the same robot puts NECTAR on FLOWERS | +43 ± 4 (10 pairs) | +33 (26 to 40) |
| the start values of VESPA | 185 ± 4 (9 matches) | 169 (161 to 177): too low |
| VESPA geared from 2.2 to 2.5 m/s | −20 ± 7 (8 pairs) | −12 (−16 to −8) |
| four strong robots with 1.7, 2.0, 2.3, 2.6 m/s and the quickest start (`gear`, 28 matches): balls in the CELL | 23.1, 25.1, 25.4, 22.6 (± about 1) | the same order |

**NECTAR** is the biggest number on the page, so it was looked at from three sides. In the study the only NECTAR robot of a match makes its ALLIANCE 21 points better (1,730 ALLIANCES), 33 when no robot takes POLLEN out of FLOWERS, 13 when an opponent does it too. The robot places 3 to 4 of them, the FLOWERS then bring 29 points on average, and it loses almost a third of its launches. The +48 of the first trial came from eight pairs with plain robots, where the FLOWERS stay full and nobody else has NECTAR: the best case, not the usual one.

**SIM 4 against SIM 3** (the match loader never lifts the robot): the first 80 matches of the study again, with SIM 4: −0.6 points ± 1.0 for an ALLIANCE. Nothing to see, the data hold.

## Make the data again
After a change to physics, rules, robots or AI drivers:
1. `node --import ./test/loader.mjs test/lab/bench.mjs --gears`, put the table into robot.js (`TOP`); then `bench.mjs` and look.
2. Matches. A few in Node: `run.mjs study 0 100 out.jsonl`. The big run (4000 of the study, 1280 of the check, about 4 hours with 8 workers) goes to a computer with 8 cores or more, at night: the farm works **only between 00:30 and 06:30 Vietnam time**. `python3 test/lab/farm.py <public copy> <live version> > farm.js` prints what to run in an own tab of the live site, on a page without the game such as `live/number.txt`; then `lab.night(4000, 1280)`. This can be done in the evening: the tab stays idle, without workers, until 00:30, and drops them at 06:30. Study and check are mixed, so a night that ends early is still of use. The computer must stay awake and the tab open. In the morning `await lab.back(); lab.sent = 0; lab.take() + ' '.repeat(260000)` (a result that long is written to a file), then `lab.forget()` and close the tab.
   It sends only what differs from the sources on the site, so publish the AI drivers first. `node src/front/labfarm.mjs <public copy> <version>` tries all of this here with one worker.
   Since the study starts at 0.6 s of brake for each m/s, robots with quick starts come from a second plan, `quick` (133 matches, played in Node): `run.mjs quick 0 133 quick.jsonl`. The name of the file tells `export.mjs` the plan.
3. If robot.js or the drive physics changed: `node --import ./test/loader.mjs test/lab/drive.mjs`, the lines go into `src/lab/drive.js`.
4. `node test/lab/export.mjs data.jsonl files...`, `python3 test/lab/build.py data.jsonl 60 "note"`, then the tests: they check every sentence against the new numbers.

## Tests
| command (in app/) | what |
|---|---|
| `node --import ./test/loader.mjs --test test/lab.test.mjs` | codes, limits, worse is never better, sentences, cards, the bench, same match twice |
| `SIZES=desk PART=look,use,pad,check node src/front/shot.mjs src/front/lab.mjs` (from the root) | pictures, typing, link, controller, full matches in the page. `SIZES=land,port` in a run of its own |

## Limits
AI drivers, not people. Node and Chrome round some functions differently, so the same number is the same match only within one of them. Three bodies, all mecanum. The driver has only one number, so "practice" mixes many habits. A robot that breaks down is not in it. Very strong robots were rare in the study, their total comes out too low. NECTAR is only placed on FLOWERS, never launched, and taken up by the lab itself, because no public robot can do it; the arm never drops one. The points of a robot are always those of its ALLIANCE with a plain partner.
