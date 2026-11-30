'use strict';
const assert = require('node:assert/strict');
const {createGame} = require('../../../../playtest/lib/game-loader.cjs');
const {Ledger,attach,run,summarize} = require('./harness.cjs');
const S = require('../../stuck/lib.cjs');
const BR=createGame('/home/longvv/Project/crystal-fill-sort-puzzle',['levelgen']);
const R=BR.Rules;
const oldMin=BR.CONFIG.autoSortMinCarts;
function layout(counts, colors=[0,0,0,0], extra={}) {
 return {W:colors.length,H:1,colors:Int8Array.from(colors),palette:['red','blue'],openRows:1,diagonal:false,
 slotCount:5,fullLoses:false,blocks:counts.map((n,id)=>({id,color:0,count:n,col:0})),columns:[counts.map((_,i)=>i)],...extra};
}
let passed=0;
function test(name,f){f();passed++; console.log('PASS',name);}
function tracked(lay,f){const st=S.newState(BR,lay),led=new Ledger(st),restore=attach(BR,st,led);try{f(st,led);return led.finish(st,'test');}finally{restore();}}
BR.CONFIG.autoSortMinCarts=999;
test('one completed cart / one gesture',()=>{const r=run(BR,layout([4]),'witness',1); /* no witness → solve */ assert.equal(r.gestures,1);assert.equal(r.carts[0].exhaustedAtGestures,1);});
test('explicit park then slot pour = two, rejected park = zero',()=>{const r=tracked(layout([4]),(s,l)=>{assert.ok(R.play(s,0,{park:true}));assert.equal(R.play(s,0,{park:true}),null);assert.ok(R.play(s,0,{at:0}));assert.equal(l.gestures,2);});assert.equal(r.carts[0].parks,1);assert.equal(r.carts[0].slotPours,1);assert.equal(r.carts[0].exhaustedAtGestures,2);});
test('linked action one gesture but two cart touches',()=>{const l=layout([2,2]);l.blocks.forEach(b=>b.link=1-b.id);const r=tracked(l,(s)=>assert.ok(R.play(s,0,{at:0})));assert.equal(r.gestures,1);assert.equal(r.cartTouches,2);assert.equal(r.linkedGestures,1);assert.equal(r.carts[1].selected,0);});
test('zero-gem linked member exhausts before physical retirement',()=>{const l=layout([1,3],[0,1,0,0]);l.blocks[1].color=1;l.blocks.forEach(b=>b.link=1-b.id);const r=tracked(l,s=>assert.ok(R.play(s,0,{at:0})));assert.equal(r.carts[0].completed,true);assert.equal(r.carts[0].zeroWaitingPartner,true);assert.equal(r.carts[0].retiredAtGestures,null);assert.equal(r.carts[1].censored,true);});
test('failed unhandled carts are censored, not zero-gesture completions',()=>{const l=layout([1,1,2],undefined,{slotCount:1,fullLoses:true});const r=tracked(l,s=>R.play(s,0,{park:true}));assert.equal(r.status,'failed');assert.equal(r.carts.filter(c=>c.censored).length,3);assert.equal(summarize([r]).completed,0);});
test('auto sweep launch does not add gestures and keeps provenance',()=>{const r=tracked(layout([2,2]),(s,l)=>{R.play(s,0,{park:true});R.play(s,1,{at:0});R.sweep(s);assert.equal(l.gestures,2);});assert.equal(r.status,'won');assert.equal(r.carts[0].autoLaunches,1);assert.equal(r.carts[0].gestures,1);assert.equal(r.runtimeMovesIncludingSweep,3);});
test('vacuum refills preserve per-original-cart ownership',()=>{const l=layout([6],[0,0,0,0],{blasters:[{color:0,ammo:2,cells:[3]}]});const r=tracked(l,s=>{R.play(s,0,{at:0});if(s.status==='playing')R.play(s,0,{at:0});});assert.equal(r.status,'won');assert.equal(r.carts[0].shotGems,2);assert.equal(r.carts[0].manualGems+r.carts[0].automaticGems,6);});
test('automatic refill continuation adds gems but no extra gesture',()=>{const l=layout([6],[0,0,0,0],{blasters:[{color:0,ammo:2,cells:[3]}]});const r=tracked(l,s=>R.play(s,0,{at:0}));assert.equal(r.gestures,1);assert.equal(r.carts[0].exhaustedAtGestures,1);assert.ok(r.carts[0].automaticGems>=2);});
test('manual action cap is stopped/censored, not asserted failed',()=>{const l=layout([2,2]);l.solution=[{id:0,park:true},{id:1,at:0},{id:0,at:0}];const r=run(BR,l,'witness',1,1);assert.equal(r.status,'playing');assert.equal(r.stopReason,'step-cap');assert.equal(r.carts.filter(c=>c.censored).length,2);});
BR.CONFIG.autoSortMinCarts=oldMin;
test('seeded real levels deterministic for casual/smart/greedy/random',()=>{const d=BR.getLevelDef(12),l=BR.Generator.buildLayout(d,d.pic,12345,Infinity);for(const p of ['casual','smart','greedy','random']) assert.deepEqual(run(BR,l,p,19),run(BR,l,p,19));});
test('restores runtime functions after exception',()=>{const p=R.play,w=R.sweep;const l=layout([4]);l.solution=[{id:999}];assert.throws(()=>run(BR,l,'witness',1));assert.equal(R.play,p);assert.equal(R.sweep,w);});
console.log(`${passed} tests passed`);
