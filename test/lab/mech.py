#!/usr/bin/env python3
"""The cycle model: seconds per ball and per load give balls in the CELL, balls give points. python3 mech.py data.jsonl"""
import sys, numpy as np
from fit import *
import re, pathlib
DRIVE = json.loads('[' + re.search(r'DRIVE = \[(.*?)\n\];', (pathlib.Path(__file__).resolve().parents[2]/'src/lab/drive.js').read_text(), re.S)[1] + ']')
I = {k: i for i, k in enumerate(NAMES)}; g = lambda k: X[:, :, I[k]]
# name, start value, positive?
PAR = [('v0', .15, 1), ('c0', 1.2, 1), ('cv', 3.0, 1), ('cp', 1.0, 1), ('cw', .6, 1), ('cr', 1.0, 1), ('ch', .2, 1), ('cd', .4, 1), ('d0', 2.0, 1), ('dv', 2.5, 1), ('dr', 1.5, 1), ('free', .3, 1), ('da', 1.0, 1), ('df', .4, 1), ('dh', .5, 1), ('dt', .5, 1), ('ds', 1.0, 1), ('dd', 1.0, 1), ('load', .8, 1), ('hx', 1.0, 1), ('fl0', .1, 0), ('flS', .05, 0), ('flR', .05, 0), ('feed', .05, 0), ('def', .5, 1), ('defo', .05, 0), ('sup', .01, 1), ('far', .1, 0), ('near', 0., 0),
       ('w', 2.4, 1), ('p0', 5., 0), ('A1', 3., 0), ('A2', 12., 0), ('A3', 15., 0), ('A4', 18., 0), ('A5', 18., 0), ('Ah', 10., 0), ('Aq', 1., 0), ('Aa', 1., 0), ('nec', 70., 1), ('necr', 10., 1), ('necd', 5., 1), ('necp', 4., 1), ('FM', 60., 1), ('st', .5, 1), ('em', .2, 1), ('nt', .1, 1), ('park', 5., 0), ('marg', .3, 0), ('bv', 0., 0), ('bw', 0., 0), ('hb', 2., 0), ('hA', .5, 0), ('hA4', 3., 0), ('hA5', 4., 0)]
x0 = np.array([np.log(v) if p else v for _, v, p in PAR])
def unpack(x): return {k: (np.exp(q) if p else q) for (k, _, p), q in zip(PAR, x)}
def runup(v, t90, free):
    """metres that a robot needs to come to full speed, beyond those that cost nothing: what makes a fast robot slow on short ways. The part of the start that no motor can avoid counts less"""
    return np.maximum(0, v*(t90 - .3*np.interp(v, [r[0] for r in DRIVE], [r[1][0][1] for r in DRIVE]))/2 - free)
def cut(i=slice(None)): return {k: X[i][:, :, j] for k, j in I.items()}   # the numbers of these matches, cut out once
def get(i): return (i if isinstance(i, dict) else cut(i)).__getitem__
def balls(q, i=slice(None)):
    G = get(i); lazy = 2 - G('driver'); v = G('speed')*(1 - np.minimum(q['v0'], .4)*lazy); far = runup(G('speed'), G('accel'), q['free'])
    tb = q['c0'] + q['cv']/v + q['cr']*far + q['cp']*G('pick') + q['cw']*np.maximum(0, 28 - G('width'))/18 + q['ch']*(G('half') - .6) + q['cd']*lazy
    tb = tb*(1 - q['fl0']*G('fl') + q['flS']*G('flS') + q['flR']*far*G('fl')); ne = 1 + (G('hold') - 1)*np.minimum(q['load'], 1.)
    tl = q['d0'] + q['dv']/v + q['dr']*far + q['da']*G('aim')*(1 - np.minimum(q['df'], .9)*G('fly')) + q['dh']*G('half')*(1 - G('turret')) + q['ds']*G('shot')*(ne - 1) + q['dt']*(1 - G('turret')) + q['dd']*lazy + q['far']*G('far') + q['near']*G('near')
    H = (G('hit')/100)**q['hx']; r = ne*H/(ne*tb + tl)*120*(1 - np.minimum(q['def'], .99)*G('def'))*(1 - np.minimum(q['nt'], .9)*G('nectar')); r = r*np.exp(q['bv']*(G('vespa') - 1/3) + q['bw']*(G('wxyz') - 1/3))
    d = G('def'); foe = np.stack([d[:, 2] + d[:, 3]]*2 + [d[:, 0] + d[:, 1]]*2, 1); tot = (r/H).sum(1, keepdims=True)
    return r*(1 + q['feed']*G('fl').sum(1, keepdims=True)**.8)*(1 - q['defo']*foe)/(1 + q['sup']*(tot/80)**6)   # the FIELD has only so many balls: that counts when all four robots are quick. feed: POLLEN out of FLOWERS lies there for everybody
def flowers(q, i=slice(None)):
    """points from FLOWERS: NECTAR robots fill them one after the other, opponents put theirs on top, and robots that take the POLLEN out leave less"""
    G = get(i); g = G('nectar')*np.maximum(0, q['nec'] - q['necr']*runup(G('speed'), G('accel'), q['free']) + q['necd']*(G('driver') - 1) - q['necp']*(G('pick') - .5))*(1 - .5*G('def'))
    F = lambda x: 1 - np.exp(-x/q['FM']); a, b = g[:, 0] + g[:, 1], g[:, 2] + g[:, 3]; u = np.minimum(q['st'], .95)/(a + b + 1e-9); left = 1/(1 + q['em']*G('fl').sum(1)**.8)
    return q['FM']*np.stack([F(a)*(1 - u*b), F(b)*(1 - u*a)], 1)*left[:, None]
def points(q, i=slice(None)):
    i = i if isinstance(i, dict) else cut(i); G = get(i); b = balls(q, i); h = G('hit')/100
    a = q['A1']*G('a1') + (q['A2']*G('a2') + q['A3']*G('a3') + q['A4']*G('a4') + q['A5']*G('a5')) + q['Ah']*(h - .7)*(G('a2') + G('a3') + G('a4') + G('a5')) - G('a5')*(q['Aq']*(G('accel') - 1.4) + q['Aa']*(G('aim') - 1))   # many TIPS in AUTO: only a quick robot has the time
    e = a + q['park']*G('park') - q['marg']*np.maximum(0, G('margin') - 2) + q['w']*b
    return q['p0'] + np.stack([e[:, 0] + e[:, 1], e[:, 2] + e[:, 3]], 1) + (f := flowers(q, i)), b, f
FL = np.array([[m['red'][7], m['blue'][7]] for m in S], float); sdH, sdP, sdF = 4.5, 19., 10.
def solve(tr, x=x0, w=None):
    prior = x0; hs = hits[tr]; ys = Y[tr]; W = np.ones(len(hs)) if w is None else np.sqrt(w)
    C = cut(tr)
    def res(x):
        q = unpack(x); p, b, f = points(q, C); return np.concatenate([((hs - b - q['hb'] - q['hA']*2*(C['a2'] + C['a3']) - q['hA4']*C['a4'] - q['hA5']*C['a5'])/sdH*W[:, None]).ravel(), ((ys - p)/sdP*W[:, None]).ravel(), ((FL[tr] - f)/sdF*W[:, None]).ravel(), (x - prior)*np.where([p for *_, p in PAR], 1., .15)])
    return least_squares(res, x, method='trf', max_nfev=40, ftol=1e-6, xtol=1e-5).x
if __name__ == '__main__':
    cv(lambda tr, te: points(unpack(solve(tr)), te)[0], 'cycle model')
    cv(lambda tr, te: balls(unpack(solve(tr)), te) + 0, 'cycle model: balls', hits)
    cv(lambda tr, te: flowers(unpack(solve(tr)), te), 'cycle model: FLOWER points', FL)
    x = solve(np.ones(n, bool)); print({k: round(float(v), 3) for k, v in unpack(x).items()})
