#!/usr/bin/env python3
"""One night on a computer with many cores: prints JavaScript for a tab of the live site that measures everything that depends on the AI drivers, with THIS copy of the code.
  python3 test/ranked/night.py <copy of the public repository> > farm.js
Plans (each match is decided by plan and number alone):
  scale  the Climb scale (test/ranked/plan.js, scaleJob)        check  the check of the finished scale. The page fits the scale itself once the plan "scale" is done
  log    the analysis model (src/analysis/match.mjs), logs without poses
  easy, medium, hard   points of the three levels (test/bots/core.js, levelJob)
  duelM, duelH         Medium and Hard with the FLOWER steps and shooting places of now against those of before (duelJob)
In the page: night.begin(), then night.state, and in the morning await night.pack(), night.piece(0) ... Close the tab at the end.
It works only between 00:30 and 06:30 Vietnam time and keeps to that by itself: outside these hours there are no workers, whatever is in the queue. A match that was cut off is played again.
Results are also kept in the browser (IndexedDB) under the fingerprint of the code; night.back() after a reload takes them up again, night.forget() deletes them."""
import sys, re, json, hashlib, pathlib, importlib.util
sys.dont_write_bytecode = True
ROOT = pathlib.Path(__file__).resolve().parents[3]; app = ROOT / 'app'; pub = pathlib.Path(sys.argv[1]); BASE = 'https://n0tbond-tpham27.github.io/scrimyard/'
if '--base' in sys.argv: BASE = sys.argv[sys.argv.index('--base') + 1]
text = (app / 'test/lab/farm.py').read_text(); ns = {'re': re, 'difflib': __import__('difflib')}; exec(text[text.index('def nocom'):text.index('P, H = {}, {}')], ns); patch, nocom = ns['patch'], ns['nocom']   # the same way of sending only what differs
files, todo = [], ['sim/engine.js', 'sim/field.js', 'game/bots.js', 'game/pilot.js', 'analysis/recorder.js', 'analysis/cycles.js']
while todo:      # these and all that they import
    f = todo.pop()
    if f in files: continue
    files.append(f); todo += [str((pathlib.Path('/') / f).parent.joinpath(m).resolve().relative_to('/')) for m in re.findall(r"(?:from|import)\s+'(\.[^']+)'", (app / 'src' / f).read_text())]
files.sort()
own = {'n/rcore.js': app / 'test/ranked/core.js', 'n/plan.js': app / 'test/ranked/plan.js', 'n/fitting.js': app / 'test/ranked/fitting.js', 'n/bcore.js': app / 'test/bots/core.js', 'n/match.js': ROOT / 'src/analysis/match.mjs', 'n/compact.js': ROOT / 'src/analysis/compact.js'}
P = {}
for f in files:
    a, b = (pub / 'src' / f).read_text(), (app / 'src' / f).read_text()
    if a != b:
        P[f] = patch(a, b); t = a
        for at, n, ins in reversed(P[f]): t = t[:at] + ins + t[at + n:]
        assert t == b, f
squeeze = lambda s: re.sub(r'\n+', '\n', re.sub(r'/\*\*.*?\*/', '', nocom(s), flags=re.S))
X = {k: v.read_text() if v.is_relative_to(app) and (pub / v.relative_to(app)).exists() and (pub / v.relative_to(app)).read_text() == v.read_text() else squeeze(v.read_text()) for k, v in own.items()}
there = {k: str(own[k].relative_to(app)) for k in own if own[k].is_relative_to(app) and (pub / own[k].relative_to(app)).exists() and (pub / own[k].relative_to(app)).read_text() == X[k]}      # already on the site: fetched like the rest
X['n/compact.js'] = X['n/compact.js'][:X['n/compact.js'].index('export function grow')]
J = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
ver = (pub / 'live/number.txt').read_text().split()[1]; libs = max((pub / 'live').glob('lib-*/rapier.mjs'), key=lambda p: p.stat().st_mtime).parent.name
if (pub / 'live/libs.txt').exists(): libs = next((l.split()[0] for l in reversed((pub / 'live/libs.txt').read_text().split('\n')) if l.strip() and (pub / 'live' / l.split()[0]).exists()), libs)
field = next((pub / 'live/models').glob('field.*.json')).name; robots = {i: (app / f'assets/robots/{i}.json').read_text() for i in ('lambdabot', 'vespa', 'wxyz-ri3d')}
code = hashlib.sha1('\n'.join([(app / 'src' / f).read_text() for f in files] + [X[k] for k in own]).encode()).hexdigest()[:10]
print('window.nightP = %s; window.nightX = %s;' % (J(P), J({k: v for k, v in X.items() if k not in there})))
print(r"""window.night = { B: new URL('./', '%BASE%').href, W: [], q: [], out: {}, err: [], fails: {}, most: 10, from: 30, to: 390, code: '%CODE%' };
{ const T = {}, U = {}, files = %FILES%;
await Promise.all(files.map(async f => { let t = await (await fetch(night.B + 'src/' + f, { cache: 'no-store' })).text(); for (const [at, n, ins] of [...(nightP[f] || [])].reverse()) t = t.slice(0, at) + ins + t.slice(at + n); T[f] = t; })); Object.assign(T, nightX); for (const [k, v] of Object.entries(%THERE%)) T[k] = await (await fetch(night.B + v, { cache: 'no-store' })).text();
night.hash = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(files.concat(%OWN%).map(f => T[f]).join('\n'))))].slice(0, 5).map(x => x.toString(16).padStart(2, '0')).join(''); if (night.hash !== night.code) throw Error('not the code that was meant: ' + night.hash);
const url = f => { if (U[f]) return U[f]; if (!T[f]) throw Error('no ' + f); const dir = f.split('/').slice(0, -1), t = T[f].replace(/((?:from|import)\s+)'(\.[^']+)'/g, (_, a, p) => { const s = [...dir]; for (const x of p.split('/')) if (x === '..') s.pop(); else if (x !== '.') s.push(x); return a + "'" + url(s.join('/')) + "'"; }); return U[f] = URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); };
night.urls = ['sim/engine.js', 'sim/field.js', 'game/bots.js', 'game/pilot.js', 'analysis/recorder.js', 'analysis/cycles.js', 'n/rcore.js', 'n/plan.js', 'n/bcore.js', 'n/match.js', 'n/compact.js'].map(url); night.fit = await import(url('n/fitting.js')); }
night.data = { field: await (await fetch(night.B + 'live/models/%FIELD%')).json() }; for (const i of ['lambdabot', 'vespa', 'wxyz-ri3d']) night.data[i] = await (await fetch(night.B + 'live/%VER%/robots/' + i + '.json')).json();
night.pool = n => { const src = `let E, D; const mod = {}; onmessage = async ({ data: { B, urls, plan, k, sc, data } }) => { try { if (data) D = data; if (!E) { const m = await import(B + 'live/%LIB%/rapier.mjs'), RAPIER = m.default?.init ? m.default : m, [e, f, b, p, r, c, rc, pl, bc, ma, co] = await Promise.all(urls.map(u => import(u))); Object.assign(mod, { r, c, rc, pl, bc, ma, co }); E = { RAPIER, createSim: e.createSim, startPoseFor: f.startPoseFor, LEVELS: b.LEVELS, canExtract: p.canExtract, Recorder: r.Recorder, fieldData: D.field, field: D.field, SPEC: { lambdabot: D.lambdabot, vespa: D.vespa, 'wxyz-ri3d': D['wxyz-ri3d'] }, spec: i => D[i] }; }
const t = performance.now(); let o; const { r, c, rc, pl, bc, ma, co } = mod, OLD = { places: false, visit: false }, study = async j => { const s = await bc.playStudy(j, E); return { red: s.red, blue: s.blue, cards: s.cards, foul: s.foul, p: s.p, flip: j.flip }; };
if (plan === 'scale') { const m = await rc.playJob(pl.scaleJob(k), E); o = { red: m.red, blue: m.blue, cards: m.cards, h: m.h }; }
else if (plan === 'check') { const S = ${'`${line}`'}, tab = sc, R = { offense: tab.o, defense: tab.d }, K = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4], ln = (x, X, Y) => { let i = 1; while (i < X.length - 1 && x > X[i]) i++; const q = Math.min(1, Math.max(0, (x - X[i - 1]) / (X[i] - X[i - 1]))); return Y[i - 1] + q * (Y[i] - Y[i - 1]); }; const m = await rc.playJob(pl.checkJob(k, { RANGE: [tab.lo, tab.hi], inReach: (v, id, st = 'offense') => v >= R[st][id][0] && v <= R[st][id].at(-1), strengthFor: (v, id, st = 'offense') => +ln(v, R[st][id], K).toFixed(3) }), E); o = { red: m.red, blue: m.blue, cards: m.cards, h: m.h }; }
else if (plan === 'log') o = { log: co.shrink(await ma.play(k, E), { ...r, ...c }) };
else if (plan === 'duelM' || plan === 'duelH') o = await study(bc.duelJob(k, plan === 'duelM' ? 'regional' : 'worlds', {}, OLD));
else o = await study(bc.levelJob(k, { easy: 'rookie', medium: 'regional', hard: 'worlds' }[plan]));
postMessage({ plan, k, ms: Math.round(performance.now() - t), ...o }); } catch (e) { postMessage({ error: plan + ' ' + k + ' ' + String(e.stack || e).slice(0, 300) }); } }`, u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  while (night.W.length < n) { const w = new Worker(u, { type: 'module' }); w.onmessage = ({ data }) => { const j = w.busy; w.busy = 0; if (data.error) { night.err.push(data.error); const id = j.join(); if ((night.fails[id] = (night.fails[id] || 0) + 1) < 3) night.q.push(j); if (night.err.length > 60) night.to = 0; } else { night.out[data.plan + data.k] = data; night.keep(data); } night.next(); }; w.onerror = e => { night.err.push('worker ' + e.message); if (w.busy) night.q.push(w.busy); w.busy = 0; w.dead = 1; if (night.err.length > 60) night.to = 0; }; night.W.push(w); } };
night.minute = () => Math.floor((Date.now() / 60000 + 420) % 1440); night.may = () => { const t = night.minute(); return t >= night.from && t < night.to; };
night.count = p => Object.values(night.out).filter(o => o.plan === p).length;
/** the check needs the finished scale: fitted here as soon as the last match of the plan "scale" is in */
night.scale = () => { if (night.sc) return night.sc; const l = Object.values(night.out).filter(o => o.plan === 'scale'); if (!l.length || night.q.some(j => j[0] === 'scale') || night.W.some(w => w.busy?.[0] === 'scale')) return null; l.sort((a, b) => a.k - b.k); night.sc = night.fit.tables(night.fit.fit(night.fit.rows(l.map(o => ({ k: o.k, red: o.red[0], blue: o.blue[0] }))))); night.sc.from = l.length; night.keep({ plan: 'fitted', k: 0, sc: night.sc }); return night.sc; };
night.take = () => { for (let i = 0; i < night.q.length; i++) { if (night.q[i][0] === 'check' && !night.scale()) continue; return night.q.splice(i, 1)[0]; } return null; };
night.next = () => { if (!night.may()) return; for (const w of night.W) if (!w.busy && !w.dead) { const j = night.take(); if (!j) return; w.busy = j; w.postMessage({ B: night.B, urls: night.urls, plan: j[0], k: j[1], sc: j[0] === 'check' ? night.sc : null, data: w.fed ? null : night.data }); w.fed = 1; } };
/** twice a minute: workers in the hours that are allowed, none outside. A match that was cut off goes back to the front */
night.tick = () => { night.W = night.W.filter(w => !w.dead || (w.terminate(), 0)); if (night.may() && night.q.length) { night.pool(night.most); night.next(); } else if (night.W.length && (!night.may() || night.W.every(w => !w.busy))) { for (const w of night.W) { if (w.busy) night.q.unshift(w.busy); w.terminate(); } night.W = []; } };
/** lists mixed evenly, so that a night that ends early still has some of everything */
night.mix = (...L) => { const all = L.flatMap(([p, a, b]) => Array.from({ length: b - a }, (_, i) => [(i + .5) / (b - a), [p, a + i]])); return all.sort((x, y) => x[0] - y[0]).map(x => x[1]); };
night.plan = %PLAN%;
night.begin = () => { const have = new Set(Object.keys(night.out)); night.q = night.plan.flatMap(l => night.mix(...l)).filter(([p, k]) => !have.has(p + k) && !(p === 'log' && k >= 700 && k < 10000 && !night.explore(k))); night.tick(); return night.state; };
/** from number 700 on only the matches with orders given by lot are wanted (setup() in match.mjs draws the kind with its second random number) */
night.explore = id => { let a = id * 7919 + 17; const r = () => { a |= 0; a = a + 0x9E3779B9 | 0; let t = a ^ a >>> 16; t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return ((t ^ t >>> 15) >>> 0) / 4294967296; }; return r() >= .7; };
night.db = new Promise(ok => { const r = indexedDB.open('night-' + night.code, 1); r.onupgradeneeded = () => r.result.createObjectStore('out', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
night.keep = async o => { const d = await night.db; d?.transaction('out', 'readwrite').objectStore('out').put({ id: o.plan + o.k, ...o }); };
night.back = async () => { const d = await night.db; if (!d) return 0; const l = await new Promise(ok => { const r = d.transaction('out').objectStore('out').getAll(); r.onsuccess = () => ok(r.result); }); for (const { id, ...o } of l) if (o.plan === 'fitted') night.sc = o.sc; else night.out[id] ??= o; return l.length; };
night.forget = () => night.db.then(d => { d?.close(); indexedDB.deleteDatabase('night-' + night.code); });
/** everything as one text, packed; piece(i) is a part of 250,000 characters */
night.pack = async () => { const t = JSON.stringify({ code: night.code, sc: night.sc || null, err: night.err.slice(-20), ua: navigator.userAgent, out: Object.values(night.out) }), b = new Uint8Array(await new Response(new Blob([t]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 30000) s += String.fromCharCode(...b.subarray(i, i + 30000)); night.text = btoa(s); const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join(''); return { matches: Object.keys(night.out).length, pieces: Math.ceil(night.text.length / 250000), bytes: b.length, sha256: h }; };
night.piece = i => 'P' + String(i).padStart(2, '0') + ':' + night.text.slice(i * 250000, (i + 1) * 250000);
Object.defineProperty(night, 'state', { get: () => { const n = {}, ms = {}; for (const o of Object.values(night.out)) { n[o.plan] = (n[o.plan] || 0) + 1; ms[o.plan] = (ms[o.plan] || 0) + o.ms; } const left = {}; for (const [p] of night.q) left[p] = (left[p] || 0) + 1; return { code: night.code, vietnam: `${Math.floor(night.minute() / 60)}:${String(night.minute() % 60).padStart(2, '0')}`, may: night.may(), workers: night.W.length, busy: night.W.filter(w => w.busy).length, done: n, left, seconds: Object.fromEntries(Object.keys(n).map(p => [p, Math.round(ms[p] / n[p] / 100) / 10])), sc: night.sc || null, err: night.err.length, last: night.err.at(-1) }; } });
night.timer = setInterval(night.tick, 30000); night.state""".replace("const S = ${'`${line}`'}, tab = sc", 'const tab = sc').replace('%THERE%', J(there)).replace('%BASE%', BASE).replace('%CODE%', code).replace('%FILES%', J(files)).replace('%OWN%', J(list(own))).replace('%FIELD%', field).replace('%VER%', ver).replace('%LIB%', libs)
 .replace('%PLAN%', J([[['scale', 0, 1500], ['log', 0, 700]], [['check', 0, 1200], ['log', 10000, 10280], ['log', 700, 2100], ['easy', 1000, 1060], ['medium', 1000, 1060], ['hard', 1000, 1060], ['duelM', 0, 100], ['duelH', 0, 100]]])))
print('code', code, 'version', ver, libs, field, 'patched', list(P), file=sys.stderr)
