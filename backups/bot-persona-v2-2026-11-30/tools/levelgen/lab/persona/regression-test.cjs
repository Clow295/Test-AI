const assert=require('node:assert/strict');
const fs=require('fs'),os=require('os'),path=require('path');
const sim=require('./persona-sim.cjs');
const {BR,C,cfg,newState,layoutOf,playAttempt,aggregate,simulatePlayer,interDue,failNote,winSchedule,hazardRate,whyOf}=sim;
const {afterAction,wilson,target,checkState}=require('./model.cjs');
const {bandAgg,load}=require('./report.cjs');
const {createGame}=require('../../../playtest/lib/game-loader.cjs');
const root='/home/longvv/Project/crystal-fill-sort-puzzle';
const ref=createGame(root),R=BR.Rules;
const defaults={...cfg._defaults,...cfg.personas.P00_ref,id:'test',disableRevive:true};
const ctx=(P,seed,extra={})=>({P,rng:BR.util.mulberry32(seed),emo:{lv:50,F:0,A:0,rust:0},S:{freeRevive:false,coins:400},lv:50,...extra});
let checks=0;
// Lifecycle reference below shares afterAction; this is regression parity, not independent helper validation.
// Separate review also matched 300 trials to Game.closeSlotGaps/lastBlock and Rules.sweep in a separate VM.

function test(name,fn){fn();checks++;console.log('ok '+name);}
test('300 seeded level attempts match shared-helper faithful reference status/moves/slots',()=>{
 for(let lv=1;lv<=100;lv++)for(let i=0;i<3;i++){
  const seed=100003+i*7919+lv*37,L=layoutOf(lv),r=playAttempt(L,ctx(defaults,seed));
  const st=ref.Rules.createState(L.layout);st.plainEnd=true;
  while(st.slotCap<ref.CONFIG.openSlots){st.slotCap++;st.slots.push(null);}
  const rng=ref.util.mulberry32(seed);let g=0;
  while(st.status==='playing'&&g++<4000){assert(ref.Generator.botMove(st,rng()<.75?'casual':'smart',rng));afterAction(ref,st);}
  assert.deepEqual([r.terminalStatus,r.moves,r.maxSlots],[st.status,st.moves,st.maxSlotsUsed],`L${lv} seed ${seed}`);
 }
});
test('automatic sweep moves are excluded from input timing and move tolerance',()=>{
 const r=playAttempt(layoutOf(5),ctx(defaults,108107));
 assert.equal(r.won,true);assert.equal(r.actions,7);assert.equal(r.moves,8);
 assert.equal(sim.attemptSeconds(r,{t:1}),7*2.4+6);
 const old=BR.Generator.botMove;
 try {BR.Generator.botMove=()=>false;assert.equal(playAttempt(layoutOf(8),ctx(defaults,1)).actions,0);}
 finally {BR.Generator.botMove=old;}
});
test('OOS preserved before revive; recovered first attempt excluded from firstAttemptWin',()=>{
 let found;
 const P={...defaults,disableRevive:false,pReviveAd:1};
 for(let seed=1;seed<=100&&!found;seed++)for(let lv=31;lv<=100&&!found;lv++){
  const c=ctx(P,seed);c.S.freeRevive=true;const r=playAttempt(layoutOf(lv),c);
  if(r.won&&r.revives){found={lv,seed,r};assert(r.failures.length>=r.revives);assert.equal(r.firstFailProgress,r.failures[0].progress);assert(r.firstFailProgress<1);}
 }
 assert(found,'expected a genuine recovered OOS fixture');
 // The actual journey's row must keep recovered OOS while first-attempt clean win stays false.
 let journey;
 for(let seed=1;seed<=200&&!journey;seed++){
  const p=simulatePlayer({...P,pWinAd:0,noChurn:true},seed,found.lv,found.lv);
  const row=p.rows[found.lv];
  if(row.win&&row.attemptResults[0].won&&row.attemptResults[0].revives){journey=p;assert.equal(row.firstAttemptWin,false);assert.equal(row.firstTry,false);assert.equal(row.winWithoutRevive,false);assert(row.fails.length);assert.equal(row.terminalFails,0);}
 }
 assert(journey);
 const a=aggregate(P,[journey],found.lv,found.lv).per[found.lv];assert.equal(a.firstAttemptWin.k,0);assert.equal(a.firstAttemptWin.n,1);assert.equal(a.failN,a.failureEvents.length);assert(a.firstFailProgress.samples.length);
});
test('Horus timing before/after 2s and tutorial-next block / first-force exception',()=>{
 assert.equal(winSchedule(1,true,2).x2BeforeCheck,true);assert.equal(winSchedule(3,true,2).x2BeforeCheck,false);
 assert.equal(winSchedule(1,false,2).checkAt,1.6);assert.equal(winSchedule(1,false,2).checkPoint,'winLeave');
 assert.equal(winSchedule(1.9,false,2).checkAt,2.5);
 assert.equal(winSchedule(2,true,2).x2BeforeCheck,false); // equality: check wins deterministic tie
 const S={inter:1,interRun:16,lastInter:100,lastRewarded:0,failArm:0,sessionStart:0,noAds:false};
 assert(interDue(S,C.ads,20,1000,false,false));assert(!interDue(S,C.ads,20,1000,false,true));
 assert(!interDue(S,C.ads,20,1000,true,false));
 assert(interDue({...S,inter:0},C.ads,16,1,false,true));
 const A={...C.ads,interCooldown:150,rewardedGrace:200};
 assert(!interDue({...S,lastInter:850},A,20,1000,false));assert(interDue({...S,lastInter:850},A,20,1000.001,false));
 assert(!interDue({...S,lastRewarded:800},A,20,1000,false));
 assert(interDue({...S,lastRewarded:800},A,20,1000.001,false));
 const f={lastInter:10,failArm:0,failN:0,failLv:0};failNote(f,C.ads,20,'fail',20);assert.equal(f.failArm,0);failNote(f,C.ads,20,'fail',30);assert.equal(f.failArm,30);failNote(f,C.ads,20,'fail',40);assert.equal(f.failArm,30);failNote(f,C.ads,20,'win',50);assert.equal(f.failN,0);assert.equal(f.failArm,30);
});
test('aScale applied once to sensitivity; contribution is separate from exit point',()=>{
 const P={...cfg._defaults,hb:0,hmax:1,wF:0,wB:0,wT:0,wA:1,As:0};
 const emo={F:0,B:0,T:1,A:.8};assert(Math.abs(hazardRate(P,emo,0,.5)-1/(1+Math.exp(-7*.4)))<1e-12);
 assert.equal(whyOf(P,{...emo,F:1},{F:2,A:.1,B:0,T:0}),'frustrated');
 const player=simulatePlayer({...defaults,noChurn:false,hb:1,hmax:1},1,16,16);
 assert.equal(player.churn.exitPoint,'before-attempt');assert(player.churn.dominantContribution);assert.equal(player.S.noAds,false);assert.equal(player.S.usd,0);
});
test('winning signature belongs to winning attempt; aggregation sums real counts',()=>{
 const p=simulatePlayer(defaults,8,1,1),r=p.rows[1];
 r.sigs=['losing-opening','winning-opening'];r.winningSig='winning-opening';r.attempts=7;r.attemptResults=[r.attemptResults[0],{...r.attemptResults[0],moves:100}];
 const q=simulatePlayer(defaults,9,1,1);q.rows[1].winningSig='winning-opening';
 const a=aggregate(defaults,[p,q],1,1);assert.equal(a.per[1].distinctOpenings,1);assert.equal(a.per[1].attempts,3);
 const b=bandAgg(a,1,1);assert.equal(b.movesPerAttempt,a.per[1].movesSum/3);assert.equal(b.attemptsPerWin,8/2);
 a.per[1].adsInter=8;assert.equal(bandAgg(a,1,1).interPerPlayer,4);assert.equal(bandAgg(a,1,1).interPerPlayerLevel,4);
});
test('guard, noMove, thrown errors and invariant corruption are explicit',()=>{
 const L=layoutOf(8);assert.equal(playAttempt(L,ctx(defaults,1,{maxSteps:0})).terminalStatus,'guard');
 const old=BR.Generator.botMove;
 try{
  BR.Generator.botMove=()=>false;assert.equal(playAttempt(L,ctx(defaults,1)).terminalStatus,'noMove');
  BR.Generator.botMove=()=>{throw new Error('fixture')};const r=playAttempt(L,ctx(defaults,1));assert.equal(r.terminalStatus,'error');assert(r.errors[0].includes('fixture'));
  BR.Generator.botMove=st=>{st.moves++;st.board.filledCount++;return true};assert.equal(playAttempt(L,ctx(defaults,1)).terminalStatus,'error');
 }finally{BR.Generator.botMove=old;}
 const st=newState(L.layout);assert.equal(st.plainEnd,true);assert.equal(st.slotCap,5);assert.equal(checkState(BR,st).errs.length,0);
});
test('purchase knobs cannot grant free NoAds, offer coin or revenue',()=>{
 const player=simulatePlayer({...defaults,noChurn:true,pBuyNoAds:1,pOffer:1,pStarter:1,disableRevive:false,gA:10,pWinAd:0},17,1,30);
 assert(player.S.adsInter>0);assert.equal(player.S.noAds,false);assert.equal(player.S.usd,0);assert.equal(player.S.buys,0);
});
test('Wilson denominators/extremes and GDD tier targets',()=>{
 const zero=wilson(0,200),all=wilson(200,200);assert.equal(zero.low,0);assert.equal(all.high,1);assert(zero.high>.018&&zero.high<.02);assert(all.low>.98&&all.low<.982);assert.equal(wilson(0,0).rate,null);
 assert.deepEqual(target(10,'hard'),[0,.18]);assert.deepEqual(target(20,'hard'),[.2,.3]);assert.deepEqual(target(50,'super'),[.4,.55]);assert.deepEqual(target(31,'tut'),[0,.03]);assert.equal(target(20,'super'),null);
});
test('zero-failure Wilson must overlap exact zero target',()=>{const {classification}=require('./pure-difficulty.cjs');assert.equal(classification(wilson(0,200),[0,0]),'overlaps-target');});
test('report rejects v1 explicitly',()=>{
 const f=path.join(os.tmpdir(),'persona-schema-regression-'+process.pid+'.json');
 try{fs.writeFileSync(f,JSON.stringify({schemaVersion:1}));assert.throws(()=>load(f),/Schema v2/);}finally{fs.unlinkSync(f);}
});
console.log(`${checks} regression groups passed`);
