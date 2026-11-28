/* Đặc trưng TRANH cho nghiên cứu "tranh → độ khó": phân bố mảng màu, đối xứng, chủ thể / nền / chi tiết, độ sâu mở.
 * Đầu vào: { W, H, color: Int16Array|Array (hàng TRÊN xuống, −1 = ô không có), open0: Uint8Array|null (ô mở đầu màn) }
 * Đầu ra: object phẳng toàn số (dễ tương quan). Thuần hàm, không đọc file. */
'use strict';
const F = require('../dyepop/features.cjs');

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const gini = (a) => { // a ≥ 0
  const s = a.slice().sort((x, y) => x - y), n = s.length, t = s.reduce((p, q) => p + q, 0);
  if (!n || !t) return 0;
  let c = 0; for (let i = 0; i < n; i++) c += (2 * (i + 1) - n - 1) * s[i];
  return c / (n * t);
};
const entropy = (p) => -p.filter((x) => x > 0).reduce((s, x) => s + x * Math.log(x), 0);

/* peel theo vùng (luật: lấp hết vùng chạm ô mở → mở 4 ô kề) */
function peelRegions(W, H, color, has, open0, rg) {
  const N = W * H, open = Uint8Array.from(open0), depth = new Int16Array(N).fill(-1), done = new Uint8Array(rg.sizes.length);
  const cellsOf = rg.sizes.map(() => []);
  for (let i = 0; i < N; i++) if (rg.id[i] >= 0) cellsOf[rg.id[i]].push(i);
  for (let L = 0; L < 500; L++) {
    const sel = [];
    for (let g = 0; g < done.length; g++) if (!done[g] && cellsOf[g].some((i) => open[i])) sel.push(g);
    if (!sel.length) break;
    for (const g of sel) { done[g] = 1; for (const i of cellsOf[g]) depth[i] = L; }
    for (const g of sel) for (const i of cellsOf[g]) {
      const x = i % W; if (x > 0 && has[i - 1]) open[i - 1] = 1; if (x < W - 1 && has[i + 1]) open[i + 1] = 1;
      if (i >= W && has[i - W]) open[i - W] = 1; if (i + W < N && has[i + W]) open[i + W] = 1;
    }
  }
  return depth;
}

/* điểm đối xứng: tỉ lệ ô (trong tập S) có ô gương cùng màu. mirror(i) → chỉ số ô gương hoặc −1 */
function symScore(color, S, mirror) {
  let ok = 0, n = 0;
  for (const i of S) { n++; const j = mirror(i); if (j >= 0 && color[j] === color[i]) ok++; }
  return n ? ok / n : 0;
}

function analyze(P) {
  const { W, H } = P, N = W * H;
  const color = Int16Array.from(P.color), has = new Uint8Array(N);
  for (let i = 0; i < N; i++) has[i] = color[i] >= 0 ? 1 : 0;
  const open0 = P.open0 ? Uint8Array.from(P.open0) : (() => { const o = new Uint8Array(N); for (let i = (H - 2) * W; i < N; i++) o[i] = has[i]; return o; })();
  const tiles = []; for (let i = 0; i < N; i++) if (has[i]) tiles.push(i);
  const T = tiles.length;
  const rg = F.regionsOf(W, H, color, has, false);
  const R = rg.sizes.length;
  const depth = peelRegions(W, H, color, has, open0, rg);
  const st = F.structure({ W, H, color, depth, has, diag: false });

  // ---- phân bố màu
  const cnt = new Map(); for (const i of tiles) cnt.set(color[i], (cnt.get(color[i]) || 0) + 1);
  const shares = [...cnt.values()].map((x) => x / T).sort((a, b) => b - a);
  const K = shares.length;
  const ent = entropy(shares);
  const out = {
    T, K, R, W, H, fill: T / N,
    top1: shares[0], top2: (shares[0] + (shares[1] || 0)), top3: shares.slice(0, 3).reduce((a, b) => a + b, 0),
    evenness: K > 1 ? ent / Math.log(K) : 1, effK: Math.exp(ent), colGini: gini(shares),
    tailColors: shares.filter((s) => s < 0.03).length / K, tailK: shares.filter((s) => s < 0.03).length,
  };
  // ---- phân bố vùng
  const sizes = rg.sizes.slice().sort((a, b) => b - a);
  const RK = R / K;
  const perColorReg = new Map(); for (const c of rg.rcolor) perColorReg.set(c, (perColorReg.get(c) || 0) + 1);
  let fragW = 0; for (const [c, n] of cnt) fragW += (n / T) * perColorReg.get(c);
  Object.assign(out, {
    RK, meanReg: T / R, medReg: sizes[(R / 2) | 0], regGini: gini(sizes), reg1: sizes[0] / T,
    reg3: sizes.slice(0, 3).reduce((a, b) => a + b, 0) / T, reg10: sizes.slice(0, 10).reduce((a, b) => a + b, 0) / T,
    smallAreaFrac: sizes.filter((s) => s <= 4).reduce((a, b) => a + b, 0) / T, tinyRegFrac: sizes.filter((s) => s <= 2).length / R,
    bigAreaFrac: sizes.filter((s) => s >= 0.05 * T).reduce((a, b) => a + b, 0) / T, fragW,
    perim: st.perimRatio, regEntropy: entropy(sizes.map((s) => s / T)) / Math.log(Math.max(2, R)),
  });
  // ---- chủ thể / nền / chi tiết
  // nền = vùng chạm mép; lấy vùng mép lớn nhất + mọi vùng mép ≥ 6% T
  const touch = new Set();
  for (let c = 0; c < W; c++) for (const r of [0, H - 1]) { const i = r * W + c; if (has[i]) touch.add(rg.id[i]); }
  for (let r = 0; r < H; r++) for (const c of [0, W - 1]) { const i = r * W + c; if (has[i]) touch.add(rg.id[i]); }
  const borderRegs = [...touch].sort((a, b) => rg.sizes[b] - rg.sizes[a]);
  const bg = new Set(borderRegs.filter((g, k) => k === 0 || rg.sizes[g] >= 0.06 * T));
  const isBg = new Uint8Array(N); let bgN = 0;
  for (const i of tiles) if (bg.has(rg.id[i])) { isBg[i] = 1; bgN++; }
  const subj = tiles.filter((i) => !isBg[i]);
  const bgColors = new Set([...bg].map((g) => rg.rcolor[g]));
  let minR = H, maxR = -1, minC = W, maxC = -1, sr = 0, sc = 0;
  for (const i of subj) { const r = (i / W) | 0, c = i % W; minR = Math.min(minR, r); maxR = Math.max(maxR, r); minC = Math.min(minC, c); maxC = Math.max(maxC, c); sr += r; sc += c; }
  const sN = subj.length;
  const bw = sN ? maxC - minC + 1 : 0, bh = sN ? maxR - minR + 1 : 0;
  // chi tiết = vùng nhỏ (≤ 6 ô) nằm hoàn toàn trong chủ thể (không chạm nền)
  const detailRegs = []; const regCells = rg.sizes.map(() => []);
  for (const i of tiles) regCells[rg.id[i]].push(i);
  for (let g = 0; g < rg.sizes.length; g++) if (!bg.has(g) && rg.sizes[g] <= 6) detailRegs.push(g);
  const detailCells = detailRegs.reduce((s, g) => s + rg.sizes[g], 0);
  Object.assign(out, {
    bgShare: bgN / T, bgColors: bgColors.size, bgOneColor: bgColors.size <= 1 ? 1 : 0, bgMax: borderRegs.length ? rg.sizes[borderRegs[0]] / T : 0,
    subjShare: sN / T, subjBBoxFill: sN ? sN / (bw * bh) : 0, subjAspect: sN ? bw / bh : 1,
    subjCx: sN ? Math.abs(sc / sN - (W - 1) / 2) / W : 0, subjCy: sN ? Math.abs(sr / sN - (H - 1) / 2) / H : 0,
    subjColors: new Set(subj.map((i) => color[i])).size,
    detailRegs: detailRegs.length, detailDensity: sN ? detailCells / sN : 0, detailPerK: detailRegs.length / K,
  });
  // ---- đối xứng (toàn ảnh; chủ thể quanh trục bbox; nền; chi tiết)
  const mLR = (i) => { const r = (i / W) | 0, c = i % W; const j = r * W + (W - 1 - c); return has[j] ? j : -1; };
  const mUD = (i) => { const r = (i / W) | 0, c = i % W; const j = (H - 1 - r) * W + c; return has[j] ? j : -1; };
  const mRot = (i) => { const j = N - 1 - i; return has[j] ? j : -1; };
  const sLR = symScore(color, tiles, mLR), sUD = symScore(color, tiles, mUD), sRot = symScore(color, tiles, mRot);
  // chủ thể: trục = giữa bbox (LR); gương nằm trong bbox & thuộc chủ thể
  const subjMask = new Uint8Array(N); for (const i of subj) subjMask[i] = 1;
  const mSubjLR = (i) => { const r = (i / W) | 0, c = i % W; const cc = minC + maxC - c; if (cc < 0 || cc >= W) return -1; const j = r * W + cc; return subjMask[j] ? j : -1; };
  const mSubjUD = (i) => { const r = (i / W) | 0, c = i % W; const rr = minR + maxR - r; if (rr < 0 || rr >= H) return -1; const j = rr * W + c; return subjMask[j] ? j : -1; };
  const sSubjLR = sN ? symScore(color, subj, mSubjLR) : 0, sSubjUD = sN ? symScore(color, subj, mSubjUD) : 0;
  // đối xứng HÌNH (mask chủ thể, bỏ qua màu)
  let shapeLR = 0; if (sN) { let ok = 0; for (const i of subj) if (mSubjLR(i) >= 0) ok++; shapeLR = ok / sN; }
  // trục tốt nhất (dịch trục ±3) cho toàn ảnh — tranh cắt lệch
  let bestLR = sLR; for (let sh = -3; sh <= 3; sh++) { if (!sh) continue; const m = (i) => { const r = (i / W) | 0, c = i % W; const cc = W - 1 - c + sh; if (cc < 0 || cc >= W) return -1; const j = r * W + cc; return has[j] ? j : -1; }; bestLR = Math.max(bestLR, symScore(color, tiles, m)); }
  // đối xứng nền (chỉ ô nền): ô gương cũng là nền cùng màu
  const bgTiles = tiles.filter((i) => isBg[i]);
  const sBgLR = bgTiles.length ? symScore(color, bgTiles, mLR) : 0;
  // chi tiết đối xứng: vùng chi tiết có đối tác gương (cùng màu, ô gương của một ô thuộc vùng cùng màu & vùng chi tiết)
  let pairedD = 0;
  const detSet = new Set(detailRegs);
  for (const g of detailRegs) { const i = regCells[g][0]; const j = mSubjLR(i); if (j >= 0 && color[j] === color[i] && detSet.has(rg.id[j]) && rg.id[j] !== g) pairedD++; }
  // đối xứng theo vùng (không cần pixel-đúng): trọng tâm + màu: mọi vùng ≥ 3 ô có vùng cùng màu & cỡ ±30% ở vị trí gương?
  let regPair = 0, regSelf = 0, regAll = 0;
  for (let g = 0; g < rg.sizes.length; g++) {
    if (rg.sizes[g] < 3) continue; regAll += rg.sizes[g];
    let mid = 0, selfSym = 0; for (const i of regCells[g]) { const j = mLR(i); if (j >= 0 && rg.id[j] === g) selfSym++; }
    if (selfSym >= 0.8 * rg.sizes[g]) { regSelf += rg.sizes[g]; continue; }
    // đối tác: vùng khác chứa ≥ 70% ô gương
    const hit = new Map(); for (const i of regCells[g]) { const j = mLR(i); if (j >= 0) hit.set(rg.id[j], (hit.get(rg.id[j]) || 0) + 1); }
    let best = null, bn = 0; for (const [h, n] of hit) if (n > bn) { bn = n; best = h; }
    if (best !== null && best !== g && rg.rcolor[best] === rg.rcolor[g] && bn >= 0.7 * rg.sizes[g] && Math.abs(rg.sizes[best] - rg.sizes[g]) <= 0.3 * rg.sizes[g]) regPair += rg.sizes[g];
  }
  Object.assign(out, {
    symLR: sLR, symUD: sUD, symRot: sRot, symMax: Math.max(sLR, sUD, sRot), symBestLR: bestLR,
    subjSymLR: sSubjLR, subjSymUD: sSubjUD, subjSym: Math.max(sSubjLR, sSubjUD), subjShapeLR: shapeLR, bgSymLR: sBgLR,
    detailPaired: detailRegs.length ? pairedD / detailRegs.length : 0,
    regSymLR: regAll ? (regSelf + regPair) / regAll : 0, regSelfLR: regAll ? regSelf / regAll : 0,
  });
  // ---- cấu trúc mở (độ sâu)
  Object.assign(out, {
    D: st.D, meanDepth: st.meanDepth, normDepth: st.normDepth, layer0Share: st.layer0Share, open0Colors: st.open0Colors, open0ColorFrac: st.open0Colors / K,
    pairs: st.pairs, pairsPerColor: st.pairsPerColor, meanLayerColors: st.meanLayerColors, deepShare: st.deepShare, unreachable: st.unreachable,
  });
  // màu "ẩn": màu không có mặt ở hàng mở đầu (phải đợi lộ)
  const open0cols = new Set(); for (let i = 0; i < N; i++) if (open0[i] && has[i]) open0cols.add(color[i]);
  const lateShare = tiles.filter((i) => !open0cols.has(color[i])).length / T;
  // màu theo độ cao: trọng tâm hàng (từ đáy) của từng màu, độ phân tán giữa các màu (màu phân tầng ↔ ngang)
  const rowFrom = (i) => H - 1 - ((i / W) | 0);
  const cm = new Map(); for (const i of tiles) { const o = cm.get(color[i]) || [0, 0]; o[0] += rowFrom(i); o[1]++; cm.set(color[i], o); }
  const cmeans = [...cm.values()].map((o) => o[0] / o[1] / H);
  const mu = cmeans.reduce((a, b) => a + b, 0) / cmeans.length;
  const stratified = Math.sqrt(cmeans.reduce((s, x) => s + (x - mu) ** 2, 0) / cmeans.length); // màu xếp tầng theo chiều cao
  // độ lẫn lộn hàng đáy: số màu / vùng ở 2 hàng đáy
  Object.assign(out, { lateShare, lateColorFrac: 1 - open0cols.size / K, colorStrat: stratified });
  return out;
}

module.exports = { analyze, peelRegions, gini, entropy };
