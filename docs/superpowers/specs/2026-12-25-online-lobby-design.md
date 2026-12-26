# Online lobby, accounts and friends: design

Status: approved 25 December 2026, built. Phones always show the game sideways, so there is no separate portrait layout. Items marked **(call)** were decided by the builder, not by the owner.

## Intent
Online play should open into a lobby like Fortnite's: you and your friends stand side by side as robots, pick a mode, ready up, play, and come back to the same lobby. Today online play is a page of tabs and dropdowns, with no login, no friends and groups of at most two.

Most players will be in Asia, and Vietnam has to feel best.

## Decided by the owner
- A Fortnite-style lobby (reference: One Piece lobby screenshot, 25 December 2026).
- Join a lobby with an invite code. Add friends.
- Simple username and password. No online play without an account.
- Ranked: 1v1 or 2v2, points go up and down. Quick Play: 1v1 or 2v2, no rating. Private: the host decides.
- Everybody picks a robot in the lobby.
- Friends may join your lobby without asking.
- The cheapest sensible hosting. Server in Singapore. An adult opens the Oracle account later.

## Not in this version
Voice chat, typed chat, emotes, shop, battle pass, email, login through Google or Discord, lobbies above four, 3v3, public list of private games. No Fortnite artwork, fonts or names.

## Would make it a failure
- Losing a rank or an account.
- Friends being split up after every match.
- A lobby that is slow or unreadable on a phone.
- Breaking what works without a server: solo play, shared screen, classroom Wi-Fi.

## Approaches
| | trade-off |
|---|---|
| **A. Extend the Scrimyard server (chosen)** | Login, friends and lobbies beside the matches, codes and ratings it already has. One program, one database, one machine |
| B. Supabase or similar for login and friends | Password reset by mail for free, but a second system, a second copy of identity, and the game server is still needed |
| C. Matches in players' browsers | No server cost, but a host could cheat in Ranked and strangers would see each other's network addresses |

The owner left this choice to the builder: "whatever system you think is the most efficient and does not cost too much".

## Where it applies
Everything here is switched on by the existing `PUBLIC_MULTIPLAYER=1`. A classroom or laptop server without it keeps today's guest drivers and rooms **(call)**: a class should not need passwords for one afternoon.

## 1. Accounts
**Sign up:** username, password, password again, and the existing "13 or older, or a parent or teacher said yes" tick.
- Username: 3 to 16 characters, `A-Z a-z 0-9 _`, unique regardless of case, existing word filter applies. It is the name others see. **(call)** Plain letters keep it typable on every keyboard. No self-service renaming in this version.
- Password: 8 to 200 characters, no other rules **(call)**.

**Log in / out:** a device stays logged in through the random key the browser already keeps, of which the server stores only a hash. Logging out removes that key. Changing the password logs out all other devices. One active device per account, as today.

**Forgotten password:** there is no email, so the person running the server uses `npm run admin -- reset "username"`. It prints a temporary password and logs out every device; the player must choose a new one at the next login. The sign-up page says this.

**Existing guest drivers:** a browser with a guest key is asked once to choose a username and password. Account id, rank, matches and blocks stay.

**Security**
- Passwords are stored with scrypt and a salt per account, never logged. Hashing runs asynchronously so a login does not stall running matches; at most two run at once.
- One message for "no such user" and "wrong password", with equal work for both.
- Keep the existing limits: 8 attempts per 15 minutes per address and per username. A school shares one address, so successful logins do not count against it **(call)**.
- Before login a connection may only log in, sign up or claim a guest driver. Everything else is refused by the server, not just hidden by the page.
- Public play requires HTTPS, except on localhost.

## 2. Friends
- Send a request by username. The other accepts or declines. Two crossing requests become a friendship.
- List order: online first. States: online, in a lobby, searching, in a match, offline.
- Actions: Invite, Join, Remove, Block.
- Limits **(call)**: 100 friends, 50 open requests, 20 requests an hour.
- Blocking removes the friendship and stops requests and invites. The blocked person is not told.
- **Changed on 26 December 2026:** there is no Block any more. Players can mute each other instead: messages are covered until tapped, nothing else changes (docs/SERVER.md).
- Only friends see online status. Deleting an account removes its friendships.

## 3. The lobby
Everybody who is online is in exactly one lobby. After login that is your own.

**State:** four-letter code, leader, one to four members in order of arrival, mode, format, who is ready, "invite only" switch, private settings and teams.

**Getting in**
| way | open lobby | invite only |
|---|---|---|
| code or link | yes | yes |
| invitation from a member | yes | yes |
| Join in the friends list | yes, friends of any member | no |

- An invite link opened by somebody without an account goes through sign-up and then into that lobby.
- Invitations end after 60 seconds **(call)**; during Solo a minute after the match, ten minutes at most. An online match is never disturbed: the invitation comes after it. A full lobby says so.
- Joining a lobby whose members are in a match puts you in the lobby to wait. You cannot join another lobby during your own match.
- The leader can kick, hand over the lead and make a new code. A kicked player needs a new invitation.
- Leader gone: the member who has been there longest leads. A lost connection keeps the place for 30 seconds.
- Leaving puts you into a new lobby of your own.

**Modes and sizes**
| | 1v1 | 2v2 |
|---|---|---|
| Ranked | 1 person | 1 or 2; alone means the server finds a partner |
| Quick Play | 1 person | 1 or 2; AI drivers fill empty seats after 20 seconds |
| Private | 1 to 4; two play, the rest watch | 1 to 4, AI drivers in empty seats if the leader adds them |

A mode that does not fit is still visible with the reason, for example "Ranked 2v2 is for up to two".

**Ready:** members press Ready. The leader's button says Play and becomes active when everyone else is ready. Changing mode, format, private rules or members clears Ready. Anyone can cancel a search; that clears Ready for all.

**Private:** the leader chooses 1v1 or 2v2, places people in teams, adds AI drivers with a level, and sets the rules rooms already have (full match or practice, fouls, hive setting, robots any/starter/same). The existing leader controls during a match stay.

**Starting:** the lobby hands its members to the existing queue, or creates the existing kind of private room and starts it at once. Matches themselves do not change. The 15-second Accept in Ranked stays.

**Afterwards:** result screen, then the same lobby with nobody ready. The rematch vote for Ranked and Quick Play stays on the result screen. Someone who leaves a match early stays in the lobby but gets the existing penalty.

**Server restart:** lobbies are not stored. Members reconnect into their own lobbies; accounts, friends and ratings are stored. The update script already waits for running matches.

## 4. The screen
```
 PLAY  ROBOTS  RANKING  MATCHES  FRIENDS(2)            An  Amber 1
         Minh          AN (leader)     Kai
        Honey 2        Amber 1        Comb 3
         Ready          Ready        Not ready
        [robot]        [ROBOT]       [robot]        (+)
 +---------------+
 | RANKED        |                          Code KTRB  [Copy link]
 | 2v2           |                          [Change robot]
 | [ PLAY ]      |
 +---------------+
```
- You always stand in front in the middle, larger than the rest; free places show **+**.
- Real robot models on glowing hexagonal pads, in the existing honeycomb pit and brand colours. New stage module beside `garageStage.js`, reusing `RobotView`.
- The mode card opens a chooser with Ranked, Quick Play and Private and their formats.
- Tapping your own robot opens the robot and AUTO choice. Tapping someone else shows their driver card and, for the leader, Kick and Make leader.
- **Friends** opens from the side with requests on top. Invitations appear as a small card with Join and Not now.
- **Phone:** landscape keeps the row; portrait shows you large with the others as a strip. Low-detail models.
- Models that are still loading or fail show the existing box stand-in; the lobby stays usable.
- Reduced motion stops idle movement. Everything works with keyboard and controller, and status is written out, never colour alone.
- Replaces the Quick Play / Ranked / Private Rooms tabs of the public build. Ranking, Matches and the driver page stay.

## 5. Rating
Unchanged: Glicko-2 behind visible points, separate for 1v1 and 2v2, five placement matches, ranks Pollen to Royal. A win is usually about +22; leaving costs ten more. The lobby shows the rank of the chosen format, and "Placement 2 of 5" before there is one.

## 6. How it fits the code
| part | change |
|---|---|
| `server/lib/store.js` | username column with a unique index; friends table; both in the SQLite and JSON stores |
| `server/lib/accounts.js` (new) | sign up, log in, claim, log out, password change |
| `server/lib/lobby.js` (new) | lobbies and friends; replaces the two-person party in public mode |
| `server/lib/hub.js` | refuses play before login; calls the two above; queue, rooms and rating stay |
| `server/admin.mjs` | `reset` |
| `src/net/wsSession.js`, `wire.js` | new messages; language number goes up |
| `src/ui/online/` | login, lobby and friends screens; result screen returns to the lobby |
| `src/render/lobbyStage.js` (new) | up to four robots on pads |
| `src/ui/legal.js`, docs | what is stored about accounts and friends |

No new dependency. Old databases gain the columns on start, as before.

## 7. Hosting
- Oracle Always Free, home region **Singapore**, 2 Arm cores. $0. The project's notes give about 55 ms from Hanoi and estimate 6 to 8 2v2 matches at once; the setup measures the real number.
- Known risks: the region is permanent, machines can be unavailable for days, idle ones can be taken back. The server makes a backup every day on the same machine; a weekly copy elsewhere is needed.
- Way out: the same script on a paid machine in Singapore, about $18 a month in the project's notes, to be rechecked.
- Nothing about Oracle is needed until the lobby works locally.
- Before opening to the public an adult reads the list in `docs/RANKED_ONLINE.md`, because many players are minors.

## 8. Order of work
1. Accounts, with the login screen.
2. Lobby on the server, then its screen: codes, ready, all three modes, back to the lobby.
3. Friends and invitations.
4. The 3D stage, phone layout, controller.
5. Full run-through, documentation, then hosting.

Each step ends playable and tested.

## 9. Done when
- Four separate browsers sign up, become friends, gather by code, link, invitation and Join, and play a private 2v2.
- Two friends play Ranked 2v2 against two others: ratings move the right way and all four return to their lobbies. Quick Play leaves ratings alone.
- A rank survives log out, log in on another device, a server restart and claiming a guest driver.
- Checked by tests: wrong passwords, limits, messages before login, taken usernames in other case, blocked people, kicked people, a leaving leader, a full lobby, a lost connection in lobby, search and match.
- The lobby is looked at in screenshots on desktop and phone, both orientations.
- Existing server and client tests pass, including the server without `PUBLIC_MULTIPLAYER`.
