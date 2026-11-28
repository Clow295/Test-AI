/* Thí nghiệm HOÁN TRANH (Crystal Fill): cùng định nghĩa màn (số cột, số xe/ cơ chế, bậc), chỉ đổi tranh. node swap.cjs shard/n out */
const fs=require('fs'),path=require('path');
const {createGame}=require('../../../playtest/lib/game-loader.cjs');
const {measure,layoutKey}=require('../../lib/eval-core.cjs');
const F=require('./features.cjs');
const BR=createGame(path.resolve(__dirname,'../../out/verify60b/site'));
const [si,sn]=process.argv[2].split('/').map(Number);
const BASES=JSON.parse(process.env.BASES||'[]');const DONORS=JSON.parse(process.env.DONORS||'[]');
const peel=require('./peel.cjs');
const out=[];let k=0;
for(const n of BASES)for(const m of DONORS){ if((k++)%sn!==si)continue;
  try{const def=Object.assign({},BR.getLevelDef(n));def.pic=BR.getLevelDef(m).pic;def.salt=1000+m;
    const lay=BR.Generator.generateBase(def,{noStore:true,noPack:true,budgetMs:2500});const lk=layoutKey(BR,lay);
    const N=lay.W*lay.H;const depth=peel(lay.W,lay.H,lay.colors,lay.openRows,lay.diagonal);
    const st=F.structure({W:lay.W,H:lay.H,color:Array.from(lay.colors),depth,has:new Uint8Array(N).fill(1),diag:lay.diagonal});
    const f={};for(const [kind,nn,eps] of [['casual',120],['human',120,0.25],['human',120,0.1],['smart',60]]){f[kind+(eps||'')]=measure(BR,lay,lk,kind,{n:nn,eps}).fail;}
    const sv=BR.Rules.solve(lay);out.push({n,m,solved:!!sv.ok,slack:(BR.CONFIG.slotCount-1)-sv.maxSlotsUsed,parks:sv.parks,tier:def.tier,diff:def.difficulty,W:lay.W,H:lay.H,B:lay.blocks.length,...st,...f});
  }catch(e){out.push({n,m,error:String(e).slice(0,120)});}
}
fs.writeFileSync(process.argv[3],JSON.stringify(out));
