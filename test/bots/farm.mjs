// Prints JavaScript for a tab of the live site: it plays matches of THIS copy of the code in up to 10 workers of that browser.
// The page has the published modules, so only the lines that differ from them are sent. node test/bots/farm.mjs <build name> [--boot] [folder with the live files] > text
// In the page: farm.run('name', 'a list of jobs as code'), then farm.state and farm.show('name').
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2).filter(a => a[0] !== '-'), [name = 'a', LIVE = '/tmp/farm/live'] = args, APP = new URL('../../', import.meta.url).pathname, V = process.env.LIVE_V || 'cfae57bc56', out = {};
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
for (const f of walk(LIVE).map(f => path.relative(LIVE, f))) {
  const src = process.env.REF ? execFileSync('git', ['show', process.env.REF + ':app/src/' + f], { cwd: APP, encoding: 'utf8' }) : fs.readFileSync(APP + 'src/' + f, 'utf8'); fs.writeFileSync('/tmp/farm/_new', src); let d = ''; try { execFileSync('diff', [LIVE + '/' + f, '/tmp/farm/_new']); } catch (e) { d = e.stdout.toString(); } if (!d) continue;
  const L = d.split('\n'), P = []; for (let i = 0; i < L.length; i++) { const m = /^(\d+)(?:,(\d+))?([acd])/.exec(L[i]); if (m) P.push(m[3] === 'a' ? [+m[1], 0, []] : [m[1] - 1, (m[2] || m[1]) - m[1] + 1, []]); else if (L[i][0] === '>') P.at(-1)[2].push(L[i].slice(2).replace(/ +\/\/ [^'"`]*$/, '')); } out[f] = P;
}
const boot = `
window.farm = { V: '${V}', B: new URL('./', location.href).href, W: [], q: [], out: {}, builds: {}, err: [], files: ${JSON.stringify(walk(LIVE).map(f => path.relative(LIVE, f)))} };
farm.build = async (name, patches, extra) => { const T = {}, U = {}, L = farm.B + 'live/' + farm.V + '/src/';
  await Promise.all(farm.files.map(async f => { T[f] = await (await fetch(L + f)).text(); })); for (const f in patches) { const l = T[f].split('\\n'); for (const [at, n, ins] of [...patches[f]].reverse()) l.splice(at, n, ...ins); T[f] = l.join('\\n'); } Object.assign(T, extra); farm.text = T;
  const url = f => { if (U[f]) return U[f]; if (!T[f]) throw Error('no ' + f); const dir = f.split('/').slice(0, -1), t = T[f].replace(/(from\\s+|import\\s+)'(\\.[^']+)'/g, (_, a, p) => { const s = [...dir]; for (const x of p.split('/')) if (x === '..') s.pop(); else if (x !== '.') s.push(x); return a + "'" + url(s.join('/')) + "'"; }); return U[f] = URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); };
  farm.builds[name] = ['sim/engine.js', 'sim/field.js', 'analysis/recorder.js', 'core.js'].map(url); farm.core = await import(url('core.js')); return Object.keys(patches); };
farm.pool = n => { const src = \`let R, F, S = {}, M = {}; onmessage = async ({ data: { b, urls, job, B, V } }) => { try { if (!R) { const m = await import(B + 'live/lib-4c8020f9/rapier.mjs'); R = m.default?.init ? m.default : m; F = await (await fetch(B + 'live/models/field.fa53c7ee.json')).text(); for (const i of ['lambdabot', 'vespa', 'wxyz-ri3d']) S[i] = await (await fetch(B + 'live/' + V + '/robots/' + i + '.json')).json(); } if (!M[b]) { const [e, f, r, c] = await Promise.all(urls.map(u => import(u))); M[b] = { ...e, ...f, ...r, ...c }; } const m = M[b], t = performance.now(), o = await m[job.fn || 'playStudy'](job, { ...m, RAPIER: R, fieldData: JSON.parse(F), spec: i => S[i] }); o.ms = Math.round(performance.now() - t); postMessage(o); } catch (e) { postMessage({ error: String(e.stack || e).slice(0, 400) }); } }\`, u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  while (farm.W.length < n) { const w = new Worker(u, { type: 'module' }); w.onmessage = ({ data }) => { if (data.error) farm.err.push(data.error); else (farm.out[w.b] ??= []).push(data); w.busy = 0; farm.next(); }; farm.W.push(w); } };
farm.next = () => { for (const w of farm.W) if (!w.busy && farm.q.length) { const [b, job] = farm.q.shift(); w.busy = 1; w.b = b; w.postMessage({ b, urls: farm.builds[b.split(':')[0]], job, B: farm.B, V: farm.V }); } };
farm.run = (b, jobs) => { for (const j of jobs) farm.q.push([b, j]); farm.next(); return farm.q.length; };
Object.defineProperty(farm, 'state', { get: () => [farm.q.length, farm.W.filter(w => w.busy).length, Object.fromEntries(Object.entries(farm.out).map(([k, v]) => [k, v.length])), farm.err.slice(-2)] });
farm.pool(10);
farm.show = b => { const t = farm.core.table(farm.out[b]), r = x => typeof x === 'number' ? Math.round(x * 100) / 100 : x; return JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, r(v)]))); };
/** two builds or two sets of habits on the same matches: difference of the points per alliance and its standard error */
farm.diff = (a, b, i = 0) => { const B = Object.fromEntries(farm.out[b].map(m => [m.k, m])), d = farm.out[a].filter(m => B[m.k]).map(m => (m.red[i] + m.blue[i] - B[m.k].red[i] - B[m.k].blue[i]) / 2), n = d.length, u = d.reduce((x, y) => x + y, 0) / n; return [n, +u.toFixed(1), +Math.sqrt(d.reduce((x, y) => x + (y - u) ** 2, 0) / n / (n - 1)).toFixed(1)]; };
/** duels: margin of side A */
farm.duel = b => { const d = farm.out[b].map(m => (m.red[0] - m.blue[0]) * (m.k in farm.flip ? farm.flip[m.k] : 1)), n = d.length, u = d.reduce((x, y) => x + y, 0) / n; return [n, +u.toFixed(1), +Math.sqrt(d.reduce((x, y) => x + (y - u) ** 2, 0) / n / (n - 1)).toFixed(1), +(d.filter(x => x > 0).length / n).toFixed(2)]; };
`;
const core = fs.readFileSync(APP + 'test/bots/core.js', 'utf8');
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(','); if (only) { process.stdout.write('Object.assign(farm.P, ' + JSON.stringify(Object.fromEntries(only.map(f => [f, out[f] || []]))) + ');'); process.exit(); }
process.stdout.write((process.argv.includes('--boot') ? boot : '') + `await farm.build(${JSON.stringify(name)}, ${JSON.stringify(out)}${process.argv.includes('--boot') ? ', ' + JSON.stringify({ 'core.js': core }) : ''})`);
