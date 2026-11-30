'use strict';
const assert = require('node:assert/strict');
const { createGame } = require('../../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen', 'edit-tool']);
const { Generator: G, Rules: R, LevelGen: L } = BR;
const levels = (process.argv[2] || '100,120,180,240,300,400,240').split(',').map(Number);
const seed = Number(process.argv[3] || 12345);
const coverage = {};
const sig = (x) => JSON.stringify(x);
const counts = (layout) => {
  const sums = new Array(layout.palette.length).fill(0);
  for (const b of layout.blocks) sums[b.color] += b.count;
  return sums;
};
const specs = [
  { cartStep: 5, cartRuns: true, cartMin: 25, cartMax: 60 },
  { cartStep: 10, cartRuns: true, cartMin: 25, cartMax: 60 },
  { cartStep: 3, cartRuns: true, cartMin: 25, cartMax: 60 },
  { cartStep: 5, cartRuns: true, cartMin: 25, cartMax: 15 },
];
for (const [i, n] of levels.entries()) {
  const spec = specs[i === 0 ? 1 : i === 1 ? 2 : i === 2 ? 3 : 0];
  const original = BR.getLevelDef(n);
  const mechDef = i === 6 ? G.applyMech(original, { shelves: 0, links: 3, mystery: 3 }) : original;
  const def = { ...mechDef, cartMin: spec.cartMin, cartMax: spec.cartMax };
  const before = G.buildLayout(def, def.pic, seed, Infinity);
  const after = G.buildLayout({ ...def, ...spec }, def.pic, seed, Infinity);
  const a = R.solve(before), b = R.solve(after);
  assert(a.ok && b.ok, 'lời giải màn ' + n);
  assert(b.maxSlotsUsed <= Math.max(def.planParks || 0, a.maxSlotsUsed), 'trần ô chờ màn ' + n);
  assert.deepEqual(counts(after), counts(before));
  assert(G.cartStats(after, b.moves).bad <= G.cartStats(before, a.moves).bad, 'phần dư 1–2 gem tăng ở màn ' + n);
  assert.deepEqual({ ...G.mechCounts(after) }, { ...G.mechCounts(before) });
  assert.equal(sig([after.ices, after.blasters, after.shelves]), sig([before.ices, before.blasters, before.shelves]));
  for (const x of after.blocks) {
    assert(Number.isInteger(x.count) && x.count > 0);
    assert(!x.mystery || x.depth > 0);
    if (x.link != null) {
      const mate = after.blocks.find((y) => y.id === x.link);
      assert(mate && mate.link === x.id && mate.linkOrder !== x.linkOrder);
      assert(Math.abs(mate.col - x.col) === 1 || (mate.col === x.col && Math.abs(mate.depth - x.depth) === 1));
    }
  }
  const errorsA = L.check(before, def).errs;
  const errorsB = L.check(after, def).errs;
  assert.deepEqual(errorsB, errorsA);
  const mech = G.mechCounts(after);
  for (const [key, value] of Object.entries(mech)) if (value) coverage[key] = (coverage[key] || 0) + 1;
  if (i === 6) assert(mech.links > 0, 'thiếu xích trong ca chủ đích');
  const report = BR.EditTool.shapeReport({ layout: after }, { ...def, ...spec });
  assert(report.includes('chia hết ' + spec.cartStep + ':') && !report.includes('Không đo được'));
  console.log(n, 'step', spec.cartStep, 'min/max', spec.cartMin, spec.cartMax, 'xe', before.blocks.length, '→', after.blocks.length,
    'nước nhận', after.polishRep.done, 'cơ chế', sig(mech), 'lỗi checkLayout gốc/cuối', sig(errorsB));
}
console.log('Phủ cơ chế:', sig(coverage));
