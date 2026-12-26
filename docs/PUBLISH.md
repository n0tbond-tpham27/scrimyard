# Bringing main to the public page
https://n0tbond-tpham27.github.io/scrimyard/ is this repository, served by GitHub Pages from `main`. Players do not get `src/`: `index.html` loads a packed copy in `live/<version>/`. A push to `src/` alone changes nothing for them. (The game server is different: it uses `src/` directly.)

## The steps
```
git switch main && git pull
npm install
npm run publish-page
node play.mjs
```
Open http://localhost:8123/index.html and play. That is the packed page; http://localhost:8123/ is the one from `src/`. Then:
```
git add -A live index.html
git commit -m "Page: <what is new for players>"
git push
```
GitHub needs a minute or two. Commit your changes in `src/` first, so that `live/from.txt` names the right commit. The tool can run again and again: until you commit, every run starts from the version of the last commit.

Check in Chrome what a visitor meets (update from the old version, no connection, a match, Vietnamese, Online), about two minutes:
```
npm run publish-page -- --out /tmp/page
node tools/publish/try.mjs /tmp/page /tmp/pictures
```

| option | |
|---|---|
| `--out DIR` | writes a whole copy of the site there and leaves the repository alone |
| `--src DIR` | packs another checkout, for example an old commit |
| `--site URL` | when the page moves to another address |
| `--robot-data-is-public` | see "Robot data" |

**Back to the version before:** `git revert` the commit that published, and push. Devices follow after up to 15 minutes. Or repair `src/` and publish again.

## What it writes
| | |
|---|---|
| index.html | made from `src/page.html` and the small scripts `tools/publish/heal.js`, `first.js`, `keep.js`. Never edit it by hand |
| live/VERSION/ | scripts, workers, style sheets, robot data. The name is a check sum of the content. Source maps without the source text; `modules.json` says which module went where |
| live/lib-*/ | three.js (only what the game uses) and Rapier. Changes seldom |
| live/models/ | robot models and the field, named by their content |
| live/number.txt | count and version that are public. The count tells a device what is newer |
| live/versions.txt, libs.txt, models.json | the last three versions and what they need. They stay, because pages that are open during an update still load parts of theirs |
| live/from.txt | count, version, commit |
| sw.js | keeps the game on the device. It is its own source, knows no version, and the tool does not touch it |

`tools/publish/cut.mjs` says which module goes into which file: `boot` shows the loading screen, `core` is the menu and a match, the others load when somebody opens that part, `shared` is what several of them need. A new `import('./x.js')` works by itself: the tool gives it a file of its own and says so. Put it into the list when it belongs to an existing part. `export * from` is not possible, write the names out.

## It stops or warns
- **Robot data.** Parts of Chilicola v2 are private. The page gets the same cut of its data as the game server gives (`forPlayers` in server/lib/content.js). When the data has a new field, or the 3D model is another one, the tool stops and lists it. Ask the captain first; `--robot-data-is-public` goes on. Numbers that change are not noticed.
- **online.json.** When an address is in it, the tool asks that server whether it speaks the language of the new page (`WIRE`, src/net/wire.js) and warns if not. A page that is too old tells players to reload, which does not help. So: publish the page first, then fill in online.json. A server with accounts (`PUBLIC_MULTIPLAYER=1`) has its own page and does not belong in online.json (docs/SERVER.md).
- **Windows line ends** in the source, which would change the number of the simulation.
- Files that do not fit together: a name that one file wants and the other does not have.

## Checked against the old tool
Until build 27 the page was made by a private tool. This one was compared with it: commit b5fdf8c packed again gives the files of `live/1c9c97fdcf`. 44 of 70 are the same to the last byte, among them all workers and style sheets. The others are different only in names of local variables, in the names of version and libraries, in white space inside source maps, and in `0` instead of `0.0` in robot data. New here: `live/from.txt`.

Tests: `test/publish.test.mjs`.
