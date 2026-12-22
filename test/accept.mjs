// Lead's independent acceptance checks. node --import ./test/loader.mjs test/accept.mjs [robotId ...]
import fs from 'node:fs'; import * as RAPIER0 from 'rapier';
import { createSim } from '../src/sim/engine.js'; import { DT, BALL } from '../src/shared/constants.js';
const RAPIER = RAPIER0.default?.World ? RAPIER0.default : RAPIER0;
const J=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const field=J('assets/field/field.json');
const ids=process.argv.slice(2).filter(a=>a[0]!='-'); const all=['lambdabot','vespa','wxyz-ri3d','swyft-itkan','cameron-37081','mona-shores','everybot-118','gobilda-mecanum','gobilda-6wd','robits','robits-mecanum'];
const specs=Object.fromEntries(all.filter(i=>fs.existsSync(new URL(`../assets/robots/${i}.json`,import.meta.url))).map(i=>[i,J(`assets/robots/${i}.json`)]));
let bad=0; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) bad++; };
const starts=field.starts||field.startPoses; console.log('starts',JSON.stringify(starts).slice(0,300));
const st=(a,s)=>Array.isArray(starts)?starts.find(p=>p.alliance===a&&p.slot===s):(starts[a][s-1]||starts[a][s]);
for (const id of (ids.length?ids:Object.keys(specs))) {
  const spec=specs[id]; console.log('\n==',id,spec.mass,'kg',JSON.stringify(spec.dims));
  // 1. drive test in practice mode
  const mk=(mode='practice',extra=[])=>createSim({RAPIER,fieldData:field,mode,seed:7,robots:[{spec,alliance:'red',slot:1,controller:'player',start:st('red',1)},...extra]});
  let sim=await mk(); sim.match.start?.(); const r=sim.robots[0]; const run=(s,cmd)=>{ for(let i=0;i<s/DT;i++){ Object.assign(r.cmd,cmd); sim.step(); } };
  run(1,{fwd:0,strafe:0,turn:0,shoot:false,intake:0,autoAim:false}); const y0=r.pos.y; 
  ok(Math.abs(y0)<0.02,`rests on tiles y=${y0.toFixed(4)}`); let vmax=0,t60=0; const p0={...r.pos};
  for(let i=0;i<1.2/DT;i++){ r.cmd.fwd=1; sim.step(); const v=Math.hypot(r.vel.x,r.vel.z); if(v>vmax)vmax=v; if(!t60&&v>1)t60=i*DT; }
  console.log(`   fwd vmax ${vmax.toFixed(2)} m/s, 0-1 m/s in ${t60.toFixed(2)} s, V ${r.telemetry.battery?.toFixed(2)}`);
  ok(vmax>0.7&&vmax<3.2,'plausible top speed'); ok(Number.isFinite(r.pos.x),'finite');
  run(1,{fwd:0}); ok(Math.hypot(r.vel.x,r.vel.z)<0.05,'stops when released');
  sim.dispose();
}
// 2. full bot matches
const pick=i=>specs[Object.keys(specs)[i%Object.keys(specs).length]];
for (const seed of [1,2]) {
  const rb=[['red',1],['red',2],['blue',1],['blue',2]].map(([a,s],i)=>({spec:pick(i+seed-1),alliance:a,slot:s,controller:'bot',bot:{level:'worlds',style:'cycle'},start:st(a,s)}));
  const sim=await createSim({RAPIER,fieldData:field,mode:'match',seed,robots:rb}); sim.match.start(); const T0=performance.now(); let n=0; const ev={}; const tl=[];
  while(sim.match.phase!=='post'&&sim.time<220){ sim.step(); n++; if(n%240===0) for(const e of sim.drainEvents()){ ev[e.type]=(ev[e.type]||0)+1; if(['hiveTip','foul','phase','matchEnd'].includes(e.type)) tl.push(`${e.t.toFixed(1)}:${e.type}:${e.alliance||e.phase||''}${e.rule||''}`); } }
  const ms=(performance.now()-T0)/n; console.log('\nmatch seed',seed,rb.map(x=>x.spec.id).join(' '),'\n ',tl.join(' | ')); console.log('  events',JSON.stringify(ev)); console.log('  red',JSON.stringify(sim.match.score.red)); console.log('  blue',JSON.stringify(sim.match.score.blue));
  ok(sim.match.phase==='post',`match finished at ${sim.time.toFixed(1)}s`); ok(ms<12,`step ${ms.toFixed(3)} ms`);
  const cnt={}; for(const b of sim.balls.list) cnt[b.kind]=(cnt[b.kind]||0)+1; ok(cnt.pollen===40,'40 POLLEN conserved '+JSON.stringify(cnt));
  const lost=sim.balls.list.filter(b=>b.state==='free'&&(b.pos.y<-0.05||!Number.isFinite(b.pos.y)||Math.abs(b.pos.x)>1.85&&b.pos.y<0.25)); ok(lost.length===0,'no balls through floor/walls '+lost.length);
  ok(sim.robots.every(q=>Math.abs(q.pos.x)<1.8&&Math.abs(q.pos.z)<1.8&&q.pos.y<0.1),'robots inside field');
  const P=(s)=>{const a=s.auto,t=s.tele;return a.leave+a.park+a.tip+t.tip+t.cell+t.flowerBottom+t.flower+t.garden+t.park}; for(const c of ['red','blue']){const s=sim.match.score[c]; const o=sim.match.score[c==='red'?'blue':'red']; ok(s.total===P(s)+(s.foulsFor||0),`${c} total adds up ${s.total}`);} 
  sim.dispose();
}
console.log(bad?`\n${bad} FAILED`:'\nALL OK'); process.exit(bad?1:0);
