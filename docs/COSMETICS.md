# Hats (src/cosmetics)
Hats for the robots. Pictures only: no collider and no mass, the match never knows of them, everybody can choose all of them.

One file is one set: `src/cosmetics/<set>.js`, `export default [ {id, slot: 'hat', name, vi, build(k)} ]`. After a change: `node tools/cosmetics/index.mjs` (writes list.js and sets.js).
- `id`: short, unique, `[a-z0-9-]`, begins with the set's prefix. Never changes later, it is what is saved and sent.
- `name`: English, at most 18 characters. `vi`: natural Vietnamese, at most 22.
- `build(k)`: returns parts made with the toolkit `k` (`src/cosmetics/kit.js`: box, ball, dome, tube, cone, ring, lathe, wire, plate, group, around, moving). Pure: no `Math.random`, no dates, no textures, no text, no loading.

## Size
A hat is designed in 15 x 13 x 15 cm (x depth, y height, z width; `ROOM` in kit.js), origin in the middle of the underside, standing on y = 0. Nothing may float or stick out. The game scales it evenly to the room that each robot has.

## Where it sits
`src/cosmetics/mounts.js`, chosen by eye: fixed to the chassis, right on the robot without a bracket, a little aslant, clear of moving parts, of the way of the balls and of the number plates. The robot may stand up to 3.6 cm into the underside, like a head. `node --import ./test/loader.mjs tools/cosmetics/fit.mjs` proves it for every hat (`--pictures DIR` draws them): no hat floats. In a match your own hat turns see-through while it would cover the FIELD ahead or balls at your intake, and is not drawn in the camera on the robot. No hats in the plain picture.

## Never in the way of the game
- At most 2,500 triangles (aim for 300 to 1,500) and 4 meshes. Round things need 12 to 20 segments, not 64.
- No large area (over a fifth) in the ALLIANCE red or blue: opponents read these. Small touches are fine.
- Nothing that looks like a game element: no yellow, red or blue balls of 5 to 10 cm, no honeycomb box that looks like a HIVE CELL, no FLOWER pipe, no number plate, no AprilTag pattern, no numbers or letters.
- Glow only for small parts. No blinking. At most one moving part per piece, slow (below 3 rad/s).
- Original designs. No characters, brands, logos, team marks, flags of countries, weapons, alcohol, religion or politics. Recognisable everyday things are fine.
- It must read from 3 m away at the size of a thumbnail: one clear silhouette, two or three colours, big shapes. Look at it from the front, the side and behind above, which is where the player's camera is.

## Checks
`node tools/cosmetics/sheet.mjs src/cosmetics/<set>.js OUT.png` measures every piece against these rules and draws all of them from two sides in their room.
