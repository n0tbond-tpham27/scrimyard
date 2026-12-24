"""Results of night.mjs -> scale.csv, check.csv, small/night.lines.gz (logs for src/analysis/export.mjs): python3 test/ranked/merge.py <folder of night.mjs> <out folder>"""
import sys, glob, json, gzip, os, collections
src, out = sys.argv[1:3]; by = collections.defaultdict(dict); os.makedirs(out + '/small', exist_ok=True)
for f in glob.glob(src + '/*.jsonl'):
    for l in open(f):
        if l.endswith('}\n'): o = json.loads(l); by[o['plan']][o['k']] = o
print({p: len(v) for p, v in by.items()})
for p in ('scale', 'check'):
    if p in by: open(f'{out}/{p}.csv', 'w').write(''.join(f"{k},{o['red'][0]},{o['blue'][0]}\n" for k, o in sorted(by[p].items())))
if 'log' in by: gzip.open(out + '/small/night.lines.gz', 'wt').write(''.join(json.dumps(o['log'], separators=(',', ':')) + '\n' for k, o in sorted(by['log'].items())))
json.dump({p: list(by[p].values()) for p in by if p not in ('scale', 'check', 'log')}, open(out + '/points.json', 'w'))
