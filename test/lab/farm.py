#!/usr/bin/env python3
"""Prints JavaScript for a tab of the live site: it plays the matches of test/lab/plan.js in workers of that browser, with THIS copy of the code.
The site serves the plain sources under src/, so only what differs from them is sent, letter by letter. python3 test/lab/farm.py <copy of the public repository> > text
In the page: lab.night(4000, 1280) queues the study and the check, mixed, so that a run that ends early is still of use. lab.state, lab.take(). Close the tab at the end.
It works only between 00:30 and 06:30 Vietnam time, when nobody needs the computer. It keeps to that by itself: outside these hours there are no workers at all, whatever is in the queue.
Results are also kept in the browser (IndexedDB "lab-farm") until lab.forget(). BASE=<address of the site> for a try elsewhere."""
import os, sys, re, json, difflib, hashlib, pathlib
pub = pathlib.Path(sys.argv[1]); app = pathlib.Path(__file__).resolve().parents[2]
files = "analysis/recorder.js game/autos.js game/bots.js game/geom.js game/human.js game/match.js game/nav.js game/pilot.js game/rules.js game/scoring.js game/strength.js modes/summary.js shared/constants.js sim/aim.js sim/balls.js sim/engine.js sim/field.js sim/robot/arm.js sim/robot/drivetrain.js sim/robot/intake.js sim/robot/mathx.js sim/robot/motor.js sim/robot/shooter.js sim/robot/spec.js sim/robot.js".split()
def nocom(t):  # comments at the end of a line and whole comment lines, where that is safe
    out = []
    for l in t.split('\n'):
        if re.match(r'\s*(//|/\*\*.*\*/\s*$)', l): continue
        m = re.search(r'\s//\s[^\'"`]*$', l); out.append(l[:m.start()] if m else l)
    return '\n'.join(x for x in out if x.strip())
tok = lambda t: re.findall(r'\w+|\s+|[^\w\s]', t)
def patch(a, b):
    A, B, P, pos = tok(a), tok(b), [], [0]
    for x in A: pos.append(pos[-1] + len(x))
    for op, i, j, k, l in difflib.SequenceMatcher(None, A, B, False).get_opcodes():
        if op != 'equal':
            ins = ''.join(B[k:l])
            if P and i and pos[i] - (P[-1][0] + P[-1][1]) < 6: q = P[-1]; q[2] += a[q[0] + q[1]:pos[i]] + ins; q[1] = pos[j] - q[0]
            else: P.append([pos[i], pos[j] - pos[i], ins])
    return P
P, H = {}, {}
for f in files:
    a, b = (pub / 'src' / f).read_text(), (app / 'src' / f).read_text(); p = []
    if a != b and '--plain' not in sys.argv: # --plain: the simulation as it is on the site, comments of new lines are left out: they change nothing
        p = patch(a, b)
        P[f] = p; t = a
        for at, n, ins in reversed(p): t = t[:at] + ins + t[at + n:]
        assert t == b, f
# from design.js the matches need three lines
own = {'lab/robot.js': 'src/lab/robot.js', 'lab/design.js': 'src/lab/design.js', 'lab/core.js': 'test/lab/core.js', 'lab/plan.js': 'test/lab/plan.js'}
there = {k: v for k, v in own.items() if '--plain' not in sys.argv and (pub / v).exists() and (pub / v).read_text() == (app / v).read_text()}  # already on the site: fetched like the rest
extra = {k: re.sub(r"'\.\./\.\./src/", "'../", nocom((app / v).read_text())) for k, v in own.items() if k not in there}
print('window.labP = { X: {} };')
print("window.lab = { B: new URL('./', '%s').href, W: [], q: [], out: [], err: [], sent: 0, most: 8, from: 30, to: 390 };" % os.environ.get('BASE', 'https://n0tbond-tpham27.github.io/scrimyard/'))
if 'lab/design.js' in extra: extra['lab/design.js'] = '\n'.join(l for l in extra['lab/design.js'].split('\n') if re.match(r'export const (BANDS|BODIES|AUTOS) ', l))
J = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
for k, v in P.items(): print('labP[%s] = %s;' % (J(k), J(v)))
for k, v in extra.items(): print('labP.X[%s] = %s;' % (J(k), J(v)))
print('{ const T = {}, U = {}, files = %s, P = labP, X = labP.X;' % J(files))
print(("""await Promise.all(files.map(async f => { let t = await (await fetch(lab.B + 'src/' + f)).text(); for (const [at, n, ins] of [...(P[f] || [])].reverse()) t = t.slice(0, at) + ins + t.slice(at + n); T[f] = t; })); Object.assign(T, X); for (const [k, v] of Object.entries(%s)) T[k] = (await (await fetch(lab.B + v)).text()).replaceAll("'../../src/", "'../");
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].slice(0, 5).map(x => x.toString(16).padStart(2, '0')).join(''); lab.hash = await hex(files.map(f => T[f]).join('\\n')); lab.own = await hex(['lab/robot.js', 'lab/core.js', 'lab/plan.js'].map(f => T[f].replace(/\\s+/g, '')).join());
const url = f => { if (U[f]) return U[f]; if (!T[f]) throw Error('no ' + f); const dir = f.split('/').slice(0, -1), t = T[f].replace(/((?:from|import)\\s+)'(\\.[^']+)'/g, (_, a, p) => { const s = [...dir]; for (const x of p.split('/')) if (x === '..') s.pop(); else if (x !== '.') s.push(x); return a + "'" + url(s.join('/')) + "'"; }); return U[f] = URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); };
lab.urls = ['sim/engine.js', 'sim/field.js', 'lab/core.js', 'lab/plan.js'].map(url); }
lab.data = { field: await (await fetch(lab.B + 'live/models/FIELD')).json() }; for (const i of ['lambdabot', 'vespa', 'wxyz-ri3d']) lab.data[i] = await (await fetch(lab.B + 'live/VER/robots/' + i + '.json')).json(); // now, because a later update of the site may take this version away
lab.pool = n => { const src = `let E, P; onmessage = async ({ data: { B, urls, plan, k, data } }) => { try { if (!E) { const m = await import(B + 'live/LIB/rapier.mjs'), RAPIER = m.default?.init ? m.default : m, [e, f, c, p] = await Promise.all(urls.map(u => import(u))); E = { RAPIER, ...e, ...f, ...c, fieldData: data.field, spec: i => data[i] }; P = p; } const t = performance.now(), o = await E.playLab(P[plan](k), E); o.plan = plan; o.ms = Math.round(performance.now() - t); postMessage(o); } catch (e) { postMessage({ error: k + ' ' + String(e.stack || e).slice(0, 300) }); } }`, u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  while (lab.W.length < n) { const w = new Worker(u, { type: 'module' }); w.onmessage = ({ data }) => { if (data.error) { w.fed = 0; lab.err.push(data.error); lab.q.push(w.busy); if (lab.err.length > 40) lab.to = 0; } else { lab.out.push(data); lab.keep(data); } w.busy = 0; lab.next(); }; w.onerror = e => { lab.err.push('worker ' + e.message); w.busy = 0; }; lab.W.push(w); } };
/** minutes since midnight in Vietnam; from, to: the hours in which this computer may work (00:30 to 06:30) */
lab.minute = () => Math.floor((Date.now() / 60000 + 420) % 1440); lab.may = () => { const t = lab.minute(); return t >= lab.from && t < lab.to; };
lab.next = () => { for (const w of lab.W) if (!w.busy && lab.q.length && lab.may()) { const job = lab.q.shift(), [plan, k] = job; w.busy = job; w.postMessage({ B: lab.B, urls: lab.urls, plan, k, data: w.fed ? null : lab.data }); w.fed = 1; } };
/** twice a minute: workers in the hours that are allowed, none outside. A match that was cut off goes back to the front of the queue */
lab.tick = () => { if (lab.may() && lab.q.length) { lab.pool(lab.most); lab.next(); } else if (lab.W.length && (!lab.may() || lab.W.every(w => !w.busy))) { for (const w of lab.W) { if (w.busy) lab.q.unshift(w.busy); w.terminate(); } lab.W = []; } };
lab.run = (plan, a, b) => { for (let k = a; k < b; k++) lab.q.push([plan, k]); lab.tick(); return lab.q.length; };
lab.night = (n, m) => { let j = 0; for (let k = 0; k < n; k++) { lab.q.push(['study', k]); while (j < m && j < (k + 1) * m / n) lab.q.push(['check', j++]); } lab.tick(); return lab.state; };
lab.db = new Promise(ok => { const r = indexedDB.open('lab-farm', 1); r.onupgradeneeded = () => r.result.createObjectStore('out', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
lab.keep = async o => { const d = await lab.db; d?.transaction('out', 'readwrite').objectStore('out').put({ id: o.plan + o.k, ...o }); };
/** after a reload: what an earlier tab had finished is not played again (same code only) */
lab.back = async () => { const d = await lab.db; if (!d) return 0; const l = await new Promise(ok => { const r = d.transaction('out').objectStore('out').getAll(); r.onsuccess = () => ok(r.result); }), have = new Set(lab.out.map(o => o.plan + o.k)); for (const o of l) if (!have.has(o.id)) { lab.out.push(o); have.add(o.id); } lab.q = lab.q.filter(([p, k]) => !have.has(p + k)); return l.length; };
lab.forget = () => lab.db.then(d => { d?.close(); indexedDB.deleteDatabase('lab-farm'); });
/** results that were not fetched yet, as short text: one line a match, most numbers whole */
lab.take = (n = 1e9) => { const l = lab.out.slice(lab.sent, lab.sent + n); lab.sent += l.length; return l.map(o => [o.plan, o.k, o.seed, o.red.join(), o.blue.join(), o.p.map(p => p.join()).join('/'), o.tips.map(t => t.join()).join('/'), o.line.join(), o.miss.map(m => m.join()).join('/'), o.ms, o.h].join(';')).join('\\n'); };
Object.defineProperty(lab, 'state', { get: () => ({ hash: lab.hash, own: lab.own, vietnam: `${Math.floor(lab.minute() / 60)}:${String(lab.minute() % 60).padStart(2, '0')}`, may: lab.may(), workers: lab.W.length, waiting: lab.q.length, busy: lab.W.filter(w => w.busy).length, done: lab.out.length, sent: lab.sent, ms: lab.out.length ? Math.round(lab.out.reduce((s, o) => s + o.ms, 0) / lab.out.length) : 0, err: lab.err.length, last: lab.err.at(-1) }) });
lab.timer = setInterval(lab.tick, 30000); lab.state""").replace('%s', J(there), 1).replace('LIB', sorted(x.name for x in (pub/'live').glob('lib-*'))[-1]).replace('VER', json.load(open(pub/'live'/'number.txt')) if False else sys.argv[2]).replace('FIELD', next((pub/'live'/'models').glob('field.*.json')).name))
H = hashlib.sha1('\n'.join((app/'src'/f).read_text() for f in files).encode()).hexdigest()[:10]; print('// hash', H, file=sys.stderr)
