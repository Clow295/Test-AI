'use strict';
/* Kiểm các sửa sau review độc lập (lab/cart/review/REVIEW.md): dựng lại đúng các ca tái hiện của edge-cases.cjs nhưng khẳng định hành vi ĐÃ SỬA.
 *   1) mốc stuck: không đổi mốc đã đạt lấy mốc khác   2) phần dư 1–2 gem không bao giờ tăng (kể cả costSlack lớn)   3) kệ: không gộp xe cột kệ (mỗi cột kệ ≥ 2 xe)
 *   4) chốt giờ: deadline Infinity / 0 / > 10 phút → không phụ thuộc đồng hồ; deadline thật → dừng giữa lượt   */
const assert = require('node:assert/strict');
const { createGame } = require('../../../../playtest/lib/game-loader.cjs');
const GAME = '/home/longvv/Project/crystal-fill-sort-puzzle';
const BR = createGame(GAME, ['levelgen']);
const { Generator: G, Rules: R } = BR;
function line(groups, carts, columns) {
  const colors = groups.flatMap(([color, count]) => Array(count).fill(color));
  const blocks = carts.map(([color, count, planAt], id) => {
    const col = columns.findIndex((c) => c.includes(id));
    return { id, sIndex: id, color, count, planAt, col, depth: columns[col].indexOf(id), link: null, linkOrder: 0 };
  });
  return { W: colors.length, H: 1, openRows: 1, slotCount: 5, colors, palette: ['#ff0000', '#008000', '#0000ff'], blocks, columns, shelves: [], ices: [], blasters: [] };
}
const check = (...ls) => { for (const l of ls) { assert(R.solve(l).ok, 'bố cục phải giải được'); assert.equal(BR.LevelGen.check(l).errs.length, 0); } };
const sizes = (lay) => lay.blocks.map((b) => b.count);
let n = 0;
const ok = (m) => { n++; console.log('ok   ' + m); };

{ // (1) mốc stuck
  const layout = line([[0, 24], [1, 10], [0, 26], [2, 10]], [[0, 22, 0], [1, 10, 24], [0, 28, 34], [2, 10, 60]], [[0, 1, 2, 3]]);
  const def = { cartStep: 5, cartMin: 21, planParks: 1, stuck: [{ at: 0.343, slots: 1, span: 0.01 }, { at: 0.829, slots: 1, span: 0.01 }] };
  const good = (lay) => G.stuckReport(lay, def).items.map((i) => i.ok);
  const out = G.polishCarts(layout, def);
  check(layout, out);
  const a = good(layout), b = good(out);
  assert(a.every((x, i) => !x || b[i]), 'mốc đã đạt phải còn đạt: ' + JSON.stringify(a) + ' → ' + JSON.stringify(b));
  ok('mốc stuck: ' + JSON.stringify(a) + ' → ' + JSON.stringify(b) + ' (không còn đổi mốc 82,9 % lấy mốc 34,3 %) · cỡ xe ' + sizes(layout) + ' → ' + sizes(out));
}
{ // (2) phần dư 1–2 gem
  const layout = line([[0, 24], [1, 10], [0, 26]], [[0, 24, 0], [1, 10, 24], [0, 26, 34]], [[0, 1, 2]]);
  const saved = BR.CONFIG.gen.polish.costSlack;
  BR.CONFIG.gen.polish.costSlack = 1000;
  const out = G.polishCarts(layout, { cartStep: 5, planParks: 1 });
  BR.CONFIG.gen.polish.costSlack = saved;
  check(layout, out);
  assert.equal(G.cartStats(layout).bad, 0);
  assert(G.cartStats(out).bad <= G.cartStats(layout).bad, 'phần dư 1–2 gem không được tăng');
  ok('phần dư 1–2 gem: ' + G.cartStats(layout).bad + ' → ' + G.cartStats(out).bad + ' với costSlack 1000 (cỡ xe ' + sizes(layout) + ' → ' + sizes(out) + ')');
}
{ // (3) kệ
  const layout = line([[0, 20], [1, 20], [2, 10]], [[0, 10, 0], [1, 10, 20], [0, 10, 10], [1, 10, 30], [2, 10, 40]], [[0, 2], [1, 3], [4]]);
  layout.shelves = [{ cols: [0, 1] }];
  const def = { cartRuns: true, cartMax: 30 };
  const out = G.polishCarts(layout, def);
  check(layout, out);
  const lens = out.columns.slice(0, 2).map((c) => c.length);
  assert(lens.every((x) => x >= 2), 'mỗi cột kệ phải còn ≥ 2 xe: ' + JSON.stringify(lens));
  const tier = (lay) => R.solve(lay).st.shelves[0].tier;
  assert.equal(tier(out), tier(layout), 'số tầng kệ giữ nguyên');
  ok('kệ: cột kệ ' + JSON.stringify(lens) + ' xe, tầng ' + tier(layout) + ' → ' + tier(out));
}
{ // (4) chốt giờ
  const realPerformance = globalThis.performance;
  let time = 0;
  globalThis.performance = { now: () => time };
  let cg;
  try { cg = createGame(GAME); } finally { globalThis.performance = realPerformance; }
  const g = cg.Generator, r = cg.Rules;
  cg.CONFIG.gen.polish.ms = 1;
  const def = { ...cg.getLevelDef(40), cartStep: 5 };
  const pairs = () => line([[0, 50], [1, 50]], [[0, 24, 0], [0, 26, 24], [1, 24, 50], [1, 26, 74]], [[0], [1], [2], [3]]);
  const original = r.solve;
  const withJump = (deadline) => {
    time = 0;
    let calls = 0;
    r.solve = (c) => { if (++calls === 2) time = 2; return original(c); };
    const out = g.polishCarts(pairs(), def, null, deadline);
    r.solve = original;
    return sizes(out);
  };
  const free = withJump(undefined);
  const inf = withJump(Infinity);
  const huge = withJump(1e9); // (kiểu budgetMs: 1e9 của lab / bake)
  time = 0;
  const calm = sizes(g.polishCarts(pairs(), def, null, undefined));
  assert.deepEqual(free, calm);
  assert.deepEqual(inf, calm);
  assert.deepEqual(huge, calm);
  assert.deepEqual(calm, [25, 25, 25, 25]);
  ok('chốt giờ: không hạn giờ (undefined / Infinity / 1e9) → ' + JSON.stringify(calm) + ' dù đồng hồ nhảy giữa chừng');
  const limited = withJump(time + 1000); // hạn giờ thật: đồng hồ nhảy qua chốt giữa lượt → dừng ngay (không giải thêm ứng viên)
  assert(limited.join() !== calm.join(), 'có hạn giờ thật thì phải dừng sớm: ' + JSON.stringify(limited));
  ok('hạn giờ thật: dừng sớm khi chạm chốt → ' + JSON.stringify(limited));
}
console.log('đạt ' + n + ' kiểm tra');
