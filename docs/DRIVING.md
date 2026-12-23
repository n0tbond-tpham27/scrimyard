# How you drive (src/driving, src/ui/driving)
The analysis (ANALYSIS.md) looks at results. This looks at how the player drives: ways, speed, smoothness, choices, pressure, and habits over many matches. Read from the film of a match (REPLAY.md: 30 poses a second within 6 mm) and the log of the analysis. Nothing leaves the device.

| file | what |
|---|---|
| src/driving/hands.js | the drive and turn sticks, 20 looks a second in sevenths, 2 to 5 kB a match. In the player's own film only: `save()` keeps them, `encode()` (sharing) leaves them out, tested |
| plan.js | the shortest free way for a robot (exact, round the corners of the foot bars and of robots that stand still) and the least time for it |
| legs.js | a film cut into drives: to a ball, to the shooting place, to the LOADING ZONE |
| measure.js | every measure, as a generator that works in slices |
| report.js | measures -> habits that stand out, their price, what is good, description, pressure, sentences; `brief()` = the line that is kept |
| ref.js | what Medium and Hard bots reach, and what each habit cost bots that were given it: written by `src/driving/check.mjs --ref` |
| keep.js | lines of the last 60 matches (`biobuzz-drive.driving.v1`, 0.9 kB each); they stay when films go. Of each habit that stood out the second to watch is kept, for the Watch button of the long view |
| long.js | many matches: what comes back, better or worse, how easy to guess, pressure |
| src/ui/driving/part.js | the tab "Driving" of the analysis; `report()`, `keep()` |
| index.js | You, Your driving; reads films that have no line yet |
| map.js | ways on the FIELD |

Loaded only when opened. One exception: when 24 films have no line yet, the replay hook asks for `rescue()` 3 s after a match, which reads the oldest two in slices, so that no match is lost when its film is deleted.
Only for the player's own robot, only TELEOP, only matches with a film that has balls.

## Measures
Drive = from one event (pickup, last shot of a load) to the next. "Longer" = shortest way of 0.5 m or more. Drives are left out where an opponent was next to the robot (0.72 m) for a quarter of the time, at a FLOWER, or while the robot was switched off.

| id | number | seconds it costs |
|---|---|---|
| direct | shortest free way / metres driven, longer drives | metres above 106 % / own cruising speed |
| back | drives in which the free way to the later goal grew by 0.6 m or more in between, with no opponent near while it did | twice the time of the way back |
| weave | changes between left and right bends of 20 degrees and more, per 10 m | extra metres of those drives |
| peak | highest speed of a drive / highest speed possible on that length, middle | time above driving the same metres with full stick |
| brake | time for the last 0.9 m - time with latest braking, middle | sum above 0.3 s each |
| stops | standing (under 0.06 m/s, no turning) for 0.6 s or more: not at the shooting place, not after a shot, at a FLOWER, beside an opponent, in a jam, parked, or with the stick pressed | the seconds |
| creep | driving at 0.06 to 0.35 m/s for 0.6 s and more at a time: not at the shooting place, not at a FLOWER, not beside an opponent, not while turning | the seconds |
| after | standing without turning between the last shot of a load and 0.3 m/s, middle (turning there is `spin`) | sum above 0.5 s each |
| react | own HIVE starts to tip (from its angle) to 0.3 m/s, middle, when nothing was left to shoot | the same |
| bumps | 0.7 m/s lost within 0.1 s at a wall or foot bar, not while taking a ball | 0.5 s each (estimate) |
| jerk | changes of turning direction (25 degrees a second to both sides) per second of driving | none given |
| spin | share of all turning done on the spot, in longer drives | the seconds |
| side | share of metres driven at more than 30 degrees to the robot's long axis | none given |
| over | ways to the shot that came within 0.35 m of the place, went 0.3 m further away and came back, with no opponent near | the seconds in between |
| again | the same for a ball (0.25 m, 0.42 m) | the seconds in between |
| hold | at the shooting place, still and not turning, Shoot not pressed, middle; loads without a tipping HIVE | sum above 0.3 s each |
| pick | value model below: his ball against the best first ball | sum above 0.15 s each |
| part | loads that left with room although one more ball would have cost less than 75 % of what a ball costs him on average | the difference |
| place | metres to his shooting place - metres to the nearest one with the same chance to hit (shot model, up to 2 points of percentage less) | metres / cruising speed |

**Value of a ball.** For every ball on the TILES: 0.45 s to line up + way / 70 % of top speed + risk (wall 0.6 s, corner 1.5 s, robot next to it 2.5 s) + the quickest way to go on from there to as many balls as he then really collected (at most 3 more) and to the open CELL. The same rules for his ball and all others, so only the choice counts. Not known to the model: what a partner is after, and what the driver could not see.
**Best version of you.** Share of the possible speed per drive = least time for the shortest way / time taken. His best quarter begins at the upper quartile. Part of a good quarter is luck, so the seconds are an upper limit, and the page says "if".
**Under pressure.** The same share for drives beside an opponent, 12 s after a load of which half or more missed, 15 s after a foul, 20 points behind, the last 30 s, against all other drives; and shots made and missed at those times (Fisher's exact test, 5 %, over many matches 1 %). "You get slower" needs 5 drives on both sides and a difference that shuffled drives reach in under 5 % of cases.
**Many matches** (from 3, one robot at a time). A habit "comes back" when it stood out in half of the matches or more. Points: mean and 90 % range over matches drawn again. Better or worse: from 7 matches, when a row in random order is as steep in under 2 % of cases. Guessing: the most frequent lane or place of the next ball in the other matches, applied to this one; for pure chance this comes out slightly too low, never too high.

A habit stands out when it is 1.2 times as far from the middle bot as the worst of ten bots (`REF`) and costs 3 points, or 1.3 times that far. Each needs a number of cases (`few`); a very clear one (2.4 times) six tenths of them. Only a habit with a price can be the headline.

## How well it names habits (23 December 2026)
Bots were given one habit each (`src/driving/habits.mjs`), 98 matches (`gen.mjs --from --to --habits`, films in the folder that `check.mjs` names). `src/driving/score.mjs` takes yardstick and prices from one half of the matches and judges the other half, then the other way round, so nothing is judged by itself. Matches before number 500 hold a first form of five habits; those robots are left out.

| | one match | six matches |
|---|---|---|
| the right habit is named (244 robots, 18 habits) | 77 % | 89 % comes back, 74 % first |
| other habits beside it | 0.9 | 0.4 |
| robots without a habit: told nothing | 53 % (0.67 habits each) | 95 % |

Best (92 to 100 %): zigzag, slow start, stopping to turn, far places, watching the TIP, late trigger, jitter, never sideways. Middle (67 to 89 %): creeping, early braking, half speed, stops, wrong ball, turning back. Weak: leaving with room 58 %, hitting walls 50 %, driving past the place 44 %, cutting corners over the bars 20 %. Always the same lane and "slow when defended" are seldom certain in one match.
Points told against points really missing: 15 and 15 (zigzag), 9 and 10 (slow start), 21 and 23 (far places), 24 and 27 (half speed), 13 and 15 (turning back), 19 and 22 (creeping), 12 and 15 (early braking), 16 and 25 (wrong ball); each really +- 4 to 8.
Hits: 77 % of those that are said were a collision in the physics (0.5 m/s gone within 0.05 s); of pushes into a wall 41 % are seen, slow ones look like braking. Of the drives back 30 % are seen, of the drives past the place 49 %; the others were too short, or an opponent was near.
"Six matches" are drawn from different robots with the same habit, several times from the same few, so take them as a rough number. Bots are not people: no film of a real driver has been judged yet.
**New measure or changed bots:** run `check.mjs 0 999 --ref`, `score.mjs`, both tests. After new bots in master the matches have to be played again before the yardstick is made again.
**Cost:** 50 to 140 ms of processor time a match on the server; in Chrome 0.5 to 1.2 s beside other work, 1.1 to 4.6 s with a sixth of the processor.
