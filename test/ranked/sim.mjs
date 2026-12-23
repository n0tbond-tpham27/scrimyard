// Fingerprint of everything that decides how a match runs: src/sim, src/game, the maths, and the robots everybody has. When it changes, ranked replays recorded before no longer play the same,
// so SIM in src/ranked/replay.js has to go up. node test/ranked/sim.mjs write   after doing that
import fs from 'node:fs'; import { createHash } from 'node:crypto'; const ROOT = new URL('../../', import.meta.url), files = d => fs.readdirSync(new URL(d, ROOT), { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(d + e.name + '/') : e.name.endsWith('.js') ? [d + e.name] : []).sort();
/** without comments and spaces: rewording a comment changes no match */
const code = f => fs.readFileSync(new URL(f, ROOT), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}(),])\/\/.*$/gm, '$1').replace(/\s+/g, '');
export function print() { const h = createHash('sha1'); for (const f of [...files('src/sim/'), ...files('src/game/'), 'src/shared/constants.js', 'src/shared/exact.js']) h.update(f + code(f)); for (const id of ['lambdabot', 'vespa', 'wxyz-ri3d']) { const { measured, name, blurb, notes, glb, glbLo, prov, source, ...rest } = JSON.parse(fs.readFileSync(new URL(`assets/robots/${id}.json`, ROOT))); h.update(JSON.stringify(rest)); } return h.digest('hex').slice(0, 12); }
export const FILE = new URL('./sim.json', import.meta.url);
if (process.argv[1]?.endsWith('ranked/sim.mjs')) { const { SIM } = await import('../../src/ranked/replay.js'); if (process.argv[2] === 'write') fs.writeFileSync(FILE, JSON.stringify({ sim: SIM, print: print() }) + '\n'); console.log(SIM, print()); }
