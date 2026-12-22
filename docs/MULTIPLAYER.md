# Online play in invited rooms (claude.ai)
Ranked, quick play and LAN run on the Scrimyard server: docs/SERVER.md. Both use codec.js, hostLink.js, remoteSim.js and the same screens.
One player's browser (the host) runs the real simulation. Everyone else sends stick positions and gets compact snapshots. The only transport is the artifact `room` capability.

## Declaration (exact)
`{ "room": { "topics": { "chat": "interact" } }, "user": {} }` through `declare_capabilities` (its argument is the page's whole declaration, so merge anything else the page uses). Declare first, then publish the code. `user` is only used so a driver who reloads gets their robot back; without it online play still works. No names or e-mail are read.

## Files
| file | what |
|---|---|
| src/net/room.js | `claude.use('room')`, codes, the "not available" sentence |
| src/net/codec.js | binary formats, event whitelist, text cleaning |
| src/net/session.js | `OnlineSession`: people, seats, host controls, succession, chat, starting a match. No DOM |
| src/net/hostLink.js | host: remote sticks in, snapshots out |
| src/net/remoteSim.js | everyone else: an object with the surface of `createSim()` |
| src/net/wsSession.js, shared.js | the same session shape over a WebSocket; what browser and server agree on |
| src/ui/online.js | picks the transport, public API |
| src/ui/online/* | common.js (chat, overlay), door.js (claude.ai), hub.js (server), room.js (both), online.css |
| test/net-fake.mjs, net-run.mjs, net.test.mjs | fake room, runner with measurements, tests |

## Integration
```js
import { open, mountOnline, isOnlineAvailable, leaveOnline } from './online.js';
open(app)                               // menu module hook; also the way back to the room after a match
const m = mountOnline(root, {app, onStart(game){}}); m.unmount();
boot(app)                               // once after the menu is up: opens ?join=ABCD links, and returns to a running match after a reload (server only)
await isOnlineAvailable()               // boolean, can take a minute to say no; false = the page explains it in one line
leaveOnline()                           // when the player goes anywhere other than back to the room
```
On a server the countdown is the server's: `game.counted` is true, `overlay()` in common.js shows it, and `sim.match.start()` does nothing.
`game` = `{online:true, role:'driver'|'spectator', host, me: 0 | -1, mode, robots:[{spec,alliance,slot,controller,name}], createSim({RAPIER,fieldData}) -> sim, el, status(), canPause:false}`.
- `robots[0]` and `sim.robots[0]` are always the local driver's robot (a spectator follows index 0 and may switch). Write `sim.robots[0].cmd` as usual; for spectators it is ignored.
- `sim` has `step, advance, robots, balls, field, match, events, drainEvents, dispose`. Step it like the local one. Call `sim.match.start()` after the countdown on every page: only the host's counts, and it waits (20 s at most) until every driver has loaded.
- Append `game.el` to the HUD root (connection line, chat, "End match" for the host). It removes itself.
- Never stop stepping for a pause sheet or a hidden tab: a host that stops stepping stops everybody.
- `matchEnd` always arrives. `aborted` is set when the match could not finish: `host-left`, `host-silent`, `ended`, `connection`, `left`.

## Protocol
Two rooms: the page-wide one carries only the list of public rooms (host's presence `biobuzz`), and `biobuzz-<code>` carries a game. Codes are not secret: anyone who can open the page can join any code.
All state is absolute and lives in presence, as the platform asks for high-rate state; chat is the only event topic.
- everyone: `p` = name, robot, variant, AUTO, wanted seat + counter, ready, loaded
- host: `h` = seats, settings, match number, robots in the match, successor; `m,s,e` = match number, snapshot, events of the last second
- drivers: `im,i` = match number, input (11 bytes: counter, six axes, buttons, rpm trim, NECTAR request counter)

Snapshot, 20 per second: clock, phase, score, HIVE angles, all robots (pose, velocity, instruments, wheel speeds, acknowledged input), and only the balls that moved or changed in the last 0.4 s plus 4 resting ones in rotation, so a newcomer has every ball within about a second. Input goes out on change at 25 per second at most, otherwise 5 per second. Changes to room state are repeated three times in 1.5 s and then every 3 s.

Playback runs about 100 ms behind the newest snapshot (more with jitter), extrapolating 120 ms at most. Your own robot runs the real drivetrain here at once; each snapshot names the input it had applied, the difference to where we thought we were at that moment is removed over 0.12 s (faster in a pushing match, a jump above 0.6 m). Balls right next to your robot are drawn ahead by the delay. AUTO is not predicted.

Trust: the host decides everything about a match, so a host with a modified page can cheat. Nobody else can: only the followed host's announcements count, seats are the host's, binary fields are range-limited, events are whitelisted per field, text is stripped of control and direction characters and set with textContent, chat is limited to 6 lines per 6 s per person.

If a driver goes silent for 0.6 s, their robot stops. If the host leaves, the match ends after 3 s with the last known score, and the first seated person still there becomes host of the room. A running match does not move to another computer. A host that is still listed but silent ends the match after 30 s.

## Limits of the service (from its documentation, contract 0.2.111)
- 4 KiB per message and per presence object; presence goes out about 30 times a second; presence and events together about 40 a second (burst 80), after which events drop and presence waits.
- Messages can be lost and nothing is stored. `room` resolves to null for signed-out visitors and people who came by a public link; it can take 60 s or more to say so.
- Presence is open to everybody admitted. Events need Editor rights unless the topic is opened, here `chat` for Contributors. So people with view-only access can watch and take a seat when named rooms admit them, but cannot chat.
- A new published version reloads every page and empties all rooms: do not publish during a match.

## Measured with the fake room
Host + 2 drivers + 1 spectator + 1 AI, 30 s practice segment, one-way delay 45 ms with jitter to 25 ms and occasional +75 ms, 5 % loss, documented rate limits. `NET_SECONDS=30 node --import ./test/loader.mjs --test test/net.test.mjs`
| | result |
|---|---|
| host sends | 20 messages/s, 20.3 kB/s, largest 1.4 kB |
| driver sends / receives | 23 messages/s, 3.0 kB/s / 22 kB/s |
| input to confirmed state | 222 ms |
| own robot, free driving | 0.9 cm median, 5.4 cm p95, 19 cm worst; 0.5 deg median, 15 deg p95 |
| own robot, against another robot | 11 cm median, 29 cm p95; 5 deg median, 34 deg p95 |
| other robots | 0.1 cm median, 0.7 cm p95 |
| moving balls | 0.2 cm median, 2.3 cm p95, 31 cm worst |
| host lost | match closed after 3.2 s, new host agreed |
Bytes are JSON text before the platform's own framing. Errors compare with the host at the same simulated moment, so they leave out the playback delay itself.

## Not tested
The real room service, real networks, two real computers, permission levels, a host whose tab goes to the background (browsers stop the frame loop there, so the match freezes until it is back), hosts slower than real time beyond the time-scaling code.
