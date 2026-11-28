/* Ghép bộ cuối: mỗi màn lấy kết quả ĐẠT theo thứ tự ưu tiên ls3 (tranh có chủ thể) > ls4 > ls5 > ls2; ghi opts đã dùng để tái tạo tất định. */
const fs=require('fs');
const src=[['ls11',{},'SEED=11 TEMPLATES=1 SPECTIER=1 VERIFY=2 OPTS={}'],['ls10',{},'SEED=10 TEMPLATES=1 SPECTIER=1 VERIFY=2 OPTS={}'],['ls9',{},'SEED=9 TEMPLATES=1 SPECTIER=1 VERIFY=2 OPTS={}'],['ls8',{},'SEED=8 TEMPLATES=1 SPECTIER=1 VERIFY=1 OPTS={}'],['ls7',{},'SEED=7 TEMPLATES=1 SPECTIER=1 VERIFY=1 OPTS={}'],['ls6',{init:16,iters:20,raceN:80,finalN:32},'SEED=6 TEMPLATES=1 SPECTIER=1 VERIFY=1'],['ls3',{init:16,iters:20,raceN:80,finalN:32},'SEED=3 TEMPLATES=1'],['ls4',{init:16,iters:20,raceN:80,finalN:32},'SEED=4 TEMPLATES=1 SPECTIER=1'],['ls5',{},'SEED=5 TEMPLATES=1 SPECTIER=1 OPTS={}'],['ls2',{init:16,iters:20,raceN:80,finalN:32},'SEED=2']];
const by=new Map();
for(const [tag,opts,env] of src){for(const r of require('./out/'+tag+'.json')){if(r.ok&&r.entry&&!by.has(r.n))by.set(r.n,{n:r.n,tier:r.tier,src:tag,env,opts,entry:r.entry,mech:r.mech,rec:r.best});}}
const fin=[...by.values()].sort((a,b)=>a.n-b.n);
fs.writeFileSync('out/levelset-final.json',JSON.stringify(fin));
let js='/* Tranh sinh theo luật cho 120 màn (lab/pic/levelset-merge.cjs). Chèn sau js/pictures.js để thử trong editor. */\n(function(){var P=window.BR.PICTURES;\n';
for(const r of fin)js+=`P[${r.n}]=${JSON.stringify(r.entry)};\n`;
fs.writeFileSync('out/levelset-final-pictures.js',js+'})();\n');
fs.writeFileSync('out/levelset-final-contact.json',JSON.stringify(fin.map(r=>({n:r.n,tier:r.tier,ok:1,entry:r.entry}))));
console.log('màn trong bộ cuối',fin.length,'/ 120; nguồn',JSON.stringify(fin.reduce((o,r)=>(o[r.src]=(o[r.src]||0)+1,o),{})));
