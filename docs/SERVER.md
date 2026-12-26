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
| STORE | auto | `sqlite`, `json` or auto. auto takes SQLite, and the JSON log only on a Node.js without SQLite that has no `scrimyard.db` yet |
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
| BUG_KEEP | 200 | bug reports kept (docs/BUG_REPORTS.md) |
| PUBLIC_MULTIPLAYER | off | 1 opens the public Online lobby: accounts with username and password, friends, Ranked, Quick Play and Private; no open rooms, fixed phrases only |
| INSECURE_LAN | off | **testing only.** 1 lets devices on the same private network log in without https. Passwords can then be read on that network, so use throwaway ones. Never on a server that is on the internet |
| FREE_CHAT | off | 1 lets room hosts allow typed messages for LAN or self-hosted play with public multiplayer off |
| KEEP_REPLAYS | 2000 | stored matches, about 10 to 100 kB each |
| SOLO | off | 1 switches on `/api/solo`, ranked matches against AI drivers checked by the server |
| TLS_CERT, TLS_KEY | none | https without a proxy |

Commands: `npm test`, `node test/chrome.mjs match | shots | join | void | public` (a real browser; needs Chrome and the app's puppeteer-core), `npm run fonts` (fetch the page's fonts for offline use, after a font change), `npm run bundle`, `npm run replay -- data/replays/ID.json.gz`, `npm run admin` (lists what it can), `npm run capacity`, `npm run share`. A ban ends the visit within seconds on a public server, elsewhere it counts from the next connection on. `kill -USR2` lets the running matches end, then stops.

## How it works
- **Authoritative.** Each match is one simulation at 240 steps per second in a worker thread. Browsers send only stick positions, limited in range and rate. Scores, fouls and ratings come from the server.
- **Versions.** Page and server compare the number of their language (`src/net/wire.js`). A page with another version of the game can take part, because the server plays the match.
- **AUTO.** Every driver has a choice of his own in the profile (`auto`): `drive`, the default, or a routine. The server keeps none of it: the page sends it with every visit, and what the server does not know counts as `drive`. An AI driver that takes a seat over runs a routine, also in the middle of AUTO. In stored matches from before 26 December 2026 an empty `auto` means `preloads-leave`, as it did then.
- **Replays.** Seed, robots and every input with its step number. `npm run replay` plays it again and compares the final state, on the same version.
- **Start.** When every driver has the field up, the server sends the seconds left and all screens count down together. After 45 s it starts without the ones still loading; a ranked match is called off instead and nobody loses points except the one who was missing.
- **Chilicola v2.** The server gives players a cut version of its data file, the same cut as `src/redact.py`. The file on disk is not cut, but `npm run bundle` writes the cut one.
- **Leaving.** A silent robot stops after 0.6 s. The seat is held for 30 s, also after a page reload. A page that hears nothing from the server for about 6 s drops the line and connects again by itself. Then an AI driver takes over; in unrated matches a driver who comes back while the match still runs gets the robot back by themselves (not after Leave). A pause ends when the host goes, and the next host has Pause, Resume and End.
- **Rooms.** Code or public list, 1v1 or 2v2, match or practice, robot rules (any, starter bots, all the same), HIVE balance, fouls on or off, AI drivers, pause, mute for everyone, remove.
- **Quick play.** Unrated. AI drivers fill empty seats after 20 s. A rematch needs all votes, or two votes when 40 s are over.
- **Ranked.** 1v1 and 2v2, alone or as a duo. Official HIVE balance, fouls on, no AI at the start, no pause. Everybody has 15 s to accept and 45 s to load. Whoever loses the connection while loading gets 30 s from then on, at most a minute more in all. On a public server a lobby of one can choose Either: it searches 1v1 and 2v2 at once. Spectators see it 5 s late.
- **Rating and ranks.** Glicko-2 (`src/ranked/rating.js`, shared with the page) behind points and ranks (`src/ranked/points.js`), one per size, plus one per robot. In 2v2 the expected result comes from the team averages, and each driver counts as half of the team. Rules: docs/RANKED_ONLINE.md.
- **Limit.** A match that begins has its share of the processor until its end. When nothing is left, people wait in the search and are told so.
- **Search.** In one queue or in several at once. Starts at about 90 rating points either way (more while a rating is uncertain) and grows by 6 points a second; after 2 minutes everybody is near enough, so two people who search the same always meet. The nearest level goes first. A duo counts as 40 points stronger (estimate).
- **Not accepting, not loading, leaving:** ranked closes for 1, 5, 15, then 30 minutes; a day without it forgets. Leaving a running match is always a loss, except when everybody loses the connection at once (docs/RANKED_ONLINE.md, "Everybody gone at once"). A partner left alone loses half as much. If a whole ALLIANCE leaves, the others win.
- **RED CARD.** A loss for that driver, whatever the score; the partner keeps the result. Rules: docs/RANKED_ONLINE.md.
- **Seasons.** From 1 September to 31 August, named like FTC's: 2026-2027. They change by themselves: ratings move a quarter of the way back to 1500, and everyone starts again in Bronze. A database from before (seasons of ten weeks, six ranks) is taken along at the first start.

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

### Public multiplayer pilot

Start locally with `PUBLIC_MULTIPLAYER=1 npm start` from `server/`. The game opens in the lobby. Choose **Solo** in the top bar to drive without an account, or log in to try multiplayer in separate browser profiles. How it works is under [Accounts, lobby and friends](#accounts-lobby-and-friends). The server serves both the game and its WebSocket.

For a fresh public Ubuntu host, use the [deployment walkthrough](RANKED_ONLINE.md#setting-up-the-free-machine-step-by-step) and run the setup command with `sudo env PUBLIC_MULTIPLAYER=1 bash scrimyard/server/deploy/setup.sh`. On an existing host, set `PUBLIC_MULTIPLAYER=1` in `/etc/scrimyard/server.env`. This keeps driver data in `/var/lib/scrimyard` and uses `PUBLIC_URL` for the invite QR destination. Keep Caddy and the game on the same public hostname.

- Check `/healthz`, then complete private, Quick Play, and Ranked matches on the hosted page from different networks. Confirm storage survives a restart and a copied invite works in a fresh browser.
- Set the first ranked session with `npm run admin -- night "Sat 20:00 +07:00 120"` using the deployed server's data directory. Replace the example with the pilot team's agreed time.
- After the pilot, point the public **Play the open beta** link at the hosted game. Leave the static site's `online.json` ranked address empty when using the hosted game as the single online entry. Players' browser keys are scoped to the site they use.

## Accounts, lobby and friends
Only with `PUBLIC_MULTIPLAYER=1`. A classroom server without it keeps drivers without a password, and rooms.
- **Accounts** (`lib/accounts.js`). Username (3 to 16 of `A-Z a-z 0-9 _`, unique in any case) and password (8 or more, scrypt). No email. A device stays logged in through its key, which is new after every login; changing the password logs out all others. Eight wrong passwords in 15 minutes from one address close the login for that name there, sixty close it for that address (a whole school may share one), and 200 from everywhere close the name. Passwords are only taken over https, or on this computer: a proxy has to send `X-Forwarded-Proto`, as Caddy does, and needs `TRUST_PROXY=1` when it runs on another machine. A driver from before keeps ranks when its browser signs up.
- **Forgotten password:** `npm run admin -- reset USERNAME` prints a new one, which has to be changed at the next login. A page that is open is logged out within seconds. Make sure who is asking. All commands take a plain username.
- **Lobby** (`lib/lobby.js`). Everybody online stands in one lobby of up to four, with a code. The leader picks Ranked, Quick Play or Private; the others press Ready. Any change clears Ready and ends a search, except a new leader. Everybody else who searched reads why and what to press now (`lib/stopped.js`), also while they practise or when they come back after a broken connection. While a found match waits for Accept nothing can change, and nobody can leave the lobby. After the match everybody is back in the same lobby. A lost place is held for 30 s. After that the lead passes on, and the lobby with its code is kept for whoever is away for 15 minutes (`lib/kept.js`), also when nobody is in it: a friend with the link waits there and reads who is away, and the owner gets the same lobby back. The same goes for an empty lobby whose owner went to a friend; its code then leads to that friend's lobby, unless that one is invite only. Leaving a lobby with others in it, being removed or logging out keeps nothing, and “New code” ends all old codes that lead there. Lobbies are not stored, so a restart ends them. A private match ends after 20 minutes and a pause after 3, and the last free field is kept for Ranked and Quick Play.
- **Friends.** Up to 100; only they see who is online. They can join unless the lobby is invite only. An invitation (`lib/invites.js`) waits 60 s for an answer. Somebody who plays Solo sees it on the field and can answer until a minute after the match, for ten minutes at most; in a match on the server it comes when the match is over. Whoever invited hears if it was declined or not answered.
- **Tests:** `test/lobby.test.mjs`; `node test/lobby-ui.mjs` plays all of it with four real browsers and leaves screenshots in `/tmp/lobbyui`.

## Backups
When there are accounts and they cannot be opened, the server does not start: an empty database instead would make every account look gone and every username free to take. It says one sentence that names the file and what to do. On a rented machine `sudo journalctl -u scrimyard -n 50` shows it, and the server keeps trying every few seconds.

The server copies the database once a day to the folder `backups` in the data folder (`server/data/backups`, on a rented machine `/var/lib/scrimyard/backups`) and keeps the newest 14 (`KEEP_BACKUPS`). The daily files are called `scrimyard-DATE.db`, the ones from `npm run admin -- backup` are called `by-hand-DATE.db`. They lie on the same disk as the database, so fetch one now and then.

To put a backup back:
1. Stop the server (`sudo systemctl stop scrimyard`, or Ctrl+C).
2. In the data folder, move `scrimyard.db` and, if they are there, `scrimyard.db-wal` and `scrimyard.db-shm` into another folder. Keep them: somebody may still get data out of them.
3. Copy the newest good backup into the data folder and name it `scrimyard.db`. On a rented machine then run `sudo chown scrimyard:scrimyard /var/lib/scrimyard/scrimyard.db`.
4. Start the server (`sudo systemctl start scrimyard`, or `npm start`). What happened after the day of the backup is gone.

A backup that ends in `.jsonl` (from an older Node.js) is named `scrimyard.jsonl` in step 3. With Node.js 22.13 or newer the server moves it into a new database when it starts.

The server also does not start when `scrimyard.db` is missing or empty but the folder `backups` holds copies. To start with no accounts on purpose, move the folder `backups` away.

## Moderation and privacy
- Many players are minors. Quick phrases are the default, typed chat has to be switched on twice (server and room). Names pass a small word filter, which misses things.
- Players can report a name, messages or play. Reports only land in the database: **somebody has to read them** (`npm run admin -- reports`). Players can mute each other: the server still delivers the messages, and the page of the one who muted covers them until they are tapped. A mute changes nothing else (friends, requests, invitations, lobbies, partners), and the other person is not told. "Mute for everyone" is the host's and stops the messages for the whole room. The server does not keep chat.
- Stored per driver: random id, chosen name and number, optional region, country and FTC team, muted players (in the table `blocks`, from when a mute was a block), a hash of the device key, a scrypt hash of the password (on a server without accounts an optional passphrase), friends, ratings, matches, replays with stick inputs, times. No email address, no real name. Network addresses are used in memory for limits and are not written down; your host may log them.
- A driver can delete themselves on the Driver tab. Old matches then stay without the name. Replay files hold no names.
- Before a public launch: the list for an adult in docs/RANKED_ONLINE.md.
- The device key is the login. On plain `http` somebody on the same Wi-Fi could read it, so do not reuse a passphrase from elsewhere.

**Tests on a busy machine:** `test/ws.test.mjs` waits for things to happen, not for times, and judges accuracy only roughly. The exact numbers are in `../test/net-feel.test.mjs`, which has a clock of its own.

## Limits
- A modified page can still aim or drive by itself. The server only guarantees that the physics and the score are real.
- One process, one machine. No tournaments, friends list or skill-based AI yet.
- A page on another host reaches a server only through the address in `online.json` (docs/RANKED_ONLINE.md).
