// What play.mjs needs from a copy of the game: envOf(folder of the app)
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
export async function envOf(root) {
  const at = p => import(pathToFileURL(path.resolve(root, p)).href), J = p => JSON.parse(fs.readFileSync(path.resolve(root, p))), S = {}, R = await at('vendor/rapier.mjs');
  return { RAPIER: R.default ?? R, createSim: (await at('src/sim/engine.js')).createSim, startPoseFor: (await at('src/sim/field.js')).startPoseFor, forgetSpots: (await at('src/game/pilot.js')).forgetSpots, MATCH: (await at('src/shared/constants.js')).MATCH, exact: (await at('src/shared/exact.js')).useExact, fieldData: J('assets/field/field.json'), spec: id => S[id] ??= J(`assets/robots/${id}.json`) };
}
