'use strict';
const assert = require('node:assert/strict');
const S = require('../../stuck/lib.cjs');

// One row per ORIGINAL runtime cart in the supplied layout. No runtime ID renaming.
// Gem exhaustion and physical retirement differ for linked pairs.
class Ledger {
  constructor(st) {
    this.rows = Object.fromEntries(Object.values(st.blocks).map(b => [b.id, {
      id: b.id, color: b.color, initial: b.count, gestures: 0, selected: 0,
      parks: 0, queuePours: 0, slotPours: 0, autoLaunches: 0,
      manualGems: 0, automaticGems: 0, shotGems: 0,
      exhaustedAtGestures: b.count === 0 ? 0 : null, retiredAtGestures: null,
    }]));
    this.owners = new Map();
    this.initialFilled = st.board.filledCount;
    assert.equal(this.initialFilled, 0, 'Pre-filled layouts need explicit initial provenance');
    this.gestures = 0; this.linkedGestures = 0; this.autoWaves = 0;
    this.trace = [];
  }
  manual(st, id, opts, ids) {
    this.gestures++;
    if (ids.length > 1) this.linkedGestures++;
    const fromSlot = st.blocks[id].where === 'slot';
    for (const x of ids) {
      const r = this.rows[x];
      r.gestures++; r.selected += x === id ? 1 : 0;
      r[opts.park ? 'parks' : fromSlot ? 'slotPours' : 'queuePours']++;
    }
  }
  events(events, automatic) {
    for (const e of events) {
      if (e.type === 'launch' && automatic) for (const id of e.blockIds) this.rows[id].autoLaunches++;
      if (e.type === 'fill') {
        const r = this.rows[e.blockId];
        assert.ok(r, 'Unknown cart in fill event');
        assert.equal(e.countBefore - e.countAfter, e.cells.length);
        // autoJump / end-phase continuation is automatic even inside a manual drop.
        r[automatic || e.auto ? 'automaticGems' : 'manualGems'] += e.cells.length;
        for (const c of e.cells) {
          assert.ok(!this.owners.has(c), 'Cell filled twice without a shoot');
          this.owners.set(c, r.id);
        }
        if (e.countAfter === 0 && r.exhaustedAtGestures === null) r.exhaustedAtGestures = r.gestures;
      }
      if (e.type === 'shoot') for (const c of e.cells) {
        assert.ok(this.owners.has(c), 'Shot cell has no original cart provenance');
        this.rows[this.owners.get(c)].shotGems++;
        this.owners.delete(c);
      }
      if (e.type === 'done') this.rows[e.blockId].retiredAtGestures = this.rows[e.blockId].gestures;
    }
  }
  check(st) {
    let initial = 0, remaining = 0, consumed = 0, shots = 0;
    for (const r of Object.values(this.rows)) {
      const b = st.blocks[r.id];
      assert.ok(b, 'Runtime cart identity disappeared');
      assert.equal(b.color, r.color);
      assert.equal(r.initial, b.count + r.manualGems + r.automaticGems, 'Per-cart conservation');
      initial += r.initial; remaining += b.count;
      consumed += r.manualGems + r.automaticGems; shots += r.shotGems;
    }
    assert.equal(initial, remaining + consumed);
    assert.equal(consumed, st.board.filledCount + shots, 'Board + vacuum conservation');
    assert.equal(this.owners.size, st.board.filledCount);
    for (const [cell, id] of this.owners) {
      assert.ok(st.board.filled[cell]);
      assert.equal(st.board.colors[cell], this.rows[id].color);
    }
  }
  finish(st, reason) {
    this.check(st);
    const carts = Object.values(this.rows).map(r => ({ ...r, remaining: st.blocks[r.id].count,
      where: st.blocks[r.id].where, completed: r.exhaustedAtGestures !== null,
      censored: r.exhaustedAtGestures === null,
      zeroWaitingPartner: st.blocks[r.id].count === 0 && st.blocks[r.id].where !== 'gone' }));
    return { status: st.status, stopReason: reason, progress: S.prog(st), gestures: this.gestures,
      cartTouches: carts.reduce((s,r) => s + r.gestures, 0), linkedGestures: this.linkedGestures,
      autoWaves: this.autoWaves, runtimeMovesIncludingSweep: st.moves, carts, trace: this.trace };
  }
}

function attach(BR, st, ledger) {
  const R = BR.Rules, play = R.play, sweep = R.sweep;
  R.play = function(s, id, opts = {}) {
    if (s !== st) return play(s,id,opts); // candidate simulations never count as gestures
    const ids = R.groupIds(s,id).slice();
    const before = R.cloneState(s);
    const ev = play(s,id,opts);
    if (ev) {
      ledger.manual(before,id,opts,ids);
      ledger.events(ev,false); ledger.check(s);
      ledger.trace.push({ n: ledger.gestures, id, ids, park: !!opts.park,
        fromSlot: before.blocks[id].where === 'slot', at: opts.at ?? null,
        progress: S.prog(s), status: s.status });
    }
    return ev;
  };
  R.sweep = function(s) {
    const streams = sweep(s);
    if (s === st) {
      ledger.autoWaves++;
      for (const stream of streams) ledger.events(stream.events,true);
      ledger.check(s);
    }
    return streams;
  };
  return () => { R.play = play; R.sweep = sweep; };
}

function chooseGreedy(BR, st, rng) {
  const R = BR.Rules;
  const candidates = S.pourActions(BR,st,Infinity).concat(S.parkActions(BR,st));
  let best = null;
  for (const a of candidates) {
    const sim = R.cloneState(st);
    const ev = a.park ? R.play(sim,a.id,{park:true}) : R.play(sim,a.id,{at:a.at});
    if (!ev) continue;
    S.after(BR,sim);
    const key = (sim.status === 'won' ? 1e9 : sim.status === 'failed' ? -1e9 : 0)
      + (sim.board.filledCount - st.board.filledCount) * 10
      - S.usedOf(sim) * 20 + (a.fromSlot ? 5 : 0) - (a.park ? 30 : 0) + rng() * 0.001;
    if (!best || key > best.key) best = {a,key};
  }
  if (!best) return false;
  const a = best.a;
  return !!R.play(st,a.id,a.park ? {park:true} : {at:a.at});
}

function run(BR, layout, profile, seed, cap = 2000) {
  const st = S.newState(BR,layout), ledger = new Ledger(st);
  const restore = attach(BR,st,ledger);
  const rng = BR.util.mulberry32(seed >>> 0 || 1);
  let reason = 'terminal';
  try {
    if (profile === 'witness') {
      const solution = layout.solution || BR.Rules.solve(layout).moves;
      for (const m of solution) {
        if (st.status !== 'playing') break;
        if (ledger.gestures >= cap) { reason = 'step-cap'; break; }
        const ev = BR.Rules.play(st,m.id,m.park ? {park:true} : {at:m.at ?? null});
        if (ev) S.after(BR,st);
      }
      if (st.status === 'playing' && reason !== 'step-cap') reason = 'witness-exhausted';
    } else {
      for (let i = 0; i < cap && st.status === 'playing'; i++) {
        let moved;
        if (profile === 'greedy') moved = chooseGreedy(BR,st,rng);
        else if (profile === 'random') {
          const acts = S.pourActions(BR,st,Infinity).concat(S.parkActions(BR,st));
          const a = acts[Math.floor(rng()*acts.length)];
          moved = a && BR.Rules.play(st,a.id,a.park ? {park:true} : {at:a.at});
        } else moved = BR.Generator.botMove(st,profile,rng);
        if (!moved) { reason = 'no-action'; break; }
        S.after(BR,st);
      }
      if (st.status === 'playing' && reason === 'terminal') reason = 'step-cap';
    }
    return ledger.finish(st,reason);
  } finally { restore(); }
}
function quantile(a,p) { if (!a.length) return null; a = a.slice().sort((x,y)=>x-y); return a[Math.max(0,Math.ceil(a.length*p)-1)]; }
function summarize(runs) {
  const carts = runs.flatMap(r=>r.carts), done = carts.filter(r=>r.completed);
  const g = done.map(r=>r.exhaustedAtGestures);
  const wins = runs.filter(r=>r.status==='won');
  return { runs: runs.length, wins: wins.length, winRate: runs.length ? wins.length/runs.length : null,
    originalCarts: carts.length, completed: done.length, censored: carts.length-done.length,
    zeroWaitingPartner: carts.filter(r=>r.zeroWaitingPartner).length,
    completedBins: { zero:g.filter(x=>x===0).length, one:g.filter(x=>x===1).length,
      two:g.filter(x=>x===2).length, threePlus:g.filter(x=>x>=3).length },
    completedP50:quantile(g,.5), completedP90:quantile(g,.9),
    totalGestures:runs.reduce((s,r)=>s+r.gestures,0), totalTouches:runs.reduce((s,r)=>s+r.cartTouches,0),
    meanGestures:runs.length ? runs.reduce((s,r)=>s+r.gestures,0)/runs.length : null,
    wonMeanGestures:wins.length ? wins.reduce((s,r)=>s+r.gestures,0)/wins.length : null,
    censoredObservedTouches:carts.filter(r=>r.censored).reduce((s,r)=>s+r.gestures,0),
    automaticGems:carts.reduce((s,r)=>s+r.automaticGems,0), shotGems:carts.reduce((s,r)=>s+r.shotGems,0),
  };
}
module.exports = { Ledger, attach, run, summarize, quantile };
