"""Puts the pieces of night.pack() together again: python3 -I test/ranked/collect.py <sha256> <number of pieces> <out folder> <files or folders with the texts of night.piece()>
Writes scale.csv, check.csv, small/night.lines.gz (logs for src/analysis/export.mjs) and night.json with everything."""
import sys,re,glob,os,base64,gzip,hashlib,json
sha,n,out,*src=sys.argv[1:]; P={}
fs=[f for s in src for f in (glob.glob(s+'/**/*',recursive=True) if os.path.isdir(s) else [s]) if os.path.isfile(f)]
for f in fs:
    try: t=open(f,errors='ignore').read()
    except Exception: continue
    for m in re.finditer(r'P(\d\d):([A-Za-z0-9+/=]{20,})',t):
        if len(m[2])>=len(P.get(int(m[1]),'')): P[int(m[1])]=m[2]
print({k:len(v) for k,v in sorted(P.items())}); assert sorted(P)==list(range(int(n))),'pieces missing'
b=base64.b64decode(''.join(P[i] for i in range(int(n)))); assert hashlib.sha256(b).hexdigest()==sha,'check sum'
D=json.loads(gzip.decompress(b)); os.makedirs(out,exist_ok=True); json.dump(D,open(out+'/night.json','w'))
O=D['out']; by={}
for o in O: by.setdefault(o['plan'],[]).append(o)
for k in by: by[k].sort(key=lambda o:o['k'])
print(D['code'],{k:len(v) for k,v in by.items()},D['sc'],D['err'][-2:])
for p in ('scale','check'):
    if p in by: open(f'{out}/{p}.csv','w').write(''.join(f"{o['k']},{o['red'][0]},{o['blue'][0]}\n" for o in by[p]))
if 'log' in by: open(out+'/logs.lines','w').write('\n'.join(json.dumps(o['log'],separators=(',',':')) for o in by['log'])+'\n'); os.system(f"mkdir -p {out}/small; gzip -c {out}/logs.lines > {out}/small/night.lines.gz")
