# The simulation in a worker (src/aside)
On phones the physics, AI drivers and match rules run in a Web Worker. The page reads the sticks, draws and shows the display. GitHub Pages does not allow shared memory between the two, so they send each other buffers.

| file | what |
|---|---|
| link.js | the page's end: `wanted()` decides, `warm()` starts the worker, `Link` = one session: orders out, answers in, which moment to draw, what to do when the worker dies |
| worker.js, engine.js | the other end. `Engine.frame()` does what `Play.step()` does, in the same order with the same numbers |
| mirror.js | `play.sim` on the page: the real classes for robots, FIELD and match, with a dummy in place of the physics library, filled from the answers |
| state.js | one moment as 64-bit numbers (9 kB for four robots), `write` and `read` side by side |

## One frame
1. Answers that have come are taken over: every moment in them goes through `sim.step()` of the mirror, then its events go to `play.event()`.
2. Sticks are read, and the worker is asked for this frame's steps. Buttons that change the match (start, reset, NECTAR, skip AUTO) go along with it.
3. The picture shows the newest moment that is known: the one a frame without a worker would have shown one frame earlier.

If an answer comes late, the picture goes on at an even pace and trails by up to 50 ms, then catches up slowly. At most two orders are on their way, one if the worker is always too slow. A frame that finds no room adds its steps to the next order, never more than 0.1 s: a slow device gets slow motion, as without a worker, and there is no pile of work after a pause.

## Who gets it
Setting: Game, "Physics beside the picture" (`prefs.aside`). Automatic goes by the time of one physics step in the last match (`prefs.stepMs`): phones and tablets with more than two cores above 1 ms, and while nothing is known yet; other computers above 2.25 ms. A fast device does better without: it would only see its input later. Address: `#aside` and `#noaside` decide for tests; pages with `#test-` have no worker unless they say `aside`.
The host of an online match gets one by the same rule: `game.hostArgs()` and `game.far()` (net/session.js), `HostLink` runs in the worker, the other drivers' sticks travel with the frame orders (`hostPort` in link.js) and the snapshots go out as soon as an answer comes. A match that has to be played again after a fault has the sticks too, and tells nobody twice.
Not in a worker: guests of an online match (half the cost of a host, and their own robot would answer a picture later), drills (they put robots and balls down by hand). A new mode that changes `sim` itself instead of only looking at it needs `near: true` in its session.

## Rules for code on the page
- Read `play.sim` as ever. What the page does not find there has to be added to `write` and `read`, and to the questions in `test/aside.test.mjs`.
- Do not change it. To change the match, use `match.start()`, `resetField()`, `requestNectar()`, `play.skipAuto()`, or add an order (`act` in mirror.js, `acts` in engine.js).
- After an order the mirror shows the result one or two frames later. `play.wasReset()` runs when the new FIELD is there.
- FLOWER helper and the recorder of ranked matches run in the worker, beside the steps they belong to (`flowerCommand`, `Link.record`).

## When it goes wrong
- No Worker, module worker refused, script or physics not loaded: the match runs on the page as before. After two such faults the game stops trying until it is loaded again.
- No answer for 2.5 s of drawn frames, or an error in the worker: the page plays the match again from the inputs so far, shows how far it is, and goes on by itself. The result is the same to the last bit, ranked matches included. Practice longer than 60,000 frames starts with a fresh FIELD instead.

## Checks
| command | what |
|---|---|
| `node --import ./test/loader.mjs --test test/aside.test.mjs` | whole match and practice, both ways: every state, event, score, recorded input and analysis log equal to the last bit |
| `node src/front/shot.mjs src/front/aside.mjs` | the same in Chrome; reset, pause, skip, NECTAR; worker killed; worker refused; ranked proof; films; even motion at 30 to 144 Hz; ten matches |
| `node src/front/shot.mjs src/front/asidepace.mjs` | processor time, time between pictures, input delay, start |

## Numbers (23 December 2026)
Processor time of the two threads, read from the system, in Chrome on a server processor (2 shared cores), four robots, best of 3 turns per frame, times 4 and 6. Drawing itself left out.

| ms of the page's thread per frame | 50 % | 95 % | 99 % | worst |
|---|---|---|---|---|
| 4 times slower, before | 22.8 | 31.8 | 36.8 | 43.3 |
| 4 times slower, with a worker | 10.0 | 16.7 | 20.8 | 25.8 |
| 6 times slower, before | 34.2 | 47.8 | 55.2 | 64.9 |
| 6 times slower, with a worker | 15.0 | 25.1 | 31.2 | 38.8 |

Mean 56 % less; the worker takes what the page saves, so both together cost the same. Handing a moment over: about 0.02 ms to write, 0.02 to read.
**Worked out from these times, not seen on a phone** (60 Hz screen, quick graphics card), middle value from reading the sticks to the picture that shows it:

| device | pictures a second | match speed | sticks to picture |
|---|---|---|---|
| 2 times slower | 30 → 60 | 100 → 100 % | 18 → 22 ms |
| 3 times slower | 26 → 60 | 98 → 100 % | 27 → 24 ms |
| 4 times slower | 19 → 57 | 86 → 98 % | 44 → 28 ms (95 %: 56 → 77) |
| 6 times slower | 16 → 30 | 57 → 64 % | 55 → 84 ms |

On a device that holds 60 anyway, a worker only adds a frame of delay, about 17 ms. That is why computers do not get one by themselves.
