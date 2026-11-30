// Scheduling sensitivity only; no human annoyance, conversion or retention prediction.
const fs=require('fs'),path=require('path');
const h=require('../levelgen/lab/persona/persona-sim.cjs');
const schedule=process.argv[2], p=Number(process.argv[3]);
if(schedule==='calmer')Object.assign(h.C.ads,{interEvery:3,interCooldown:300,interCooldownLate:300});
const P={...h.cfg._defaults,...h.cfg.personas.P00_ref,id:'timing-probe',noChurn:true,disableRevive:true,
 pWinAd:p,pReviveAd:0,pHeartAd:0,waitTol:1,gA:0,gF:0,gB:0,gT:0,leave0:0,levelsPerSession:8};
let inter=0,rewarded=0,stacked=0,wins=0,attempts=0;
for(let i=0;i<10;i++){
 const s=h.simulatePlayer(P,73001+i*7919,1,100);
 for(const r of Object.values(s.rows)){
  inter+=r.adInter;rewarded+=r.adRewarded;stacked+=Number(r.adInter>0&&r.adRewarded>0);wins+=Number(r.win);attempts+=r.attempts;
 }
}
const result={schedule,winActionSeconds:Number(process.argv[process.argv.indexOf('--winActionSeconds')+1]),pWinAd:p,runs:10,wins,attempts,
 interPer100Wins:inter/wins*100,rewardedPer100Wins:rewarded/wins*100,stackedWinScreensPer100Wins:stacked/wins*100,
 assumedAdMinutesPer100Wins:(inter*20+rewarded*30)/60/wins*100,
 limitations:['NoChurn controlled bot; no inference about annoyance/retention.','AD available100%, win response timing fixed, duration20s inter/30s rewarded assumed.',
 'No revival ads; Collection infinite hearts not modeled; ignore harness wallet outputs.','Calmer changes three settings jointly, not causal isolation of each.']};
const out=path.resolve(__dirname,'../../private/economy/joint-review');fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,`timing-${schedule}-${p}-${result.winActionSeconds}.json`),JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
