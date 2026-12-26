# Leaderboards of the robots, on GitHub alone
Every robot has two public lists. A player drives a run, presses "Send to the leaderboard", and GitHub opens with a filled-in form. A workflow plays the run again from its inputs. If the result is real, it writes the entry to the branch `leaderboard`, answers and closes the post. The page reads the lists from that branch. There is no server and nothing to pay.

| file | what |
|---|---|
| board.json | the switch (`open`), the season, the repository. Can be changed on GitHub without publishing a version |
| src/board/rules.js | boards, what counts, order, rounds, limits |
| src/board/run.js | a run as text (`SB1`), set up, played again. Uses the recorder and the tools of src/ranked/replay.js |
| src/board/book.js, same.js | the lists; is this the run of somebody else? |
| src/board/store.js, net.js | own best runs on the device; reading from GitHub, links for sending |
| src/ui/board/*.js | the page, the run, the result, sending, the picture |
| board/run.mjs | what the workflow starts. judge.mjs decides, check.mjs plays runs again in a thread that can be stopped, store.mjs writes files and talks to git |
| .github/workflows/leaderboard.yml, .github/ISSUE_TEMPLATE/ | the workflow, the two forms |

## Rules
- **Alone, and the same for everybody:** Red 1, usual starting place, official HIVE balance, fouls on, one seed for all in a round. With a partner and opponents the list would also show who had the luckier AI drivers, one check would cost four times as much, and weak phones would be left out. Versions of a robot (garage) are not used.
- **Full match:** AUTO, driven by hand (the usual way, `auto: 'drive'`) or by a routine, then TELEOP. Own points minus the points your fouls gave away. Both ways stand on one list: everybody has the same choice, and the proof says which it was. What is pressed in AUTO is in the proof like the rest. Runs from before 26 December 2026 name a routine and are played again with it, so nothing on the lists changed and no new round was needed.
- **Race to 3 TIPS:** no AUTO. Time from the start signal to the end of the third TIP; every foul point costs one second. About a minute, so it is played again and again. `race` in src/game/match.js ends the match.
- One entry per person, robot and list: the best. Equal results: who sent first stands first.
- **Does not count:** a pause (time to think), a RED CARD, driving slower than 95 % of real time. Driving is TELEOP, and AUTO too for whoever drives it (`driven` in src/board/run.js).
- **The Climb rating has no public list:** it depends on the opponents and lives on the device, where it can be edited.

**Slow motion.** A proof holds steps, not seconds, so it cannot show how fast it was played. The page measures how long the driving took and writes that into the run. Honest pages are judged rightly; a changed page can write anything there.

## Can bots cheat?
Yes. A checked run proves that the result is possible with these inputs in this simulation. It does not prove that a person gave them, live and at full speed. We looked at checks for "superhuman" inputs and left them out: a keyboard is always exact to the step, helpers aim perfectly, and a good player would be accused before a careful program is. What helps instead: the ten best runs of each list can be watched by everybody, one entry a person, and the owner can remove and block.
Copying is caught: same.js compares groups of four inputs with their times. Changing every 30th input, shifting everything or cutting off the end is still recognised; the first sender keeps the run. Whoever changes most of the inputs has a different run, which then has to be good by itself.

## Rounds and seasons
A list belongs to a round. When the same inputs do not give the same run any more, results from before cannot be checked and are not comparable, so a new round starts empty. Mixing old entries in with a mark was the other choice; after an update that makes robots slower nobody could ever pass them. The old lists stay readable ("Earlier round").
- `test/board.test.mjs` plays four kept runs. If one ends differently: count `ROUNDS` in src/board/rules.js up (for all, or for one robot), then `node --import ./test/loader.mjs test/board/tape.mjs refs`. A change to AI drivers alone changes nothing here, although `SIM` goes up.
- **An AUTO routine that gets better** starts no new round. Physics and rules are the same, and the text of a run carries the number of its simulation (`SIM`). src/board/run.js plays a run from before the change with the routine it was driven after; that one stays in src/game/autos.js under its old name with a number (`max-tips-4`: "Max tips" before SIM 5). So every entry stays on its list and can be checked at any time, and a page that somebody still has open in the old version can go on sending. Who was better with the old routine keeps the place; who wants more drives again with the new one, which brings about 10 points more in a run alone. "Race to 3 TIPS" has no AUTO and is not touched at all. `test/board/sim4.json` holds the first two public entries, and a test plays them.
- A new season is one number: `season` in board.json.
- Collect physics changes, so that lists live for weeks and not for days.

## What is public
GitHub name, number and picture, robot, result, date, all inputs of the run, and the FTC team number if typed. `seen.json` on the branch keeps fingerprints of the inputs of the last 3000 real runs with the GitHub number of the sender, and today's number of runs for each person. Nothing else is asked for.

## The owner
**Switching on**, in this order:
1. Publish a version with these files (the push needs the right to change workflows: a token with the scope `workflow`, or GitHub's own program).
2. On GitHub: Settings, Actions, General. Actions permissions: "Allow all actions and reusable workflows", or allow only your own ones: this workflow uses none from others. Workflow permissions: leave "Read repository contents and packages permissions"; the file asks for the two rights it needs.
3. Actions, Leaderboard, Run workflow, `check`. It makes the label `leaderboard`.
4. Open board.json, press the pencil, `"open": false` becomes `"open": true`, Commit changes.
5. Send a run yourself and wait for the answer.

**Every week:** Actions, Leaderboard: are there red runs? Issues: does somebody ask for something? Watch the first three of each list.

**Tools:** Actions, Leaderboard, Run workflow.

| what | who |
|---|---|
| check | empty. Goes through all open runs again |
| remove a run | number of the issue, for example 123 |
| remove a person | GitHub name. All entries, runs and films, also from the history of the branch |
| block a person | the same, and runs of this person are closed without an answer. GitHub's own block (Settings, Blocked users) also keeps them from writing at all |
| unblock a person | GitHub name |

- *A new season:* `season` in board.json, one up. *Close:* `"open": false`; runs that wait stay open, and people who want to be taken off still are. *Stop at once:* Actions, Leaderboard, the three dots, Disable workflow.
- *Start again from nothing:* delete the branch `leaderboard`. The next run makes a new one.
- *Remove a post:* only the owner can delete issues (at the bottom of the right column). The program closes and locks each post, so that nobody can write below it.

## How runs are handled
Issues are written by strangers. The workflow uses no actions of other people and no secrets, has `contents: write` and `issues: write` and nothing else, and puts no text of an issue into a command, an expression, a file name or an answer. board/run.mjs asks GitHub for the text itself. A text has at most 60,000 characters, may unfold to 256 kB, and every number is checked. The run is played in a thread without the token, with a limit for time (120 s) and memory.
One job at a time (`concurrency`). GitHub keeps one waiting job and drops older waiting ones; that loses nothing, because every job goes through all open posts with the label, oldest first. When GitHub fails in between, the post stays open, and the next job or the daily one at 05:17 UTC takes it (GitHub may switch daily jobs off in a repository where nothing has happened for 60 days). A job works for up to 40 minutes, some 300 runs. First the lists are written, then the answer.
Each person: 12 runs a day, after that one sentence, after three more nothing.

## How much it carries
Read on 23 December 2026: standard runners are free for public repositories; 20 jobs at once; [1,000 requests an hour](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) for the token of a repository, and at most 500 requests an hour that make content. A run costs four to five requests and 3 to 10 s of processor time here. So requests are the limit: **about 200 runs an hour**, in practice some hundreds a day without anybody noticing. The page reads `raw.githubusercontent.com`: open to all pages, kept for 5 minutes. GitHub limits how much one address may ask without signing in and does not say how much; a class behind one address is no problem at one or two requests a player.

**Is it allowed?** [GitHub's terms for Actions](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features#actions) say what it is not for: activity that burdens the servers out of proportion to its use, with "part of a serverless application" as an example, and on GitHub's machines anything that has nothing to do with making, testing or publishing the project of the repository. A leaderboard of the game in the same repository, some minutes of processor time a day, is small and belongs to the project, but the text does not promise that it is fine. If it grows to thousands of runs a day, it belongs on the server of docs/SERVER.md. GitHub can switch Actions off for a repository; then the lists stay readable and new runs wait.

**When GitHub is slow or blocked** (some schools): the page shows the last list it had and says from when it is, driving and own bests work as ever, and a run can be sent later or saved as a file.

## Size
Inputs are thinned a little while driving (`near()` in src/ranked/replay.js: a stick has to move by 2 hundredths, further out by up to 10) and packed in rows. 3,000 to 7,000 characters for a run on two sticks, 500 to 1,200 on a keyboard, measured with AI drivers and a trembling stand-in for thumbs; people were not measured yet. GitHub took links of up to about 8,000 characters (measured: 7,600 opens, 8,300 is refused), so most runs travel in the link. Longer ones are copied, and the player pastes them.

## Tests
| command | what |
|---|---|
| `node --import ./test/loader.mjs --test test/board.test.mjs` | rules, text, true, changed, copied, old, huge and hostile runs, owner's tools; the commands of the workflow file run by bash with a stand-in for GitHub (test/board/github.mjs). 4 minutes |
| `SIZES=desk PART=look,play,slow,pad node src/front/shot.mjs src/front/board.mjs` | the page with a stand-in for GitHub (needs a film: FILM=file) |
| `PART=board node src/front/shot.mjs src/front/aside.mjs` | a run with the physics in a worker |

## Not tried
The workflow on GitHub itself, the form with a real account (are the boxes filled in after signing in?), and the GitHub app on phones, which may open the link instead of the browser. For an empty form there is "Copy the run" in the second step.
