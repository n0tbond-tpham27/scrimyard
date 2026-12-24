# Running well on weak phones
Meant: a cheap Android phone of 2019 to 2021 (eight small cores, 3 GB, a graphics card with little fill rate, 60 Hz) and old iPhones. No such phone was at hand. Everything here is counted or timed on a server, and says which.

## What one picture may cost
| | whole picture | plain picture |
|---|---|---|
| triangles, busiest camera / of them for shadows every other picture | 320,000 / 160,000 | 170,000 / 0 |
| draw calls / for shadows | 38 / 14 | 38 / 0 |
| our script, 4 times slower than the server | 16 ms | 16 ms |
| shaders built while driving | 0 | 0 |

`src/front/perf.mjs` fails above these. Script: at 60 pictures a second there are 16.7 ms for everything, and the browser needs 2 to 5 of them for the display on a slow phone.

## Quality levels (`src/ui/quality.js`, no page needed, test/quality.test.mjs)
| level | points of the picture per point of the page | |
|---|---|---|
| 0 | 2 | computers, "Best" |
| 1 | 1.5 | where phones start |
| 2 | 1.25 | |
| 3 | 1.25 | the plain picture; "Fast" in the settings |
| 4 | 0.8 | the plain picture |

- **First match on a device:** four pictures are drawn behind the loading screen and waited for, a few more (0.4 s at most) when the card seems slow, because one that has slept needs a moment. More than 26 ms each: the level that should bring it under 20, measured again; level 4 when the plain picture needs more than 30.
- **While driving:** the mean of one second counts, without its slowest picture. Far too slow: a change after 1.4 s; a little too slow: after 2.4 s; on a device that ran well for 30 s until now: after 3.4 s, so that a message on the phone or another short hitch changes nothing. The first 1.5 s of a match and 0.7 s after a pause or a new size do not count. A step goes straight to the level that should be enough. A phone that cannot hold 60 on level 3 gets an even 30, also when our script is what takes the time.
- **Up again** only at the start of a match, and **always again some day**: a cold start, a hot afternoon or a call look just like a weak phone, and nobody with a good one may be left with the plain picture. It needs time without trouble: 45 s for the first two tries, then 10, 20 and 40 minutes. The better level is measured behind the loading screen first (20 ms at most): a clear yes goes up all the way at once, a no goes back before anybody sees it. After 90 good seconds on a level its old troubles are forgotten.
- **Remembered** in `prefs.pace` for the next visit (`good`: ms without trouble; `slow`, `tries`: how often a level or 60 a second was too much; `at`: the last trouble, two weeks later one old trouble counts at most). Several players on one screen and replays work with a copy (`app.lend`) and teach it nothing, tests neither.
- A browser that holds 30 by itself (Safari saving power) is recognised: even the plain picture does not make it quicker, so the sharp one comes back, and nothing is held against the levels in between.
- The garage in the menu has its own rule and only changes its sharpness.

## The plain picture (`src/render/plain.js`)
Same scene, other materials. Light is worked out per corner instead of per point, with the hall's lamps as a formula. Robots and balls have one soft spot each instead of a shadow map; shadows of what stands still are in `assets/ui/floor.jpg` (101 kB, loaded only when needed). Detail finer than about a point of the picture is left out, by the same grid that already makes the shadow models.
- **After a change of the FIELD model, the tiles or the lamps:** `APP=$PWD/app node src/front/shot.mjs src/front/floorpic.mjs`, and look whether both pictures are still equally bright (`src/front/quality.mjs` checks it).
- New ordinary materials in the hall are changed by themselves. Anything put into the hall later needs `dress(it)`, anything thrown away `undress(it)`. A mesh may bring `userData.thin`, a coarser geometry.
- Large flat surfaces need corners, or their light is wrong (the hall's floor has its own geometry for this).

## Measured (24 December 2026)
Phone of 800 x 360 points, two pixels a point, match with four robots, simulation in the worker. Before: branch point 3ee6151.

| per picture | before | whole picture now | plain, level 3 | plain, level 4 |
|---|---|---|---|---|
| triangles with shadows, driver's camera | 353,000 | the same | 158,000 | 158,000 |
| points shaded with full light | 0.65 million | the same | 0 | 0 |
| points shaded cheaply | 0.02 million | the same | 0.46 million | 0.19 million |
| looks into a texture for one point, from three's shader | robots 3 to 5, tiles 9 to 11 | the same | robots 0, tiles 1 | the same |
| drawn in software by the server, driver's camera, ms | 293 to 322 (with the shadow pass 317 to 414) | the same | 75 to 81 | 58 to 59 |
| values handed to shaders | 218 | the same | 90 | 90 |
| textures and shadow maps held, MB | 29.8 | 21.4 | 17.7 | 17.7 |
| garbage on the page, kB | 73 | 61 | 44 | 44 |
| writes to the page | 1.3 to 2.7 | 0.65 | 0.55 | 0.55 |
| parts of the display painted anew | 0.94 | 0.94 | 0.25 | 0.25 |

Processor time of the page's thread without drawing (asidepace.mjs, work, old and new in turn, three times each): 1.92 → 1.79 ms a picture, middle values. The single runs overlap (1.66 to 1.95 and 1.59 to 1.90), so take it as "not more". The gain on weak phones is in the graphics card and the display, not here.
The time in software only compares levels with each other: it is not the time of a phone. **No real phone was measured.** What a graphics card gains is argued from counts: points times work per point, and corners.

## The simulation on a slow phone
- It runs in a worker (WORKER.md). 77 % of its time is the physics library, 1 % is the link to the page, so there is nothing left to take away here.
- **Brake:** the worker may spend 45 ms on one order (30 before). At 30 pictures a second an order is 33 ms of match, so 30 held back phones that could just keep up. Worked out from measured times: 6 times slower than the server 91 → 96 % of real time, 7 times 76 → 85 %, 8 times 62 → 74 %; from the sticks to the picture 2 to 7 ms more (95 %).
- What does not fit is left out: the match runs slower, it never jumps. Below nine tenths of real time for 8 seconds the display says so, once a visit.

## Habits
- Write to the page only when something changes: `only()` in hud.js, `put()` in lang.js. Every write makes the browser calculate styles.
- No CSS animation or transition of anything but `transform`, `translate`, `scale` and `opacity` on the display. A colour that fades in an SVG, or a margin that moves, is painted by the page's thread in every picture. `.lite` (levels 3 and 4, and the even 30) switches off what is left of that, and the soft shadows under the display.
- Nothing new per ball and picture: fill arrays that are there.
- **Test pages with a stub for drawing** (`TOOLS` in aside.mjs) also skip the light of the hall while loading. Pictures from them are too dark; set `__stub = false` before the page loads.

## Tools
| command | what |
|---|---|
| `src/front/weak.mjs` | where a picture goes: PART=draw,fill,dom,alloc,cpu,soft,mem LEVEL=0..4 TOP=25 |
| `src/front/quality.mjs` | the choice behind the loading screen, remembering, there and back again point for point, the hint |
| `src/front/perf.mjs` | budgets |
| `src/front/asidepace.mjs` | time of both threads, and what follows from it for slower devices |
