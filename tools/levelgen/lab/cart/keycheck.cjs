// genKey sau v0.9.189 (xe tròn đẹp): khoá mặc định màn 1–200 giống bản trước; cartStep / cartRuns đặt thì khoá đổi, mỗi giá trị khoá riêng.
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const A = createGame('/tmp/cf-cart-old', []);
const B = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', []);
let bad = 0;
for (let n = 1; n <= 200; n++) if (A.Generator.genKey(A.getLevelDef(n)) !== B.Generator.genKey(B.getLevelDef(n))) bad++;
console.log('genKey mặc định màn 1–200 khác bản trước:', bad);
const k = (extra) => B.Generator.genKey(Object.assign(B.getLevelDef(40), extra));
const pairs = [
  ['không đặt vs cartStep 5', {}, { cartStep: 5 }],
  ['không đặt vs cartRuns', {}, { cartRuns: true }],
  ['cartStep 5 vs 10', { cartStep: 5 }, { cartStep: 10 }],
  ['cartStep 5 vs 5 + runs', { cartStep: 5 }, { cartStep: 5, cartRuns: true }],
  ['cartStep 5 + cartMin 15 vs cartMin 15', { cartStep: 5, cartMin: 15 }, { cartMin: 15 }],
];
for (const [name, a, b] of pairs) { const same = k(a) === k(b); if (same) bad++; console.log(name.padEnd(40), same ? 'TRÙNG (lỗi)' : 'khác ✓'); }
// sanitizeShape: kẹp / giữ khoá mới
const S = B.Generator.sanitizeShape({ cartStep: 5, cartRuns: true, cartMin: 15 });
const ok1 = S && S.cartStep === 5 && S.cartRuns === true && S.cartMin === 15;
const S2 = B.Generator.sanitizeShape({ cartStep: 1, cartRuns: 0 });
const ok2 = S2 === null;
const S3 = B.Generator.sanitizeShape({ cartStep: 99 });
const ok3 = S3 && S3.cartStep === 20;
console.log('sanitizeShape giữ cartStep / cartRuns / kẹp 2–20 / bỏ giá trị rỗng:', ok1 && ok2 && ok3 ? 'đạt' : 'LỖI', JSON.stringify([S, S2, S3]));
if (!(ok1 && ok2 && ok3)) bad++;
console.log(bad ? 'LỖI ' + bad : 'đạt');
process.exit(bad ? 1 : 0);
