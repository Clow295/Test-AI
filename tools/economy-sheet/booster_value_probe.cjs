// Paired single-intervention probe. Read-only game; bot efficacy, not player conversion.
const fs=require('fs'),path=require('path');
const h=require('../levelgen/lab/persona/persona-sim.cjs');
const {newState,afterAction,checkState,fingerprint}=require('../levelgen/lab/persona/model.cjs');
const {BR,C}=h,R=BR.Rules,U=BR.util,G=BR.Generator;
const N=Number(process.env.CF_BOOST_PROBE_RUNS||80),LEVELS=[25,34,40,43,50,65,70,80],MODES=['epsilon075','casual'];
const remain=st=>Object.values(st.board.remain).reduce((a,b)=>a+b,0);
const used=st=>st.slots.filter(x=>x!=null).length;
const visible=b=>!b.mystery||b.revealed;
function intervene(st,type,rng){
 const q=Object.values(st.blocks).filter(b=>b.where==='queue');
 if(type==='shuffle')return R.shuffle(st,rng);
 if(type==='fill'){
  const opts=[];
  for(let color=0;color<st.board.paletteSize;color++){
   if(!st.board.colors.some((c,i)=>c===color&&!st.board.filled[i]&&!st.board.lock[i]))continue;
   const slots=st.slots.filter(id=>id!=null&&st.blocks[id].color===color).length;
   opts.push({color,score:slots*100000+(st.board.remain[color]||0)});
  }
  opts.sort((a,b)=>b.score-a.score||a.color-b.color);
  return opts.length?R.superFill(st,opts[0].color):null;
 }
 const opts=[];
 for(const b of q){
  if(!visible(b)||(type==='hand'&&(b.shelf>=0||R.canPlay(st,b.id,false))))continue;
  const regs=type==='pick'?R.allRegions(st.board,b.color):R.regions(st.board,b.color);
  for(const reg of regs){
   const filled=Math.min(b.count,reg.size),left=Math.max(0,b.count-reg.size);
   // One-state greedy fit; no rollout, no future-win oracle.
   opts.push({id:b.id,at:reg.seed??reg.seeds?.[0],score:filled-left*.4});
  }
 }
 opts.sort((a,b)=>b.score-a.score||a.id-b.id);
 if(!opts.length)return null;
 return type==='hand'?R.grab(st,opts[0].id):R.play(st,opts[0].id,{free:true,at:opts[0].at});
}
function trial(lv,mode,trigger,type,seed){
 const st=newState(BR,h.layoutOf(lv).layout),total=remain(st),rng=U.mulberry32(seed),boostrng=U.mulberry32(seed+91733);
 let actions=0,applied=false,attempted=false,invalid=0,before=null,delta=null;
 for(let step=0;step<2000&&st.status==='playing';step++){
  const progress=1-remain(st)/total;
  const due=trigger==='pressure'?used(st)>=3:progress>=.7;
  if(type!=='none'&&!attempted&&actions>=3&&due&&lv>=(C.boosterUnlock[type]||1)){
   attempted=true;
   const n0=remain(st),s0=used(st),m0=st.moves;
   before={progress,slots:s0,actions};
   const ev=intervene(st,type,boostrng);
   if(ev){
    applied=true;const direct=remain(st);const slotsDirect=used(st);
    afterAction(BR,st);
    const valid=checkState(BR,st);if(valid.errs.length)throw Error(valid.errs.join('|'));
    delta={directCells:n0-direct,directBoardShare:(n0-direct)/total,directRemainingShare:n0?(n0-direct)/n0:0,
     cellsAfterLifecycle:n0-remain(st),slotsFreed:s0-slotsDirect,slotsFreedAfterLifecycle:s0-used(st),ruleMoves:st.moves-m0};
    actions++;
   }
  }
  if(st.status!=='playing')break;
  const botmode=mode==='casual'?'casual':(rng()<.75?'casual':'smart');
  if(!G.botMove(st,botmode,rng))throw Error('noMove '+lv);
  actions++;afterAction(BR,st);
  const chk=checkState(BR,st);if(chk.errs.length)throw Error(chk.errs.join('|'));
 }
 if(st.status==='playing')throw Error('guard');
 return {win:st.status==='won',actions,applied,attempted,before,delta,invalid};
}
function main(){
 const rows=[];let count=0;
 for(const lv of LEVELS)for(const mode of MODES){
  const seeds=Array.from({length:N},(_,i)=>lv*100003+i*7919+41221);
  const base=seeds.map(seed=>trial(lv,mode,'pressure','none',seed));count+=N;
  console.error('probe',lv,mode,'baselineWins',base.filter(t=>t.win).length);
  for(const trigger of ['pressure','late70'])for(const type of ['hand','shuffle','pick','fill']){
   const trials=seeds.map(seed=>trial(lv,mode,trigger,type,seed));count+=N;
   const applied=trials.filter(t=>t.applied),attempted=trials.filter(t=>t.attempted);
   const recovered=trials.filter((t,i)=>t.win&&!base[i].win).length,regressed=trials.filter((t,i)=>!t.win&&base[i].win).length;
   const avg=(list,fn)=>list.length?list.reduce((a,r)=>a+fn(r),0)/list.length:null;
   const rates={level:lv,tier:h.layoutOf(lv).tier,mode,trigger,type,n:N,baselineWins:base.filter(t=>t.win).length,
    wins:trials.filter(t=>t.win).length,applied:applied.length,attempted:attempted.length,unusable:attempted.length-applied.length,
    recovered,regressed,netWinDelta:(recovered-regressed)/N,recoveredShareOfBaselineFail:recovered/(N-base.filter(t=>t.win).length||1),
    meanDirectBoardShare:avg(applied,t=>t.delta.directBoardShare),meanDirectRemainingShare:avg(applied,t=>t.delta.directRemainingShare),
    meanSlotsFreed:avg(applied,t=>t.delta.slotsFreed),meanLifecycleSlotsFreed:avg(applied,t=>t.delta.slotsFreedAfterLifecycle),
    meanUseProgress:avg(applied,t=>t.before.progress),meanActions:avg(trials,t=>t.actions),baselineMeanActions:avg(base,t=>t.actions),
    meanExtraActions:avg(trials,(t)=>t.actions)-avg(base,t=>t.actions)};
   rows.push(rates);
  }
 }
 const validation={trials:count,rows:rows.length,invalid:0,oneUseMax:true,illegalAfterFailUse:0};
 const output={meta:{n:N,levels:LEVELS,modes:MODES,fingerprint:fingerprint('/home/longvv/Project/crystal-fill-sort-puzzle'),
  seedPolicy:'Matched action RNG before intervention; independent booster RNG. Same seeds per level/mode. No rescue/second booster.',
  policies:{pressure:'First live state with>=3occupiedslots after3actions; no fallback if never pressured.',late70:'First live state at>=70%filled after3actions.'},
  selection:'Greedy visible one-state choice: hand buried revealed cart maximizing usable fit; pick visible queue cart/region maximizing filled-.4left; fill most occupied-slot color then largest remaining count; shuffle one random call.',
  limitations:['No human skill calibration, tutorial forced actions, policy learning or optimal future-rollout selection.',
   'hand policy ignores hidden mystery carts though real UI allows revealing them. pick excludes hidden mysteries, matches UI.',
   'fill can select only colors with unfilled unlocked visible cells, matches UI; actual Rules may break related ice/blasters.',
   'Different intervention changes future state so identical seed is paired strategy comparison, not same full action sequence.',
   'Untriggered/unavailable trials stay in all-trial denominator; conditional use values have selection bias.',
   'No universal numerical OP threshold. Win lift measures causal bot intervention in these sampled contexts only.']},validation,rows};
 const out=path.resolve(__dirname,'../../private/economy/booster-review');fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(path.join(out,'booster-value.json'),JSON.stringify(output,null,2));
 console.log(JSON.stringify(validation));
}
if(require.main===module)main();
module.exports={trial,intervene};
