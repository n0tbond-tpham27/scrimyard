# Replays (src/replay, src/ui/replay)
Watch any of your last matches again in 3D, from every camera, with a timeline, highlights and a ghost. Everything stays on the device until the player shares a file.

| file | what |
|---|---|
| src/replay/track.js | movement as few keys ("swinging door"): straight lines, and parabolas for balls in the air. `Track` writes, `Reader` reads any time |
| film.js | `film(sim)`: takes 60 samples a second of balls, HIVES and score, 30 of each robot. Reads public state only |
| code.js | film to bytes (store) and to text (`SV1`, friends); checks every number that comes in; `frames()` makes the poses for the analysis |
| stage.js | the match at any second, in the shape the game's own views expect from a simulation (`field`, `balls`, `robots`, `match`) |
| moments.js | marks, highlights, slow motion, what a robot is doing, two runs side by side |
| store.js | IndexedDB `scrimyard-films`: the newest 30 and up to 20 with a star, 12 MB at most |
| make.js, worker.js | films made in the background: a ranked replay (`SR1`) played again, or a Hard bot on your start |
| old.js | a simple film (robots and HIVES, no balls) from a log of the analysis, for matches from before |
| src/ui/replay/index.js | `install(app)`: films every match, stores it, way in on the results. `app.replays` = `{watch, forLog, recordButton}` for other screens |
| viewer.js, rig.js, panel.js, bar.js | the viewer: it takes the place of `app.session`; cameras; robot panel and buttons; timeline |
| sheets.js, share.js, video.js, list.js | More and Compare, Share and Open, video and picture, the list under You |

Hooks elsewhere: main.js (install; `s.drawn()` after each picture, for videos; `s.rest` = 10 pictures a second on a phone while nothing moves), play.js (`pieces()`, `cells()`, `this.plates`), ranked/replay.js (`rerun(..., watch)`; text helpers exported), analysis/screen.js (Watch buttons), modes/records.js, ranked/index.js, modules.js, legal.js, store.js and saved.js (`prefs.replay`).

**Sticks:** the player's own films also hold what his sticks did (`film.hands`, src/driving/hands.js, 2 to 5 kB), for docs/DRIVING.md. `save()` writes them, `encode()` never does.

## Why a film and not the inputs
| | film (chosen) | seed and inputs | log of the analysis |
|---|---|---|---|
| size of a match | 45 kB stored, 61,000 characters as text | 19,000 characters | 55 kB |
| to see second 100 | a look-up | simulate 100 s first, or keep key frames of the whole simulation | a look-up |
| exact | within 9 mm by design (numbers below), score exact | to the last digit, but only with the same version of the game and the exact mathematics | 5 poses a second, no balls |
| online matches, matches after an update | yes | no | yes |
The simulation has no way to write down and restore its state (robots, bots, rules), and this package may not change it, so key frames were not possible. Ranked matches still keep their inputs: that is the proof. A ranked replay that has no film is played again in the background, once, and becomes a film.

**Online:** a guest's film shows what their page showed: their own robot and shots in their time, the rest a moment later (test/net-match.test.mjs plays a whole match through analysis, film and statistics). A page that was reloaded during the match has seen only a part and keeps neither film nor analysis; the results say so. A match that was cut off keeps neither.

## Exactness
Tolerances (track.js, film.js): robots 4 mm on each axis and 0.6 degrees, balls 8 mm on each axis, HIVES 0.23 degrees. Between keys the error is never larger, because a key is set before it would be. The score is stored at every change, and held balls are stored in the frame of their robot. `test/replay.test.mjs` compares a whole live match with its film, and the film of the live match with the film made from the inputs: the same keys.
Measured on 23 December 2026 over one whole match (2,728 HIVE counts, 76,298 ball positions), largest error: robots 5.9 mm and 1.1 degrees (all three axes together), balls 12.7 mm, HIVES 0.23 degrees, score none. The number of balls in a CELL differed once.

## Speed
| | measured |
|---|---|
| filming, processor time per physics step, FIELD already in memory | 0.002 to 0.007 ms |
| filming inside a real match in Chrome, clock time per step, with the server nearly idle | 0.006 to 0.008 ms, 1.0 to 1.1 % of the physics |
| the same with the server overloaded | up to 0.03 ms |
| jump to any second (state and displays, without the picture) | 0.2 to 2 ms, worst 27 ms; in Chrome slowed down six times 10 ms, worst 44 ms |
| reading a stored film | 0.1 s, slowed down six times 0.3 s |
| opening the viewer after a match | 0.5 to 0.6 s |
| a Hard bot on your start, or a ranked replay played again | 51 s and 117 s on a busy server with 2 cores, in the background |
The server was shared with other work (load 5 to 15 on 2 cores), so clock times are too high rather than too low. No real phone or graphics card was measured.

## Limits and traps
- `Stage.at(k)` is a pure function of time. Wheels, rollers and the spin of balls are not in the film: `spin(dt)` turns them for the eye only.
- The viewer draws the FIELD with the pieces of the match (`pieces()`), so only one of the two can be drawn at a time. `park()` hides the match behind a results screen and shows it again.
- The clock of a film is that of the analysis: 0 = start of AUTO. `film.t0` = samples before that.
- A film knows robots by id. After a change to a robot's CAD the replay shows the new CAD.
- A code ends with a point. Without it, text pasted behind the code would become part of the checksum.
- Class names: `.rp` is the ranking point badge of the modes, so everything here starts with `rp` and a word (`.rpl` is the screen).
- Names: "replay" is this film everywhere on screen. What `SR1` holds (inputs of a ranked match) is called "proof".
- `you(film)` is the robot called "you". In a match of a friend nobody is: texts say "Red 1".
- Keys: camera and pause are the player's own (`keys()`, `buttons()` in viewer.js), the rest is fixed; the help under More prints what is in force.
- In the public copy everything here is in `replay.js`, the worker in `replay-worker.js`; index.js, film.js and track.js are in `core.js` (src/bundle.mjs).
- Chance to win: it says how matches between bots go on. Highlights are the five windows of 6 s in which it moved most, at least 9 s apart.
- "Ahead" in Compare counts loads: the same number of loads finished earlier. A run with smaller loads finishes them earlier, so the balls stand beside it.

## Tests
| command | what |
|---|---|
| `node --import ./test/loader.mjs --test test/replay.test.mjs` | exactness, jumps, damaged and made-up codes, limits, privacy, highlights, ghosts |
| `SIZES=desk,land,port,sm PART=look node src/front/shot.mjs src/front/replay.mjs` | screens and layout |
| the same with `SIZES=desk PART=ways`, `race`, `video`, `play` | keys, mouse, controller, store, codes; Hard bot and ghost; video; a real match from the start to the ways in |
