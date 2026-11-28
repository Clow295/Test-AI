const {createGame}=require('../../../playtest/lib/game-loader.cjs');const {toEntry}=require('./picgen.cjs');const {PRESETS}=require('./rules.cjs');
const BR=createGame('/home/longvv/Project/crystal-fill-sort-puzzle',['levelgen']);const HEX=BR.Pictures.gamePalette.map(g=>g.hex);
const seed=+process.argv[2],tier=process.argv[3]||'super',lv=+process.argv[4]||150,mech=process.argv[5]!=='nomech';
const a=PRESETS.makeAccepted(tier,seed);BR.PICTURES[lv]=toEntry(a.pic,HEX,'x.png');BR.Pictures.clearCache();
const def=BR.getLevelDef(lv);console.log('K',a.feat.K,'R',a.feat.R,'ices',def.ices,'shelves',def.shelves,'locks',def.locks,'blasters',def.blasters,'mech',mech);
if(!mech){def.ices=0;def.shelves=0;def.locks=0;def.blasters=0;}
const t0=Date.now(),cpu0=process.cpuUsage();let n=0;
const r=BR.LevelGen.generateSync(def,{init:16,iters:20,raceN:80,finalN:32});
const c=process.cpuUsage(cpu0);console.log('wall',Date.now()-t0,'ms cpu',Math.round((c.user+c.system)/1000),'ms',JSON.stringify(r.report.final),'tried',r.report.tried,'target',JSON.stringify(r.report.target),'inBand',r.report.inBand);
