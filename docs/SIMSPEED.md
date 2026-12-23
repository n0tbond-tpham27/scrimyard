# Speed of the simulation
How to keep it quick, and how to be sure that a change for speed does not change a match.

## The rule
A match must come out the same to the last bit: ranked replays, the strength scale and the analysis model depend on it.
`node --import ./test/loader.mjs --test test/same.test.mjs` plays 15 matches and practice runs (all robots, all levels, people with random sticks, resets, fouls and cards, flipped and wedged robots, NECTAR, FLOWERS, volleys) and compares bodies, balls, motors, ball paths, AI drivers, referee, score, number of random draws and every event with `test/same/reference.json`, which was written by the simulation before the work on its speed (master of 23 December, SIM 3, with the match loaders).

| command (from app/) | what |
|---|---|
| `ONLY=0,8 node --import ./test/loader.mjs --test test/same.test.mjs` | some of them |
| `node test/same/two.mjs <old app folder> <new app folder> [--exact] [numbers]` | two copies side by side: says at which step and in which part they part |
| `node ../src/front/same.mjs [numbers]` | the same comparison in Chrome |
| `OLD=<old app folder> node ../src/front/same.mjs time 3` | time of a step, both copies in turn, in Chrome |
| `node test/same/write.mjs <app folder>` | writes the reference anew, only after a change that is **meant** to change matches |

If it passes, `SIM` in src/ranked/replay.js stays as it is and only the fingerprint of the source is written again (`test/ranked/sim.mjs write`). If a change is meant to change matches: SIM up, reference and fingerprint anew.

## Where the time goes
Measured on 23 December 2026 on a server processor with 2 shared cores (other work was running beside it). One step has 4.17 ms on a clock that keeps up; a phone six times slower needs six times the numbers below.

**Before and after**, µs a step in Node 22, against master with the match loaders (SIM 3). The runs are deterministic, so for every step the quickest of 4 runs counts, old and new in turn. The first 50 s of each run, except for the whole match (2 runs).

| | mean | 50 % | 95 % | 99 % |
|---|---|---|---|---|
| whole match, 4 AI drivers | 568 → 445 (−22 %) | 494 → 402 | 975 → 764 | 1817 → 1194 |
| its first 50 s | 556 → 425 (−24 %) | 522 → 390 | 1044 → 814 | 1522 → 1221 |
| volleys and TIPS, 20 balls in the air | 641 → 536 (−16 %) | 567 → 467 | 1085 → 927 | 1580 → 1385 |
| a person and 3 AI drivers | 529 → 419 (−21 %) | 461 → 368 | 956 → 767 | 2041 → 1145 |
| practice, 1 robot | 170 → 151 (−11 %) | 130 → 120 | 306 → 250 | 704 → 513 |
| Chrome 159: match, 4 AI drivers (45 s, 5 runs) | 626 → 483 (−23 %) | 525 → 400 | 1100 → 750 | 2700 → 1850 |
| Chrome 159: practice (45 s, 5 runs) | 200 → 203 (0 %) | 125 → 125 | 325 → 350 | 925 → 1050 |

An earlier series on a busier machine gave −19, −19, −12, −14 % for the four 50 s rows and −24 % for the whole match in Node, and −23 % (match) and −13 % (practice) in Chrome: take the numbers as good to about 5 points. In practice with one robot there is little to gain.
Chrome's clock only ticks every 0.1 ms, so there 4 steps are timed together and the single numbers are rough.
Rubbish for the collector (Node, from its own report): match 162 → 68 kB a step, collections in a minute 279 → 115; practice 37 → 16 kB, 66 → 28. In Chrome 273 → 155 and 181 → 111 collections in 45 s.

**Where it goes now**, match with 4 AI drivers, µs a step, measured before the match loaders came (before, scaled to the same speed of the library): physics library 378 (378), robots before the step 53 (72; of it ball path 18, tyres 8), AI drivers 26 (32), balls 26 (41), robots after the step 14 (25), referee and score 13 (16), HIVES 2 (3).
Inside the library: solver 54 %, contact search 20 %, sweeps of fast bodies (CCD) 11 %, the rest is bookkeeping. A person's robot costs about twice as much as an AI driver's robot when it turns, aims and shoots all the time (36 against 18 µs on the busy machine), but has no driver to think (6 to 13 µs).

**What is left is the library**: about three quarters of a step. Everything of our own together is about 135 µs, so nothing on our side can bring another third.

## What would save more, but changes matches
Not done. Every one of these means: SIM up, old replays worthless, strength scale, calibration of modes and analysis model measured again. Measured before the match loaders came, on one match of 40 s, 4 runs, compared with the simulation as it is now; matches run differently, so 5 % either way is noise.

| change | mean, 50 % | risk |
|---|---|---|
| Rapier 0.21.0 built with SIMD (`@dimforge/rapier3d-simd-compat`, same interface; there is no newer version than ours) | −28 %, −30 % | Other results from the first contacts on. Needs WebAssembly SIMD (by its published support: Chrome 91, Safari 16.4), otherwise a second build that plays other matches: no common replays between old and new devices |
| robots without extra solver rounds (4 instead of 12) | −25 %, −31 % | balls sink into walls and robots, the reason why the extra rounds are there |
| half of the extra rounds (8 instead of 12) | −8 %, −11 % | the same, less |
| wheels without their second collider (only the raised box, which balls do not touch) | −4 %, −12 % | balls roll through wheels |
| AI drivers think 30 instead of 60 times a second | 0 %, −5 % | drivers weaker, scale to be measured again |
| HIVE without sweeps (CCD) | 0 % | no gain |
| 120 instead of 240 steps a second | not measured, about half | fast balls, drivetrain and flywheel constants all tuned at 240 |

## Habits that keep it quick
- **Calls into the library:** `src/sim/lib.js` (setVel, setSpin, push, pushAt, twist) instead of `body.setLinvel({x, y, z})` and so on. The library's own calls make and give back a vector each time: 0.7 µs instead of 0.04. For reading, hand over an object that is filled: `body.linvel(v)`.
- **All fields from the start, in one order.** An object that gets a new field later looks different to the engine; the code that runs over such objects is thrown away and translated again, over and over. So: every field in the constructor (`LATER` in pilot.js, the block in Robot's constructor).
- **No closure that changes numbers of the function around it** in code that runs in every step (that was the friction solver).
- **Ask the cheap question first**, the dear one only when it still matters (`approach` in pilot.js, `within` in geom.js, `isParked`).
- `robot.nearPart()` answers with boxes around the robot's colliders whether a ball can touch it at all. A collider that `partBoxes` does not know makes it say yes every time: right, but slower. **A new moving part should get a box there, as large as the space it sweeps.**
- Whoever puts a robot somewhere else and calls `robot.read()` marks it as `jumped`: until the next step the library's colliders are still at the old place, and `nearPart` is not asked.
- Balls near a robot come from `sim.balls.near()`, never from the list itself: a guest's page online answers "none" there.
- `telemetry.mech` is worked out when somebody asks.
