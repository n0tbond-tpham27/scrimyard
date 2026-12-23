// Writes reference.json from a copy of the game: node test/same/write.mjs <app folder> [numbers of scenes: the others stay]      Only after a change that is meant to change matches (then SIM goes up too, see docs/RANKED.md)
import fs from 'node:fs'; import { SCENES } from './play.mjs'; import { roll } from './roll.mjs'; import { envOf } from './env.mjs';
const env = await envOf(process.argv[2]), F = new URL('./reference.json', import.meta.url), only = process.argv.slice(3).map(Number), out = only.length ? JSON.parse(fs.readFileSync(F)) : []; env.exact();
for (let i = 0; i < SCENES.length; i++) if (!only.length || only.includes(i)) { const o = out[i] = await roll(SCENES[i], env); console.log(o.name, o.steps, o.score.join(':'), JSON.stringify(o.events)); }
fs.writeFileSync(F, '[\n' + out.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
