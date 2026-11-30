'use strict';
const assert = require('node:assert/strict');
const { createGame } = require('../../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
const G = BR.Generator, R = BR.Rules;
function line(groups, carts, columns, shelves = []) {
  const colors = groups.flatMap(([c, n]) => Array(n).fill(c));
  return { W: colors.length, H: 1, openRows: 1, slotCount: 5, colors,
    palette: ['#f00', '#080', '#00f'], columns, shelves, ices: [], blasters: [],
    blocks: carts.map(([color, count, planAt], id) => {
      const col = columns.findIndex((xs) => xs.includes(id));
      return { id, sIndex: id, color, count, planAt, col, depth: columns[col].indexOf(id), link: null, linkOrder: 0 };
    }) };
}
const sums = (l) => l.blocks.reduce((s, b) => { s[b.color] = (s[b.color] || 0) + b.count; return s; }, {});
function invariant(a, b, def) {
  assert.deepEqual([b.W, b.H, b.openRows, b.colors, b.palette], [a.W, a.H, a.openRows, a.colors, a.palette]);
  assert.deepEqual(sums(b), sums(a));
  assert(b.blocks.every((x) => Number.isInteger(x.count) && x.count > 0));
  assert(b.blocks.length <= a.blocks.length);
  for (const key of ['ices', 'blasters', 'shelves']) assert.deepEqual(b[key], a[key]);
  for (const shelf of a.shelves || []) for (const c of shelf.cols) assert.equal(b.columns[c].length, a.columns[c].length);
  assert.equal(b.blocks.filter((x) => x.link != null).length, a.blocks.filter((x) => x.link != null).length);
  assert.equal(b.blocks.filter((x) => x.mystery).length, a.blocks.filter((x) => x.mystery).length);
  const sa = R.solve(a), sb = R.solve(b);
  assert(sa.ok && sb.ok);
  assert(sb.maxSlotsUsed <= Math.max(def.planParks || 0, sa.maxSlotsUsed));
  assert.equal(BR.LevelGen.check(b).errs.length, 0);
  const ar = G.stuckReport(a, def, sa.moves), br = G.stuckReport(b, def, sb.moves);
  if (ar) ar.items.forEach((x, i) => {
    assert(!x.ok || br.items[i].ok, `milestone ${i} lost`);
    assert(!(x.wantOnly && x.only) || br.items[i].only, `only milestone ${i} lost`);
  });
}
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
test('atomic plateau, one residual PER COLOR, max forbids pair merges', () => {
  const a = line([[0, 33], [1, 38]], [[0, 11, 0], [0, 11, 11], [0, 11, 22], [1, 11, 33], [1, 12, 44], [1, 15, 56]], [[0, 1, 2], [3, 4, 5]]);
  const def = { cartStep: 5, cartMin: 10, cartMax: 15 };
  const b = G.polishCarts(a, def);
  invariant(a, b, def);
  assert.equal(b.polishRep.odd1, 0);
  assert.equal(b.polishRep.colors.length, 2);
  assert(b.polishRep.colors.every((c) => c.residuals === 1 && c.status === 'SATISFIED'));
  assert.deepEqual(b.blocks.map((x) => x.count), [13, 10, 10, 10, 13, 15]);
});
test('explicit min only merges tiny same-color cart, default remains off', () => {
  const a = line([[0, 20]], [[0, 4, 0], [0, 16, 4]], [[0, 1]]);
  assert.equal(G.polishSpec({}), null);
  const def = { cartMin: 10, cartMax: 25 };
  const b = G.polishCarts(a, def);
  invariant(a, b, def);
  assert.deepEqual(b.blocks.map((x) => x.count), [20]);
  assert.equal(b.polishRep.tiny1, 0);
});
test('limits proven infeasible do not mutate picture or discard gem', () => {
  const a = line([[0, 24]], [[0, 12, 0], [0, 12, 12]], [[0, 1]]);
  const def = { cartStep: 5, cartMin: 11, cartMax: 12 };
  const b = G.polishCarts(a, def);
  invariant(a, b, def);
  assert.equal(b.polishRep.colors[0].status, 'INFEASIBLE_LIMITS');
  assert.deepEqual(b.blocks.map((x) => x.count), [12, 12]);
});
test('mechanics-bound feasible arithmetic is UNKNOWN, not fatal/infeasible', () => {
  const a = line([[0, 20]], [[0, 4, 0], [0, 16, 4]], [[0, 1]], [{ cols: [0] }]);
  const def = { cartMin: 12, cartMax: 25 };
  const b = G.polishCarts(a, def);
  invariant(a, b, def);
  assert.equal(b.polishRep.colors[0].status, 'UNKNOWN');
  assert.deepEqual(b.columns, a.columns);
});
test('minimum may not buy an extra residual', () => {
  const a = line([[0, 56]], [[0, 21, 0], [0, 35, 21]], [[0, 1]]);
  const def = { cartStep: 5, cartMin: 28, cartMax: 40 };
  const b = G.polishCarts(a, def);
  invariant(a, b, def);
  assert.deepEqual(b.blocks.map((x) => x.count), [21, 35]);
  assert.equal(b.polishRep.odd1, 0);
  assert.equal(b.polishRep.colors[0].status, 'INFEASIBLE_LIMITS');
});
test('per-color minimum override controls tiny merge', () => {
  const a = line([[0, 20], [1, 20]], [[0, 4, 0], [0, 16, 4], [1, 4, 20], [1, 16, 24]], [[0, 1, 2, 3]]);
  const def = { cartMin: 2, cartMax: 25, cartBy: { 0: [10, 25] } };
  const b = G.polishCarts(a, def);
  invariant(a, b, def);
  assert.deepEqual(b.blocks.map((x) => [x.color, x.count]), [[0, 20], [1, 4], [1, 16]]);
});
for (const n of [12, 25, 40, 60, 80, 120, 180]) test(`generated L${n}: each milestone, mechanics, picture, deterministic`, () => {
  const base = G.applyShape(BR.getLevelDef(n), { unlockMax: 2, openMax: 2, unlockSharp: 0.05, unlockTol: 0.12, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 }, cartMin: 15 });
  const a = G.buildLayout({ ...base, cartStep: 0, cartRuns: false, polishOff: true }, base.pic, 12345, Infinity);
  const def = { ...base, cartStep: 5, cartRuns: true };
  const b = G.polishCarts(a, def), c = G.polishCarts(a, def);
  invariant(a, b, def);
  assert.deepEqual(b, c);
  const sp = G.polishSpec(def), pa = G.polishProfile(a, def, sp), pb = G.polishProfile(b, def, sp);
  assert(pb.odd <= pa.odd && pb.tiny <= pa.tiny);
  const milestones = (l) => (G.stuckReport(l, def) || { items: [] }).items.map((x) => ({ at: x.at, ok: x.ok, wantOnly: x.wantOnly, only: x.only }));
  const mechanics = (l) => ({ counts: G.mechCounts(l), shelfDepths: (l.shelves || []).map((s) => s.cols.map((c) => l.columns[c].length)) });
  console.log(JSON.stringify({ level: n, sizes: b.blocks.map((x) => x.count), milestonesBefore: milestones(a), milestonesAfter: milestones(b), mechanicsBefore: mechanics(a), mechanicsAfter: mechanics(b), report: b.polishRep }));
});
console.log(`PASS ${passed} allocation checks`);
