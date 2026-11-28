/* Kiểm bộ đo: node selftest.cjs
 *  (i)  layout greedy thắng 100% phải có thinkSteps thấp; đối chứng: màn greedy thua/ngõ cụt thì thinkSteps > 0.
 *  (ii) tất định: chạy 2 lần cùng seed ra cùng số (profile, ladder, think; cả beam). */
'use strict';
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const L = require('./lib.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
let fail = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fail++; };
const gen = (n) => BR.Generator.generateBase(BR.getLevelDef(n), { noStore: true, noPack: true, budgetMs: 1e9, candidates: 6, sims: 20, finalSims: 20 });
const strip = (th) => JSON.stringify(Object.assign({}, th, { sampled: undefined }));

console.log('--- (i) greedy 100% ⇒ think thấp');
for (const n of [12, 25, 40, 80, 150]) {
  const lay = gen(n);
  const lad = L.ladder(BR, lay, { sims: 20, bots: ['greedy'] });
  const th = L.think(BR, lay, { timeMs: 20000 });
  console.log(`  màn ${n}: greedy ${Math.round(lad.greedy.winRate * 100)}%  think ${th.thinkSteps}/${th.analyzed} fatalAlts ${th.fatalAlts}/${th.testedAlts}`);
  if (lad.greedy.winRate === 1) ok(th.thinkDensity <= 0.05, `màn ${n}: greedy 100% ⇒ thinkDensity ${th.thinkDensity.toFixed(3)} ≤ 0.05`);
}
console.log('--- đối chứng: màn có ngõ cụt thì think phải thấy');
for (const n of [60, 100, 400]) {
  const lay = gen(n);
  const th = L.think(BR, lay, { timeMs: 20000 });
  console.log(`  màn ${n}: think ${th.thinkSteps}/${th.analyzed}  greedyLostAlts ${th.greedyLostAlts}  fatal ${th.fatalAlts}/${th.testedAlts}`);
  ok(th.thinkSteps > 0, `màn ${n}: thinkSteps > 0`);
}

console.log('--- (ii) tất định');
for (const n of [40, 80]) {
  const a = gen(n), b = gen(n);
  ok(JSON.stringify(a.solution) === JSON.stringify(b.solution), `màn ${n}: generateBase tất định (solution giống)`);
  const p1 = L.profile(BR, a), p2 = L.profile(BR, b);
  ok(JSON.stringify(p1) === JSON.stringify(p2), `màn ${n}: profile giống`);
  const l1 = L.ladder(BR, a, { sims: 30, seed: 5 }), l2 = L.ladder(BR, b, { sims: 30, seed: 5 });
  ok(JSON.stringify(l1) === JSON.stringify(l2), `màn ${n}: ladder (random/casual/smart/greedy/beam) giống`);
  const t1 = L.think(BR, a, { seed: 3, timeMs: 60000 }), t2 = L.think(BR, b, { seed: 3, timeMs: 60000 });
  ok(strip(t1) === strip(t2), `màn ${n}: think giống`);
  const l3 = L.ladder(BR, a, { sims: 30, seed: 6 });
  ok(JSON.stringify(l3.random.failProgress) !== JSON.stringify(l1.random.failProgress), `màn ${n}: seed khác ⇒ kết quả random khác (seed có tác dụng)`);
}
console.log(fail ? `\n${fail} LỖI` : '\nTẤT CẢ PASS');
process.exit(fail ? 1 : 0);
