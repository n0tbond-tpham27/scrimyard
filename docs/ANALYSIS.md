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

Numbers of 24 December 2026, with the AI drivers of SIM 6: 1,233 matches (295 plain, 163 mixed, 523 explore, 252 flaw; all in Node, `test/ranked/night.mjs`), 197,125 seconds, 159,025 shots in matches and 5,400 volleys on the firing range (of 23 December; aiming has not changed since). 979 matches for training, 254 for the test, split by match. Four of ten are explore matches, because the table "Next action" had too few; train and test have the same mix.

**Old and new model on the same new matches,** in five parts, each tried on the part it was not trained on (`compare.py`; "old" = 877 matches of the drivers of 23 December):

| | chance to win: log loss | in TELEOP | points still to come: RMSE | in TELEOP | average error |
|---|---|---|---|---|---|
| score and time only | 0.328 | 0.264 | | | |
| old model | 0.270 | 0.213 | 25.2 | 18.3 | +3.6 |
| **new** | **0.270** | **0.213** | **24.1** | **16.7** | **-0.1** |
| old and new matches together | 0.270 | 0.213 | 24.2 | 16.8 | +1.0 |

- The chance to win is as good as before (difference -0.0005 to +0.0008, 95 % over matches). Points still to come fit the new drivers better.
- Trained on 150, 300, 450, 600, 986 matches: log loss 0.275, 0.271, 0.271, 0.271, 0.270, RMSE 24.8, 24.4, 24.3, 24.2, 24.1. More matches would bring next to nothing here.
- "Next action" now rests on 10,932 orders (before 3,592), all 34 cells that can be judged are filled (before 30), and the intervals of cells that were there before are about 0.6 times as wide. A FLOWER is still the least certain: 39 to 163 orders per cell, because it is full only once.

Tried on the 254 test matches. Compare the lines of a table with each other, not with older numbers: the mix of matches is another one.

| chance to win, test matches | log loss | Brier | in TELEOP: log loss | Brier |
|---|---|---|---|---|
| always 50 % | 0.693 | 0.247 | 0.693 | 0.247 |
| score difference and time only | 0.363 | 0.119 | 0.304 | 0.097 |
| **this model** | **0.309** | **0.101** | **0.252** | **0.081** |
| boosted trees, not used | 0.316 | 0.102 | 0.262 | 0.082 |
| this model on its training matches | 0.258 | 0.084 | | |

Better than score and time by 0.044 to 0.066 log loss (95 %, drawn over matches). That the training matches look so much easier is the luck of this split: score and time alone also do worse on these test matches (0.363 against 0.328 on all), and in five parts tried and trained matches come out alike (0.270). Said and happened, in tenths: 1.3/1.7, 15/20, 25/28, 35/37, 45/45, 54/54, 65/63, 75/72, 85/80, 99/98 %. Mean gap 1.3 points of percentage.
Weak: the first minute (log loss 0.49 with more than 120 s left, score and time 0.55), because it has to find out who is strong.

| points still to come | typical error (RMSE) | in TELEOP |
|---|---|---|
| time left only | 38.8 | 31.0 |
| own pace times time left | 47.7 | 35.6 |
| **this model** | **24.3** (23.9 on training matches) | **16.7** |
| boosted trees, not used | 22.0 | 15.4 |

| shot goes in | log loss | Brier |
|---|---|---|
| always 91 % | 0.300 | 0.081 |
| robot and steadiness | 0.242 | 0.067 |
| **this model** | **0.217** | **0.060** |
| boosted trees, not used | 0.209 | 0.057 |

**Shots on the move**, test matches and range: 0.4 to 0.8 m/s 92 % went in and the model says 94 % (707 shots), above that 92 and 94 % (301). Before 23 December only 118 shots above 0.4 m/s were in the match data, and 46 % of them went in (ROBOT_PHYSICS.md, "On the move").

Next action, more than 30 s left, points of margin per 10 s against what the bot would have done: shoot with 1 ball -4.5 (-5.9 to -3.2), with 2 -0.8 (-2.2 to 0.8), with 3 or 4 +7.4 (5.9 to 8.9); collect with 1 or 2 on board +1.3 and +1.1, too close to call; defend -5 to -7; park -8 to -10; go to a FLOWER with an empty robot **+7.6 (1.7 to 12.9)**, with balls on board too close to call. 90 % intervals; in a table of 34 cells some lie outside by luck. One clear sign turned round: the FLOWER with an empty robot was -7.7 (-14 to -1) with the drivers that stood beside it; now that they line up at once it is worth the trip. Collecting with an empty robot (+2.0 before) is now +0.3 (-0.7 to 1.2), nothing against what the bot does anyway. All other signs that were clear before are the same.

## Is the advice true?
Matches 10000 to 10252 with the drivers of SIM 6: 1,008 Medium bots, half of them with one weakness by lot (71 to 98 robots per weakness, 90 % intervals). The factors of the rules were set earlier, on other matches with other drivers; only the Medium numbers and the models they compare with come partly from these matches. "Cost" = balls they really made less than bots without it, times 2.6 points.

| weakness | really cost | rule says, on average | right rule on top | among the advice |
|---|---|---|---|---|
| 1 ball a load | 32 +- 2 | 22 | 100 % | 100 % |
| 2 balls a load | 13 +- 2 | 9 | 83 % | 100 % |
| 3 s of extra aiming | 38 +- 2 | 34 | 99 % | 99 % |
| shaky aim | 22 +- 3 | 21 | 95 % | 97 % |
| 42 % of full speed | 21 +- 2 | 20 | 99 % | 100 % |
| long pauses | 34 +- 2 | 30 | 89 % | 100 % |

So the rules still find the right habit and promise what it is worth or less; for small loads they are a third too careful.
Bots without a weakness are told "slow collecting" in 11 %, "small loads" 9 %, "a long way" 8 %, "misses" 4 % of matches. These robots really had 15, 10, 11 and 10 points less than the others and were told 16, 12, 8 and 7: mostly a bad match, not a false alarm.
Second check, mixed matches with a load limit by lot (`check_advice.py`): limit 1 cost 16 (weak) and 35 (strong), told 18 and 23; limit 2 cost 6 and 14, told 3 and 8; limit 3 cost 2 and 6, told 0.
Medium bots stand still less than before (Chilicola v2 9 s a match instead of 13), because they no longer wait beside FLOWERS. So with Chilicola v2 "standing still" is said from about 14 s on instead of 19.
A robot counts as defending (`guard`) when it was next to opponents for 32 s, drove more metres towards them than they towards it, and brought fewer than 6 loads. Tried on 3 bot matches only: defenders 1.1 to 2.2 times as many metres, others at the same time in contact 0.5 to 0.9.
Defence, measured on 23 December (817 robots in plain matches): each opposing defender cost a robot 4.0 points (2.1 to 5.8). Not tested by lot: waiting for a TIP, bad places, stopping early, leftovers.
The first version of the small-load rule claimed several times too much. Never add a rule without such a check.

## Limits
- Bots only. People drive differently; a check against human matches is still to do.
- Only the three public robots. Others get the line, map and times, but no comparison and no shot chances.
- None of the three can place or launch NECTAR, so there is no data on NECTAR or on owning FLOWERS. The analysis says nothing about them.
- Advice overlaps and is rounded. Time rules are careful: slow aiming really costs more than they say.
