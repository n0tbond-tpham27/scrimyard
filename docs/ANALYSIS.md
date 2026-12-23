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
A load is at most 4 balls. Who collects while shooting fires more in a row: that is cut at the longest pause with a pickup (`on: 1` marks the later parts, which count as loads but not in the middle values of the cycle). In 877 bot matches it touched 122 of 33,522 loads.
A shot is a hit when the ball is seen in the own upward CELL, as in the statistics. A miss is explained by where the ball crossed the plane of the opening, or by what it hit first.

## Data (dev folder `src/analysis`, not in the public copy)
`match.mjs` decides a match by its number alone: plain (levels of the game), mixed (strength and load limit drawn at random), explore (random orders now and then), flaw (Medium bots, half of them with one weakness). `gen.mjs` runs them in Node, `make-farm.mjs` prints the same code for a worker in a browser, `compact.js` drops the poses, `range.mjs` is a firing range for shots on the move.
Same number, same match, but only within one JavaScript engine: Chrome and Node round the last digit of `Math.atan2`, `cos` and `pow` differently.
`world.mapNewSoftBodies = () => {}` saves about 10 % of the time without changing a result.
Order: `gen` -> `export.mjs` -> `train.py` (writes model.js and test/analysis-sample.json) -> `check_advice.mjs` and `check_advice.py`. `compare.py` tries the old and the new model on the same matches and draws the learning curve. Train again after changes to physics, bots or scoring: the test only sees that JavaScript and Python agree.

## Models
- **Points still to come:** linear in 16 numbers (`use`), each weight changes with the time left (straight lines between 9 knots).
- **Chance to win:** expected margin over a spread that shrinks with the time left, through a normal distribution. Red and blue are treated alike, a tie counts half. Bot levels are left out on purpose, because nobody knows the level of a person.
- **Shot:** logistic, per robot distance, angle, speed and steadiness; common terms for load, defender, turning. Silent (null) outside the distances that were tried and for robots without data.
- **Next action:** change of the expected margin per second during orders given at random, with 90 % intervals over orders. No model, a table.

Numbers of 23 December 2026, with the AI drivers and the aiming of that day: 877 matches (282 plain, 167 explore, 148 mixed, 280 flaw; 780 in Chrome, 97 in Node), 140,183 seconds, 106,990 shots in matches and 5,400 volleys on the firing range. 703 matches for training, 174 for the test, split by match.

**Is that enough? The model before had 2,386 matches.** Both on the same new matches, in five parts, each tried on the part it was not trained on (`compare.py`):

| | chance to win: log loss | in TELEOP | points still to come: RMSE | in TELEOP | average error |
|---|---|---|---|---|---|
| score and time only | 0.365 | 0.298 | | | |
| old model, 2,386 matches of the old drivers | 0.302 | 0.236 | 29.1 | 20.6 | -12.6 |
| **new, about 700 matches of the new drivers** | **0.303** | **0.238** | **23.6** | **16.7** | **-0.1** |
| old and new matches together | 0.302 | 0.237 | 26.5 | 18.5 | -8.8 |

- The chance to win is as good as before (difference -0.003 to +0.001, 95 % over matches). Expected points are clearly better: the old model expected 12.6 points too few, because the drivers now score more.
- Trained on 150, 300, 450, 600, 701 matches: log loss 0.308, 0.304, 0.304, 0.304, 0.303, RMSE 24.3, 23.8, 23.8, 23.7, 23.6. More matches would bring next to nothing here.
- Too few for "Next action": 3,592 orders instead of 10,973, so its intervals are about 1.7 times as wide, and five of 35 cells are empty. As narrow as before needs about 350 more explore matches: `gen.mjs --from=700 --to=2100 --kind=explore`, about 3 h of one core on a quiet machine.

Tried on the 174 test matches. Compare the lines of a table with each other, not with older numbers: the mix of matches is another one.

| chance to win, test matches | log loss | Brier | in TELEOP: log loss | Brier |
|---|---|---|---|---|
| always 50 % | 0.693 | 0.247 | 0.693 | 0.247 |
| score difference and time only | 0.377 | 0.123 | 0.311 | 0.099 |
| **this model** | **0.304** | **0.098** | **0.236** | **0.073** |
| boosted trees, not used | 0.315 | 0.100 | 0.248 | 0.075 |
| this model on its training matches | 0.306 | 0.099 | | |

Better than score and time by 0.062 to 0.085 log loss (95 %, drawn over matches). Said and happened, in tenths: 1.6/0.9, 15/13, 25/22, 35/31, 45/41, 54/57, 65/69, 75/78, 85/87, 98/99 %. Mean gap 1.9 points of percentage.
Weak: the first minute (log loss 0.52 with more than 120 s left, score and time 0.59), because it has to find out who is strong; mixed teams (0.35).

| points still to come | typical error (RMSE) | in TELEOP |
|---|---|---|
| time left only | 37.4 | 30.7 |
| own pace times time left | 50.9 | 40.4 |
| **this model** | **24.5** (23.1 on training matches) | **17.1** |
| boosted trees, not used | 22.9 | 16.4 |

| shot goes in | log loss | Brier |
|---|---|---|
| always 91 % | 0.299 | 0.080 |
| robot and steadiness | 0.257 | 0.071 |
| **this model** | **0.230** | **0.064** |
| boosted trees, not used | 0.221 | 0.061 |

On the 21,535 shots of the test matches, without the range: 90.8 % went in, this model says 90.4 % (log loss 0.234), the old one 88.6 % (0.239).

**Shots on the move** were the weak spot: before 23 December only 118 shots above 0.4 m/s were in the match data, and 46 % of them went in. The cause was in the aiming (ROBOT_PHYSICS.md, "On the move"). Now there are 1,669, nearly all by Hard drivers, 94 % went in and the model says 94 % (the old one 89 %). On the firing range, where half of the volleys change direction while firing: 95 % standing, 93 % above 0.4 m/s (before, without changes of direction: 94 and 89 %).

Next action, more than 30 s left, points of margin per 10 s against what the bot would have done: shoot with 1 ball -4.6 (-6.9 to -2.7), with 2 -0.4 (-2.4 to 1.8), with 3 or 4 +6.3 (3.8 to 9.5); collect with 2 on board +2.6 (-1.1 to 6.1); defend -4 to -7; park -8 to -9; go to a FLOWER with an empty robot -7.7 (-14 to -1), with 1 ball too close to call. 90 % intervals; in a table of 30 cells some lie outside by luck. Of the signs that were clear before, all but one are the same: defending with an empty robot in the last 30 s was -1.7 and is now 0.1 (-1.5 to 1.7).

## Is the advice true?
Matches 10000 to 10279 with the new drivers: 1,120 Medium bots, half of them with one weakness by lot (78 to 108 robots per weakness, 90 % intervals). The factors of the rules were set earlier, on other matches with other drivers; only the Medium numbers and the models they compare with come partly from these matches. "Cost" = balls they really made less than bots without it, times 2.6 points.

| weakness | really cost | rule says, on average | right rule on top | among the advice |
|---|---|---|---|---|
| 1 ball a load | 29 +- 2 | 22 | 96 % | 100 % |
| 2 balls a load | 9 +- 2 | 9 | 84 % | 100 % |
| 3 s of extra aiming | 35 +- 2 | 29 | 100 % | 100 % |
| shaky aim | 21 +- 3 | 21 | 89 % | 90 % |
| 42 % of full speed | 21 +- 2 | 18 | 94 % | 100 % |
| long pauses | 34 +- 2 | 25 | 83 % | 100 % |

So the rules still find the right habit and promise about what it is worth or less; for single balls, slow aiming and pauses they are a quarter too careful.
Bots without a weakness are told "slow collecting" in 11 %, "small loads" 12 %, "a long way" 9 %, "misses" 7 % of matches. These robots really had 16, 11, 8 and 7 points less than the others and were told 20, 11, 6 and 8: mostly a bad match, not a false alarm.
Second check, mixed matches with a load limit by lot (`check_advice.py`): limit 1 cost 14 (weak) and 30 (strong), told 16 and 24; limit 2 cost 6 and 12, told 4 and 7; limit 3 cost 0 and 5, told 0 and 1.
A robot counts as defending (`guard`) when it was next to opponents for 32 s, drove more metres towards them than they towards it, and brought fewer than 6 loads. Tried on 3 bot matches only: defenders 1.1 to 2.2 times as many metres, others at the same time in contact 0.5 to 0.9.
Defence: each opposing defender cost a robot 4.0 points (2.1 to 5.8, 817 robots in plain matches; with the old drivers 4.9). Not tested by lot: waiting for a TIP, bad places, stopping early, leftovers.
The first version of the small-load rule claimed several times too much. Never add a rule without such a check.

## Limits
- Bots only. People drive differently; a check against human matches is still to do.
- Only the three public robots. Others get the line, map and times, but no comparison and no shot chances.
- None of the three can place or launch NECTAR, so there is no data on NECTAR or on owning FLOWERS. The analysis says nothing about them.
- Advice overlaps and is rounded. Time rules are careful: slow aiming really costs more than they say.
