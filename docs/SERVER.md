# Scrimyard server
Ranked for the public page, free hosting, setup of a rented machine, laptops as hosts: **docs/RANKED_ONLINE.md**. This file is about the program itself.

A small Node program that serves the game and runs the matches. One laptop is enough for a pit, a classroom or a club night, without internet. The same program runs on a public host.

## Start it on a Mac or Windows laptop
1. Install Node.js LTS (version 20.11 or newer; 22 or newer gives the SQLite storage) from nodejs.org.
2. In a terminal: `cd server`, then `npm install` once, then `npm start`. Easier: a folder made with `npm run bundle -- --node win-x64,darwin-arm64`: double-click `start-windows.bat` or `start-mac.command`; nothing has to be installed or downloaded.
3. Phones and laptops on the same Wi-Fi scan the QR code or type the address it prints. For a projector, open `http://localhost:8080/host`.

If others cannot connect:
- Windows asks once whether Node may use the network. Allow private networks.
- School and venue Wi-Fi often blocks devices from talking to each other. A phone hotspot or a small router works.
- Several addresses are printed when the laptop has several networks. Try the next one.
- **Gamepads:** Firefox gives gamepads only to `https` pages and to localhost ([Mozilla](https://hacks.mozilla.org/2020/07/securing-gamepad-api/)). On other LAN laptops use Chrome or Edge, and test before an event. Or give the server a certificate the laptops trust: `TLS_CERT=cert.pem TLS_KEY=key.pem npm start`.

## Settings (environment variables)
| name | default | meaning |
|---|---|---|
| PORT, HOST | 8080, 0.0.0.0 | where it listens |
| DATA_DIR | server/data | database and replays |
| STORE | auto | `sqlite`, `json` or auto |
| WORKERS | cores minus 1, on two cores 2 | threads that run matches |
| MAX_MATCHES | measured, or a careful guess | 2v2 matches at the same time; see `npm run capacity` |
| MAX_ONLINE | 500 | people connected at the same time |
| CONNECTS_PER_MINUTE | 120 | attempts from one address |
| KEEP_DAYS | 400 | drivers nobody has used for so long are deleted; 0 never |
| KEEP_BACKUPS | 14 | daily copies in data/backups; 0 none |
| OPEN | off | 1 opens the page with the big code in the browser |
| PUBLIC_URL | none | address for links and QR codes, for example https://play.example.org |
| TRUST_PROXY | off | 1 behind a host's proxy, so limits use the visitor's address |
| ALLOW_ORIGIN | none | other sites whose pages may connect, comma separated |
| MAX_PER_IP | 60 | connections from one address (a school shares one) |
| FREE_CHAT | off | 1 lets room hosts allow typed messages |
| KEEP_REPLAYS | 2000 | stored matches, about 10 to 100 kB each |
| SOLO | off | 1 switches on `/api/solo`, ranked matches against AI drivers checked by the server |
| TLS_CERT, TLS_KEY | none | https without a proxy |

Commands: `npm test`, `node test/chrome.mjs match | shots | join | void` (a real browser; needs Chrome and the app's puppeteer-core), `npm run fonts` (fetch the page's fonts for offline use, after a font change), `npm run bundle`, `npm run replay -- data/replays/ID.json.gz`, `npm run admin` (lists what it can), `npm run capacity`, `npm run share`. A ban counts from the next connection on. `kill -USR2` lets the running matches end, then stops.

## How it works
- **Authoritative.** Each match is one simulation at 240 steps per second in a worker thread. Browsers send only stick positions, limited in range and rate. Scores, fouls and ratings come from the server.
- **Versions.** Page and server compare the number of their language (`src/net/wire.js`). A page with another version of the game can take part, because the server plays the match.
- **Replays.** Seed, robots and every input with its step number. `npm run replay` plays it again and compares the final state, on the same version.
- **Start.** When every driver has the field up, the server sends the seconds left and all screens count down together. After 45 s it starts without the ones still loading; a ranked match is called off instead and nobody loses points except the one who was missing.
- **Chilicola v2.** The server gives players a cut version of its data file, the same cut as `src/redact.py`. The file on disk is not cut, but `npm run bundle` writes the cut one.
- **Leaving.** A silent robot stops after 0.6 s. The seat is held for 30 s, also after a page reload. Then an AI driver takes over; in unrated rooms the driver can take the robot back.
- **Rooms.** Code or public list, 1v1 or 2v2, match or practice, robot rules (any, starter bots, all the same), HIVE balance, fouls on or off, AI drivers, pause, mute, remove.
- **Quick play.** Unrated. AI drivers fill empty seats after 20 s. A rematch needs all votes, or two votes when 40 s are over.
- **Ranked.** 1v1 and 2v2, alone or as a duo. Official HIVE balance, fouls on, no AI at the start, no pause. Everybody has 15 s to accept and 45 s to load. Spectators see it 5 s late.
- **Rating and ranks.** Glicko-2 (`src/ranked/rating.js`, shared with the page) behind points and ranks (`src/ranked/points.js`), one per size, plus one per robot. In 2v2 the expected result comes from the team averages, and each driver counts as half of the team. Rules: docs/RANKED_ONLINE.md.
- **Limit.** A match that begins has its share of the processor until its end. When nothing is left, people wait in the search and are told so.
- **Search.** In one queue or in several at once. Starts at about 90 rating points either way (more while a rating is uncertain) and grows by 6 points a second up to 600. A duo counts as 40 points stronger (estimate).
- **Not accepting, not loading, leaving:** ranked closes for 1, 5, 15, then 30 minutes; a day without it forgets. Leaving a running match is always a loss. A partner left alone loses half as much. If a whole ALLIANCE leaves, the others win.
- **Seasons.** Ten weeks. Then ratings move a quarter of the way back to 1500 and placement starts again.

## Ranked against AI drivers, checked by the server (not switched on)
The page has a ranked mode against AI drivers (docs/RANKED.md). Its rating lives on the player's device and can be edited there. With `SOLO=1` this server can keep one that others may trust: it hands out the match, the page plays it at home and sends the inputs, and the server plays them again. **Only what comes out of the server's own run counts.** The page does not use these addresses yet, and nothing is deployed.

| address | what |
|---|---|
| `GET /api/solo/next` | the match that waits for this driver: seed, sides, robots and ratings of the AI drivers, chance to win. It stays the same until it is played |
| `POST /api/solo/start` `{match, robot, variant, auto}` | from here on it counts. Answers `{cfg}`, which the page plays |
| `POST /api/solo/finish` `{match, code}` | the replay text (`SR1...`). Answers after the check: `{ok, result, score, me}`, or `{ok: false, counted, text}` |
| `POST /api/solo/leave` `{match}` | giving up: a loss |
| `GET /api/solo/me`, `GET /api/solo/board?season=1` | own standing with rank; the best 100. The list needs no key |

The driver is the account of the online part: header `Authorization: Bearer <device key>`. Files: `lib/solo.js` (rules, HTTP, waiting line), `verify-worker.js` (one thread that plays matches again), `test/solo.test.mjs`. Rating, seasons, matchmaking and the logbook are the page's own modules in `src/ranked`, so both sides follow the same rules.

- **What it stops:** made-up scores, changed matches, robots or seeds of one's own choice, sending a match twice, sending one faster than 150 s after its start, turning down matches, leaving a losing match for free. Every answer is one sentence with an HTTP code (400 wrong, 409 not open, 413 too long, 425 too early, 429 more than 40 an hour, 503 busy: send it again, the match stays open).
- **What it does not stop:** a program that drives by itself, or a page that runs in slow motion. The server sees legal inputs. A time limit of 45 minutes is all it has against slow motion, because pausing is allowed.
- **A replay that differs** (the game was updated in between, or the text was changed) is treated like a closed page: once in ten matches it does not count, after that it is a loss. Otherwise a damaged file would be a way out of every defeat.
- **Cost:** one check takes about as long as the simulation needs at full speed, 10 to 40 s of one core for a match of 158 s. At most 40 wait. A busy public server needs its own machine for this.
- **Same version:** page and server must have the same game files. `rep.build` and `rep.data` say what the page had; the hash comparison decides.
- **Storage:** the logbook as `solo:<id>` in `meta`, the rating as ladder `solo` next to `r1` and `r2`. Deleting a driver deletes both. Replays go to `data/replays/ID.sr1.txt` and are pruned with the others.

## Measured
| | result |
|---|---|
| One match, processor time, network included (`npm run capacity`, 2.1 GHz Xeon) | 1v1 0.08 to 0.10, 2v2 0.14 to 0.19 of a core |
| Data to one player | 11 to 17 kB/s, 40 to 60 MB an hour (30 snapshots a second) |
| 45 ms one-way delay, 25 ms jitter, 5 % of packets stalled 220 ms | input to confirmed state 126 to 147 ms; own robot corrected by 1.7 cm median, 15.7 cm p95 (22 December; newer numbers in MULTIPLAYER.md) |
| 200 simulated drivers, 4 hours | wait 2 to 5 s median, 26 to 33 s p95; ratings follow real skill with a correlation of 0.94 |
Older notes said 0.26 and 0.88 of a core; they counted the simulated players in the same process. With 40 % to spare a core like this carries three to four 2v2 or six 1v1.

## On a public host
Steps, prices and a script for a fresh Ubuntu machine: docs/RANKED_ONLINE.md. Every host needs one always-running machine with a disk, and **one instance only**: people, rooms and queues live in memory. With Docker: `docker build -f server/Dockerfile -t scrimyard .` from the game folder, a volume at `/data`, `ALLOW_ORIGIN` set to the address of the page, health check `/healthz`. Check that the last `X-Forwarded-For` entry is the visitor on your host; if not, `TRUST_PROXY=0`.

## Moderation and privacy
- Many players are minors. Quick phrases are the default, typed chat has to be switched on twice (server and room). Names pass a small word filter, which misses things.
- Players can report a name, messages or play. Reports only land in the database: **somebody has to read them** (`npm run admin -- reports`). Players can block each other. The server does not keep chat.
- Stored per driver: random id, chosen name and number, optional region, country and FTC team, blocked drivers, a hash of the device key, an optional scrypt hash of the passphrase, ratings, matches, replays with stick inputs, times. No email address, no real name. Network addresses are used in memory for limits and are not written down; your host may log them.
- A driver can delete themselves on the Driver tab. Old matches then stay without the name. Replay files hold no names.
- Before a public launch: the list for an adult in docs/RANKED_ONLINE.md.
- The device key is the login. On plain `http` somebody on the same Wi-Fi could read it, so do not reuse a passphrase from elsewhere.

**Tests on a busy machine:** `test/ws.test.mjs` waits for things to happen, not for times, and judges accuracy only roughly. The exact numbers are in `../test/net-feel.test.mjs`, which has a clock of its own.

## Limits
- A modified page can still aim or drive by itself. The server only guarantees that the physics and the score are real.
- One process, one machine. No tournaments, friends list or skill-based AI yet.
- A page on another host reaches a server only through the address in `online.json` (docs/RANKED_ONLINE.md).
