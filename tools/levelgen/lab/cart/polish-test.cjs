/* Kiểm bất biến của bước "xe tròn đẹp" (polishCarts): cùng seed, bố cục KHÔNG polish (A) vs CÓ polish (B).
 *   node polish-test.cjs [màn,màn,...] [seed]
 * Bất biến: (1) tổng gem mỗi màu giữ nguyên; (2) B giải được, ô chờ ≤ max(planParks, A) và ≤ ô dùng được; (3) số xe lẻ vượt phần dư bắt buộc không tăng, số xe không tăng; (4) mỗi xe ≥ 1 gem, số nguyên;
 * (5) B dựng hai lần giống từng byte; (6) mốc stuck / bậc thang đã đạt ở A không tụt ở B; (7) cột: mọi xe nằm đúng một cột, mỗi cột giữ thứ tự lời giải (id tăng); (8) polishRep khớp bố cục. */
'use strict';
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
const R = BR.Rules, G = BR.Generator;
const levels = (process.argv[2] || '12,25,40,60,80,120,180').split(',').map(Number);
const seed = +(process.argv[3] || 12345);
const only = (process.argv[4] || '').split(',').filter(Boolean); // tên biến thể cần chạy (mặc định: tất cả)
const REC = { unlockMax: 2, openMax: 2, unlockSharp: 0.05, unlockTol: 0.12, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 }, cartMin: 15 };
const variants = [['step5', { cartStep: 5 }], ['step5+runs', { cartStep: 5, cartRuns: true }], ['step10', { cartStep: 10 }], ['runs', { cartRuns: true }]];
let bad = 0;
const fail = (m) => { bad++; console.log('  ✗ ' + m); };
const sums = (lay) => { const o = {}; for (const b of lay.blocks) o[b.color] = (o[b.color] || 0) + b.count; return JSON.stringify(Object.entries(o).sort((a, b) => a[0] - b[0])); };
const sig = (lay) => JSON.stringify({ b: lay.blocks.map((x) => [x.color, x.count, x.col, x.depth, x.link, x.mystery ? 1 : 0, x.planAt, x.sIndex]), c: lay.columns });
for (const n of levels) {
  for (const [vn, extra] of variants) {
    if (only.length && !only.includes(vn)) continue;
    const base = G.applyShape(BR.getLevelDef(n), REC);
    const defA = base;
    const defB = Object.assign({}, base, extra);
    let A, B, B2;
    try {
      A = G.buildLayout(defA, defA.pic, seed, Infinity);
      B = G.buildLayout(defB, defB.pic, seed, Infinity);
      B2 = G.buildLayout(defB, defB.pic, seed, Infinity);
    } catch (e) { fail(`màn ${n} ${vn}: lỗi dựng ${e.message}`); continue; }
    const sp = G.polishSpec(defB);
    if (!sp) { console.log(`- màn ${n} ${vn}: bỏ qua (màn hướng dẫn / không áp hình dạng)`); continue; }
    const pa = G.polishProfile(A, defB, sp), pb = G.polishProfile(B, defB, sp);
    const solA = R.solve(A), solB = R.solve(B);
    const cap = Math.max(defB.planParks || 0, solA.maxSlotsUsed, 0);
    let msg = `màn ${n} ${vn}: xe ${A.blocks.length}→${B.blocks.length} · lẻ(vượt) ${pa.odd}→${pb.odd} · tí hon ${pa.tiny}→${pb.tiny} · liền ${pa.runs}→${pb.runs} · ô chờ ${solA.maxSlotsUsed}→${solB.maxSlotsUsed}`;
    let ok = true;
    const f = (m) => { ok = false; fail(`màn ${n} ${vn}: ${m}`); };
    if (sums(A) !== sums(B)) f('tổng gem mỗi màu đổi');
    if (!solB.ok) f('B không giải được');
    if (solB.maxSlotsUsed > Math.min(cap, R.usableSlots(BR.CONFIG.slotCount || 5))) f('B dùng ' + solB.maxSlotsUsed + ' ô chờ > ' + cap);
    if (pb.odd > pa.odd) f('xe lẻ tăng');
    if (B.blocks.length > A.blocks.length) f('số xe tăng');
    if (B.blocks.some((b) => !(b.count >= 1) || b.count !== Math.round(b.count))) f('có xe không hợp lệ');
    if (sig(B) !== sig(B2)) f('không tất định');
    const specs = G.stuckSpecs(defB);
    if (specs.length) {
      const ra = G.stuckReport(A, defB, solA.moves), rb = G.stuckReport(B, defB, solB.moves);
      const okA = ra.items.filter((i) => i.ok).length, okB = rb.items.filter((i) => i.ok).length;
      if (okB < okA) f(`mốc stuck tụt ${okA}→${okB}`);
      msg += ` · mốc ${okA}→${okB}/${ra.items.length}`;
    }
    const seen = new Set();
    for (const col of B.columns) { for (let i = 0; i < col.length; i++) { if (seen.has(col[i])) f('xe nằm 2 cột'); seen.add(col[i]); if (i && col[i] < col[i - 1]) f('cột sai thứ tự'); } }
    if (seen.size !== B.blocks.length) f('thiếu xe trong cột');
    const rep = B.polishRep;
    if (!rep || rep.carts1 !== B.blocks.length || rep.odd1 !== pb.odd) f('polishRep không khớp ' + JSON.stringify(rep));
    console.log((ok ? '✓ ' : '✗ ') + msg);
  }
}
console.log(bad ? 'LỖI ' + bad : 'đạt');
process.exit(bad ? 1 : 0);
