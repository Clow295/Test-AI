// Paired pure-game rescue probe. No economy/churn forecast or gameplay changes.
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..');
const h = require('../levelgen/lab/persona/persona-sim.cjs');
const { fingerprint } = require('../levelgen/lab/persona/model.cjs');
const rows = [], n = 200;
const actualRevive = h.BR.Rules.reviveUpper;
for (const lv of [17,27,40,43,65,70]) {
  const layout = h.layoutOf(lv);
  for (const skill of ['epsilon075','casual']) {
    const res = {};
    for (const policy of ['none','once','always']) {
      h.BR.Rules.reviveUpper = (st,max) => policy==='once' && (st.upper||0)>=1 ? null : actualRevive(st,max);
      const trials = [];
      for (let i=0;i<n;i++) {
        const seed = lv*100003+i*7919+9021;
        const P = {...h.cfg._defaults,eps:.75,slip:0,epsF:0,explore:0,pReviveAd:1,reviveCoin:0,
          reviveMinProgress:policy==='near90'?.9:0,disableRevive:policy==='none'};
        if(skill==='casual') P.mode='casual';
        const r = h.playAttempt(layout,{P, rng:h.BR.util.mulberry32(seed+51), arng:h.BR.util.mulberry32(seed),
          emo:{F:0,A:0,lv,rust:0},S:{coins:0,freeRevive:false}});
        trials.push({won:r.won,ads:r.adsRv,failures:r.failures.length,first:r.firstFailProgress,status:r.terminalStatus,
          firstMoves:r.failures[0]?.moves??null,actions:r.actions,errors:r.errors,guard:r.guardHit,noMove:r.noMove});
      }
      res[policy] = trials;
    }
    const base=res.none, bFails=base.filter(x=>!x.won).length;
    for(const policy of ['none','once','always']) {
      const t=res[policy], uses=t.reduce((s,r)=>s+r.ads,0), won=t.filter(x=>x.won).length;
      const recovered=t.filter((r,i)=>r.won&&!base[i].won).length;
      const regressed=t.filter((r,i)=>!r.won&&base[i].won).length;
      const firstOOS=t.filter(r=>r.first!==null);
      if(t.some(r=>r.errors.length||r.guard||r.noMove)) throw Error('Invalid game trial');
      if(regressed)throw Error('Rescue regressed a baseline winner');
      rows.push({level:lv,tier:layout.tier,skill,policy,n,wins:won,baselineFailures:bFails,recovered,
        recoveredShareOfBaselineFail:bFails?recovered/bFails:null,revives:uses,revivesPerRecovered:recovered?uses/recovered:null,
        firstOOS:firstOOS.length,near90:firstOOS.filter(r=>r.first>=.9).length,
        far50:firstOOS.filter(r=>r.first<.5).length,meanFirstProgress:firstOOS.length?firstOOS.reduce((s,r)=>s+r.first,0)/firstOOS.length:null,
        assumedAdSeconds:uses*30,invalid:0});
    }
  }
}
const out={meta:{n,paired:true,fingerprint:fingerprint('/home/longvv/Project/crystal-fill-sort-puzzle'),
  limitations:['Each trial starts without free-first-revive; all rescue ads assumed available and completed.',
    'Actual Rules.reviveUpper and afterAction; once policy declines a second rescue; max two extra slots. No boosters or forced tutorial.',
    'Matched bot-action RNG before OOS; decision RNG separate; not human behavior or IAP conversion.',
    '30 second ad duration is an assumption; failures can still be retried.']},rows};
const dir=path.join(root,'private/economy/booster-review');fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'rescue-one-vs-two.json'),JSON.stringify(out,null,2));
console.log(JSON.stringify({rows:rows.length,trials:rows.length*n,invalid:0}));
