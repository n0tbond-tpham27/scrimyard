// npm run replay -- data/replays/<id>.json.gz : plays a stored match again and compares the result. The game files must be the same version.
import fs from 'node:fs'; import zlib from 'node:zlib'; import * as R from '../vendor/rapier.mjs';
import { loadContent, buildId } from './lib/content.js'; import { verify } from './lib/run.js';
const RAPIER = R.default?.init ? R.default : R; await RAPIER.init(); const { fieldData, resolve } = loadContent(); let bad = 0;
for (const f of process.argv.slice(2)) { const r = JSON.parse(zlib.gunzipSync(fs.readFileSync(f))); if (r.build !== buildId()) console.log(`${f}: made with version ${r.build}, this is ${buildId()}. A difference proves nothing.`); const v = await verify(r, { RAPIER, fieldData, resolve }); console.log(`${f}: ${v.ok ? 'same result' : 'DIFFERENT'} stored ${v.stored.join(' ')} replayed ${v.replayed.join(' ')}`); if (!v.ok) bad = 1; } process.exit(bad);
