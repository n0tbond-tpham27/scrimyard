#!/usr/bin/env python3
"""Compares ways to predict a match from the numbers of its four robots. python3 fit.py data.jsonl"""
import sys, json, numpy as np
from scipy.optimize import least_squares
SIDE = ['total','tips','tipsAuto','auto','cell','garden','park','flower','foulPts']; PER = ['shots','hits','near','mid','far','gets','loads','collect','pick','drive','aim','wait','flowerS','place','defence','parkS','pause','idle','moving','placed','parked','fouls','late']
M = [json.loads(l) for l in open(sys.argv[1])]; S = [m for m in M if m['plan'] in ('study', 'quick')]; n = len(S); print(n, 'matches')
AUTO = ['nothing','leave','preloads-leave','preloads-park','preloads-garden','max-tips']
def num(d):  # numbers of one robot
    h = d['hit']; f = d.get('from', -1); best = max(h); H = h[f] if f >= 0 else np.mean([x for x in h if x >= .8*best])
    return [d['speed'], d['accel'], d['half'], d['hold'], d['pick'], d['width'], d['aim'], d['shot'], H, d['turret'], d['fly'], d['flower'] > 0 and d['play'] != 'cells', d['flower'] if d['play'] != 'cells' else 0, d['nectar'], d['park'], d['play'] == 'defence', d['driver'], d.get('margin', 2) if d['park'] else 0, f == 0, f == 2] + [d['auto'] == a for a in AUTO[1:]] + [d['body'] == b for b in ('vespa','wxyz-ri3d')]
NAMES = 'speed accel half hold pick width aim shot hit turret fly fl flS nectar park def driver margin near far a1 a2 a3 a4 a5 vespa wxyz'.split()
X = np.array([[num(d) for d in m['r']] for m in S], float)                      # match, robot, number
Y = np.array([[m['red'][0]-m['red'][8], m['blue'][0]-m['blue'][8]] for m in S], float); P = np.array([m['p'] for m in S], float); hits = P[:, :, 1]
print('own points mean %.1f sd %.1f, between the two sides r=%.2f' % (Y.mean(), Y.std(), np.corrcoef(Y.T)[0, 1]))
fold = np.arange(n) % 5
def cv(fit, name, target=Y):
    out = np.zeros_like(target)
    for f in range(5): tr, te = fold != f, fold == f; out[te] = fit(tr, te)
    e = target - out; print('%-34s RMSE %.2f  R2 %.3f' % (name, np.sqrt((e**2).mean()), 1 - (e**2).mean()/target.var())); return out
c, s = X.reshape(-1, X.shape[2]).mean(0), X.reshape(-1, X.shape[2]).std(0); Z = (X - c)/s
def own(Q): return Q[:, 0] + Q[:, 1], Q[:, 2] + Q[:, 3]
def ridge(F, G, lam):
    def fit(tr, te):
        A = np.concatenate([F[tr], G[tr]]); y = Y[tr].T.reshape(-1); mu = y.mean(); B = A.T@A + lam*np.eye(A.shape[1]); m0 = A.mean(0); A0 = A - m0; w = np.linalg.solve(A0.T@A0 + lam*np.eye(A.shape[1]), A0.T@(y-mu)); return np.stack([mu + (F[te]-m0)@w, mu + (G[te]-m0)@w], 1)
    return fit
if __name__ == '__main__':
    cv(lambda tr, te: np.full((te.sum(), 2), Y[tr].mean()), 'mean')
    r, b = own(Z); lin = (np.hstack([r, b]), np.hstack([b, r]))
    for lam in (3, 30, 100): cv(ridge(*lin, lam), 'linear, ridge %d' % lam)
    q = np.concatenate([Z, Z[:, :, :12]**2] + [Z[:, :, i:i+1]*Z[:, :, j:j+1] for i, j in [(3,4),(3,0),(0,16),(8,3),(6,3),(8,4),(6,10),(6,9),(0,2),(15,0),(4,16),(6,16)]], 2); r, b = own(q)
    for lam in (30, 100, 300): cv(ridge(np.hstack([r, b[:, :27]]), np.hstack([b, r[:, :27]]), lam), 'squares and pairs, ridge %d' % lam)
    from sklearn.ensemble import HistGradientBoostingRegressor as G
    def gb(tr, te):
        F, H = np.hstack([X[:, 0], X[:, 1], *own(Z)]), np.hstack([X[:, 2], X[:, 3], *own(Z)[::-1]]); g = G(max_iter=150, learning_rate=.05, max_leaf_nodes=8, min_samples_leaf=20).fit(np.concatenate([F[tr], H[tr]]), Y[tr].T.reshape(-1)); return np.stack([g.predict(F[te]), g.predict(H[te])], 1)
    cv(gb, 'boosted trees')
