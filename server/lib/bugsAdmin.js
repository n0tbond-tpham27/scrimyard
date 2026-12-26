// `npm run admin -- bugs ...`
import fs from 'node:fs'; import path from 'node:path';
import { Bugs } from './bugs.js';
import { unpack, clockOf } from '../../src/report/code.js';

const day = t => t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') : '-';
export async function bugs(dir, cmd, [id, file] = []) {
  const B = new Bugs(dir, { keep: +(process.env.BUG_KEEP || 200) }), read = async id => { const t = B.read(id); if (!t) return null; try { return { text: t, ...await unpack(t) }; } catch (e) { return { text: t, error: e.message }; } };
  if (!cmd) {
    const l = B.list(); if (!l.length) return console.log('No bug reports.');
    for (const x of l) { const r = await read(x.id); console.log(`${x.id}  ${x.done ? 'done' : 'new '}  ${r.error ? r.error : `${day(r.report.at)}  ${r.report.what.padEnd(8)} ${r.report.mode || '-'}  ${r.report.marks.map(clockOf).join(' ')}  ${r.report.note}`}`); }
    return;
  }
  if (!['show', 'done', 'export'].includes(cmd) || !B.read(id)) return console.log(B.read(id) === null && ['show', 'done', 'export'].includes(cmd) ? 'No report with this id: ' + (id || '') : 'bugs | bugs show <id> | bugs done <id> | bugs export <id> [file]');
  if (cmd === 'done') { B.done(id); return console.log('Marked as done.'); }
  if (cmd === 'export') { const out = file || `bug-${id}.txt`; fs.writeFileSync(out, B.read(id)); return console.log(`${out}\nOpen it in the game: You, Replays, "Open a friend’s replay".`); }
  const r = await read(id); if (r.error) return console.log(r.error);
  const { film, inputs, ...rest } = r.report; console.log(JSON.stringify({ ...rest, marks: rest.marks.map(clockOf), film: film ? `${film.length} characters` : 'none', inputs: inputs ? inputs.slice(0, 3) : 'none' }, null, 1));
  if (rest.match) { const f = path.join(dir, 'replays', rest.match + '.json.gz'); console.log(fs.existsSync(f) ? `Inputs of the online match: ${f}` : 'The inputs of the online match are no longer on this server.'); }
}
