// Như applied-solvable.cjs nhưng dùng đúng đường của tab "Tự sinh": BR.LevelGen.generate (preset Nhanh) → toEdit → layoutFor → unsolved?
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
const LE = BR.LevelEdit, G = BR.Generator;
BR.Render = BR.Render || { setLook() {}, lookDefault: {} };
const SH = { unlockMax: 2, openMax: 2, unlockSharp: 0.05, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 } };
const levels = (process.argv[2] || '80,120').split(',').map(Number);
const salts = (process.argv[3] || '0,1').split(',').map(Number);
(async () => {
  for (const n of levels) for (const withShape of [false, true]) for (const salt of salts) {
    LE.resetLocal();
    if (withShape) LE.setShape(n, SH);
    const t0 = Date.now();
    const R = await BR.LevelGen.generate(n, { init: 12, iters: 15, raceN: 80, finalN: 32, salt });
    const def = BR.getLevelDef(n);
    LE.setLevel(n, BR.LevelGen.toEdit(R.layout));
    const after = LE.layoutFor(def, R.layout, G.genKey(def));
    const own = BR.Rules.solve(R.layout).ok;
    console.log('màn', n, withShape ? 'CÓ shape ' : 'không shape', 'hạt', salt, '·', Math.round((Date.now() - t0) / 1000) + 's', '· xe', R.layout.blocks.length, '· gen giải', own, '· sau áp dụng', !after ? 'noedit' : after.unsolved ? 'UNSOLVED' : 'ok', '· thua ẩu', Math.round((R.report.final.casual || 0) * 100) + '%', 'người', Math.round((R.report.final.human || 0) * 100) + '%');
  }
})();
