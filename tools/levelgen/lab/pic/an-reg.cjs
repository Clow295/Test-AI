const ST=require('../stats.cjs');
const tags=process.argv.slice(2);let rows=[];for(const t of tags)rows.push(...require('./out/'+t+'.json'));
rows=rows.filter(r=>!r.error&&r.solved);
const mb={};for(const b of [49,35]){const a=rows.filter(r=>r.base===b);for(const y of ['casual','human0.25','human0.1','smart','slack'])mb[b+y]=a.reduce((s,r)=>s+r[y],0)/a.length;}
const X=['K','meanReg','lateShare','symLR','bgShare','top1','colorStrat','detailRegs'];
const f=x=>(x>=0?' ':'')+x.toFixed(3);
console.log('n',rows.length,'(hệ số chuẩn hoá; thua theo bot)');
for(const y of ['casual','human0.25','smart','slack']){
  const A=rows.map(r=>X.map(k=>r[k])),Y=rows.map(r=>r[y]-mb[r.base+y]);
  const m=ST.ridge(A,Y,1e-2);const sd=X.map((k,j)=>ST.sd(A.map(r=>r[j])));
  console.log(y.padEnd(10),'R2',m.r2.toFixed(2),X.map((k,j)=>k+' '+f(m.coef[j]*sd[j])).join(' | '));
}
// ngưỡng: lateShare theo nhóm
for(const [k,cuts] of [['lateShare',[0.1,0.25,0.4]],['K',[5,7,9]],['meanReg',[30,45,60]]]){
  console.log('\n'+k);let lo=-1e9;for(const c of [...cuts,1e9]){const a=rows.filter(r=>r[k]>lo&&r[k]<=c);if(a.length)console.log(`(${lo<-1e8?'-∞':lo},${c>1e8?'∞':c}] n=${a.length}`,['casual','human0.25','smart','slack'].map(y=>y+' '+(a.reduce((s,r)=>s+r[y]-mb[r.base+y],0)/a.length).toFixed(3)).join('  '));lo=c;}
}
