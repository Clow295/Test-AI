const fs=require('fs');const ST=require('../stats.cjs');
const tags=process.argv.slice(2);let rows=[];for(const t of tags)rows.push(...require('./out/'+t+'.json'));
rows=rows.filter(r=>!r.error&&r.solved);
const P=['prm.K','prm.skew','prm.bgFrac','prm.bgBands','prm.patches','prm.sym','prm.details','prm.detailPair','prm.outline','prm.strat','prm.noise'];
const Fe=['K','R','RK','meanReg','reg1','reg10','smallAreaFrac','fragW','top1','top3','effK','bgShare','subjShare','detailRegs','detailDensity','symLR','symMax','subjSym','detailPaired','regSymLR','D','deepShare','layer0Share','open0ColorFrac','pairsPerColor','lateShare','colorStrat','perim'];
const get=(r,k)=>k.startsWith('prm.')?r.prm[k.slice(4)]:r[k];
const Y=['casual','human0.25','human0.1','smart','slack'];
const f=x=>(x>=0?' ':'')+x.toFixed(2);
for(const base of [49,35,'all']){
  const g=rows.filter(r=>base==='all'||r.base===base);
  // trừ trung bình theo base để gộp
  const adj=(k)=>{const mb={};for(const b of [49,35]){const a=g.filter(r=>r.base===b);mb[b]=a.reduce((s,r)=>s+r[k],0)/(a.length||1);}return g.map(r=>r[k]-mb[r.base]);};
  const ys=Object.fromEntries(Y.map(y=>[y,adj(y)]));
  console.log('\n== base',base,'n',g.length);
  console.log('param/feature'.padEnd(18)+Y.map(y=>y.padEnd(10)).join(''));
  for(const x of [...P,...Fe]){const xs=g.map(r=>get(r,x));console.log(x.padEnd(18)+Y.map(y=>f(ST.spearman(xs,ys[y])).padEnd(10)).join(''));}
}
