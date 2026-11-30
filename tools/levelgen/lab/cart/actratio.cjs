const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
global.localStorage = global.localStorage || { getItem() {}, setItem() {}, removeItem() {} };
const G = BR.Generator;
const B = { unlockMax: 2, openMax: 2, unlockSharp: 0.05, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 }, cartMin: 25, cartMax: 60, cartStep: 5, cartRuns: true };
const levels = (process.argv[2] || '40,60,80,120,180,250').split(',').map(Number);
for (const tol of [0.04, 0.12, 0.2]) {
  const r = [];
  for (const n of levels) {
    const def = G.applyShape(BR.getLevelDef(n), Object.assign({}, B, { unlockTol: tol }));
    const lay = G.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 6, sims: 10, finalSims: 10 });
    r.push(n + ':' + (lay.unlockRep ? (lay.unlockRep.ratio * 100).toFixed(0) + '%' : '-') + '/' + lay.blocks.length + 'xe');
  }
  console.log('tol', tol, ' nước mở > 2 màu (lời giải mẫu) / số xe:', r.join('  '));
}
