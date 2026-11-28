const ST=require('../stats.cjs');
const cf=require('./out/cl1.json').filter(r=>!r.error);const br=require('./out/layout-br.json');
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;const f=(x,d=2)=>x.toFixed(d);
const K=['B','C','hMean','cMean','cCV','cMax','cBig','cartsPerColor','colorColsSpread','alignCol','frontOpenFrac','frontOverFrac','first2Late','hiddenFrac'];
// nhóm khó/dễ theo độ khó đo của từng game: BR = lossGreedy tertile; CF = độ khó thiết kế (ẩu đích)
const tert=(rows,key)=>{const s=rows.slice().sort((a,b)=>a[key]-b[key]);const t=Math.floor(s.length/3);return [s.slice(0,t),s.slice(t,2*t),s.slice(2*t)];};
const [bE,bM,bH]=tert(br,'lossGreedy');const [cE,cM,cH]=tert(cf,'lossCasual');
console.log('đặc trưng BỐ CỤC XE: trung bình theo 1/3 dễ nhất | giữa | khó nhất (BR theo thua của bot tham lam; CF theo thua của bot ẩu)');
console.log('feature'.padEnd(16),'BR dễ   giữa   khó  | CF dễ   giữa   khó   | hướng khó−dễ: BR  CF');
for(const k of K){const b=[bE,bM,bH].map(g=>mean(g.map(r=>r[k])));const c=[cE,cM,cH].map(g=>mean(g.map(r=>r[k])));
 const d=(a)=>{const e=a[2]-a[0];return (e>0?'+':'')+f(e)};
 console.log(k.padEnd(16),b.map(v=>f(v).padStart(6)).join(' '),' |',c.map(v=>f(v).padStart(6)).join(' '),' |',d(b).padStart(7),d(c).padStart(7));}
console.log('\nSố lượng: BR dễ/khó n',bE.length,bH.length,'| CF n',cE.length,cH.length,'; ẩu thua TB CF dễ/khó',f(mean(cE.map(r=>r.lossCasual))),f(mean(cH.map(r=>r.lossCasual))));
console.log('\nSpearman trong CF: đặc trưng bố cục vs thua ẩu / người (thô; CF máy sinh leo đồi tới đích nên đây là NÚM mà máy dùng)');
for(const k of K)console.log(k.padEnd(16),f(ST.spearman(cf.map(r=>r[k]),cf.map(r=>r.lossCasual))).padStart(6),f(ST.spearman(cf.map(r=>r[k]),cf.map(r=>r.lossHuman))).padStart(6));
console.log('\nTB bố cục theo bậc CF:');for(const t of ['easy','normal','hard','super']){const g=cf.filter(r=>r.tier===t);if(g.length)console.log(t.padEnd(7),'n',g.length,['B','C','hMean','cMean','cCV','alignCol','frontOpenFrac','first2Late'].map(k=>k+' '+f(mean(g.map(r=>r[k])))).join('  '));}
