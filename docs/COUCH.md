# Several people at one device (src/couch, src/ui/couch)
Two to four people, one screen, no network. Any mix of controllers; the keyboard serves one person, or two with half of the keys each. Two people may share one robot as driver and operator.

| file | what |
|---|---|
| ui/together.js | the page "Play together" with two halves: ui/couch/index.js (on this device) and ui/online/friends.js (online) |
| couch/crew.js | pure: who joined, robot, seat, job; `mayUse` splits the controls of one robot; `Twins` finds a controller that the computer shows twice |
| couch/games.js | Match, Practice, 3 TIPs, FLOWER race; `Race` watches the FIELD and decides |
| ui/couch/join.js | the join page; builds the session (`config()`), rematch, swap sides, the count of wins |
| router.js | while people share the device: hands every key and pad to its owner (`Input.couch`, `Pads.many`), in menus any pad may lead |
| inputs.js | `SeatInput`: the main input's code with its own keys, buttons and switches. `CrewInput`: driver and operator as one |
| keys.js | the two key sets, changed on the join page |
| play.js | `CouchPlay extends Play` (session field `make`). A Seat is `Object.create(session)` with its own `me`, `app.input`, `hud`, `rig`, FLOWER helper: the methods of Play work for each |
| camera.js | the shared picture ("Everybody" follows all driven robots) and how the window is cut |
| hud.js, results.js, store.js, couch.css | small display of one player, results side by side, what is remembered (`biobuzz-drive.together.v1`) |

## Rules
- Shared picture: up on a stick is up in the picture for everybody. Split screen: every player has his own camera and "up" of it.
- What counts: nothing. No records or rating. The replay is stored, each robot can be analysed, best times of the races against the clock stay on the device. Wins are counted until other people play.
- AUTO: every card has its own choice, "Drive it yourself" or a routine, and it is remembered with robot and side.
- Driver has the sticks, Slow, camera, field centric. Operator has Shoot, Spin up, aim, FLOWER, NECTAR, hood, turret, flywheel. The intake goes to either (join page). Pause, reset and Skip AUTO belong to both. Buttons are those of Settings, Controller; only the owner changes. With auto-aim off the operator's right stick moves turret and hood.
- FLOWER race needs robots with a match loader (`canEmpty`). Races run in practice mode without a referee.
- Sound: match sounds once; the motors of each driven robot from its own side. Rumble only for the one it concerns.
- A controller that goes: pause. The same one or any free one takes its place with a button press.
- The simulation is untouched and runs on the page, never in a worker (`near: true`): the worker takes one command only.
- Not for touch on the join page. A tournament (TOURNAMENT.md) may give two people at a tablet half of the glass each: `dev: { kind: 'touch' }`, always split screen.
- `cfg.fixed`: AUTO cannot be skipped. A player's `name` may be a real name: it is shown as typed (`badge` in hud.js).

## Cost of a split screen
Shadows are drawn once. Owner's laptop (RTX 5060, live version, two half pictures drawn by hand in the page, 23 December 2026), milliseconds per picture:

| window | one picture | two | four |
|---|---|---|---|
| 1440x900, page thread / until the card is done | 1.1 / 5.7 | 1.4 / 4.1 | 2.0 / 5.4 |
| 1920x1080 | 0.8 / 2.9 | 1.2 / 3.5 | 1.7 / 4.9 |
| 1920x1080, twice as sharp | 0.8 / 4.2 | 1.1 / 4.8 | 1.8 / 5.9 |

The first row came first and holds warm-up; read the others. Without the displays. An ordinary laptop with graphics inside the processor was not measured. There the usual steps of `adapt()` lower the sharpness; three and four people get the simpler robot models.

## Tests
- `node --import ./test/loader.mjs --test test/couch.test.mjs` (from `app/`)
- `APP=<copy>/app SIZES=c1,c2,c3 PART=join,match,split,crew,race,lost,keys,four node src/front/shot.mjs src/front/couch.mjs`, `src/front/couchcost.mjs`
