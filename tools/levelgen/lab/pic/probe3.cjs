const {createGame}=require('../../../playtest/lib/game-loader.cjs');const {toEntry}=require('./picgen.cjs');const {PRESETS}=require('./rules.cjs');
const BR=createGame('/home/longvv/Project/crystal-fill-sort-puzzle',['levelgen']);const HEX=BR.Pictures.gamePalette.map(g=>g.hex);
const [seed,tier,lv,preset]=[+process.argv[2],process.argv[3],+process.argv[4],process.argv[5]||'fast'];
const a=PRESETS.makeAccepted(tier,seed);BR.PICTURES[lv]=toEntry(a.pic,HEX,'x.png');BR.Pictures.clearCache();
const OPT={fast:{init:16,iters:20,raceN:80,finalN:32}};
const opts=Object.assign({},JSON.parse(process.env.OPTS||'null')||OPT.fast,{salt:0});
console.log('K',a.feat.K,'R',a.feat.R,JSON.stringify(opts));
const t0=Date.now();let last='';
BR.LevelGen.generate(lv,opts,p=>{const s=p.phase+' '+p.done+'/'+p.total;if(s!==last){last=s;console.log(Date.now()-t0,s);}}).then(r=>console.log('done',Date.now()-t0,JSON.stringify(r.report.final),'inBand',r.report.inBand)).catch(e=>console.log('ERR',e));
