const ST=require('../stats.cjs');const rows=require('./out/'+process.argv[2]+'.json').filter(r=>!r.error);
const F=['K','R','RK','meanReg','reg10','fragW','top1','effK','bgShare','detailRegs','symLR','regSymLR','deepShare','lateShare','colorStrat','D','perim','B'];
const f=x=>(x>=0?' ':'')+x.toFixed(2);
for(const t of ['normal','hard','super']){const a=rows.filter(r=>r.tier===t);
 console.log('\n'+t,'n',a.length,'  Spearman với (dc = ẩu − đích; dh; ok; thời gian)');
 for(const x of F)console.log(' ',x.padEnd(12),f(ST.spearman(a.map(r=>r[x]),a.map(r=>r.dc))),f(ST.spearman(a.map(r=>r[x]),a.map(r=>r.dh))),f(ST.spearman(a.map(r=>r[x]),a.map(r=>r.ok))),f(ST.spearman(a.map(r=>r[x]),a.map(r=>r.ms))));
 for(const [k,cuts] of [['R',[15,22,30]],['K',[6,8,10]]]){let lo=-1;for(const c of [...cuts,1e9]){const b=a.filter(r=>r[k]>lo&&r[k]<=c);if(b.length)console.log('  ',k,`(${lo},${c>1e8?'∞':c}] n=${b.length} ok ${(b.reduce((s,r)=>s+r.ok,0)/b.length*100).toFixed(0)}% dc ${f(b.reduce((s,r)=>s+r.dc,0)/b.length)} dh ${f(b.reduce((s,r)=>s+r.dh,0)/b.length)}`);lo=c;}}
}
