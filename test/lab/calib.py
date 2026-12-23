#!/usr/bin/env python3
"""Is a step up worth what the model says? Pairs of the check, put together by step and by size of the prediction. python3 calib.py data.jsonl"""
import mech
from mech import *
q = unpack(solve(np.ones(n, bool))); C = {m['k']: m for m in M if m['plan'] == 'check'}; K = [k for k in C if k % 2 == 0 and k+1 in C]
F = lambda ms: np.array([[num(d) for d in m['r']] for m in ms], float); A, B = [C[k] for k in K], [C[k+1] for k in K]
def say(ms): s = mech.X; mech.X = F(ms); r = points(q)[0][:, 0]; mech.X = s; return r
own = lambda m: m['red'][0] - m['red'][8]; a, b = np.array([own(m) for m in A], float), np.array([own(m) for m in B], float); d, p = b - a, say(B) - say(A); lv = say(A)
print(len(K), 'pairs, sd of one difference %.1f' % d.std()); print('slope of what happened against what was said: %.2f +- %.2f' % ((d*p).sum()/(p*p).sum(), d.std()/np.sqrt((p*p).sum()))); print('level: said %.1f, happened %.1f; error of single matches %.1f' % (lv.mean(), a.mean(), (a - lv).std()))
key = np.array([m['key'] for m in A])
for k in sorted(set(key)): i = key == k; print(f'{k:8} {i.sum():4} pairs  said {p[i].mean():5.1f}  happened {d[i].mean():5.1f} +- {d[i].std()/np.sqrt(i.sum()):.1f}')
