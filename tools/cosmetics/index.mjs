// node tools/cosmetics/index.mjs : after a set file is added or changed. Writes src/cosmetics/list.js (ids and names only, for the saved choice and the server) and sets.js (the pieces).
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const DIR = path.resolve(import.meta.dirname, '../../src/cosmetics'), NOT = ['kit', 'frame', 'mounts', 'list', 'sets', 'wear', 'thumbs'];
export const setNames = () => fs.readdirSync(DIR).filter(f => f.endsWith('.js') && !NOT.includes(f.slice(0, -3))).map(f => f.slice(0, -3)).sort();
export async function files() {
  const names = setNames(), items = []; for (const n of names) items.push(...(await import(pathToFileURL(path.join(DIR, n + '.js')))).default);
  const q = s => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  return {
    'list.js': `// Written by tools/cosmetics/index.mjs. Ids and names of all hats, nothing else: the server reads this too, so no THREE here.\nexport const HATS = [\n${items.map(i => `  [${q(i.id)}, ${q(i.name)}, ${q(i.vi)}],`).join('\n')}\n];\n`,
    'sets.js': `// Written by tools/cosmetics/index.mjs. All hats of all sets; loaded only when somebody wears one or opens the Looks page.\n${names.map(n => `import ${n} from './${n}.js';`).join('\n')}\nexport const ITEMS = [${names.map(n => '...' + n).join(', ')}];\n`,
  };
}
if (process.argv[1] === import.meta.filename) { for (const [f, t] of Object.entries(await files())) fs.writeFileSync(path.join(DIR, f), t); console.log('ok', setNames().join(' ')); }
