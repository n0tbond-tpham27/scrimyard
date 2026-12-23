# Online with friends, browser to browser
Two to four people open the public page and drive in one match: nothing to install, no account, no server of ours. The host's browser runs the simulation, the others connect to it with WebRTC. It is the game of docs/MULTIPLAYER.md (`OnlineSession`, `HostLink`, `RemoteSim`) with another line underneath.

**Switched off until the owner agrees to the outside services:** `LIVE` in `src/net/p2p/services.js`. That file is the only place with outside addresses; the text before the first room and the Privacy page are made from it. Nobody is contacted before a player presses a button on the Online page (after a reload in a room the page goes back by itself).

| file | what |
|---|---|
| src/net/p2p/services.js | the list, the switch `LIVE`, `friendsOn()` |
| code.js | room codes, the two keys made from a code, `seal`/`open` |
| signal.js, nostr.js | short locked messages through all meeting points at once; signatures for Nostr (BIP-340, checked with its test vectors) |
| sdp.js | what two browsers must tell each other, in about 100 bytes; checked and written anew, the other side's text never reaches the browser |
| link.js | one connection: channel `sure` (JSON, in order) and `fast` (binary, not repeated), ping, limits |
| net.js | the star: `HostNet`, `GuestNet`, both with the surface of the `room` that session.js expects |
| session.js | `P2PSession`: names, bots in empty seats, remove, mute, seat kept for 30 s, bot takes over, host reload |
| ticker.js | clock for a hidden page |
| src/ui/online/friends.js, lobby.js, invite.js, awake.js | entry, door, link and QR code, running on while hidden |
| test/p2p.test.mjs, test/p2p/*, src/front/friends.mjs | tests, stand-ins for the services |

## How two browsers find each other
1. The code has eight signs of 28 (2^38 possibilities, no vowels). PBKDF2 (600,000 rounds) and HKDF make from it an address (32 hex signs) and an AES-GCM key. Trying all codes against one recorded message would keep a fast graphics card busy for about a year; a room lives for hours.
2. The host waits at its address on every meeting point. The guest collects its own network addresses (1.5 s at most), locks them and sends them there, again every 2.5 s. The host answers the same way. One message each way is enough.
3. The browsers connect. The guest shows a secret word of its tab (`sessionStorage`), the host makes the guest's label from it: the same tab gets the same seat back, also after a reload.
4. The guest leaves the meeting points. The host stays, so that people can come back.

By hand: the host's page makes an invitation (a link or QR code that holds its half), the friend's page answers with a code, the host pastes it. No meeting point is asked, only the STUN server.

## What the host checks
Sizes (2,000 letters, 80 bytes), rates (10 a second on `sure`, 130 on `fast`), types; what a guest says about himself is built anew field by field; labels are the host's own; whoever keeps flooding is thrown out. Guests cannot speak for others or for the host. Phrases travel as numbers, there is no typed text except the name, and names pass `shared/names.js` on every screen that shows them. Six people at most. Removing somebody bans their tab and closes the door to new people until the host opens it, because a new tab would be a new person.
A host with a changed page can still make up a match. That is why results of rooms count for nothing.

## When something breaks
| what | what happens |
|---|---|
| short break, phone locked, page reloaded | the guest connects anew (tries for 45 s); the seat waits 30 s, then a bot drives; whoever comes back later gets the robot back |
| the other page is busy, for example loading the field | the browsers still answer each other underneath, so the line is kept for 14 s |
| host's tab hidden | a worker gives the beat, the match goes on without a picture. A sleeping phone or laptop stops everything; after 30 s of silence the match ends |
| host's page reloaded | the match is lost, the room comes back with the same code, guests return by themselves |
| host closes the page | the match ends at once with the last score and says why |
| the networks do not let each other through | said plainly after about 11 s to one try and a second, with what helps: same Wi-Fi, a hotspot, the LAN server. There is no relay (TURN) |
| no meeting point answers | said plainly, "Without a meeting point" still works |
No handing over of a match to another computer: nobody else has the simulation or the connections.

## Why these services (read 23 December 2026)
| | for | against | |
|---|---|---|---|
| [PeerJS Cloud](https://peerjs.com/server/cloud) | made for this: a free meeting point for web pages; asks big users to run their own | one server | in |
| Nostr relays | many, independent; short-lived messages are part of the [protocol](https://github.com/nostr-protocol/nips/blob/master/01.md) | meant for social posts; few publish terms; any may turn us away | in, three |
| Public MQTT brokers | easy | for tests: HiveMQ ["not intended for private or production data"](https://www.hivemq.com/public-mqtt-broker/), EMQX for prototypes, [mosquitto](https://test.mosquitto.org/) "do not rely upon it" | out |
| Torrent trackers | small client | school networks block them, looks like file sharing | out |
| A library (Trystero, MIT) | does all this | 10 kB and more, contacts its own long list, no control over limits | out, written here |
| STUN: [Cloudflare](https://developers.cloudflare.com/realtime/turn/faq/) | "free and unlimited" in its documentation | | in |
| STUN: Google | common | no published terms found | out |
| TURN | would connect the strict networks too | needs an account and a small server for passwords; Cloudflare: 1,000 GB a month free | later, if the owner wants |

## Tests
`cd app; node --import ./test/loader.mjs --test test/p2p.test.mjs` (real simulation, a fake WebRTC, stand-ins for the services).
`CHROME_ARGS=--disable-features=WebRtcHideLocalIpsWithMdns APP=$PWD/app MODE=look,match,bad N=3 node src/front/shot.mjs src/front/friends.mjs` (real browsers, real WebRTC). `FF=1`: guest 1 is Firefox.
