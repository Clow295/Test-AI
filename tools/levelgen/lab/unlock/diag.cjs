// chẩn đoán độ rộng: mỗi nước đổ — màu nào đang có ô mở (số ô mở / số ô còn lại của màu)
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const R = BR.Rules;
const n = +process.argv[2] || 180;
const def = Object.assign(BR.getLevelDef(n), JSON.parse(process.argv[3] || '{}'));
const lay = BR.Generator.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 3, sims: 10, finalSims: 10 });
const sol = R.solve(lay);
const st = R.createState(lay);
const b0 = st.board;
const show = (tag) => {
  const o = [];
  for (let c = 0; c < b0.paletteSize; c++) if (b0.remain[c] > 0 && b0.openCount[c] > 0) o.push(c + ':' + b0.openCount[c] + '/' + b0.remain[c]);
  console.log(tag.padEnd(14), o.length, o.join(' '));
};
console.log('màn', n, 'palette', b0.paletteSize, 'W×H', b0.W, b0.H, 'xe', lay.blocks.length, 'cột', lay.columns.length);
show('đầu');
for (let k = 0; k < sol.moves.length && st.status === 'playing'; k++) {
  const m = sol.moves[k];
  const c = st.blocks[m.id].color;
  R.play(st, m.id, m.park ? { park: true } : { at: m.at });
  if (!m.park && k < 40) show((m.park ? 'cất' : 'đổ ') + c + ' x' + st.blocks[m.id].initial);
}
