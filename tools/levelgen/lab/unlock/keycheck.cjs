// genKey: khoá mặc định giống bản cũ; mọi tham số mới (sharp, tol, lead, release, ramp vs stuck) đổi khoá
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const A = createGame('/tmp/cf-old', []);
const B = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', []);
let bad = 0;
for (let n = 1; n <= 200; n++) if (A.Generator.genKey(A.getLevelDef(n)) !== B.Generator.genKey(B.getLevelDef(n))) bad++;
console.log('genKey mặc định màn 1–200 khác bản cũ:', bad);
const k = (extra) => B.Generator.genKey(Object.assign(B.getLevelDef(40), extra));
const U = { unlockMax: 2 };
const pairs = [
  ['sharp .05/1', { ...U, unlockSharp: 0.05 }, { ...U, unlockSharp: 1 }],
  ['tol 0/1', { ...U, unlockTol: 0 }, { ...U, unlockTol: 1 }],
  ['openMax 2/3', { ...U, openMax: 2 }, { ...U, openMax: 3 }],
  ['lead 0/3', { reach: { lead: 0 } }, { reach: { lead: 3 } }],
  ['release 1/14', { reach: { release: 1 } }, { reach: { release: 14 } }],
  ['ramp vs stuck tương đương', { reach: { from: 1, to: 3 } }, { stuck: B.Generator.rampSpecs({ reach: { from: 1, to: 3 } }).map((s) => ({ at: s.at, slots: s.slots, span: s.span })) }],
  ['spill .4/.9', { spill: 0.4 }, { spill: 0.9 }],
  ['spill max 14/18', { spill: { frac: 0.4, max: 14 } }, { spill: { frac: 0.4, max: 18 } }],
  ['không đặt vs unlockMax', {}, U],
  ['không đặt vs spill', {}, { spill: 0.4 }],
];
for (const [name, a, b] of pairs) { const same = k(a) === k(b); if (same) bad++; console.log(name.padEnd(28), same ? 'TRÙNG (lỗi)' : 'khác ✓'); }
console.log(bad ? 'LỖI ' + bad : 'đạt');
process.exit(bad ? 1 : 0);
