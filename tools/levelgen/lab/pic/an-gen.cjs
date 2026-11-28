const rows=require('./out/'+process.argv[2]+'.json').filter(r=>!r.error);
const m=(a,k)=>a.reduce((s,r)=>s+r[k],0)/a.length;const f=x=>x.toFixed(2);
console.log('tier   kind  n  ok%  okSmart% |dc| |dh|  casual(đích) human(đích) smart  giây  tried   B   K  R  meanReg');
for(const t of ['easy','normal','hard','super'])for(const k of ['rule','rule2','rand']){const a=rows.filter(r=>r.tier===t&&r.kind===k);if(!a.length)continue;
console.log(t.padEnd(7),k.padEnd(5),String(a.length).padEnd(3),f(m(a,'ok')*100).padEnd(5),f(m(a,'okSmart')*100).padEnd(6),f(a.reduce((s,r)=>s+Math.abs(r.dc),0)/a.length),f(a.reduce((s,r)=>s+Math.abs(r.dh),0)/a.length),' ',f(m(a,'casual'))+'('+f(a[0].target.casual)+')',f(m(a,'human'))+'('+f(a[0].target.human)+')',f(m(a,'smart')),(m(a,'ms')/1000).toFixed(1),f(m(a,'tried')),f(m(a,'B')),f(m(a,'K')),f(m(a,'R')),f(m(a,'meanReg')));}
console.log('errors',(require('./out/'+process.argv[2]+'.json')).filter(r=>r.error).length);
