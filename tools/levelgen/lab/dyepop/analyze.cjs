const fs=require('fs');const St=require('../stats.cjs');
const load=(p,n)=>{let r=[];for(let i=0;i<16;i++)r=r.concat(JSON.parse(fs.readFileSync(`${__dirname}/../out/${p}-${i}.json`)));return r;};
const sh=load('dye-s').sort((a,b)=>a.lv-b.lv), al=load('dye-a');
fs.writeFileSync(__dirname+'/../out/dye-shipped-s.json',JSON.stringify(sh));fs.writeFileSync(__dirname+'/../out/dye-all.json',JSON.stringify(al));
const P=console.log;
const FE=['T','K','R','D','meanDepth','normDepth','layer0Share','open0Colors','pairs','pairsPerColor','meanLayerColors','regPerColor','meanRegion','maxRegionShare','singleFrac','perimRatio','deepShare','B','cols','hiddenB','connB','wallCells','hidGrid','meanCap'];
// difficulty bot-scale: tải ô chờ hẹp. dS = trung bình thua casual & human ở S=1,2,3
const dS=r=>(r.casual1+r.casual2+r.casual3+r.human1+r.human2+r.human3)/6;
for(const r of [...sh,...al])r.dS=dS(r);
P('== DyePop shipped 40: độ khó bot (S=1..3 ô chờ) theo mốc ==');
for(const [a,b] of [[1,12],[13,22],[23,30],[31,40]]){const rs=sh.filter(r=>r.lv>=a&&r.lv<=b);P(`L${a}-${b}: dS ${St.f3(St.mean(rs.map(r=>r.dS)))}  casual5 ${St.f3(St.mean(rs.map(r=>r.casual)))}  T ${St.f3(St.mean(rs.map(r=>r.T)))} K ${St.f3(St.mean(rs.map(r=>r.K)))} R ${St.f3(St.mean(rs.map(r=>r.R)))} D ${St.f3(St.mean(rs.map(r=>r.D)))}  wall ${St.f3(St.mean(rs.map(r=>r.wallCells)))} B ${St.f3(St.mean(rs.map(r=>r.B)))}`);}
const hard=sh.filter(r=>r.hard),easy=sh.filter(r=>!r.hard&&r.lv>=13);
P('\nHard vs thường (L13+): dS',St.f3(St.mean(hard.map(r=>r.dS))),St.f3(St.mean(easy.map(r=>r.dS))));
for(const f of ['T','K','R','D','meanDepth','pairsPerColor','B','wallCells','meanRegion','perimRatio','open0Colors','hiddenB','connB','hidGrid'])P('  '+f.padEnd(15),'hard',St.f3(St.mean(hard.map(r=>r[f]))),' thường',St.f3(St.mean(easy.map(r=>r[f]))));
const sp=(rows,y)=>FE.map(f=>[f,St.spearman(rows.map(r=>r[f]),rows.map(r=>r[y]))]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
P('\nSpearman cấu trúc ↔ dS trên shipped (n='+sh.length+', bỏ L23):');
const sh2=sh.filter(r=>r.lv!==23);sp(sh2,'dS').slice(0,10).forEach(([f,v])=>P('  '+f.padEnd(16)+St.f3(v)));
P('Spearman cấu trúc ↔ số màn (lv):');sp(sh,'lv').slice(0,8).forEach(([f,v])=>P('  '+f.padEnd(16)+St.f3(v)));
const al2=al.filter(r=>true);P('\nSpearman cấu trúc ↔ dS trên TẤT CẢ (n='+al2.length+'):');sp(al2,'dS').slice(0,12).forEach(([f,v])=>P('  '+f.padEnd(16)+St.f3(v)));
P('Hard flag trên all: n hard',al.filter(r=>r.hard).length,'dS hard',St.f3(St.mean(al.filter(r=>r.hard).map(r=>r.dS))),'non',St.f3(St.mean(al.filter(r=>!r.hard).map(r=>r.dS))));
// phân tầng: giữ K,T gần nhau, xem D/pairs ảnh hưởng
const both=[...sh2,...al];
P('\nTrong tất cả (n='+both.length+'): dS theo số lớp bóc D');
const g=St.groupBy(both,r=>Math.min(r.D,9));[...g.keys()].sort((a,b)=>a-b).forEach(k=>{const rs=g.get(k);P('  D='+k+' n='+rs.length+' dS '+St.f3(St.mean(rs.map(r=>r.dS)))+' casual3 '+St.f3(St.mean(rs.map(r=>r.casual3)))+' T '+St.f3(St.mean(rs.map(r=>r.T))))});
P('dS theo open0Colors:');const g2=St.groupBy(both,r=>Math.min(r.open0Colors,6));[...g2.keys()].sort((a,b)=>a-b).forEach(k=>{const rs=g2.get(k);P('  open0='+k+' n='+rs.length+' dS '+St.f3(St.mean(rs.map(r=>r.dS))))});
P('dS theo hộp/vùng (meanRegion tertile):');
const srt=both.slice().sort((a,b)=>a.meanRegion-b.meanRegion);for(let t=0;t<3;t++){const rs=srt.slice(t*srt.length/3|0,(t+1)*srt.length/3|0);P('  meanRegion '+St.f3(St.mean(rs.map(r=>r.meanRegion)))+' dS '+St.f3(St.mean(rs.map(r=>r.dS)))+' R '+St.f3(St.mean(rs.map(r=>r.R))))}
// partial regress: dS ~ features
const fs2=['D','open0Colors','pairsPerColor','K','meanRegion','B','connB','hiddenB','wallCells','T'];
const m=St.ridge(both.map(r=>fs2.map(f=>r[f])),both.map(r=>r.dS),1e-2);P('\nHồi quy dS (z-hệ số):',fs2.map((f,i)=>f+' '+St.f3(m.std[i])).join(' · '),' R²',St.f3(m.r2));
