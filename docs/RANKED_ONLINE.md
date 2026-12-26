# Ranked against people
Press Play, the server looks for people near your level, everybody accepts, one full match, your rank goes up or down. 1v1, 2v2 or whichever comes first, alone or as a party of two. The mode against AI drivers is called **Climb** now (docs/RANKED.md); its ratings on the device stay as they were.

The public page finds the server through one address in `online.json`. **Empty address: the entry says "Soon", and nothing else changes.** Nothing is deployed yet.

| file | what |
|---|---|
| online.json | the address of the server. Can be changed on GitHub without publishing a version |
| src/net/where.js, wire.js | reads it, asks the server how it is; the version of the language both speak |
| src/net/wsSession.js | the connection: search, offer, match, reconnect |
| src/ranked/points.js | ranks, progress, seasons, rewards, reasons. Used by the server too |
| src/ui/online/career.js, server/lib/career.js | the Career page and "How ranks work"; its numbers |
| src/ui/live.js | the entry on the Compete page |
| src/ui/online/hub.js, search.js, after.js, kit.js, emblem.js | the pages; the search that goes on while you practise, match found, who plays; after the match; cards; emblems |
| server/lib/hub.js, matchmaker.js, pool.js, pulse.js, outage.js | people and ratings; queues and waiting times; threads and the limit; busy hours and ranked nights; when the line fails |
| server/capacity.mjs, share.mjs, bundle.mjs, admin.mjs, deploy/ | measuring a computer; tunnel; folder for a USB stick; looking after it; setup of a rented machine |

## Rules
After Fortnite's Ranked, as it is in December 2026. What we read and where we differ is below.
- **Ranks:** Bronze, Silver, Gold, Platinum, Diamond, Elite, Champion, with divisions I, II, III each (III is the highest), then Royal, which has no divisions. 1v1 and 2v2 have a rank each.
- **Start:** no placement matches. A season starts unranked, the first match shows the rank, and everyone starts from Bronze I.
- **Progress:** a division is 100 %. What is over 100 counts in the next division, what is under 0 comes off the one before. No cushions, no shields.

| what | progress |
|---|---|
| win / loss / tie | +20 / −20 / 0 |
| opponents above or below your rank | up to +12 or −12, win or lose: 5 % for every division between their rating and your rank |
| score | a clear win up to +6, a close loss up to +6 back |

- **Every per cent is explained** after the match and in the match list (`why` in points.js), and the sum of the lines is what you got.
- **Rank protection:** a loss in the first ranked match of the day (UTC, per size) costs nothing. Leaving is not protected.
- **Elite floor:** whoever reached Elite stays there or higher until the season ends. Champion and Royal can be lost.
- **Hidden behind it** is a Glicko-2 rating. It finds the opponents and carries over to the next season. 150 rating points are one rank, 1500 is the start of Platinum. Because opponents have about your rating, "opponents above your rank" pulls the rank to where the rating is. Simulated with 60 drivers for ten days, a true strength and a rank correlate 0.98, spread from Bronze to Champion; after two and a half days 0.84, because everybody is still climbing.
- **Season:** from 1 September to 31 August, like FTC's, named like it: this one is **2026-2027**. It changes by itself. The rating moves a quarter to the middle, everybody starts in Bronze, and the final rank and peak of every season stay on the Career page.
- **The Career page** (career.js, server/lib/career.js): rank, peak, stats and the robot driven most, for each season and size. Stats are counted from the stored matches.
- **Leaving** is a loss and 10 % on top, 30 % in all; ranked closes for 1, 5, 15, 30 minutes. A broken connection has 30 s. A partner who was left alone loses half. Whoever comes back later reads at once that it cost them the match, and gets the result.
- **Everybody gone at once:** then nobody left. The match does not count: no progress, no rating, no pause from Ranked, and everybody reads why when they are back. The exact rule is in the next section.
- **RED CARD** (10.6.1): the team is DISQUALIFIED, so its driver loses, whatever the score, and gets no per cents for a close score. In 2v2 the partner keeps the result of the ALLIANCE, and so do the opponents. When nobody of an ALLIANCE is left (RED CARD, or left the match), the other side wins, without per cents for a clear score unless it was ahead. Nobody left on both sides: a tie, but whoever left still loses. The same in Quick Play and Private, only without ranks. AI drivers count as partners there. `winnerOf` and `scoreOf` in src/shared/verdict.js decide it for the server and the page.
- **Uneven matches:** after two minutes of waiting anybody can meet anybody, so the expected result of an uneven match counts less, for the winners and for the losers. What counts is the lead in *proven* rating: rating less twice its uncertainty (`proven`, `fairWeight` in points.js). In full up to 400 points of lead, half at 500, nothing from 600. An upset always counts in full. A new account stands at 800, whoever drives it, so a row of throwaway accounts lifts nobody, whether they lose or leave. Two new drivers against each other count in full.
- **The same people again** within a day: matches count fully while results go both ways. Whoever has won 5 more than they lost against exactly these people, or lost 5 more than they won, gets a tenth of the progress and of the rating change, until it is closer. Decided before the match, whatever its result is. A small crowd meets often, and that is fine; trading wins is one-sided and should not pay. In 2v2 everybody has a count of their own, because partners change. Two people who win in turn cannot be told from two equal drivers: they end where two equal drivers end, at the rank of their rating.
- **Mute:** the phrases of that driver are covered in your chat until you tap them, and do not pop up over the match. It has no influence on who plays with or against whom.
- **Nobody there?** Then the game says so. There are no AI drivers in ranked, neither hidden nor marked, and no match against one gives points: AI drivers have a scale of their own, and points from them would turn the ranking into a list of who has most time. What the wait offers instead: practice or a match against AI drivers of your level, both without any count. A found match interrupts them.

## Everybody gone at once
In code: server/lib/outage.js, tests: server/test/outage.test.mjs. It is for a line or a server that fails, and nobody may be able to use it alone to get out of a match that goes badly.

1. **At once** means: every driver of the match who had not left before lost the connection within 12 s. (The server asks every 8 s who is still there, so one failure is seen up to 8 s apart.)
2. **And nobody comes back for 30 s.** Then the match is off. When the first one is back earlier, the match goes on, and the 30 s of the others begin at that moment. When the match ends by its clock before that, its score counts.
3. **And one driver or one ALLIANCE cannot have done it.** The server compares the networks (addresses):

| who shares a network | the match |
|---|---|
| each ALLIANCE has a driver on a network that no opponent uses (1v1: two different networks) | does not count |
| otherwise, and somebody else stayed connected to the server all the time | the server was fine, so all of them left: 30 % and the pause |
| otherwise, and people on other networks were cut off in the same moment | does not count |
| otherwise, and there is nobody else to compare with | does not count, but only once in 24 hours for each driver; after that all of them left |

- *One driver, or one ALLIANCE, pulls the plug:* the others are still there, so it stays leaving.
- *Two opponents in one school whose Wi-Fi fails:* if others play on, both lose 30 %. That is hard, but the server cannot see who touched the router, and otherwise whoever sits next to it could wipe out every match they are losing.
- *Two friends do it on purpose:* possible from two networks, and it brings nothing. The winner gives up as much as the loser saves, as if they had not played.
- *A server in the same Wi-Fi as the players* sees every device as a network of its own. If that Wi-Fi fails, matches do not count.

**The server stands still** (computer asleep, process stuck): time in which it stood still is not counted as time that somebody was away. After 30 s or more every running ranked match is off, and nobody left. A server that *ends* (crash, power cut) forgets the running matches; ranks stay as they were.

The messages for people who are away are kept for a day in memory; a restart forgets them.

## What we took from Fortnite, and what not
Read on 25 December 2026. Epic's own pages refused automatic reading, so this rests on guides that quote them: [Unplayed](https://unplayed.gg/blog/fortnite-ranked-ranks), [GameTree](https://gametree.me/blog/fortnite-ranks/), [Dexerto on rank protection](https://www.dexerto.com/fortnite/what-does-rank-protected-mean-in-fortnite-2641055/). Epic publishes which things count, not how much: **the numbers above are ours.**

| | Fortnite | here |
|---|---|---|
| Ranks | Bronze to Champion with three divisions each, Unreal on top | the same; the top is Royal, because Unreal is Epic's name. Emblems are our own |
| What you see | a bar in per cent | the same |
| What counts | placement, eliminations, opponents' skill, damage dealt against taken, how late in the match | win or loss, opponents' skill, the score of both sides |
| Falling | yes, also out of Unreal since December 2026; not below Elite (guides agree, not confirmed by Epic) | the same |
| First match of the day | protected | the same |
| New season | December 2026: everybody back to Bronze, skill rating stays | the same |
| Season | some months | a year, like FTC |

## What we took from others before, and what not
Read on 23 December 2026: Riot's pages on [rank rating](https://support.riotgames.com/en-us/valorant/gameplay/rank-rating-rr-for-iron-through-ascendant-ranks), [competitive](https://support.riotgames.com/en-us/valorant/gameplay/valorant-competitive-mode-faq) and [penalties](https://support.riotgames.com/en-us/valorant/penalties/penalties-and-bans-faq); for FRSim a [thread on Chief Delphi](https://www.chiefdelphi.com/t/for-you-which-is-the-best-simulator/526300), a [scouting site](https://firstpickranking.vercel.app/) and [another](https://github.com/SRPowerBoy/Frcscout). FRSim's own page does not allow automatic reading, so what its screens look like is not described here.

| | Valorant | FRSim | here |
|---|---|---|---|
| Visible number | 100 points per division, hidden rating behind | ladders for 1v1, 2v2, 3v3, reset by season; fans compute ratings of their own | 100 % per division, hidden rating behind; 1v1 and 2v2 |
| Placement | 5 matches, start in the middle of the division, capped | not found | none any more |
| Falling | only from 0 points, two shields in a new rank | not found | as in Fortnite, see above |
| How good you were in a match | counts a little | no | only the score of both sides, a little. The single driver is hard to measure fairly when a robot defends or feeds |
| Party | 2, 3 or 5, limits on the difference in rank | not found | 2, no limits: with few people limits would mean nobody plays. The team is rated by its average |
| Entry | account level 20 | not found | none. A new driver's rating is unsure, so beating or losing to one moves you less |
| Leaving | 6 to 24 points, then longer bans | not found | 10 % on top, closed 1 to 30 minutes |
| What players say | long waits, uneven teams, people who start again to beat beginners | "you can find a match 24/7" is the first thing they praise | so the empty queue is the thing to solve |

**With few players the clock matters more than the rules.** Simulated on the real server code (`node server/test/crowd.mjs`), 1v1 and 2v2, every driver online for an hour, about eight hours apart, giving up after ten minutes:

| drivers | matches | searches that ended without a match |
|---|---|---|
| 8, three days | 9 | 69 of 87 |
| 20, three days | 100 | 171 of 379 |
| 60, one day | 735 | 57 of 1807 |
| **8, all online for the same two hours** | **84** | **0 of 202** |

So the page shows the next **ranked night** in everybody's own time (`npm run admin -- night "Sat 20:00 +07:00 120"`), or the hour of the week in which most people searched. Start with one fixed evening a week.

## Who decides: three designs
| | server plays the match (built) | a player's browser plays it, a service only pairs and rates | both, checked by playing the inputs again |
|---|---|---|---|
| Work for us | 0.1 to 0.2 of a core per match while it runs | none | the same again: checking a match **is** simulating it. Cheaper only when few are checked |
| Needs | one small machine that is always on | free service (for example Cloudflare Durable Objects: 100,000 requests a day free; 100 matches a day need about 2,000) | that service and a machine, or other players' browsers as checkers |
| A cheating host can | not be: nobody hosts | write any result, see and stop the other's inputs, play without delay | not invent a score. Still: play without delay, hold back or drop the other's inputs and call it a bad line, end a match that goes wrong and blame the line, let a program drive |
| Bad lines | both have the delay to the server | host 0 ms, guest the full delay: unfair by design. Some routers let no direct connection through, then no match | the same |
| Privacy | nobody sees anybody's network address | **strangers see each other's network address**, which shows town or region. Many players are minors | the same |
| Page closed, phone asleep | seat held 30 s | host gone = match gone | the same |

**Recommendation: the server plays every match.** Between strangers the second and third designs give away network addresses of minors and need a second system to find out who broke a match off. Rooms between browsers (docs/FRIENDS.md) stay right for people who know each other. The deterministic simulation still pays off: every match is stored as its inputs, and `npm run replay` proves a result later.

**Delay.** Where the opponent sits does not matter, only the way to the server. Average round trip in ms ([WonderNetwork](https://wondernetwork.com/pings), read on 23 December 2026):

| server in | Hanoi | Los Angeles | New York | Frankfurt |
|---|---|---|---|---|
| Singapore | 55 | 178 | not read | not read |
| Los Angeles | 202 | 0 | 66 | 154 |
| Hanoi (a laptop at home) | 0 | 202 | 253 | 188 |

Your own robot answers at once anyway, because the page predicts it; delay shows when two robots push or want the same ball. Both are shown their delay before the match. Most FTC teams are in the USA, so the west coast is the best compromise once people outside Vietnam play. For a start among friends in Vietnam: Singapore.

## How many matches does a computer carry?
`npm run capacity` in `server/` (5 minutes, `-- --quick` for 2) plays real matches over real connections and measures the processor time of the server per second of match, so other programs on the computer disturb it little. Then it tries the resulting number for a minute. The result lies in `data/capacity.json`, and the server keeps to it: `MAX_MATCHES` sets the number by hand.

| Intel Xeon 2.1 GHz, 2 shared cores, 23 December 2026 | per match | on two cores, 40 % spare |
|---|---|---|
| 1v1 | 0.08 to 0.10 of a core | 11 to 14 |
| 2v2 | 0.14 to 0.19 of a core | **6 to 8** |

The older figure in SERVER.md, 0.88 of a core for three 1v1, was too high: it was the time on the clock of a thread that had to share its core with six simulated players in the same process. The range comes from four runs while other programs used 1 to 1.6 of the 2 cores. **The try at the full number has not passed yet:** with a whole core taken by others, six 2v2 lost 12 % of their time. It has to be repeated on a quiet computer; the setup below does that by itself on the rented machine, and lowers the number if a match falls behind.

**When all fields are taken** nobody is called to a match. The people who search read how many matches the server plays at a time and how many wait before them, and keep their place. A thread that falls behind takes no new match. So a crowded server makes people wait; it does not make matches slow.

## Can people host on their own laptops? Three ways
| | what it is good for | what to know |
|---|---|---|
| **1. A player's own browser** plays the match (rooms with friends, docs/FRIENDS.md) | friends | free, nothing to start. Not for ranked: see "Who decides" |
| **2. Your laptop with a tunnel:** `npm run share` | an evening with friends in other places, a first test of ranked with 5 to 20 people | prints an address that serves the whole game. Works while the lid is open. Nothing to change in the router |
| **3. Your laptop in one Wi-Fi:** the folder with the double click | team practice, a classroom, a small tournament, no internet needed | scan the code and play |

**Way 2, in detail.** Install Node.js and `cloudflared`, `npm install` once, `npm run share`, send the address. Cloudflare says these tunnels are [for testing and development only](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/), at most 200 requests at once, and the address is new every time. So it cannot be the address in `online.json`, and it is no permanent home for ranked. A steady address needs a domain of your own at Cloudflare (a free one for a year comes with some student offers) and a named tunnel. The other free tunnels fit worse: ngrok's free plan ends at 1 GB a month, about 20 hours of one driver.
- *Risk:* visitors reach only this one program, as your user. It listens on this computer alone, reads only the game's own folders and writes only its data folder. A mistake in it or in Node.js would still be a mistake on your own computer, with your files on it. So: only for an evening, close it afterwards, keep Node.js up to date, never on a school computer without permission.
- *Laptop off, asleep or without Wi-Fi:* everybody is thrown out, running matches are lost, ranks stay in the file on the laptop. Nobody can play until it is on again. That is why it is not enough for a public ranked mode.
- *How many matches:* 40 % spare on 20 cores would be 60 to 80 2v2 by the numbers above, not measured there. The upload of the Wi-Fi ends first: up to 17 kB/s and driver, so 10 Mbit/s carry about 70 drivers.

**Way 3, in detail.** `npm run bundle -- --node win-x64` makes a folder that needs nothing installed (49 MB as a zip with Node.js for Windows inside; `darwin-arm64` and `darwin-x64` for Macs, or all of them). Copy it to a USB stick. On the host: double-click `start-windows.bat` or `start-mac.command`; the page with the big code opens by itself, everybody scans it. The folder has a `READ ME FIRST.txt` in eight lines. Without `--node` the file asks for Node.js and opens its page. One single program file was looked at and left out: it would be bigger, and Windows and macOS warn just as much about an unknown program as about these.
- Windows and macOS warn once about a file from another computer; the text file says what to press.
- School Wi-Fi often keeps devices apart. The hotspot of a phone works and needs no mobile data.
- Ranks of a laptop are its own. They do not mix with those of a public server.
- Tried here: the folder started by its script on Linux, with and without Node.js of its own, the page with the code, the whole game over it. **Not tried: a double click on a real Windows PC or Mac, real phones.** First thing to do with the laptop.

## Where can the server live? (prices read on 23 December 2026, before tax)
It needs one machine that is always on, with a real processor, WebSockets and a disk.

| | cost | carries (2v2, estimated from the numbers above) | catches |
|---|---|---|---|
| **[Oracle Cloud Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm)**, 2 Arm cores | 0 | about 6 to 8 (measured by the setup) | card needed, no prepaid or virtual one; the region is chosen once, for good; "out of capacity" can last days; a machine that is idle for a week may be taken back; free limits were halved in June 2026 without notice |
| [DigitalOcean](https://www.digitalocean.com/pricing/droplets), 1 shared core, 2 GB | $12 a month | about 3 | from 18, or with the permission your law asks for |
| the same, 2 shared cores | $18 | about 6 to 8 | |
| [Fly.io](https://docs.fly.io/about/pricing), 2 shared cores, 2 GB | $13 | few: shared cores are slowed down | |
| Hetzner, 2 cores, 4 GB, only Germany and Finland | about €6 | about 6 to 8 | far from Vietnam and the USA |
| [Render](https://render.com/docs/free) free | 0 | none | sleeps after 15 minutes, no disk, a small part of a core |
| Google Cloud free machine | 0 | 1 at most | a quarter of a core, 1 GB traffic a month |
| Heroku through GitHub's student offer | 0 | few | no disk that lasts: ranks would be gone every day |

**Recommendation:** Oracle's free machine now, because it costs nothing and carries more than the first months need. Keep two doors open: the daily copy of the ratings (below), and the $18 machine, on which the same script runs, for the day when Oracle takes the machine back or the fields are always full. Region: **Singapore** while most players are in Vietnam and its neighbours; **San Jose or Phoenix** if you expect mainly teams from the USA. It cannot be changed later without a new account, and only one account per person is allowed.

About the idle rule: Oracle calls a machine idle when for seven days processor (95 % of the time), network **and** memory all stay under 20 %. A game server in a quiet week is exactly that. What helps honestly: ask for only 2 GB of memory in step 4. The server, Caddy and Ubuntu use roughly 350 to 450 MB of it, so memory is near or above the line. That is no guarantee. Somebody has to read the mails that Oracle sends to the account. Do not run a program that only burns processor time to look busy.

## Setting up the free machine, step by step
**An adult has to do steps 1 and 2** and stays the owner of the account: it is a contract, and it needs a card and a real address. The rest is for you. Time: an evening, plus waiting if the region is full.

1. *(adult)* Open oracle.com/cloud/free, "Start for free". Real name, real address, "Individual". Choose the **home region** with care (above).
2. *(adult)* Card: a credit card or a debit card that works without PIN. Oracle blocks a small sum for some days and gives it back. Do **not** press "Upgrade" to pay-as-you-go: as long as nobody upgrades, the card is only a proof of who you are. Switch on the second factor for the login.
3. Menu, **Networking, Virtual cloud networks, Start VCN Wizard**, "Create VCN with Internet Connectivity". Name it, next, create.
4. Menu, **Compute, Instances, Create instance.** Image: **Canonical Ubuntu 24.04** (the one for aarch64). Shape: **Ampere, VM.Standard.A1.Flex, 2 OCPU, 2 GB**. Network: the one from step 3, public subnet, "Assign a public IPv4 address". SSH keys: "Generate a key pair for me", **save the private key**: there is no second chance. Create. "Out of host capacity": another availability domain, or try again at another time of day; it can take days.
5. Write down the **public IP address** of the machine.
6. Open the doors: Menu, Networking, your network, its public subnet, **Default Security List, Add Ingress Rules**: source `0.0.0.0/0`, protocol TCP, destination port `80`. The same again for `443`.
7. A free name: duckdns.org, sign in with GitHub, type a name (for example `scrimyard`), "add domain". Put the IP address from step 5 into its field. Keep the page open: the **token** at the top is a password.
8. On your computer open a terminal (Windows: PowerShell) in the folder with the key: `ssh -i THE-KEY.key ubuntu@THE-IP`. Answer `yes`. Mac says the key is too open: `chmod 400 THE-KEY.key` first.
9. Type these two lines. The script asks for the name (`scrimyard.duckdns.org`) and the token, works for about ten minutes and says what it does:
   ```
   git clone https://github.com/n0tbond-tpham27/scrimyard.git
   sudo bash scrimyard/server/deploy/setup.sh
   ```
10. It ends with `https://... is running`. Open that address with `/healthz` behind it: it says `ok`.
11. For a public release with the lobby (Ranked, Quick Play and Private) on one hostname, follow the [public multiplayer pilot](SERVER.md#public-multiplayer-pilot). For a standalone Ranked connection from the static site, on GitHub open `online.json` in the game's repository, press the pencil, write the address between the quotes after `"server"`, commit. A minute later "Soon" is gone from the Compete page. To take ranked away again, empty the quotes.
12. Play a match with a friend. Then set the first ranked night (below) and tell people.

When something goes wrong, run the script again; it repairs and keeps the data. `sudo journalctl -u scrimyard -n 50` shows what the server said.

## Looking after it
Log in as in step 8, then `cd /opt/scrimyard/server` and `sudo -u scrimyard env DATA_DIR=/var/lib/scrimyard npm run -s admin -- COMMAND`. Without a command it lists all.
- **Every few days:** `reports`. Then `show "Name#1234"`: ranks, last matches, whether both sides came from one network. `rename`, `ban`, and after a ban for cheating `refund`, which gives the points back to those who lost.
- **A parent asks for deletion:** `delete "Name#1234"`.
- **Ranked night:** `night "Sat 20:00 +07:00 120"`. The game shows it to everybody in their own time.
- **Backups:** the server writes one a day to `/var/lib/scrimyard/backups` and keeps 14. They lie on the same machine, so fetch one every week, on your computer: `ssh -i THE-KEY.key ubuntu@THE-IP "sudo cat /var/lib/scrimyard/backups/scrimyard-2026-12-26.db" > scrimyard.db`. To put it back: stop the server, copy it to `/var/lib/scrimyard/scrimyard.db`, delete the files ending in `-wal` and `-shm`, run `sudo chown scrimyard:scrimyard /var/lib/scrimyard/scrimyard.db`, start. Step by step: [Backups](SERVER.md#backups).
- **Limits against floods:** 60 connections and 120 attempts a minute per address, 500 people in all, messages counted per connection, small messages only, other websites are refused. A real attack on the line is Oracle's to stop; the game itself goes on without the server.

## Versions
- Page and server compare the number of their **language** (`WIRE`), not of the game. The server plays the match, so a page that is a little older or newer takes part; when the physics differ, the page says that the robot may twitch for some minutes.
- **Publishing a new version of the site cuts nobody off.** The server looks at the repository every five minutes. When game or server changed, it starts no new matches, lets the running ones end, restarts (some seconds) and the pages connect again and go on searching. A version that does not start is thrown away, and the old one runs on; `journalctl -u scrimyard` says so.
- Changed the language on purpose? Count `WIRE` up. Pages newer than the server wait for it by themselves, older ones ask for a reload. If the server can still speak the old language, leave `WIRE_MIN`.
- `WIRE` 4 (26 December 2026): AUTO can be driven by hand (`auto: 'drive'` in the profile, the default). A server from before does not know the word and would let the robot stand still for 30 s, while the page shows it driving. So a new page waits until the server is updated. `WIRE_MIN` is 4 too, because an older page would show the messages of muted players. The number of the simulation (`SIM`) stays too, old matches play again as they were driven.
- `tools/publish.mjs` writes the number of the simulation into the page (`server/simid.mjs`).

## What is kept, and what an adult must do before a public launch
Kept: random id, chosen name, optional team number, country and part of the world, a hash of the key in the browser, optional passphrase (scrypt), ratings, matches, stick inputs, reports, muted players. Not kept: network addresses, mail, birthdays, chat. Unused drivers go after 400 days (`KEEP_DAYS`), backups after 14 days.

1. Decide whether children under 13 may play. The game asks once for "13 or older, or a parent or teacher said yes" and stores no age. In the USA the children's privacy rule [in force since April 2026](https://www.finnegan.com/en/insights/articles/coppas-amended-rule-is-now-in-full-effect-what-operators-need-to-know.html) asks for more when a service is aimed at under-13s; Vietnam has a personal data law of its own since January 2026. This text is no legal advice: ask somebody who knows, for example at school.
2. Be the owner of the cloud account, read its mails, and be named in the Privacy page with an address that is not public like a GitHub issue. Reports about people should not be public.
3. Read the Terms and Privacy pages once and say yes to them.
4. Agree who reads the reports, how often, and what leads to a ban.
5. Agree what happens when nobody has time any more: empty `online.json`, delete the machine.

## Tests
From `app/server`: `npm test` (38 tests, about 4 minutes on a quiet machine; the last whole run took 7 on a busy one). `node test/live.mjs play | shots | soon` is the page on one address and the server on another in a real Chrome; `node test/crowd.mjs 60 24` simulates a crowd.
| what | where |
|---|---|
| progress, promotion, protection, leaver, repeat, seasons, teams, muting, party, versions, draining, limit, nights, old database, 60 drivers for a day | ranked-online.test.mjs |
| real sockets, bad network, no-show, accounts, hostile messages, other websites refused | ws.test.mjs |
| tunnel (with a stand-in), folder for a USB stick | share.test.mjs |
| setup script in a fresh Ubuntu 24.04 (Docker): install, https and wss, refused website, update, broken update taken back | by hand, 23 December 2026, on Intel and on Arm (emulated). Node.js for Arm was put in by hand there, because its download broke off in the emulation; name and check sum were compared outside. Not tried: systemd starting it, the real certificate, duckdns, Oracle's firewall |
| Dockerfile: built and started | by hand, 23 December 2026 |
