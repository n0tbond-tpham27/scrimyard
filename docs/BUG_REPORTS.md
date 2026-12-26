# Bug reports (src/report, src/ui/report, server/lib/bugs.js)

## Player
"Report a bug" is in the pause menu, on every results screen, in the replay viewer and in Settings (there without a match). While driving, `O` (controller: Back + left bumper, touch: the flag beside Pause) marks a moment.
The replay opens with a timeline: move to the moment, "Add this moment", "Next", choose what went wrong, a few words. In an online match nothing opens: the moment is only marked.

## Where it goes
- Page from a Scrimyard server: `POST /api/bugs` (our own pages only, at most 500,000 characters, 5 in 10 minutes and 20 a day per connection). Stored in `<data>/bugs`, never served. The newest `BUG_KEEP` (200) stay, done ones are dropped first.
- Public page: copied, then a GitHub issue (`.github/ISSUE_TEMPLATE/bug-report.yml`) that the player submits. Over 64,036 characters it is saved as a file to attach.
- Always: "Save file".

## Team
    npm run admin -- bugs                    list
    npm run admin -- bugs show <id>          facts; where the inputs of an online match are
    npm run admin -- bugs export <id> [file]
    npm run admin -- bugs done <id>
To watch: You, Replays, "Open a friend's replay", then the file or the text (a whole issue text works). The match starts 4 s before the first mark; marks are on the timeline; "Details" shows the device facts.

## In a report
Film (SV1, without plates or names), marks in seconds from the start of AUTO, choice, words, mode, robots, alliance, seed, simulation and game version, screen, browser, language, quality, physics on worker or main thread, last 10 script errors (addresses, mail addresses and link queries removed), ping and FPS if known, inputs (`SR1`/`SB1`, Climb and leaderboard runs) or the online match id. No names, no network address.

## Limits
- A replay opened later from the list has no exact inputs, only the film (and the online match id and marks it was stored with).
- Practice keeps the last 10 minutes at most. A match of under one second has no film.
- The server keeps inputs of online matches only as long as its own replay setting.
