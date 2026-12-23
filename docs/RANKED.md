# Climb: the ladder against AI drivers
On screen this mode is called **Climb** since 23 December 2026. "Ranked" is the mode against people (docs/RANKED_ONLINE.md), with names of ranks and emblems of its own. Files, keys and stored ratings kept their names.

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
A driver of strength `s` has fourteen habits that all change with it: top speed, time to steady the aim, aim error, aim tolerance, time between decisions, seconds kept for parking, hesitation after a change of plan, pause after each ball, balls per trip (2.4 means 2 or 3), chance to think of FLOWERS and of the next CELL, the AUTO routine, how fluently it takes balls (`hands`) and the chance to launch while driving (`fly`). s = 1 has about the habits of Easy, 3 of Medium, 4 of Hard.

**What single habits are worth.** Measured with the drivers of 22 December, before they learned to roll through balls and to launch while driving; not repeated since, `hands` and `fly` are missing. 1040 matches: two equal pairs of robots at s = 2, one pair with a single habit of s = 1 or s = 3. Average margin in points with its 95 % interval, share of matches won in brackets, 40 matches per cell. With 26 cells, one or two lie outside their interval by luck.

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

**From strength to rating.** 1495 full matches between four such drivers, played on 23 December with the new aiming and the new drivers (all three robots, 10 % defenders, both sides, seeds in `test/ranked/plan.js`). The rating of a driver = curve(s) + robot + style; the chance that a team wins = 1 / (1 + 10^(-difference of the averages / 400)), the rating formula itself. That is a logistic regression on won and lost. (The chance the game shows is moved a little towards 50 % while the driver's own rating is still unsure.) 1500 is set half way between s = 1 and s = 3. One rating is known to about ± 55 points (one standard deviation, `BOT_RD`); the rating update takes that into account.

![Expected and seen wins, and rating against strength](ranked-scale.svg)

**Does a driver of rating X beat one of rating Y as often as the formula says?** 400 further matches, number fixed beforehand, drivers chosen by rating with the finished scale, half as the game would pair them, half with teams up to 1000 points apart:

| expected | matches | won | 95 % interval |
|---|---|---|---|
| 6.8 % | 25 | 12.0 % | 4 to 30 % |
| 14.2 % | 20 | 25.0 % | 11 to 47 % |
| 24.8 % | 18 | 38.9 % | 20 to 61 % |
| 35.3 % | 19 | 42.1 % | 23 to 64 % |
| 45.7 % | 116 | 50.0 % | 41 to 59 % |
| 53.5 % | 138 | 49.6 % | 41 to 58 % |
| 64.8 % | 20 | 65.0 % | 43 to 82 % |
| 75.0 % | 17 | 94.1 % | 73 to 99 % |
| 83.4 % | 15 | 70.0 % | 45 to 87 % |
| 94.1 % | 12 | 100 % | 76 to 100 % |

- Slope of the outcome against the prediction: 0.81 ± 0.26 (1 = exactly right, below 1 = too sure). Chi-square over the ten groups: 13.0, which happens by luck in one of four such checks. In the four quarters of the scale: 0.89, 0.79, 0.72, 0.87, each ± 0.5. So the scale agrees with the matches, but 400 of them would not show an error of 20 %. This check and the cross-validation together lean to "a little too sure" (about 7 %, ± 11): an expected 80 % may really be 78 %. The scale was left as it is.
- Matches as the game pairs them: 200, expected 49.9 %, won 47.0 % (40 to 54).
- Cross-validation inside the 1495: slope 0.95 ± 0.12.
- Robots: rating too low by 15 (Chilicola v2), -51 (VESPA), 35 points (WXYZ Ri3D), each ± 81: nothing to see. Defenders -111 ± 168.
- The scale before this one (drivers of 22 December) had 1600 matches for the same check: slope 1.02 ± 0.15, chi-square 5.0. Method and formula are the same.

What the scale says: at low strength the same driver is worth 100 to 150 points more in VESPA or WXYZ Ri3D than in Chilicola v2, at full strength nothing. A defender is worth about as much as the same driver who only scores (30 to 60 points less from s = 3.5 on): since 23 December it stands in the way only when that pays and scores the rest of the time. Before, it lost 200 to 650 points by following its opponent all the time. All three robots cover 725 to 2350 (before: 800 to 2025, because Hard has become stronger); beyond that the opponents stay at the end of the scale and the chance to win says so.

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

Replays need the same version of the game: any change to `src/sim`, `src/game`, a robot file or `exact.js` makes old ones worthless. `SIM` in `src/ranked/replay.js` counts these versions and goes into every replay; a replay with another number is turned away with a plain sentence, on the page and on the server, and ratings and logbook stay as they are. A test compares a fingerprint of all these files and reminds of counting up. 2 = since 23 December 2026.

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
