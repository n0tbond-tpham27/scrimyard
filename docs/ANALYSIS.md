# Match analysis (src/analysis, src/ui/analysis)
Records every match, tells the player what to practise next. Trained and checked on simulated bot matches only. Nothing leaves the browser.

| file | what |
|---|---|
| src/analysis/recorder.js | `Recorder(sim, {me})`: `event(e)`, `sample()`, `finish()` -> log; `pack`, `unpack` (about 45 to 56 kB of text a match). Reads public state only, changes nothing |
| features.js | state of an ALLIANCE as numbers; the same code feeds training and game |
| cycles.js | a robot's TELEOP cut into loads: collect, drive, aim, wait, shoot |
| models.js, model.js | evaluators, and the trained tables (written by `src/analysis/train.py`, never by hand) |
| analyse.js | log -> report, as a generator that works in slices (`analyseSoftly`) |
| story.js | what the match was for one robot, as facts: won, lost, tied, RED CARD, by fouls; stopped early, never moved, no shot, no hit, few loads. Whom a text is about, and the names of the player's keys |
| advice.js | the rules behind "points left on the table", what comes first, headline, praise |
| words.js | the sentences of the screen that depend on the match |
| store.js | last 8 logs, numbers of the last 60 matches (`biobuzz-drive.analysis.v1`) |
| src/ui/analysis/index.js | `install(app)`: wraps `Play.create` and the results screen; `recordButton()` for Records |
| screen.js, charts.js, live.js, analysis.css | the six tabs (Driving comes from src/ui/driving, see DRIVING.md), hand-drawn SVG, the bar for spectators (`prefs.view.odds`, off) |

`src/shared/verdict.js` decides won, lost, tied or RED CARD for ranked, records and analysis.

## Texts
A sentence may appear only when it is true for that match. Texts are written once, with `{You}`, `{your}`, `{robot}`; `voice()` fills in the player or "Blue 1". Orders ("hold Space") and drills are shown for the player's own robot only.
`test/analysis-words.test.mjs` makes hundreds of strange matches (`test/paper.mjs`: no shots, all missed, never moved, only FLOWERS, only defence, RED CARD, tie, won by fouls, AUTO skipped, stopped early, another robot), looks at every sentence and works its numbers out again from the log. **A sentence without a check there fails the test.**
"Balls in the CELL" and "Hit rate" count AUTO and TELEOP on every page; where only TELEOP is meant, the text says so.

Hooks in other files: one line each in main.js (install; no 3D drawing behind the analysis), store.js (`odds`), screens.js (the switch), ui/modes/records.js (button), legal.js (what is stored). Order matters: `install` after the progress layer.

## Log
`F`: 5 frames a second, per robot x mm, z mm, yaw 1/100 rad, balls on board, flags (`FLAG`). `S`: once a second, `HEAD` + `SIDE` for red and blue (`stateOf(row)` names them). `shots`: place, speed, distance and angle to the opening, load of the CELL, result `RES`. `gets`: pickups with source `SRC`. `tips`: weight in the CELL by robot. `calls`: fouls, warnings, cards. `phases`: [s, number in `PHASE`].
Frame k is second k / 5, at every picture rate (until 23 December 2026 a screen with 50 pictures a second shifted the poses by up to half a minute; the training data were not touched by that).
A load is at most 4 balls. Who collects while shooting fires more in a row: that is cut at the longest pause with a pickup (`on: 1` marks the later parts, which count as loads but not in the middle values of the cycle). The bot numbers in model.js were made before that cut; in three bot matches it touched 1 of about 70 loads.
A shot is a hit when the ball is seen in the own upward CELL, as in the statistics. A miss is explained by where the ball crossed the plane of the opening, or by what it hit first.

## Data (dev folder `src/analysis`, not in the public copy)
`match.mjs` decides a match by its number alone: plain (levels of the game), mixed (strength and load limit drawn at random), explore (random orders now and then), flaw (Medium bots, half of them with one weakness). `gen.mjs` runs them in Node, `make-farm.mjs` prints the same code for a worker in a browser, `compact.js` drops the poses, `range.mjs` is a firing range for shots on the move.
Same number, same match, but only within one JavaScript engine: Chrome and Node round the last digit of `Math.atan2`, `cos` and `pow` differently.
`world.mapNewSoftBodies = () => {}` saves about 10 % of the time without changing a result.
Order: `gen` -> `export.mjs` -> `train.py` (writes model.js and test/analysis-sample.json) -> `check_advice.mjs`. Train again after changes to physics, bots or scoring: the test only sees that JavaScript and Python agree.

## Models
- **Points still to come:** linear in 16 numbers (`use`), each weight changes with the time left (straight lines between 9 knots).
- **Chance to win:** expected margin over a spread that shrinks with the time left, through a normal distribution. Red and blue are treated alike, a tie counts half. Bot levels are left out on purpose, because nobody knows the level of a person.
- **Shot:** logistic, per robot distance, angle, speed and steadiness; common terms for load, defender, turning. Silent (null) outside the distances that were tried and for robots without data.
- **Next action:** change of the expected margin per second during orders given at random, with 90 % intervals over orders. No model, a table.

Numbers of 23 December 2026: 2,386 matches (838 plain, 524 explore, 464 mixed, 560 flaw; 2,160 in Chrome, 226 in Node), 381,778 seconds, 235,047 shots in matches and 10,800 volleys on the firing range. 1,910 matches for training, 476 for the test, split by match.

| chance to win, test matches | log loss | Brier | in TELEOP: log loss | Brier |
|---|---|---|---|---|
| always 50 % | 0.693 | 0.246 | 0.693 | 0.246 |
| score difference and time only | 0.374 | 0.120 | 0.309 | 0.096 |
| **this model** | **0.320** | **0.102** | **0.256** | **0.078** |
| boosted trees, not used | 0.320 | 0.101 | 0.258 | 0.077 |
| this model on its training matches | 0.285 | 0.092 | | |

Better than score and time by 0.042 to 0.064 log loss (95 %, drawn over matches). Said and happened, in tenths: 1.5/2.2, 15/18, 25/29, 35/38, 45/45, 54/54, 65/62, 75/71, 85/82, 98/98 %. Mean gap 1.4 points of percentage.
Weak: the first minute (log loss 0.53 with more than 120 s left, score and time 0.58), because it has to find out who is strong; mixed teams (0.33).

| points still to come | typical error (RMSE) | in TELEOP |
|---|---|---|
| time left only | 30.7 | 25.4 |
| own pace times time left | 36.5 | 30.7 |
| **this model** | **21.2** (21.3 on training matches) | **15.4** |
| boosted trees, not used | 19.9 | 14.8 |

| shot goes in | log loss | Brier |
|---|---|---|
| always 88 % | 0.371 | 0.107 |
| robot and steadiness | 0.320 | 0.093 |
| **this model** | **0.292** | **0.083** |
| boosted trees, not used | 0.281 | 0.080 |

**Weak: shots on the move.** On the firing range they go in nearly as often as standing ones. In matches there are only 118 above 0.4 m/s, all fired when Shoot said Ready, and just 46 % went in. The model learned speed almost only from the range, so it says too much for a robot that moves in a match. The cause is not known yet.

Next action, more than 30 s left, points of margin per 10 s against what the bot would have done: shoot with 1 ball -2.3 (-3.4 to -1.1), with 2 -0.9 (-2.2 to 0.3), with 3 or 4 +7.0 (5.6 to 8.8); collect with 2 on board +3.1 (1.6 to 4.7); defend -2 to -4; park -6 to -7; emptying a FLOWER too close to call. 11,913 orders by lot, 10,852 of them in the table. 90 % intervals.

## Is the advice true?
Matches 10440 to 10559, not used to set the factors of the rules: 480 Medium bots, half of them with one weakness by lot (32 to 50 robots per weakness, 90 % intervals). Not fully blind: the 238 robots without a weakness are part of the 2,009 that make up the Medium numbers, and these matches also took part in training and testing the models. "Cost" = balls they really made less than bots without it, times 2.6 points.

| weakness | really cost | rule says, on average | right rule on top | among the advice |
|---|---|---|---|---|
| 1 ball a load | 23 +- 3 | 21 | 94 % | 100 % |
| 2 balls a load | 6 +- 3 | 8 | 89 % | 100 % |
| 3 s of extra aiming | 29 +- 3 | 23 | 92 % | 97 % |
| shaky aim | 16 +- 3 | 18 | 88 % | 92 % |
| 42 % of full speed | 19 +- 3 | 16 | 98 % | 100 % |
| long pauses | 26 +- 3 | 21 | 82 % | 100 % |

Bots without a weakness are told "slow collecting" in 8 %, "small loads" 9 %, "a long way" 5 %, "misses" 3 % of matches. The 18 told "slow collecting" really had 24 points less than the others, so there it was mostly a bad match, not a false alarm. The 22 told "small loads" had only 4 less, and were told 9.
Second check, mixed matches with a load limit by lot (`check_advice.py`): limit 1 cost 11 (weak) and 23 (strong), told 13 and 21; limit 2 cost 3 and 7, told 3 and 7; limit 3 cost 3 and 3, told 0 and 1.
A robot counts as defending (`guard`) when it was next to opponents for 32 s, drove more metres towards them than they towards it, and brought fewer than 6 loads. Tried on 3 bot matches only: defenders 1.1 to 2.2 times as many metres, others at the same time in contact 0.5 to 0.9.
Defence: each opposing defender cost a robot 3.5 +- 1.1 points. Not tested by lot: waiting for a TIP, bad places, stopping early, leftovers.
The first version of the small-load rule claimed several times too much. Never add a rule without such a check.

## Limits
- Bots only. People drive differently; a check against human matches is still to do.
- Only the three public robots. Others get the line, map and times, but no comparison and no shot chances.
- None of the three can place or launch NECTAR, so there is no data on NECTAR or on owning FLOWERS. The analysis says nothing about them.
- Advice overlaps and is rounded. Time rules are careful: slow aiming really costs more than they say.
