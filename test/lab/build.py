#!/usr/bin/env python3
"""Fits the model on the study, measures its error on robots it has not seen, works out what the game page shows, and writes src/lab/data.js.
python3 test/lab/build.py data.jsonl [bootstraps] [note]"""
import sys, json, base64, pathlib, numpy as np
import mech, fit
from mech import *
B = int(sys.argv[2]) if len(sys.argv) > 2 else 60; NOTE = sys.argv[3] if len(sys.argv) > 3 else ''
rng = np.random.default_rng(1); OUT = pathlib.Path(__file__).resolve().parents[2]/'src/lab/data.js'
PAGE = [k for k, *_ in PAR if k not in ('far', 'near', 'marg', 'bv', 'bw', 'hb', 'hA', 'hA4', 'hA5')]
best = solve(np.ones(n, bool)); q = unpack(best); boots = []
for b in range(B):
    w = np.bincount(rng.integers(0, n, n), minlength=n).astype(float); boots.append(unpack(solve(np.ones(n, bool), best, w)))
v0 = np.array([q[k] for k in PAGE]); V = np.array([[u[k] for k in PAGE] for u in boots]); span = np.abs(V - v0).max(0) + 1e-9
raw = np.clip(np.round((V - v0)/span*127.5 + 127.5), 0, 255).astype(np.uint8)
r3 = lambda a, d=4: [float(f'{x:.{d}g}') for x in a]
data = dict(fit=dict(names=PAGE, best=r3(v0, 5), span=r3(span, 3), boot=base64.b64encode(raw.tobytes()).decode()))
# ---- error. Out of fold on the study: single matches and the level; check matches: differences on robots of their own
out = cv(lambda tr, te: points(unpack(solve(tr, best)), te)[0], 'cycle model'); e = Y - out; match_sd = float(e.std())
err = dict(match=round(match_sd, 1), r2=round(1 - float((e**2).mean()/Y.var()), 3), level=2., off=3., checks=0)
C = [m for m in M if m['plan'] == 'check']; checks = []
def feats(ms): return np.array([[num(d) for d in m['r']] for m in ms], float)
if C:
    by = {}
    for m in C: by.setdefault(m['hh'], {})[m['k']] = m
    for h, ms in sorted(by.items()):
        pairs = [(ms[k], ms[k+1]) for k in ms if k % 2 == 0 and k+1 in ms]
        if len(pairs) < 3: continue
        d = np.array([b['red'][0]-b['red'][8]-a['red'][0]+a['red'][8] for a, b in pairs], float); sX = mech.X
        mech.X = feats([a for a, _ in pairs]); pa = points(q)[0][:, 0]; mech.X = feats([b for _, b in pairs]); pb = points(q)[0][:, 0]; mech.X = sX
        lv = np.array([a['red'][0]-a['red'][8] for a, _ in pairs]); checks.append((h, pairs[0][0]['key'], len(d), d.mean(), d.std(ddof=1)/np.sqrt(len(d)), (pb-pa).mean(), lv.mean(), lv.std(ddof=1)/np.sqrt(len(d)), pa.mean()))
    c = np.array([x[2:] for x in checks]); pool = lambda k: np.sqrt((c[:, 0]*c[:, k]**2*(c[:, 0]-1)).sum()/(c[:, 0]-1).sum()); c[:, 2], c[:, 5] = pool(2)/np.sqrt(c[:, 0]), pool(5)/np.sqrt(c[:, 0]);  # one spread for all robots: a few pairs do not tell their own
    real, se, said = c[:, 1], c[:, 2], c[:, 3]; off = float(np.sqrt(max(((real-said)**2 - se**2).mean(), 1.)))   # what is left after the luck of the matches: the model's own error for a step as big as those of the check
    sl = float((said*real/se**2).sum()/(said**2/se**2).sum()); err.update(slope=round(sl, 2), slopeSd=round(float(1/np.sqrt((said**2/se**2).sum())), 2), off=round(off, 1), inside=round(float((np.abs(real-said) < 1.645*np.hypot(se, off)).mean()), 2), level=round(float(np.sqrt(max(1., ((c[:, 4]-c[:, 6])**2 - c[:, 5]**2).mean()))), 1), checks=len(c), checkMatches=int(2*c[:, 0].sum()), rmse=round(float(np.sqrt(((real-said)**2).mean())), 1), noise=round(float(np.sqrt((se**2).mean())), 1), r=round(float(np.corrcoef(real, said)[0, 1]), 2))
    print('robot  step     pairs  really      said   level really/said'); [print(f'{h:3} {k:8} {m:4} {a:6.1f} +-{b:4.1f} {p:6.1f}   {l:6.1f} +-{ls:4.1f} {lp:6.1f}') for h, k, m, a, b, p, l, ls, lp in checks]
data['error'] = err; print(err)
# ---- time: a straight line for each kind of second
keys = ['collect', 'pick', 'drive', 'aim', 'wait', 'flower', 'end', 'other']; I2 = {k: i for i, k in enumerate(PER)}; T = P[:, :, [I2['collect'], I2['pick'], I2['drive'], I2['aim'], I2['wait'], I2['flowerS'], I2['parkS'], I2['pause']]].copy(); T[:, :, 5] += P[:, :, I2['place']]; T[:, :, 0] = np.maximum(0, T[:, :, 0] - T[:, :, 1])
T[:, :, 7] += P[:, :, I2['idle']] + P[:, :, I2['defence']]; T = T.reshape(-1, 8); T = T/T.sum(1, keepdims=True)
cols = [I[k] for k in 'speed accel half hold pick width aim shot hit turret fly fl flS nectar park def driver'.split()]; F = X.reshape(-1, X.shape[2])[:, cols]; mid = F.mean(0); A = np.hstack([np.ones((len(F), 1)), F - mid]); W = np.linalg.solve(A.T@A + np.eye(A.shape[1])*1e-3, A.T@T)
data['time'] = dict(keys=keys, mid=r3(mid), b=[r3(w, 3) for w in W.T]); print('time R2', (1 - ((T - A@W)**2).sum(0)/((T - T.mean(0))**2).sum(0)).round(2))
# ---- what the simulations say: averages over all robots of the study, straight from the matches. Everything else about the robots is taken out by a linear fit, ranges by drawing matches again
own = lambda k: np.concatenate([X[:, :2, I[k]].sum(1), X[:, 2:, I[k]].sum(1)]); foe = lambda k: np.concatenate([X[:, 2:, I[k]].sum(1), X[:, :2, I[k]].sum(1)]); y = Y.T.reshape(-1); foul = 0
def effect(cols_, target=y, base=None):
    """points for one robot having it, with 90 % range. cols_: list of (n x 4) arrays"""
    Z4 = [np.concatenate([c[:, :2].sum(1), c[:, 2:].sum(1)]) for c in cols_]; O4 = [np.concatenate([c[:, 2:].sum(1), c[:, :2].sum(1)]) for c in cols_]
    skip = base or []; keep = [k for k in NAMES if k not in skip]; A = np.stack(Z4 + O4 + [own(k) for k in keep] + [foe(k) for k in keep] + [np.ones(2*n)], 1).astype(float); A0 = A.copy(); mu = A0[:, :-1].mean(0); A0[:, :-1] -= mu
    def go(w): AW = A0*w[:, None]; return np.linalg.solve(AW.T@A0 + 1e-6*np.eye(A.shape[1]), AW.T@target)[:2*len(cols_)]
    b0 = go(np.ones(2*n)); R = []
    for _ in range(200): c = np.bincount(rng.integers(0, n, n), minlength=n); R.append(go(np.concatenate([c, c]).astype(float)))
    s = np.std(R, 0); return [(round(float(v), 1), round(float(v - 1.645*t), 1), round(float(v + 1.645*t), 1)) for v, t in zip(b0, s)]
G = {}; D4 = lambda f: np.array([[float(f(d)) for d in m['r']] for m in S]); count = lambda c: int(c.sum())
tips = np.array([[m['red'][1], m['blue'][1]] for m in S]); G['score'] = dict(mean=round(float(y.mean()), 1), lo=round(float(np.quantile(y, .1))), hi=round(float(np.quantile(y, .9))), tips=round(float(tips.mean()), 2))
parts = np.array([[[s_[2]*20, s_[3] - s_[2]*20, (s_[1] - s_[2])*20, s_[4], s_[5], s_[6], s_[7]] for s_ in (m['red'], m['blue'])] for m in S], float).reshape(-1, 7).mean(0); G['parts'] = r3(parts, 3)
at = np.array([t[0] for m in S for t in m['tips']]); G['tipAt'] = [round(float(((at >= a) & (at < a + 10)).sum()/(2*n)), 3) for a in range(0, 170, 10)]
LN = np.array([m['line'][:32] for m in S], float).reshape(n, 16, 2).mean((0, 2)); tot = float(np.mean([[m['red'][0], m['blue'][0]] for m in S])); G['line'] = r3(np.append(LN, tot), 4)
at_ = lambda t: float(np.interp(t, np.append(np.arange(16)*10, 158), np.append(LN, tot))); G['late'] = round(tot - at_(128), 1); G['before'] = round((at_(128) - at_(38))/3, 1)
c = [D4(lambda d, h=h: d['hold'] == h) for h in (1, 2, 3)]; r = effect(c, base=['hold']); G['hold'] = [[h, *[-x for x in (r[h-1][0], r[h-1][2], r[h-1][1])]] if False else [h, *r[h-1], count(c[h-1])] for h in (1, 2, 3)] + [[4, 0, 0, 0, count(D4(lambda d: d['hold'] == 4))]]
c = [D4(lambda d, f=f: d.get('from', -1) == f) for f in (0, 1, 2)]; r = effect(c, base=['near', 'far']); G['from'] = [[f, *r[f], count(c[f])] for f in (0, 1, 2)]
r = effect([D4(lambda d: d['flower'] > 0 and d['play'] == 'flowers')], base=['fl', 'flS']); G['flower'] = [*r[0], count(D4(lambda d: d['flower'] > 0 and d['play'] == 'flowers'))]; G['flowerFoe'] = list(r[1])
r = effect([D4(lambda d: d['nectar'])], base=['nectar']); G['nectar'] = [*r[0], count(D4(lambda d: d['nectar']))]; G['nectarFoe'] = list(r[1])
def sides(on, off):
    """the same between two kinds of ALLIANCES (true or false for each side of each match)"""
    keep = [k for k in NAMES if k != 'nectar']; w0 = on.T.reshape(-1) | off.T.reshape(-1); A = np.stack([on.T.reshape(-1)] + [own(k) for k in keep] + [np.ones(2*n)], 1).astype(float); A[:, 1:-1] -= A[w0, 1:-1].mean(0)
    def go(w): AW = A*(w*w0)[:, None]; return np.linalg.solve(AW.T@A + 1e-6*np.eye(A.shape[1]), AW.T@y)[0]
    v = go(np.ones(2*n)); s = np.std([go(np.concatenate([c, c]).astype(float)) for c in (np.bincount(rng.integers(0, n, n), minlength=n) for _ in range(200))]); return [round(float(v), 1), round(float(v - 1.645*s), 1), round(float(v + 1.645*s), 1), int(on.sum())]
NN = X[:, :, I['nectar']]; NO = np.stack([NN[:, 0] + NN[:, 1], NN[:, 2] + NN[:, 3]], 1); NF = NO[:, ::-1]; full = np.repeat(X[:, :, I['fl']].sum(1, keepdims=True) == 0, 2, 1)
G['nectarBy'] = [['alone', *sides((NO == 1) & (NF == 0), (NO == 0) & (NF == 0))], ['full', *sides((NO == 1) & (NF == 0) & full, (NO == 0) & (NF == 0) & full)], ['foe', *sides((NO == 1) & (NF == 1), (NO == 0) & (NF == 1))], ['mate', *sides((NO == 2) & (NF == 0), (NO == 1) & (NF == 0))]]; print(G['nectarBy'])
r = effect([D4(lambda d: d['play'] == 'defence')], base=['def']); G['def'] = [*r[0], count(D4(lambda d: d['play'] == 'defence'))]; G['defFoe'] = list(r[1])
c = [D4(lambda d, a=a: d['auto'] == a) for a in AUTO[1:]]; r = effect(c, base=['a1', 'a2', 'a3', 'a4', 'a5']); G['auto'] = [[i+1, *r[i], count(c[i])] for i in range(5)]
c = [D4(lambda d: not d['park'])] + [D4(lambda d, a=a: d['park'] and a <= d.get('margin', 2) < a + 3) for a in (3, 6, 9)]; r = effect(c, base=['park', 'margin']); G['park'] = [['no', *r[0], count(c[0])]] + [[[3, 6, 9][i], *r[i+1], count(c[i+1])] for i in range(3)]
G['parked'] = round(float(P[:, :, I2['parked']][D4(lambda d: d['park']) > 0].mean()), 2)
SP, TT = [.8, 1.2, 1.6, 2., 2.3, 9.], [0, 1, 1.5, 2, 9.]; c = [D4(lambda d, i=i: SP[i] <= d['speed'] < SP[i+1]) for i in range(5)]; r = effect([c[i] for i in (0, 1, 3, 4)], base=['speed']); r.insert(2, (0, 0, 0)); G['speed'] = [[i, *r[i], count(c[i])] for i in range(5)]
c = [D4(lambda d, i=i: TT[i] <= d['accel'] < TT[i+1]) for i in range(4)]; r = effect(c[:3], base=['accel']); G['start'] = [[i, *r[i], count(c[i])] for i in range(3)] + [[3, 0, 0, 0, count(c[3])]]
r = effect([D4(lambda d: d['fly'])], base=['fly']); G['fly'] = [*r[0], count(D4(lambda d: d['fly']))]
data['game'] = G; data['n'] = n; data['note'] = NOTE
OUT.write_text('// Written by test/lab/build.py from ' + f'{n} matches of the study and {len(C)} of the check. Do not edit.\nexport const DATA = ' + json.dumps(data, separators=(',', ':')) + ';\n'); print(json.dumps(G, indent=0)[:3000]); print(OUT.stat().st_size, 'bytes'); print({k: round(float(v), 2) for k, v in q.items()})
