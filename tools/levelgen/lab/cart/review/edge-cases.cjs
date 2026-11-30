'use strict';
const assert = require('node:assert/strict');
const { createGame } = require('../../../../playtest/lib/game-loader.cjs');
const game = '/home/longvv/Project/crystal-fill-sort-puzzle';
const BR = createGame(game, ['levelgen']);
const { Generator: G, Rules: R } = BR;
function line(groups, carts, columns) {
  const colors = groups.flatMap(([color, count]) => Array(count).fill(color));
  const blocks = carts.map(([color, count, planAt], id) => {
    const col = columns.findIndex((c) => c.includes(id));
    return { id, sIndex: id, color, count, planAt, col, depth: columns[col].indexOf(id), link: null, linkOrder: 0 };
  });
  return { W: colors.length, H: 1, openRows: 1, slotCount: 5, colors,
    palette: ['#ff0000', '#008000', '#0000ff'], blocks, columns, shelves: [], ices: [], blasters: [] };
}
function check(before, after) {
  assert(R.solve(before).ok && R.solve(after).ok);
  for (const layout of [before, after]) assert.equal(BR.LevelGen.check(layout).errs.length, 0);
}
const sizes = (lay) => [...lay.blocks].map((b) => b.count);
const good = (lay, def) => [...G.stuckReport(lay, def).items].map((i) => i.ok);

{
  const layout = line([[0, 24], [1, 10], [0, 26], [2, 10]], [[0, 22, 0], [1, 10, 24], [0, 28, 34], [2, 10, 60]], [[0, 1, 2, 3]]);
  const def = { cartStep: 5, cartMin: 21, planParks: 1, stuck: [{ at: .343, slots: 1, span: .01 }, { at: .829, slots: 1, span: .01 }] };
  const out = G.polishCarts(layout, def);
  check(layout, out);
  assert.deepEqual(good(layout, def), [false, true]);
  assert.deepEqual(good(out, def), [true, false]);
  console.log('TÁI HIỆN đổi mốc stuck:', good(layout, def), '→', good(out, def), sizes(out));
}
{
  const layout = line([[0, 56], [1, 6]], [[0, 21, 0], [0, 35, 21], [1, 6, 56]], [[0], [1], [2]]);
  const def = { cartStep: 5, cartMin: 28, cartMax: 40 };
  const out = G.polishCarts(layout, def);
  const sp = G.polishSpec(def);
  check(layout, out);
  assert.equal(G.polishProfile(layout, def, sp).tiny, 1);
  assert.equal(G.polishProfile(out, def, sp).tiny, 0);
  assert.equal(G.polishProfile(layout, def, sp).odd, 0);
  assert.equal(G.polishProfile(out, def, sp).odd, 1);
  console.log('TÁI HIỆN J giảm nhưng xe lẻ tăng:', sizes(layout), '→', sizes(out), JSON.stringify(out.polishRep));
}
{
  const layout = line([[0, 24], [1, 10], [0, 26]], [[0, 24, 0], [1, 10, 24], [0, 26, 34]], [[0, 1, 2]]);
  const savedSlack = BR.CONFIG.gen.polish.costSlack;
  BR.CONFIG.gen.polish.costSlack = 1000;
  const out = G.polishCarts(layout, { cartStep: 5, planParks: 1 });
  BR.CONFIG.gen.polish.costSlack = savedSlack;
  check(layout, out);
  assert.equal(G.cartStats(layout).bad, 0);
  assert.equal(G.cartStats(out).bad, 1);
  console.log('TÁI HIỆN thêm phần dư bị cấm:', sizes(layout), '→', sizes(out), G.cartStats(out).left);
}
{
  const layout = line([[0, 30], [1, 6]], [[0, 10, 0], [0, 10, 0], [0, 10, 0], [1, 6, 30]], [[0, 1], [2], [3]]);
  const def = { cartRuns: true, cartMax: 30 };
  const profile = G.polishProfile(layout, def, G.polishSpec(def));
  assert.equal(profile.runs, 3);
  console.log('TÁI HIỆN cặp (0,1) được đếm ở cả cột và lời giải:', profile.runs, 'lượt cho 2 cặp phân biệt');
}
{
  const layout = line([[0, 10], [1, 6]], [[0, 3, 0], [0, 7, 3], [1, 6, 10]], [[0], [1], [2]]);
  const def = { cartStep: 5, cartMin: 25 };
  const out = G.polishCarts(layout, def);
  check(layout, out);
  assert.equal(G.polishProfile(out, def, G.polishSpec(def)).tiny, 0);
  assert.deepEqual(sizes(out), [3, 7, 6]);
  console.log('BIÊN tranh nhỏ: miễn tiny khi cả màu dưới min, hai xe 3/7 cùng màu chưa làm tròn được.');
}
{
  const layout = line([[0, 2], [1, 1], [2, 1]], [[0, 1, 0], [0, 1, 1], [1, 1, 2], [2, 1, 3]], [[0, 1], [2], [3]]);
  Object.assign(layout, { W: 2, H: 2, diagonal: false });
  const def = { cartRuns: true, unlockMax: 1, unlockTol: 0.5 };
  const out = G.polishCarts(layout, def);
  check(layout, out);
  const scores = [layout, out].map((lay) => G.unlockReport(lay, def).score);
  assert.deepEqual(scores, [0, 1.25]);
  console.log('TÁI HIỆN điểm lan màu tăng trong dung sai:', scores);
}
{
  const realPerformance = globalThis.performance;
  let time = 0;
  globalThis.performance = { now: () => time };
  let clockGame;
  try { clockGame = createGame(game); } finally { globalThis.performance = realPerformance; }
  const g = clockGame.Generator, r = clockGame.Rules;
  clockGame.CONFIG.gen.polish.ms = 1;
  const layout = line([[0, 50]], [[0, 24, 0], [0, 26, 24]], [[0], [1]]);
  const def = { ...clockGame.getLevelDef(40), cartStep: 5 };
  const key = g.genKey(def);
  const originalSolve = r.solve;
  let calls = 0;
  r.solve = (candidate) => {
    if (++calls === 2) time = 2;
    return originalSolve(candidate);
  };
  const first = g.polishCarts(structuredClone(layout), def);
  assert.equal(first.polishRep.tries, 2, 'vẫn giải ứng viên thứ hai sau chốt 1 ms');
  assert.equal(time, 2);
  r.solve = originalSolve;
  const sameTimeA = g.polishCarts(structuredClone(layout), def);
  const sameTimeB = g.polishCarts(structuredClone(layout), def);
  assert.deepEqual(sizes(sameTimeA), sizes(sameTimeB));
  const pairs = line([[0, 50], [1, 50]], [[0, 24, 0], [0, 26, 24], [1, 24, 50], [1, 26, 74]], [[0], [1], [2], [3]]);
  const all = g.polishCarts(structuredClone(pairs), def);
  time = 0;
  calls = 0;
  r.solve = (candidate) => {
    if (++calls === 2) time = 2;
    return originalSolve(candidate);
  };
  const stopped = g.polishCarts(structuredClone(pairs), def);
  r.solve = originalSolve;
  assert.deepEqual(sizes(all), [25, 25, 25, 25]);
  assert.deepEqual(sizes(stopped), [25, 25, 24, 26]);
  console.log('TÁI HIỆN cùng input khác kết quả khi chạm chốt giờ:', sizes(all), 'vs', sizes(stopped));
  clockGame.CONFIG.gen.polish.tries = 1;
  const fewer = g.polishCarts(structuredClone(layout), def);
  assert.equal(fewer.polishRep.tries, 1);
  assert.equal(g.genKey(def), key);
  assert.notDeepEqual(sizes(fewer), sizes(sameTimeA));
  console.log('TÁI HIỆN vượt chốt giữa lượt; clock đứng yên lặp lại giống nhau; cùng genKey khi đổi tries:',
    sizes(fewer), 'vs', sizes(sameTimeA));
}
{
  const layout = line([[0, 20], [1, 20], [2, 10]], [[0, 10, 0], [1, 10, 20], [0, 10, 10], [1, 10, 30], [2, 10, 40]], [[0, 2], [1, 3], [4]]);
  layout.shelves = [{ cols: [0, 1] }];
  const def = { cartRuns: true, cartMax: 30 };
  const out = G.polishCarts(layout, def);
  check(layout, out);
  assert.deepEqual([...out.columns].slice(0, 2).map((col) => col.length), [1, 1]);
  assert.equal(G.mechCounts(out).shelves, 1);
  const tiers = (lay) => R.solve(lay).st.shelves[0].tier;
  assert.deepEqual([tiers(layout), tiers(out)], [1, 0]);
  console.log('TÁI HIỆN kệ còn danh nghĩa nhưng hết tầng sau: tier cuối', tiers(layout), '→', tiers(out));
}
