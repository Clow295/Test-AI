const rows=require('./out/'+(process.argv[2]||'e1')+'.json').filter(r=>!r.error&&r.solved);
const ST=require('../stats.cjs');const m=(a,k)=>a.reduce((s,r)=>s+r[k],0)/a.length;
const f=x=>x.toFixed(2);
for(const base of [...new Set(rows.map(r=>r.base))]){
  const g=rows.filter(r=>r.base===base);
  console.log('\n=== base',base,'n',g.length,'| B',f(m(g,'B')),'cols',f(m(g,'cols')));
  console.log('K(thực) n  casual human.25 human.1 smart slack | R  RK  meanReg');
  const byK={};for(const r of g)(byK[r.K]=byK[r.K]||[]).push(r);
  for(const k of Object.keys(byK).sort((a,b)=>a-b)){const a=byK[k];console.log(String(k).padEnd(6),String(a.length).padEnd(3),['casual','human0.25','human0.1','smart','slack','R','RK','meanReg'].map(x=>f(m(a,x))).join('  '));}
  for(const y of ['casual','human0.25','smart','slack'])console.log('Spearman K~'+y,f(ST.spearman(g.map(r=>r.K),g.map(r=>r[y]))),' R~',f(ST.spearman(g.map(r=>r.R),g.map(r=>r[y]))),' RK~',f(ST.spearman(g.map(r=>r.RK),g.map(r=>r[y]))));
}
