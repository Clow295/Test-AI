// Sau "Áp dụng" bố cục (chỉ lưu cột xe), LevelEdit.build dựng lại thứ tự lời giải THEO HÀNG và tự tìm lời giải (solve theo hàng, rồi 16 ván bot giỏi) — có màn nào báo unsolved?
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
const LE = BR.LevelEdit, G = BR.Generator;
BR.Render = BR.Render || { setLook() {}, lookDefault: {} };
const shapes = JSON.parse(process.argv[3] || '[{}, {"unlockMax":2,"openMax":2,"unlockSharp":0.05,"reach":{"from":1,"to":3},"spill":{"frac":1.5,"max":18}}]');
const levels = (process.argv[2] || '25,40,60,80,120,150,180').split(',').map(Number);
let tot = 0, uns = 0;
for (const sh of shapes) {
  const res = [];
  for (const n of levels) {
    LE.resetLocal();
    LE.setShape(n, Object.keys(sh).length ? sh : null);
    const def = BR.getLevelDef(n);
    G.clearStore && G.clearStore();
    const lay = G.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 3, sims: 6, finalSims: 6 });
    const own = BR.Rules.solve(lay).ok;
    LE.setLevel(n, BR.LevelGen.toEdit(lay));
    G.clearStore && G.clearStore();
    const after = LE.layoutFor(def, lay, G.genKey(def));
    tot++;
    if (!after || after.unsolved) uns++;
    res.push(n + ':' + (own ? 'gen✓' : 'gen✗') + '/' + (!after ? 'noedit' : after.unsolved ? 'UNSOLVED' : 'ok'));
  }
  console.log(JSON.stringify(sh).slice(0, 60).padEnd(62), res.join('  '));
}
console.log('unsolved sau áp dụng:', uns, '/', tot);
