# Modes (event, drills, draft, records)

| file | what |
|---|---|
| src/modes/event.js | event state (plain JSON) and rules: schedule, ranking, ALLIANCE selection, bracket |
| src/modes/model.js, calibration.js | fast match model and its measured numbers |
| src/modes/draft.js, drills.js, records.js, summary.js, rng.js | draft, drills on the real sim, localStorage results, score shape, seeded random |
| src/ui/modes/*.js, modes.css | screens. `index.js` lists the entry points |
| test/modes.test.mjs | rules tests. `test/modes-drillbot.mjs` lets a bot do the drills, `test/modes-calibrate.mjs` measures and fits the model |

Ranked matches have their own page: RANKED.md.

## Entry points
Each screen module exports `open(app)`: `event.js`, `drills.js`, `draft.js`, `records.js` in src/ui/modes. `event.js` and `drills.js` also export `status()` (a short line for a menu, or null).
`records.js` `noteMatch(session, {legal})` stores an ordinary finished match; modes store their own.

## Session config
Modes start a session with `app.play(cfg)`; `app.play()` without one is an ordinary match.

| field | meaning |
|---|---|
| mode | 'match' or 'practice' |
| robots | `[{spec, alliance, slot, controller:'player'\|'bot', bot?:{level,style}, plate?}]`, the driver first. When watching, all are bots |
| seed, options | passed to createSim (options is merged over the defaults) |
| watch | nobody drives: input must not write robot.cmd, broadcast camera, `.watching` on the HUD |
| noReset | the field reset button and key do nothing (drills) |
| make(app, cfg) | makes the session itself, a class that extends Play (COUCH.md) |
| more(app) | extra buttons for the pause sheet |
| onReady(play) | after the scene is built, before the countdown. In practice the mode runs its own countdown |
| onEnd(play) | returns the element to show instead of the results screen |
| onLeave() | "Leave the field" in the pause menu. `leaveLabel`: another text for it, `noRestart`: no "Restart match" |

`play.placed()` tells the renderer that robots or balls were moved, so nothing slides.

## Rules used (manual TU14)
- 13.6.1: 5 matches per team. 13.6.2: rest first, then new partners, new opponents, colours. 12 and 16 teams divide evenly, so there are no SURROGATES.
- 13.6.3, Table 13-1: ranking score, average points without fouls, average TIPS, average AUTO points, random.
- 10.6: yellow cards carry over within a stage, the second one is a red card. A red card in qualification gives that team 0 in every criterion; in the playoffs it counts for the ALLIANCE, which loses the match.
- 13.7.1, Table 13-2: 11 to 20 teams make 4 ALLIANCES of 2, one round of picks. A lead may invite another lead, accepted leads promote everybody below. A team that declined cannot be invited again but can still lead.
- 13.7.4, Table 13-4: double elimination, colours as in the table, tied matches are replayed, the last final only when both finalists have lost once.
- Not modelled: no-shows, replays after ARENA FAULTS, awards, cards in background matches.

## Drills
Medal limits are judged from bot runs (see `modes-drillbot.mjs`): gold is about what the best bots do, bronze is a relaxed first success. They are not from any FIRST source.

## Storage
`biobuzz-drive.records.v1` and `biobuzz-drive.event.v1`. Every access is guarded; without storage the results last until the page closes. An event match counts when it ends; leaving early lets you play it again.

## Fast match model
Background matches are drawn from `calibration.js`, which `test/modes-calibrate.mjs` writes from full 160 s bot matches in the real simulation. Matches 1000 to 1029 of `test/modes-cal.jsonl` are used (30 matches, 120 robot results, all 11 robots, three levels, 23 December 2026); the ones before ran on older physics and older AI drivers and are ignored.
- Per robot and match: mass launched into the own CELL = robot factor x level output x noise. TIPS follow from mass by a fitted line (4.8 per kg, a 199 g calibration load gives 5.0). LEAVE, PARK, CELL, GARDEN and fouls use measured shares and spreads.
- Real ALLIANCE scores: mean 142.6, sd 49.6. Model for the same line-ups: mean 142.3, sd 58.6.
- Holdout (fitted on 20, tested on the other 10): real mean 142.4, model 135.2, error per ALLIANCE sd 22, the model's favourite won 7 of 10. Treat robot factors as rough, each rests on about 11 results.
- After changes to physics or bots, measure again: `run 2000 2030`, then `fit 2000`.
- Drivers in background matches never play defence, and FLOWERS score 0 because the bots cannot load NECTAR into them.
