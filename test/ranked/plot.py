# Draws docs/ranked-scale.svg from the numbers of `node test/ranked/fit.mjs json`:  node test/ranked/fit.mjs json | python3 test/ranked/plot.py docs/ranked-scale.svg
import json, sys, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
D = json.load(sys.stdin); INK, GREY = '#23160B', '#8a7f74'; plt.rcParams.update({'font.size': 10.5, 'font.family': 'DejaVu Sans', 'axes.edgecolor': GREY, 'axes.labelcolor': INK, 'xtick.color': INK, 'ytick.color': INK, 'svg.fonttype': 'none', 'axes.spines.top': False, 'axes.spines.right': False})
f, (a, b) = plt.subplots(1, 2, figsize=(10.4, 4.5), constrained_layout=True)
a.plot([0, 100], [0, 100], color=GREY, lw=1.2, ls=(0, (5, 4)));
g = D['check']; x = [100 * r['expected'] for r in g]; y = [100 * r['seen'] for r in g]; a.errorbar(x, y, yerr=[[100 * (r['seen'] - r['lo']) for r in g], [100 * (r['hi'] - r['seen']) for r in g]], fmt='o', color=INK, ms=6, lw=1.6, capsize=0)
for r, X in zip(g, x): a.annotate(str(r['n']), (X, 100 * r['lo']), textcoords='offset points', xytext=(0, -5), ha='center', va='top', fontsize=8.5, color=GREY)
a.set(xlim=(0, 100), ylim=(-7, 107), xlabel='expected to win, %', ylabel='won, %'); a.set_title(f"Expected and seen, {D['n']} matches not used for the scale", loc='left', fontsize=11.5, color=INK); a.text(3, 104, 'dashed: the formula\nbars: 95 % interval\nsmall numbers: matches', fontsize=9, color=GREY, va='top'); a.set_aspect('equal'); a.grid(color='#e9e4dc', lw=.8); a.set_axisbelow(True)
C = {'lambdabot': ('#2a78d6', 'Chilicola v2', '-'), 'vespa': ('#1baf7a', 'VESPA', '--'), 'wxyz-ri3d': ('#eb6834', 'WXYZ Ri3D', ':')}
for k, (c, n, ls) in C.items(): b.plot(D['s'], D['curve'][k], color=c, lw=2, ls=ls, label=n)
for s, n in ((1, 'about Easy'), (3, 'about Medium'), (4, 'about Hard')): b.axvline(s, color='#e3ddd3', lw=1, zorder=0); b.text(s - .04, b.get_ylim()[0], n, rotation=90, ha='right', va='bottom', fontsize=9, color=GREY)
b.set(xlim=(0, 4.02), xlabel='strength of the AI driver', ylabel='rating'); b.set_title('What a strength is worth', loc='left', fontsize=11.5, color=INK); b.grid(axis='y', color='#e9e4dc', lw=.8); b.set_axisbelow(True); b.legend(frameon=False, loc='upper left')
f.savefig(sys.argv[1]); f.savefig('/tmp/shots/rk-scale.png', dpi=110)
