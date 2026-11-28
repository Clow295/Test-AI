const {createGame}=require('../../../playtest/lib/game-loader.cjs');
const {gen,toEntry}=require('./picgen.cjs');
const ROOT='/home/longvv/Project/crystal-fill-sort-puzzle';
const BR=createGame(ROOT,['levelgen']);const HEX=BR.Pictures.gamePalette.map(g=>g.hex);
const pic=gen({W:26,H:32,K:8,patches:3,seed:5});
BR.PICTURES[3001]=toEntry(pic,HEX,'g.png');BR.Pictures.clearCache();
const def=Object.assign({},BR.getLevelDef(35));def.pic=BR.Pictures.get(3001);def.salt=77;
const t=Date.now();const r=BR.LevelGen.generateSync(def,{init:16,iters:20,raceN:80,finalN:32});
console.log(Date.now()-t,'ms',Object.keys(r));console.log(JSON.stringify(r.report).slice(0,900));console.log(JSON.stringify(BR.LevelGen.specFor?BR.LevelGen.specFor(def):null).slice(0,500));
