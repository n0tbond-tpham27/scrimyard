# Tournament (src/tourney, src/ui/tourney)
A small driver tournament among the people in one room, on one device: 2 to 16 names, no accounts, no server. Compete, Tournament.

| kind | what |
|---|---|
| **Drive-off** | One after the other, everybody the same: Race to 3 TIPS (usual) or full match alone. 1 to 3 runs, the best counts. Each round has its own seed, the same for everybody. Works on every device |
| **Matches** | 1 against 1 (each with an AI partner, or without) or 2 against 2, full match or 3 TIPs. Schedule, ranking points, then a final, semifinals or double elimination. Needs one controller or half of the keyboard per person; a tablet has room for two on its glass |

| file | what |
|---|---|
| tourney/plan.js | schedule for any number of people, also for the rest of a half-played one; how long things take |
| tourney/state.js | the tournament as plain JSON and all functions on it. Tested without a page |
| tourney/store.js | localStorage `biobuzz-drive.tourney.v1`: open ones and the last 12 finished |
| tourney/text.js | text for a message, CSV, values in words |
| ui/tourney/index.js, setup.js, home.js | the list, a new one, the page of a running one (next up, table, matches, people, winner) |
| ui/tourney/play.js | starts sessions and shows results |
| ui/tourney/devices.js | who drives with what |
| ui/tourney/share.js, ui/shareCard.js | picture and sheet for sharing; shareCard is also used by the leaderboard |

## Decisions
- **Only results are stored.** Ranking, bracket, stage and awards are worked out from them each time. A corrected or cancelled result can therefore not leave anything wrong behind; games of the finals that lose their place go.
- **Ranking** is `standings()` of modes/event.js (manual 13.6.3): averages, so people with fewer matches (late, or gone early) can be compared. RED CARD: 0 for that match. Yellow cards do not carry over: too much book-keeping for a friendly round.
- **Schedule**: rest, then partners, opponents, sides, as in 13.6.2. Everybody plays equally often. There are always at least two people in a match. One seat too many: 2 against 2 it goes to an AI driver, 1 against 1 to somebody for whom the match does not count (a SURROGATE), because beating an AI driver would be easier. The page offers only numbers of matches that come out even.
- **Finals** are a list of series with wins needed by each side. The final is best of three. In the double elimination the side without a loss needs one win, the other two. With two on a side the best ones pick partners in the order of the ranking (13.7.1); nobody can decline, they stand next to each other.
- **In AUTO** people drive, or a routine does: one choice for the whole tournament, under the game (it is the player's usual setting).
- **AUTO cannot be skipped** and a run or match cannot be restarted from the pause (`fixed`, `noRestart`). It can be stopped; the list of runs then says "started 2 times".
- **Nothing counts for the owner of the device** (`guest`): no records, licence, "Your driving", rating or replays. Games of the finals are kept under You, Replays, without names.
- **Foul points** in a drive-off: a second each in the race, taken off in the full match, as on the leaderboard.
- **Names** are text only (`translate="no"`), at most 20 letters, invisible characters go. They stay on the device; the share sheet says that they are on the picture. In the CSV a name that begins like a formula gets an apostrophe.
- **Time** is estimated from the game clock plus 40 s for changing over (a guess), and from the real pace after three results.
- **Awards** come from the match log: TIPS belong to a side, so an AI partner can have helped. More than four people equal: no award.

## Real life
Closing the page: the open tournament is the first thing shown again; a run or match that was going on is simply still to be played. Not here now: later. Late: Add on the page People. Has to go: the open matches are drawn again. Has to go in the finals: whoever plays against them wins by walk-over, in a double elimination twice; with two on a side the partner goes on with an AI driver. Only who has gone is kept (`fin.out`), so "Is back" takes it back. Wrong result: Matches, tap it. "Play it again" after somebody of that match has left: the open matches are drawn again. A controller that goes in a match: COUCH.md. End it now: what was played counts, "Go on" takes it back. Two tabs with the same tournament: each save has a number (`rev`), an open page follows the other tab, and a result is put into what is kept by then (`renew()` in store.js, `same()` in state.js).

## Tests
`node --import ./test/loader.mjs --test test/tourney.test.mjs`; `APP=<copy>/app SIZES=desk,land,port,pad PART=solo,duel,pairs,glass,life node src/front/shot.mjs src/front/tourney.mjs`
