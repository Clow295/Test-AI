/* Thí nghiệm "thứ tự hộp × phân bổ màu của tranh" trên DyePop (40 màn phát hành).
 * Giữ NGUYÊN tranh, giữ nguyên tập hộp (màu, số gem) và cột của từng hộp; chỉ đổi thứ tự hộp TRONG cột:
 *   orig    = thứ tự gốc (đã bỏ dây nối/hộp ẩn để so công bằng)
 *   aligned = hộp có màu "lộ sớm" (lớp bóc nông) lên đầu cột
 *   anti    = hộp có màu "lộ muộn" lên đầu cột
 *   rand×R  = trộn ngẫu nhiên
 * "Lớp mục tiêu" của hộp: gem của một màu được chia theo thứ tự độ sâu bóc cho các hộp màu đó, lấy độ sâu TB của phần mình.
 * Đo: dS (thua TB của bot ẩu/người ε0,25 ở 1–3 ô chờ) + số nước đi CÓ CHỖ ĐỔ (P) trên vết chơi của bot khá (S=3).
 * node seqexp.cjs i/n out.json */
'use strict';
const fs = require('fs');
const S = require('./sim.cjs');
const ST = require('../stats.cjs');
const lv = require('/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/DyePop_ThreeJS/levels.json');
const [si, sn] = process.argv[2].split('/').map(Number);
const R = +(process.env.R || 5), NG = +(process.env.NG || 40);

function peelDye(M) {
  const s = S.initState(M); const depth = new Int16Array(M.N).fill(-1);
  for (let layer = 0; layer < 200; layer++) {
    const open = S.openCells(M, s); const cols = new Set();
    for (let i = 0; i < M.N; i++) if (open[i]) cols.add(M.col[i]);
    const sel = [];
    for (const c of cols) sel.push(...S.pourCells(M, s, c, M.N, open));
    if (!sel.length) break;
    for (const i of sel) depth[i] = layer;
    for (const i of sel) { s.filled[i] = 1; s.filledCount++; }
    for (const i of sel) for (const j of M.nb[i]) s.hid[j] = 0;
  }
  return depth;
}
const rng0 = (a) => S.mulberry32(a);
function strip(L) { const c = JSON.parse(JSON.stringify(L)); for (const col of c.cols) for (const it of col) delete it.b; return c; }

function withOrder(L, order) { // order[ci] = mảng chỉ số trong cột gốc
  const c = JSON.parse(JSON.stringify(L));
  c.cols = L.cols.map((col, ci) => order[ci].map((k) => col[k]));
  return c;
}
const dS = (M, n, seed) => { let s = 0; for (const k of [1, 2, 3]) s += S.failRate(M, 'casual', n, seed, 0, k) + S.failRate(M, 'human', n, seed, 0.25, k); return s / 6; };

function trace(M, seed, slots) { // thống kê số nước có chỗ đổ trên vết chơi của bot khá
  const rng = rng0(seed); let s = S.initState(M, slots); const P = []; let steps = 0;
  for (;;) {
    const mv = S.legalMoves(M, s); const st = S.status(M, s, mv);
    if (st !== 'play' || steps > 300) return { P, won: st === 'win' };
    P.push(mv.filter((m) => m.pour).length);
    const m = S.pickMove(M, s, mv, 'human', rng, 0.1); s = m.ns; steps++;
  }
}
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;

const out = [];
lv.forEach((L0, idx) => {
  if (idx % sn !== si) return;
  const L = strip(L0); const M0 = S.makeLevel(L); const depth = peelDye(M0);
  // lớp mục tiêu mỗi hộp
  const byColor = new Map();
  M0.cols.forEach((col, ci) => col.forEach((it, ii) => { const k = it.c; if (!byColor.has(k)) byColor.set(k, []); byColor.get(k).push({ ci, ii, n: it.n }); }));
  const target = L.cols.map((col) => new Array(col.length).fill(0));
  for (const [c, bs] of byColor) {
    const ds = []; for (let i = 0; i < M0.N; i++) if (M0.has[i] && M0.col[i] === c && depth[i] >= 0) ds.push(depth[i]);
    ds.sort((a, b) => a - b);
    let p = 0;
    for (const b of bs) { const ch = ds.slice(p, p + b.n); p += b.n; target[b.ci][b.ii] = ch.length ? mean(ch) : (ds.length ? ds[ds.length - 1] : 0); }
  }
  const mk = (kind, seed) => L.cols.map((col, ci) => {
    const ix = col.map((_, k) => k);
    if (kind === 'aligned') ix.sort((a, b) => target[ci][a] - target[ci][b] || a - b);
    else if (kind === 'anti') ix.sort((a, b) => target[ci][b] - target[ci][a] || a - b);
    else if (kind === 'rand') { const r = rng0(seed * 131 + ci * 17 + 7); for (let i = ix.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [ix[i], ix[j]] = [ix[j], ix[i]]; } }
    return ix;
  });
  const alignOf = (order) => { // Spearman(vị trí trong cột, lớp mục tiêu), TB có trọng số độ dài cột
    let num = 0, den = 0;
    order.forEach((ix, ci) => { if (ix.length < 3) return; const t = ix.map((k) => target[ci][k]); const rho = ST.spearman(t.map((_, i) => i), t); if (Number.isFinite(rho)) { num += rho * ix.length; den += ix.length; } });
    return den ? num / den : 0;
  };
  const variants = { orig: mk('orig'), aligned: mk('aligned'), anti: mk('anti') };
  for (let r = 0; r < R; r++) variants['rand' + r] = mk('rand', idx * 10 + r + 1);
  const rec = { lv: L0.lv, hard: !!L0.hard, T: M0.total, B: M0.nItems, cols: M0.ncol, K: byColor.size };
  for (const [k, order] of Object.entries(variants)) {
    const M = S.makeLevel(withOrder(L, order));
    const t = [1, 2, 3, 4, 5, 6].map((q) => trace(M, idx * 100 + q, 3));
    const Ps = t.flatMap((x) => x.P);
    rec[k] = { dS: dS(M, NG, idx + 1), align: alignOf(order), meanP: mean(Ps), p0: mean(Ps.map((x) => +(x === 0))), p1: mean(Ps.map((x) => +(x === 1))), p3: mean(Ps.map((x) => +(x >= 3))) };
  }
  out.push(rec); process.stderr.write('.');
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
