<img src="assets/brand/symbol.svg" width="96" alt="">

# Scrimyard

A free driving sim for FTC teams, season BIOBUZZ 2026-27. Pick a robot, drive it in the browser on a laptop or phone, and play full matches with and against AI drivers. Online play works when you run the server below.

**[Play the open beta](https://n0tbond-tpham27.github.io/scrimyard/)**, single-player in your browser. Expect bugs, and tell us about them under Issues. Unofficial: not affiliated with or endorsed by *FIRST*.

Made by FTC 36789 [Lambda Robotics](https://lambda-robotics.vercel.app/), Vietnam.

Works with keyboard, touch and controllers. If the game does not know your controller, it asks you to press each button once. Test it under Settings, Controller.

## Run it on your computer
You need [Node.js](https://nodejs.org) 22 or newer.

```
node play.mjs
```

There is no build step. The game opens at http://localhost:8123.

The public page plays a packed copy. To bring `main` there: `npm run publish-page`, see [docs/PUBLISH.md](docs/PUBLISH.md).

## Play with others on the same Wi-Fi
```
cd server
npm install
npm start
```
To preview the public lobby (accounts, friends, Ranked, Quick Play and Private), use `PUBLIC_MULTIPLAYER=1 npm start`. See the [public multiplayer pilot](docs/SERVER.md#public-multiplayer-pilot) for hosting and release checks.

## Tests
```
npm install
node --import ./test/loader.mjs --test test/game.test.mjs test/robot.test.mjs test/field.test.mjs
```

## How it is built
Plain JavaScript, Three.js for the picture and Rapier for the physics, at a fixed 240 steps a second. Motors, wheels, launchers and intakes are modelled from CAD and motor data, and estimates are marked as such. Read more: [field](docs/FIELD.md), [robots](docs/ROBOT_PHYSICS.md), [game and AI drivers](docs/GAME.md), [modes](docs/MODES.md), [progress](docs/PROGRESS.md).

## Robots and credits
This repository holds only robots whose teams said yes. Every robot design belongs to the team or company that made it. Links to their sites and CAD are in the game's Robots page and in [src/ui/teams.js](src/ui/teams.js).

- **VESPA** and **WXYZ Ri3D**: FTC Team 19705 WXYZ, shown with their permission. Original CAD: [wxyz19705.xyz](https://wxyz19705.xyz/seasons/2027-en.html)
- **Mandaçaia**: FTC Team 19194 SESI SENAI SC Carvoeiros Robotech, Brazil, shown with their permission, from the CAD they sent us
- **Hailstorm**: FTC Team 26969 SESI-SENAI Zenith, Brazil, shown with their permission, from the CAD they sent us
- **Flaming Tacos**: FTC Team 11506 Flaming Tacos, Australia, shown with their permission, from the CAD they sent us
- **Night Light**: FTC Team 26456 Alphire, Brazil, shown with their permission, from the CAD they sent us
- **Chilicola v2**: our own, with a simplified body

The black silhouettes marked "Soon" on the Robots page are robots we are still asking about.

Is one of these yours and you want it changed or removed? Open an issue and we will do it.

## Licence
No licence has been chosen yet, so please ask before you reuse the code. The robot models, field model, names and trademarks belong to their owners. Third-party libraries and fonts keep their own licences (three.js and meshoptimizer: MIT, Rapier: Apache 2.0, fonts: SIL OFL 1.1).
