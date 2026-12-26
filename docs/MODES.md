# Modes (event, draft, records)

| file | what |
|---|---|
| src/modes/event.js | event state (plain JSON) and rules: schedule, ranking, ALLIANCE selection, bracket |
| src/modes/model.js, calibration.js | fast match model and its measured numbers |
| src/modes/draft.js, records.js, summary.js, rng.js | draft, localStorage results, score shape, seeded random |
| src/ui/modes/*.js, modes.css | screens. `index.js` lists the entry points |
| test/modes.test.mjs | rules tests. `test/modes-calibrate.mjs` measures and fits the model |

Ranked matches have their own page: RANKED.md.

## Entry points
Each screen module exports `open(app)`: `event.js`, `draft.js`, `records.js` in src/ui/modes. `event.js` also exports `status()` (a short line for a menu, or null).
`records.js` `noteMatch(session, {legal})` stores an ordinary finished match; modes store their own.

## Session config
Modes start a session with `app.play(cfg)`; `app.play()` without one is an ordinary match.

| field | meaning |
|---|---|
| mode | 'match' or 'practice' |
| robots | `[{spec, alliance, slot, controller:'player'\|'bot', bot?:{level,style}, auto?, plate?}]`, the driver first. `auto`: an AUTOS id for a player's robot; without it `options.playerAuto`, and without that the player's own setting counts. When watching, all are bots |
| seed, options | passed to createSim (options is merged over the defaults) |
| watch | nobody drives: input must not write robot.cmd, broadcast camera, `.watching` on the HUD |
| noReset | the field reset button and key do nothing |
| guest | somebody else than the owner of the device drives: nothing goes into records, licence, analysis, "Your driving" or replays (with `couch`: the analysis is there, nothing is kept) |
| make(app, cfg) | makes the session itself, a class that extends Play (COUCH.md) |
| more(app) | extra buttons for the pause sheet |
| onReady(play) | after the scene is built, before the countdown. In practice the mode runs its own countdown |
| onEnd(play) | returns the element to show instead of the results screen |
| onLeave() | "Leave the field" in the pause menu. `leaveLabel`: another text for it, `noRestart`: no "Restart match" |
| stake(), quit() | For a session that counts for something: what leaving costs now, as a short sentence, or null; and leaving without a question or another page. Used when somebody accepts an invitation from the field (`src/ui/online/invites.js`) |

**AUTO.** One setting for all kinds of match, `prefs.setup.auto`, and one control for it, `autoSelect()` in src/ui/autoPick.js: match settings, Climb, leaderboard, events, draft, tournaments, online rooms, the lobby of the server. The default is `drive`: the player drives in AUTO. On one device (COUCH.md) every card has its own. A choice is remembered. Settings from before 26 December 2026 get the new default once (`handsOn` in src/ui/saved.js), because most of them held a routine that the game had put there; `hands: 1` says that it was done.
`play.driving` is true whenever the player has the robot, `play.routine` is the id of the routine or ''. Whoever writes a mode asks these two and not the phase. An ordinary match counts for the records whoever drove in AUTO; only a skipped AUTO does not.

`play.placed()` tells the renderer that robots or balls were moved, so nothing slides.

## Rules used (manual TU14)
- 13.6.1: 5 matches per team. 13.6.2: rest first, then new partners, new opponents, colours. 12 and 16 teams divide evenly, so there are no SURROGATES.
- 13.6.3, Table 13-1: ranking score, average points without fouls, average TIPS, average AUTO points, random.
- 10.6: yellow cards carry over within a stage, the second one is a red card. A red card in qualification gives that team 0 in every criterion; in the playoffs it counts for the ALLIANCE, which loses the match.
- 13.7.1, Table 13-2: 11 to 20 teams make 4 ALLIANCES of 2, one round of picks. A lead may invite another lead, accepted leads promote everybody below. A team that declined cannot be invited again but can still lead.
- 13.7.4, Table 13-4: double elimination, colours as in the table, tied matches are replayed, the last final only when both finalists have lost once.
- Not modelled: no-shows, replays after ARENA FAULTS, awards, cards in background matches.

## Storage
`biobuzz-drive.records.v1` and `biobuzz-drive.event.v1`. Every access is guarded; without storage the results last until the page closes. An event match counts when it ends; leaving early lets you play it again.

## Fast match model
Background matches are drawn from `calibration.js`, which `test/modes-calibrate.mjs` writes from full 160 s bot matches in the real simulation. Matches 2000 to 2047 of `test/modes-cal.jsonl` are used (48 matches, 192 robot results, all 11 robots, three levels, 24 December 2026, SIM 6); the ones before ran on older physics or older AI drivers and are ignored.
- Per robot and match: mass launched into the own CELL = robot factor x level output x noise. TIPS follow from mass by a fitted line (4.8 per kg, a 199 g calibration load gives 5.0). LEAVE, PARK, CELL, GARDEN and fouls use measured shares and spreads.
- Real ALLIANCE scores: mean 146.8, sd 46.9. Model for the same line-ups: mean 146.9, sd 55.4.
- Holdout (fitted on 32, tested on the other 16): real mean 148.8, model 148.0, error per ALLIANCE sd 22.8, the model's favourite won 14 of 16. The numbers of 23 December (30 matches of older AI drivers) on all 48 new matches: 2 points too low, error 22.9 against 20.2 with the new ones, so scores and tables of events hardly change. Treat robot factors as rough, each rests on about 17 results.
- After changes to physics or bots, measure again: `run 3000 3048`, then `fit 3000`.
- Drivers in background matches never play defence, and FLOWERS score 0 because the bots cannot load NECTAR into them.
