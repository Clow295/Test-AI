const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
global.localStorage = global.localStorage || { getItem() {}, setItem() {}, removeItem() {} };
const R = BR.Rules, G = BR.Generator;
const REC = { unlockMax: 2, openMax: 2, unlockSharp: 0.05, unlockTol: 0.04, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 }, cartMin: 15 };
for (const n of [25, 60, 180]) {
  const def = G.applyShape(BR.getLevelDef(n), REC);
  const lay = G.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 3, sims: 10, finalSims: 10 });
  const T = (f, k = 20) => { const t = performance.now(); for (let i = 0; i < k; i++) f(); return ((performance.now() - t) / k).toFixed(2) + 'ms'; };
  const sol = R.solve(lay);
  const ug = G.unlockGate(def, lay, sol.moves);
  console.log('màn', n, lay.blocks.length, 'xe | solve', T(() => R.solve(lay)), '| cartStats', T(() => G.cartStats(lay, sol.moves)), '| stuckReport', T(() => G.stuckReport(lay, def, sol.moves)), '| unlockCost', T(() => ug.cost(lay, sol.moves)), '| solveProfile', T(() => G.solveProfile(lay, sol.moves)));
}
