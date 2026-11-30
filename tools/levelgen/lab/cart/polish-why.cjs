/* Vì sao polish còn xe lẻ / xe liền nhau: in polishRep (số lần thử, lý do từ chối) + các cặp liền nhau còn lại (tổng gem vs trần). node polish-why.cjs 60,80,120 */
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
const G = BR.Generator;
const REC = { unlockMax: 2, openMax: 2, unlockSharp: 0.05, unlockTol: 0.15, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 }, cartMin: 25, cartMax: 60, cartStep: 5, cartRuns: true };
for (const n of (process.argv[2] || '60,80,120').split(',').map(Number)) {
  const def = G.applyShape(BR.getLevelDef(n), REC);
  const lay = G.buildLayout(def, def.pic, 4242, Infinity);
  const rep = lay.polishRep;
  console.log('màn', n, 'polishRep', JSON.stringify(rep));
  const byId = new Map(lay.blocks.map((b) => [b.id, b]));
  const ord = lay.blocks.slice().sort((a, b) => a.sIndex - b.sIndex);
  const cap = def.maxMerged || (def.maxBlock || 40) * 3;
  const pairs = [];
  for (const col of lay.columns) for (let i = 1; i < col.length; i++) { const A = byId.get(col[i - 1]), B = byId.get(col[i]); if (A.color === B.color) pairs.push(['cột', A, B]); }
  for (let i = 1; i < ord.length; i++) if (ord[i].color === ord[i - 1].color) pairs.push(['thứ tự', ord[i - 1], ord[i]]);
  const L = G.cartLimit(def, 0);
  console.log('  trần gộp = min(cartMax ' + L.max + ', maxMerged ' + cap + ') =', Math.min(L.max, cap), '· cặp còn lại:', pairs.map(([k, A, B]) => `${k} c${A.color} ${A.count}+${B.count}=${A.count + B.count}${A.link != null || B.link != null ? ' (xích)' : ''}${A.mystery || B.mystery ? ' (?)' : ''}`).join(' | '));
}
