/* Thí nghiệm có kiểm soát trên DyePop: giữ nguyên xô, chỉ đổi CẤU TRÚC bảng. node ablate.cjs shard/n out */
const fs=require('fs');const S=require('./sim.cjs');
const lv=require('/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/DyePop_ThreeJS/levels.json');
const [si,sn]=process.argv[2].split('/').map(Number);
const clone=o=>JSON.parse(JSON.stringify(o));
const variants={
  base:L=>L,
  noFog:L=>{const c=clone(L);c.grid.blk=c.grid.blk.map(v=>v===1?0:v);return c;},
  wallsOff:L=>{const c=clone(L);c.grid.blk=c.grid.blk.map(v=>v===5?0:v);c.grid.occ=c.grid.occ.map((o,i)=>L.grid.blk[i]===5?0:o);return c;},
};
const dS=(M,n,seed)=>{let s=0;for(const k of [1,2,3]){s+=S.failRate(M,'casual',n,seed,0,k)+S.failRate(M,'human',n,seed,0.25,k);}return s/6;};
const out=[];
lv.forEach((L,i)=>{if(i%sn!==si)return;const r={lv:L.lv,hard:!!L.hard};for(const [k,f] of Object.entries(variants))r[k]=dS(S.makeLevel(f(L)),40,i+1);out.push(r);});
fs.writeFileSync(process.argv[3],JSON.stringify(out));
