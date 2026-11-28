// Số xe ngay sau generateSequence (chưa gộp / dọn) và sau buildLayout — cấu hình khác nhau
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', []);
const R = BR.Rules, G = BR.Generator, U = BR.util;
const levels = (process.argv[2] || '40,80,120,180').split(',').map(Number);
const cfgs = JSON.parse(process.argv[3] || '[{}, {"unlockMax":2}]');
for (const n of levels) {
  const row = [];
  for (const extra of cfgs) {
    const def = Object.assign(BR.getLevelDef(n), extra);
    const pic = def.pic;
    let seqN = 0, fin = 0, T = 5;
    for (let s = 0; s < T; s++) {
      const obst = G.placeObstacles(pic, def, U.mulberry32(100 + s));
      const parsed = Object.assign({}, pic, { obst });
      const base = R.createBoard(parsed.W, parsed.H, parsed.colors, parsed.palette.length, BR.CONFIG.openRows, !!BR.CONFIG.diagonal, obst);
      seqN += G.generateSequence(base, def, U.mulberry32(200 + s)).length;
      fin += G.buildLayout(def, pic, 300 + s, 0).blocks.length;
    }
    row.push(JSON.stringify(extra) + ': seq ' + (seqN / T).toFixed(1) + ' → final ' + (fin / T).toFixed(1));
  }
  console.log('màn', n, row.join(' | '));
}
