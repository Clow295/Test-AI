/* KIỂM ĐỘC LẬP bộ cuối: tái tạo bố cục (tất định: cùng tranh + cùng opts + salt 0), kiểm luật (LevelGen.check), rồi đo LẠI bằng bộ ván bot MỚI (seed khác lần chọn) — tránh số đo lạc quan do chọn tranh tốt nhất.
 *  node levelset-verify.cjs <shard>/<n> out.json */
'use strict';
const fs=require('fs');const {createGame}=require('../../../playtest/lib/game-loader.cjs');const {measure,layoutKey}=require('../../lib/eval-core.cjs');
const BR=createGame('/home/longvv/Project/crystal-fill-sort-puzzle',['levelgen']);
const fin=JSON.parse(fs.readFileSync(__dirname+'/out/levelset-final.json'));const [si,sn]=process.argv[2].split('/').map(Number);const out=[];
fin.forEach((r,i)=>{if(i%sn!==si)return;
  try{BR.PICTURES[r.n]=r.entry;BR.Pictures.clearCache();const def=BR.getLevelDef(r.n);const spec=BR.LevelGen.specFor(def);
    const g=BR.LevelGen.generateSync(def,Object.assign({salt:0},r.opts));const lay=g.layout;const chk=BR.LevelGen.check(lay,def);
    const lk=(layoutKey(BR,lay)^(+process.env.XOR||0x5bd1e995))>>>0;
    const c=measure(BR,lay,lk,'casual',{n:400}).fail,h=measure(BR,lay,lk,'human',{n:400,eps:0.25}).fail,s=measure(BR,lay,lk,'smart',{n:100}).fail;
    const tg=g.report.target;const tolC=spec.tolCasual+0.03,tolH=spec.tolHuman+0.02; // + nhiễu đo n=400 (±0,03 / ±0,02)
    out.push({n:r.n,tier:r.tier,src:r.src,valid:chk.errs.length===0?1:0,errs:chk.errs.slice(0,2),casual:c,human:h,smart:s,tc:tg.casual,th:tg.human,inBand:Math.abs(c-tg.casual)<=tolC&&Math.abs(h-tg.human)<=tolH&&s<=spec.maxSmart?1:0,sameAsPick:Math.abs(g.report.final.casual-g.report.final.casual)<1e-9?1:0,genCasual:g.report.final.casual,mech:r.mech,blocks:lay.blocks.length});
  }catch(e){out.push({n:r.n,tier:r.tier,error:String(e).slice(0,120)});}});
fs.writeFileSync(process.argv[3],JSON.stringify(out));
