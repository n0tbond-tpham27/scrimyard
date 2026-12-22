// Ten-fold cross-validation of the scale: node test/ranked/cv.mjs
import {load,fit,chanceOf,slope,groups} from './fit.mjs';
const d=load(); const out=[]; for(let f=0;f<10;f++){const F=fit(d.filter((_,i)=>i%10!==f)); for(const [i,m] of d.entries()) if(i%10===f) out.push({p:chanceOf(F,m.x),y:m.y,k:m.k});}
const s=slope(out); console.log(d.length,'10-fold slope',s.b.toFixed(3),'+-',(1.96*s.se).toFixed(3)); console.table(groups(out));
for(const [a,b] of [[0,500],[500,1000],[1000,1500],[1500,2000],[2000,9999]]){const l=out.filter(x=>x.k>=a&&x.k<b); if(l.length>50){const q=slope(l);console.log(a,b,l.length,q.b.toFixed(2),'+-',(1.96*q.se).toFixed(2))}}
