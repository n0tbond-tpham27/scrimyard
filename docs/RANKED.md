# Ranked against AI drivers
Even 2v2 matches with a rating and a division. Everything runs in the page and is stored on the device; the server part is prepared (docs/SERVER.md, "Ranked against AI drivers").

| file | what |
|---|---|
| src/ranked/rating.js | Glicko-2, divisions, season reset. Shared with the server (`server/lib/rating.js` only passes it on) |
| src/game/strength.js | an AI driver of any strength 0 to 4: every habit changes smoothly. `bot: {strength}` in place of `level` |
| src/ranked/scale.js | what a strength is worth in rating points. **Written by `test/ranked/fit.mjs`, do not edit** |
| src/ranked/match.js | finds a match, chance to win, change of the rating and the reasons for it |
| src/ranked/book.js, store.js | the logbook (facts only, ratings are computed from it), localStorage, two tabs, closed pages |
| src/ranked/replay.js, worker.js | recorder, text form `SR1`, playing again; `src/shared/exact.js`: the same maths in every browser |
| src/ui/ranked/*.js | screens. `open(app)` and `status()` as in the other modes |

## Rules
- **2v2, official balance, fouls on, full match.** The driver's AUTO routine runs; it cannot be skipped or driven. Win, tie or loss counts. A RED CARD is a loss.
- **The margin does not count.** It would tell more: about 1.6 times as much per match (a yes or no keeps 2/π of what the score difference says). But it would reward running up a score against a beaten opponent, and real qualification matches rank by wins and ranking points.
- **Allowed for everybody:** auto-aim, FLOWER helper, the intake that stops when full, field centric, all cameras, keyboard, controller, touch. These are what the server's ranked allows too. Real robots have them, and a phone has no fair chance without them. Not allowed: driving AUTO, skipping AUTO, restarting, another HIVE balance.
- **Slow devices.** When the simulation cannot keep up, the match runs in slow motion, which is easier. The page measures the speed in TELEOP: below 60 % the match does not count, below 90 % the logbook and the result say so.
- **One match is offered and stays** until it is played, so nobody can turn matches down for a better one. Going back before AUTO starts costs nothing.
- **Leaving** is a loss, after a question that names the number. **Pausing** is free: nobody waits.
- **A closed page or a crash** cannot be told from running away. So: once in ten ranked matches it does not count, after that it is a loss. A match that still runs in another tab is recognised by a Web Lock (or a sign of life every 5 s, 90 s of patience, where there are no locks).
- **No open match any more** (logbook deleted during the match, or the same match ended in another tab): the result is shown, with the reason why it does not count.
- A RED CARD is stored with the match (`card: 1`); older entries are recognised by a loss with more points.
- **No pressure:** no daily goals, no streak that breaks by staying away, no loss of rating for a pause (it only becomes less certain, so that it adapts faster afterwards). The note after an hour of driving also appears here.

## Rating
Glicko-2, one match = one period, start 1500 ± 350 (one standard deviation). Five placement matches, then rating and division. Shown with the band in which the true value lies 95 times out of 100.
- A driver is half of the team, so one match says a quarter as much as a 1v1 match would. The update uses that share. 4000 simulated drivers: the 95 % band held the true strength for 95 to 97 % of them after 5, 10, 20 and 50 matches; with the older rule, which treated the team as one player, for 71 to 79 %. Typical distance from the true rating: 225 points after 5 matches, 145 after 20, 96 after 50.
- So the first division is a first guess, and the screen says so. This is the price of 2v2 with wins only.
- **Seasons** are ten weeks from Monday 21 December 2026 (UTC). Then a rating moves a quarter of the way to 1500 and placement starts again. Somebody who was away for several seasons gets one reset, not several.
- Each robot you drive also has its own rating. It counts only the matches with that robot and does not touch the division.
- Division limits are the ones the online part already uses. They are estimates until many people have played.

## How strong is an AI driver?
A driver of strength `s` has twelve habits that all change with it: top speed, time to steady the aim, aim error, aim tolerance, time between decisions, seconds kept for parking, hesitation after a change of plan, pause after each ball, balls per trip (2.4 means 2 or 3), chance to think of FLOWERS and of the next CELL, and the AUTO routine. s = 1 has about the habits of Easy, 3 of Medium, 4 of Hard.

**What single habits are worth.** 1040 matches: two equal pairs of robots at s = 2, one pair with a single habit of s = 1 or s = 3. Average margin in points with its 95 % interval, share of matches won in brackets, 40 matches per cell. With 26 cells, one or two lie outside their interval by luck.

| habit | worse (s = 1) | better (s = 3) |
|---|---|---|
| top speed | −30 ± 6 (8 %) | +5 ± 7 (60 %) |
| time to steady the aim | −9 ± 7 (33 %) | −0 ± 6 (50 %) |
| aim error | −15 ± 6 (28 %) | +10 ± 7 (75 %) |
| aim tolerance | +4 ± 5 (57 %) | −4 ± 7 (38 %) |
| time between decisions | +4 ± 6 (60 %) | +0 ± 6 (48 %) |
| seconds kept for parking | −0 ± 6 (55 %) | +3 ± 5 (59 %) |
| hesitation | −15 ± 6 (25 %) | +4 ± 6 (60 %) |
| pause after a ball | −2 ± 7 (50 %) | −5 ± 7 (41 %) |
| balls per trip | −10 ± 6 (33 %) | +9 ± 6 (65 %) |
| FLOWERS | −3 ± 7 (48 %) | +7 ± 7 (60 %) |
| looking ahead | +2 ± 6 (53 %) | +4 ± 8 (65 %) |
| AUTO routine | −16 ± 6 (20 %) | +8 ± 7 (76 %) |
| **all together** | −65 ± 6 (0 %) | +52 ± 7 (100 %) |

Speed counts most, then hesitation, aim error, AUTO routine and balls per trip. Aim tolerance, decision time and parking margin showed no effect. No single habit takes a driver up or down a whole step; all together do.

**Good and bad days.** In a first version a driver played every match with the same strength. Four such drivers play nearly the same match each time: from 161 matches Easy came out at about 330 points and Medium at 2670, and one step of strength won 40 of 40. A person would have needed dozens of lost matches to find a place on that scale. Now each AI driver's strength moves before every match by a random amount (standard deviation 0.6). It comes from the match's seed, so replays stay exact.

**From strength to rating.** 1975 full matches between four such drivers (all three robots, 10 % defenders, both sides, seeds in `test/ranked/plan.js`). The rating of a driver = curve(s) + robot + style; the chance that a team wins = 1 / (1 + 10^(-difference of the averages / 400)), the rating formula itself. That is a logistic regression on won and lost. (The chance the game shows is moved a little towards 50 % while the driver's own rating is still unsure.) 1500 is set half way between s = 1 and s = 3. One rating is known to about ± 55 points (one standard deviation, `BOT_RD`); the rating update takes that into account.

![Expected and seen wins, and rating against strength](ranked-scale.svg)

**Does a driver of rating X beat one of rating Y as often as the formula says?** 1600 further matches, number fixed beforehand, drivers chosen by rating with the finished scale, half as the game would pair them, half with teams up to 1000 points apart:

| expected | matches | won | 95 % interval |
|---|---|---|---|
| 6.4 % | 73 | 5.5 % | 2 to 13 % |
| 15.4 % | 88 | 13.6 % | 8 to 22 % |
| 25.1 % | 69 | 21.7 % | 14 to 33 % |
| 34.7 % | 82 | 39.6 % | 30 to 50 % |
| 45.8 % | 474 | 48.9 % | 44 to 53 % |
| 53.6 % | 523 | 54.0 % | 50 to 58 % |
| 65.2 % | 63 | 71.4 % | 59 to 81 % |
| 74.8 % | 75 | 74.7 % | 64 to 83 % |
| 84.4 % | 91 | 82.4 % | 73 to 89 % |
| 94.1 % | 62 | 95.2 % | 87 to 98 % |

- Slope of the outcome against the prediction: 1.02 ± 0.15 (1 = exactly right, below 1 = too sure). Chi-square over the ten groups: 5.0. In the four quarters of the scale: 1.15, 1.16, 0.93, 0.98, each ± 0.3.
- Matches as the game pairs them: 800, expected 49.9 %, won 51.6 % (48.2 to 55.1).
- Cross-validation inside the 1975: slope 0.96 ± 0.10.
- Smallest doubt: Chilicola v2's side won 2.3 ± 2.0 % more often than expected, so its rating may be 30 to 40 points too low (one of four such comparisons, so it may also be luck). VESPA -1.6 ± 1.9, WXYZ Ri3D -0.7 ± 1.9.

What the scale says: the same driver is worth 60 to 150 points more in VESPA than in Chilicola v2. An AI driver that only defends plays 200 to 650 points **below** the same driver who scores, from s = 1.5 on. So defenders are offered only up to the rating they really reach (about 1400 to 1550). All three robots cover 800 to 2025; beyond that the opponents stay at the end of the scale and the chance to win says so.

**Measure again** after a change to physics, rules or AI drivers: `node --import ./test/loader.mjs test/ranked/run.mjs jobs.json out.jsonl` plays jobs from `plan.js`, `fit.mjs write` makes the scale, `cv.mjs` cross-validates, `habits.mjs` prints the table above, `fit.mjs json | python3 plot.py` draws. Raw results: `test/ranked/*.csv` (number of the job, red, blue). `check.csv` belongs to exactly this `scale.js`. A match takes 20 to 40 s of one core. These were played in Chrome 156 on a laptop with the public robot files and the browser's own maths. Of four of them played again in Node, two were identical; in the others a last digit differed somewhere, which acts like another seed.

## Replays
On screen this is called a proof; "replay" there means the film of a match (REPLAY.md).

A match is its seed, the line-up and the driver's inputs. The recorder rounds every input to hundredths **before** the simulation sees it and writes down each change with its step number, so nothing is lost. The text `SR1.<data>.<checksum>` is deflated and base64: 12 to 20 kB per match in the tests. It also carries a fingerprint of the whole field every 10 s and at the end (positions to 1/1000 mm), so a difference can be dated. The last five are kept on the device; "Check it" in the logbook plays one again in the background.

**It is a proof, not a signature:** whoever changes the text gets another match. It shows that the inputs lead to the result, not that a person gave them.

**Every browser must compute the same.** JavaScript does not fix the last digit of `Math.sin`, `exp`, `atan2` and others. With the browsers' own functions, one of three matches recorded in Node came out differently in Chrome 159, and one of one in Firefox 162. Ranked matches therefore use `src/shared/exact.js` (fdlibm, only basic arithmetic), and `**` is not used in `src/sim` and `src/game`; a test watches both. With it:

| engine | 4 replays (Node 22, 23 December 2026) |
|---|---|
| Chrome 159, Firefox 162 (headless), WebKitGTK 2.52 | all identical: score, every check mark, final fingerprint |

Checked on one Linux machine. Real Safari, a phone and a Mac were not tried.

Replays need the same version of the game: any change to `src/sim`, `src/game`, a robot file or `exact.js` makes old ones worthless (the check then says so).

## Tests
| command | what |
|---|---|
| `node --import ./test/loader.mjs --test test/ranked.test.mjs` | rating, matchmaking, seasons, logbook, storage, two tabs, replays |
| `node --test server/test/solo.test.mjs` | the server checks a real match, refuses made-up ones, leaderboard |
| `SIZES=land,port PART=look,pad,play,rules,odd node src/front/shot.mjs src/front/ranked.mjs` | screens, controller, five placement matches, leaving, closed pages, two tabs. `desk` in a run of its own |
| `node src/front/engines.mjs tapes.txt` | the same replays in Chrome, Firefox and WebKit. Make tapes with `test/ranked/tape.mjs` |

## Not done, limits
- No person has played this yet. How people spread over the scale, and whether 1500 is a good start for a beginner, is unknown.
- The formula was measured between AI drivers. A person who varies more than they do is a little less predictable than the shown chance says; near 50 %, where matches are made, that changes little.
- Opponents and partner use only the three robots that everybody has (`ROBOTS` in scale.js).
- A page can be changed so that it drives by itself or runs in slow motion. Nothing here notices the first.
