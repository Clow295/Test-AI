const St=require('../stats.cjs');const P=console.log;
const ours=require('../out/ours.json');const rows=require('../out/rows.json');
const byN=new Map(rows.map(r=>[r.n,r]));
const O=ours.filter(o=>byN.has(o.n)).map(o=>({...o,Dstar:byN.get(o.n).Dstar,human:byN.get(o.n).f_human,casual:byN.get(o.n).f_casual,smart:byN.get(o.n).f_smart,slack:byN.get(o.n).slack,cleanSol:byN.get(o.n).r_cleanSolRate,mech:byN.get(o.n).mechKinds}));
P('Crystal Fill n='+O.length);
const FE=['T','K','R','D','meanDepth','normDepth','layer0Share','open0Colors','pairsPerColor','meanLayerColors','regPerColor','meanRegion','maxRegionShare','singleFrac','perimRatio','deepShare','B','C'];
const tab=(rows,y)=>FE.map(f=>[f,St.spearman(rows.map(r=>r[f]),rows.map(r=>r[y]))]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
P('\nSpearman cấu trúc tranh ↔ D★ (toàn bộ):');tab(O,'Dstar').slice(0,10).forEach(([f,v])=>P('  '+f.padEnd(16)+St.f3(v)));
const nt=O.filter(o=>o.n>20);
P('\nTrong cùng bậc "normal" & cùng C (gạt cỡ/cột):');
const nn=O.filter(o=>o.tier==='normal');let w={};let tot=0;
for(const [c,rs] of St.groupBy(nn,r=>r.C))if(rs.length>=15){for(const f of FE)w[f]=(w[f]||0)+rs.length*St.spearman(rs.map(r=>r[f]),rs.map(r=>r.Dstar));tot+=rs.length;}
Object.entries(w).map(([f,v])=>[f,v/tot]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,10).forEach(([f,v])=>P('  '+f.padEnd(16)+St.f3(v)));
P('\nTier ↔ cấu trúc (mean):');
for(const [t,rs] of St.groupBy(O,'tier'))P('  '+t.padEnd(7)+'n='+rs.length+' D★ '+St.f3(St.mean(rs.map(r=>r.Dstar)))+' T '+St.f3(St.mean(rs.map(r=>r.T)))+' K '+St.f3(St.mean(rs.map(r=>r.K)))+' R '+St.f3(St.mean(rs.map(r=>r.R)))+' D '+St.f3(St.mean(rs.map(r=>r.D)))+' pairs/K '+St.f3(St.mean(rs.map(r=>r.pairsPerColor)))+' meanRegion '+St.f3(St.mean(rs.map(r=>r.meanRegion)))+' C '+St.f3(St.mean(rs.map(r=>r.C))));
// tranh (kích thước) có đổi trong 1..400?
P('\nKích thước tranh: '+[...new Set(O.map(o=>o.W+'x'+o.H))].slice(0,12).join(' '));
// D theo D★ chia nhóm
const g=St.groupBy(O,r=>Math.min(r.D,8));P('\nD★ theo số lớp bóc D (ours):');[...g.keys()].sort((a,b)=>a-b).forEach(k=>{const rs=g.get(k);P('  D='+k+' n='+rs.length+' D★ '+St.f3(St.mean(rs.map(r=>r.Dstar)))+' slack '+St.f3(St.mean(rs.map(r=>r.slack)))+' cleanSol '+St.f3(St.mean(rs.map(r=>r.cleanSol))))});
// quan hệ cấu trúc ↔ cleanSolRate / slack (cơ chế trung gian)
P('\nSpearman cấu trúc ↔ cleanSolRate (nước sạch):');tab(O,'cleanSol').slice(0,8).forEach(([f,v])=>P('  '+f.padEnd(16)+St.f3(v)));
P('Spearman cấu trúc ↔ slack:');tab(O,'slack').slice(0,8).forEach(([f,v])=>P('  '+f.padEnd(16)+St.f3(v)));
// so sánh thang
const dye=require('../out/dye-all.json').concat(require('../out/dye-shipped-s.json'));
const S=(a,f)=>St.f3(St.mean(a.map(r=>r[f])));
P('\nSo sánh phân bố:   DyePop(n='+dye.length+')  CrystalFill(n='+O.length+')');
for(const f of ['T','K','R','D','meanDepth','pairsPerColor','meanRegion','maxRegionShare','singleFrac','open0Colors','layer0Share','B'])P('  '+f.padEnd(16)+S(dye,f).padStart(9)+S(O,f).padStart(12));
