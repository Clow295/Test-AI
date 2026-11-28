/* Gộp kết quả make-levelset: bảng theo màn, tỉ lệ đạt, xuất tranh (js + json cho Studio) + ảnh ghép. node levelset-report.cjs <tag> */
const fs=require('fs');const tag=process.argv[2]||'ls1';
const rows=require('./out/'+tag+'.json').sort((a,b)=>a.n-b.n);
const f=x=>x==null?'  – ':(x*100).toFixed(0).padStart(3)+'%';
console.log('màn  bậc    thử ok | ẩu(đích)    người(đích)  giỏi | K  R  meanReg | s    cơ chế(băng/kệ/khoá/hút)');
for(const r of rows){const b=r.best;console.log(String(r.n).padEnd(4),r.tier.padEnd(7),String(r.attempts.length).padEnd(3),r.ok?'✓':'✗','|',b?`${f(b.casual)}(${f(b.target.casual)}) ${f(b.human)}(${f(b.target.human)}) ${f(b.smart)} | ${b.final.K} ${String(b.R).padStart(2)} ${String(b.meanReg).padStart(5)} | ${Math.round(b.ms/1000)}`:'lỗi: '+r.attempts.map(a=>a.error).join(' / ').slice(0,90),'|',Object.values(r.mech).join('/'));}
for(const t of ['easy','normal','hard','super']){const a=rows.filter(r=>r.tier===t);if(a.length)console.log(t.padEnd(7),'đạt',a.filter(r=>r.ok).length+'/'+a.length,'| số lần thử TB',(a.reduce((s,r)=>s+r.attempts.length,0)/a.length).toFixed(1),'| lỗi dựng',a.reduce((s,r)=>s+r.attempts.filter(x=>x.error).length,0));}
console.log('TỔNG đạt',rows.filter(r=>r.ok).length+'/'+rows.length,'| có tranh để dùng',rows.filter(r=>r.entry).length);
let js='/* Tranh sinh theo luật (lab/pic/make-levelset.cjs). Chèn sau js/pictures.js để thử trong editor: BR.PICTURES[n] = entry. */\n(function(){var P=window.BR.PICTURES;\n';
for(const r of rows)if(r.entry)js+=`P[${r.n}]=${JSON.stringify(r.entry)};\n`;
fs.writeFileSync('out/'+tag+'-pictures.js',js+'})();\n');
fs.writeFileSync('out/'+tag+'-contact.json',JSON.stringify(rows.filter(r=>r.entry).map(r=>({n:r.n,tier:r.tier,ok:r.ok,entry:r.entry}))));
