'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {createGame}=require('../../../../playtest/lib/game-loader.cjs');
const {run,summarize,quantile}=require('./harness.cjs');
const ROOT=process.env.GAME_ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const BR=createGame(ROOT,['levelgen']);
const levels=(process.env.LEVELS || '12,24,25,32,17,27,20,40').split(',').map(Number);
const seeds=(process.env.LAYOUT_SEEDS || '12345,7919').split(',').map(Number);
const botSeeds=[101,202,303];
const variants={unchanged:{},min15:{cartMin:15},step5:{cartStep:5},merge:{cartRuns:true},combined:{cartMin:15,cartStep:5,cartRuns:true}};
const profiles=['random','casual','smart','greedy'];
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const sourceHashes=Object.fromEntries(fs.readdirSync(path.join(ROOT,'js')).filter(f=>f.endsWith('.js')).sort().map(f=>[f,hash(fs.readFileSync(path.join(ROOT,'js',f)))]));
const records=[], failures=[];
const mechanics=l=>JSON.stringify({ices:l.ices||[],blasters:l.blasters||[],shelves:l.shelves||[],slotCount:l.slotCount,fullLoses:l.fullLoses});
const initialStatus=execFileSync('git',['-C',ROOT,'status','--porcelain'],{encoding:'utf8'});
const totals=l=>{const x={};for(const b of l.blocks)x[b.color]=(x[b.color]||0)+b.count;return x;};
for(const n of levels)for(const seed of seeds){
 const base=BR.getLevelDef(n);
 // Explicit zero flags ensure the baseline is not affected by opt-in global polish.
 const baseDef={...base,cartStep:0,cartRuns:false};
 const baseline=BR.Generator.buildLayout(baseDef,baseDef.pic,seed,Infinity);
 for(const [variant,extra] of Object.entries(variants)){
  try{
   const def={...baseDef,...extra};
   const layout=variant==='unchanged'?baseline:BR.Generator.buildLayout(def,def.pic,seed,Infinity);
   assert.deepEqual(totals(layout),totals(baseline),'per-color generation conservation');
   const layoutJSON=JSON.stringify(layout);
   // Verify deterministic generation, not merely a repeated bot rollout.
   assert.equal(JSON.stringify(BR.Generator.buildLayout(def,def.pic,seed,Infinity)),layoutJSON);
   assert.equal(layout.W,baseline.W);assert.equal(layout.H,baseline.H);
   assert.deepEqual(Array.from(layout.colors),Array.from(baseline.colors),'art changed');
   const rec={level:n,tier:base.tier,layoutSeed:seed,variant,overrides:extra,
    layoutHash:hash(layoutJSON),carts:layout.blocks.length,gems:Object.values(totals(layout)).reduce((a,b)=>a+b,0),
    mechanicsMatchBaseline:mechanics(layout)===mechanics(baseline),
    layoutSnapshot:JSON.parse(JSON.stringify(layout,(_k,v)=>ArrayBuffer.isView(v)?Array.from(v):v)),
    tinyUnder10:layout.blocks.filter(b=>b.count<10).length,
    multiples5:layout.blocks.filter(b=>b.count%5===0).length,
    originalCarts:layout.blocks.map(b=>({id:b.id,color:b.color,count:b.count,col:b.col,link:b.link??null})),
    polishRep:layout.polishRep??null,runs:[]};
   rec.runs.push({profile:'witness',seed:0,...run(BR,layout,'witness',0)});
   for(const profile of profiles)for(const bs of botSeeds)rec.runs.push({profile,seed:bs,...run(BR,layout,profile,bs)});
   records.push(rec);
   console.log(`L${n} ${base.tier} seed ${seed} ${variant}: carts ${rec.carts}; wins ${rec.runs.filter(r=>r.status==='won').length}/${rec.runs.length}`);
  }catch(e){failures.push({level:n,seed,variant,error:e.stack});console.error(e.stack);}
 }
}
assert.deepEqual(Object.fromEntries(Object.keys(sourceHashes).map(f=>[f,hash(fs.readFileSync(path.join(ROOT,'js',f)))])),sourceHashes,'Game source mutated');
assert.equal(execFileSync('git',['-C',ROOT,'status','--porcelain'],{encoding:'utf8'}),initialStatus,'Game working tree changed');
function bootstrap(values){
 if(!values.length)return null;
 const rng=BR.util.mulberry32(717171),means=[];
 for(let b=0;b<1000;b++){let sum=0;for(let i=0;i<values.length;i++)sum+=values[Math.floor(rng()*values.length)];means.push(sum/values.length);}
 return {clusters:values.length,mean:values.reduce((a,b)=>a+b,0)/values.length,ci95:[quantile(means,.025),quantile(means,.975)]};
}
const paired=[];
for(const tier of ['easy','normal','hard','super'])for(const variant of Object.keys(variants).slice(1)){
 const perLayout=[];let bothWon=0,baseOnlyWon=0,variantOnlyWon=0,neitherWon=0;
 const match=records.filter(r=>r.tier===tier&&r.variant===variant);
 for(const b of match){const a=records.find(x=>x.level===b.level&&x.layoutSeed===b.layoutSeed&&x.variant==='unchanged');if(!a)continue;
  const deltas=[];
  for(const y of b.runs.filter(r=>r.profile!=='witness')){const x=a.runs.find(r=>r.profile===y.profile&&r.seed===y.seed);if(x.status==='won'&&y.status==='won'){bothWon++;deltas.push(y.gestures-x.gestures);}else if(x.status==='won')baseOnlyWon++;else if(y.status==='won')variantOnlyWon++;else neitherWon++;}
  if(deltas.length)perLayout.push(deltas.reduce((a,b)=>a+b,0)/deltas.length);
 }
 paired.push({tier,variant,bothWon,baseOnlyWon,variantOnlyWon,neitherWon,deltaGesturesBothWonClusterBootstrap:bootstrap(perLayout)});
}
const summaries=[];
for(const tier of ['easy','normal','hard','super'])for(const variant of Object.keys(variants))for(const profile of ['witness',...profiles]){
 const subset=records.filter(r=>r.tier===tier&&r.variant===variant),runs=subset.flatMap(r=>r.runs.filter(x=>x.profile===profile));
 summaries.push({tier,variant,profile,layouts:subset.length,...summarize(runs)});
}
const result={schema:1,command:'node tools/levelgen/lab/cart/handling/experiment.cjs',root:ROOT,
 levels,seeds,botSeeds,profiles,variants,stepCap:2000,sourceHashes,initialStatus,
 gameHead:execFileSync('git',['-C',ROOT,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 checkedGameSourcesAndWorkingTreeUnchanged:true,failures,summaries,paired,records};
fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify(result,null,2)+'\n');
const fmt=n=>n==null?'—':Number(n).toFixed(1);
let report=`# Per-original-cart handling experiment\n\n## Scope and reproduction\n\n- Game: \`${ROOT}\`, head \`${result.gameHead}\`. Dirty working tree preserved; source SHA-256 hashes and initial status in results.json. No game/shared-library edits.\n- Commands: \`node tools/levelgen/lab/cart/handling/test.cjs\`; \`${result.command}\`. Optional GAME_ROOT, LEVELS, LAYOUT_SEEDS.\n- Levels ${levels.join(', ')}; layout seeds ${seeds.join(', ')}; bot seeds ${botSeeds.join(', ')}. Eight naturally assigned levels, two per tier; no relabeling.\n- ${records.length} generated layouts; ${records.reduce((s,r)=>s+r.runs.length,0)} runs; ${failures.length} errors. Generation replayed byte-identically; per-color counts and picture pixels conserved against unchanged layout.\n- Five paired configurations: unchanged (step=0/runs=false), min15, step5, merge (existing cartRuns), combined (min15+step5+cartRuns). No unrelated shape tuning or art changes. A cartMin request is not a guarantee: unavoidable color totals and existing safeguards can retain smaller carts.\n- Profiles: existing Generator casual/smart; uniformly random legal enumerated actions (including park); standalone one-step safe greedy (clone-simulates all enumerated actions, maximizes progress minus slot use; not shared botGreedy); generated witness replay as a non-human reference. Each bot executes real Rules.play; no beam, think(), FATAL, or solvability claims from search failure.\n\n## Measurement contract\n\nOne valid manual Rules.play = one gesture. Parking, queue pours, and slot pours count separately per cart. Invalid attempts do not count. Linked pairs: one gesture, two cart touches, one selected ID. Automatic slot compaction, autoJump, end-phase continuation, and sweep add **zero** manual gestures. Runtime st.moves is retained only as a diagnostic because sweep increments it. Auto-wave timing follows shared stuck.after (up to five immediate waves), not real animation/tutorial/user timing.\n\nEach run has one row per original cart in THAT supplied layout; ID/color never change. Completion means gem exhaustion (count reaches 0), frozen at that cart's observed touches; physical retirement (done/where=gone) is also recorded because a zero-gem linked cart may keep following its partner. Gestures includes those later follower touches; exhaustedAtGestures does not. Unexhausted carts at fail/stop are **right-censored** (including untouched queue carts); their observed counts are not completed observations. Zero-gesture completions, if any, are explicit.\n\nAutomatic fills keep the event blockId provenance. A cell ownership ledger follows fill then shoot (vacuum) then refill: initial cart gems = remaining + all fills; all fills = live board gems + vacuum-removed gems. These assertions run after EVERY manual action and auto wave. Runtime rules do not transfer gems between cart IDs; generation-time merging creates a different original-cart population. Do not infer cross-configuration cart identity from reused IDs; comparisons pair level/seed/profile, not individual cart IDs. Results include per-run cart rows and manual action traces.\n\n## Profile-level completed distributions and censoring\n\nBins/p50/p90 use completed carts only; they are survivorship-biased when many carts are censored. Total handling includes all gestures, even in failed runs. Do not compare short failed runs to successful full-board runs as a handling improvement.\n\n|Tier|Configuration|Profile|Wins/runs|Completed|1 / 2 / 3+ gestures|p50 / p90|Censored|Total manual gestures|Touches|Mean gestures on wins|\n|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|\n`;
for(const s of summaries)report+=`|${s.tier}|${s.variant}|${s.profile}|${s.wins}/${s.runs}|${s.completed}|${s.completedBins.one} / ${s.completedBins.two} / ${s.completedBins.threePlus}|${fmt(s.completedP50)} / ${fmt(s.completedP90)}|${s.censored}|${s.totalGestures}|${s.totalTouches}|${fmt(s.wonMeanGestures)}|\n`;
report+='\n## Paired handling changes (bots only, successful in BOTH configurations)\n\nNegative means fewer manual gestures in variant. Cluster bootstrap averages bot-paired deltas within each layout, then resamples layout clusters 1,000 times (seed 717171). With only four layouts/tier these intervals are descriptive, not robust population confidence. Base-only and variant-only wins expose the selection lost by conditioning on both winning.\n\n|Tier|Variant|Both won|Base only|Variant only|Neither|Layout clusters|Mean gesture delta [descriptive 95% interval]|\n|---|---|---:|---:|---:|---:|---:|---:|\n';
for(const p of paired){const b=p.deltaGesturesBothWonClusterBootstrap;report+=`|${p.tier}|${p.variant}|${p.bothWon}|${p.baseOnlyWon}|${p.variantOnlyWon}|${p.neitherWon}|${b?.clusters??0}|${b?`${fmt(b.mean)} [${fmt(b.ci95[0])}, ${fmt(b.ci95[1])}]`:'—'}|\n`;}
report+='\n## Provisional tier recommendations — empirical, not shipping targets\n\n';
for(const tier of ['easy','normal','hard','super']){
 const eligible=paired.filter(p=>p.tier===tier&&p.deltaGesturesBothWonClusterBootstrap?.clusters>=3&&p.baseOnlyWon<=p.variantOnlyWon&&p.deltaGesturesBothWonClusterBootstrap.mean<0).sort((a,b)=>a.deltaGesturesBothWonClusterBootstrap.mean-b.deltaGesturesBothWonClusterBootstrap.mean);
 const s=summaries.find(s=>s.tier===tier&&s.variant==='unchanged'&&s.profile==='witness');
 report+=`- **${tier}:** ${eligible.length?`Advance **${eligible[0].variant}** to a larger paired test (observed successful-pair mean delta ${fmt(eligible[0].deltaGesturesBothWonClusterBootstrap.mean)} gestures, ${eligible[0].deltaGesturesBothWonClusterBootstrap.clusters} layout clusters); this is a candidate, not a deployment recommendation.`:'Keep unchanged as the control; no variant met even the provisional screen of ≥3 observed winning layout clusters, fewer gestures, and no net bot-win loss.'} Unchanged witness completion p50/p90 = ${fmt(s.completedP50)}/${fmt(s.completedP90)}, completed carts ${s.completed}, censored ${s.censored} across ${s.layouts} layouts. These are observed reference values, **not desired tier difficulty targets**.\n`;
}
report+='\n## Limitations / interpretation\n\n- Two pictures and two seeds per tier; seed variants of one picture are correlated. Cart observations are not independent people. No player timing, fatigue, deliberation or retention measurement. Bot profiles are policies, not validated human personas.\n- Same bot seed does not force identical choices after a layout changes its action set. Comparisons estimate policy outcomes on paired inputs, not a controlled same-path cart intervention.\n- Fewer carts is not evidence of fewer gestures: use both-won paired totals together with win changes, completed 2/3+ shares and censorship. No minimum-gems or multiple-of-five target can be justified for all tiers from this sample.\n- Generated witness may be exhausted without a win under runtime end handling; this is reported as stopped/censored, not automatically unsolvable. No boosters, rescue, ads, retries or tutorial blocking simulated.\n- Per-cart provenance is runtime-original only; reconstructing pre-polish gem lineage needs a generator mutation log and is deliberately not invented.\n- Memory/runtime bounded by a 2,000 manual-action cap per run and fixed sample counts. Deterministic generator calls use Infinity deadline to avoid hardware-dependent truncation; external command timeout is the wall-clock safety bound.\n';
report+=`\n### Coverage audit\n\n- Vacuum removals in this natural-level sample: ${summaries.reduce((s,r)=>s+r.shotGems,0)}; vacuum provenance is covered by the synthetic six-gem/four-cell/two-shot test, not claimed as observed here.\n- Configured layouts with changed obstacle/shelf/slot metadata vs same-seed unchanged: ${records.filter(r=>!r.mechanicsMatchBaseline).length}/${records.length}. Such changes confound a pure cart-only causal interpretation. Picture colors remain identical.\n- Full typed-array-normalized layoutSnapshot is included per record so evidence can be replayed even if the dirty game source later changes; use current-compatible Rules, not a claim of permanent engine compatibility.\n`;
if(failures.length)report+='\n## Errors\n\n```json\n'+JSON.stringify(failures,null,2)+'\n```\n';
fs.writeFileSync(path.join(__dirname,'report.md'),report);
console.log(`Wrote results.json and report.md; errors=${failures.length}`);
if(failures.length)process.exitCode=1;
