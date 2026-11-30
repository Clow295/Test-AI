// Hồi quy: bản generator TRƯỚC v0.9.189 (cart polish) (/tmp/cf-cart-old) vs bản mới — buildLayout với def KHÔNG đặt khoá mới phải giống từng byte.
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const A = createGame('/tmp/cf-cart-old', []);
const B = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', []);
const levels = (process.argv[2] || '1,5,12,25,40,60,80,100,120,150,180,200').split(',').map(Number);
const key = (BR, n, extra) => {
  const def = Object.assign(BR.getLevelDef(n), extra || {});
  const lay = BR.Generator.buildLayout(def, def.pic, 12345, 0);
  return JSON.stringify({ b: lay.blocks.map((x) => [x.color, x.count, x.col, x.depth, x.link, x.mystery ? 1 : 0, x.planAt]), c: lay.columns });
};
let bad = 0;
for (const n of levels) {
  let a, b;
  try { a = key(A, n); b = key(B, n); } catch (e) { console.log('màn', n, 'lỗi', e.message); bad++; continue; }
  const same = a === b;
  if (!same) bad++;
  console.log('màn', n, same ? 'GIỐNG' : 'KHÁC', a.length);
}
console.log(bad ? 'CÓ KHÁC BIỆT: ' + bad : 'hồi quy đạt: ' + levels.length + '/' + levels.length + ' giống từng byte');
process.exit(bad ? 1 : 0);
