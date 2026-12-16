'use strict';
/* Độ giữ chủ thể của tranh mẫu: bản cuối còn bao nhiêu % ô chủ thể của mẫu GIỮ NGUYÊN (hình + phân vùng màu), cho phép dời chỗ / phóng nguyên lần và đổi màu
 * (đổi hex theo rule màu không tính là sửa chủ thể: mỗi màu mẫu → một màu bản cuối theo đa số). Dùng cho picture_gen (chế độ có ảnh mẫu) để chặn việc "thêm chi tiết"
 * làm hỏng nhân vật khi chủ thể to / ít màu.
 *   subjectMask(ref)  → { mask[y][x], share }       chủ thể = ô KHÔNG thuộc nền (nền = vùng liền với viền khung cùng màu viền nhiều nhất; hoặc alpha = 0)
 *   subjectFidelity(ref, fin) → { fid, scale, ox, oy, kept, total, changedBox }                         */
const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const toGrid = (G) => G.rows.map((r) => Array.from(r).map((ch) => A.indexOf(ch)));

function subjectMask(G) {
  const g = toGrid(G); const w = G.w, h = G.h;
  const bg = Array.from({ length: h }, () => new Array(w).fill(false));
  if (G.alpha) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bg[y][x] = G.alpha[y][x] === '0'; }
  else {
    const cnt = new Map(); const edge = [];
    for (let x = 0; x < w; x++) { edge.push([x, 0], [x, h - 1]); }
    for (let y = 0; y < h; y++) { edge.push([0, y], [w - 1, y]); }
    for (const [x, y] of edge) cnt.set(g[y][x], (cnt.get(g[y][x]) || 0) + 1);
    const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const st = edge.filter(([x, y]) => g[y][x] === top);
    while (st.length) {
      const [x, y] = st.pop();
      if (x < 0 || y < 0 || x >= w || y >= h || bg[y][x] || g[y][x] !== top) continue;
      bg[y][x] = true; st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }
  let n = 0; const mask = bg.map((r) => r.map((b) => { if (!b) n++; return !b; }));
  return { mask, share: n / (w * h), n };
}
const colourCount = (G) => new Set(G.rows.join('')).size;

/** Tóm tắt tranh mẫu: chủ thể chiếm bao nhiêu khung, mấy màu → "chủ thể to, ít màu" (rủi ro bị phá khi cố đạt bậc cao). */
function refProfile(G) {
  const { share, n } = subjectMask(G); const K = colourCount(G);
  return { share, K, subjectCells: n, bigLowColour: share >= 0.5 && K <= 8 };
}

function subjectFidelity(ref, fin, opts) {
  const R = toGrid(ref); const F = toGrid(fin);
  // opts.all: coi CẢ KHUNG là cần giữ (so bản sửa với bản trước, đo "% ô không đổi")
  const { mask, n } = opts && opts.all ? { mask: Array.from({ length: ref.h }, () => new Array(ref.w).fill(true)), n: ref.w * ref.h } : subjectMask(ref);
  if (!n) return { fid: 1, kept: 0, total: 0, scale: 1, ox: 0, oy: 0 };
  let best = null;
  for (const s of [1, 2, 3]) {
    const rw = ref.w * s, rh = ref.h * s;
    for (let oy = -Math.min(6, fin.h) ; oy <= fin.h - rh + 6; oy++) for (let ox = -6; ox <= fin.w - rw + 6; ox++) {
      // ánh xạ màu mẫu → màu bản cuối theo đa số, rồi đếm ô chủ thể khớp
      const votes = new Map(); let inside = 0;
      for (let y = 0; y < ref.h; y++) for (let x = 0; x < ref.w; x++) {
        if (!mask[y][x]) continue;
        const fx = ox + x * s, fy = oy + y * s;
        if (fx < 0 || fy < 0 || fx >= fin.w || fy >= fin.h) continue;
        inside++;
        const k = R[y][x] * 64 + F[fy][fx]; votes.set(k, (votes.get(k) || 0) + 1);
      }
      if (inside < n * 0.5) continue;
      const pick = new Map();
      for (const [k, v] of votes) { const rc = Math.floor(k / 64), fc = k % 64; if (!pick.has(rc) || pick.get(rc).v < v) pick.set(rc, { fc, v }); }
      // một màu bản cuối chỉ nhận cho MỘT màu mẫu (nếu hai màu mẫu cùng gộp vào một màu thì phần gộp tính là sửa)
      const used = new Map(); let kept = 0;
      for (const [rc, { fc, v }] of [...pick.entries()].sort((a, b) => b[1].v - a[1].v)) { if (used.has(fc)) { pick.delete(rc); continue; } used.set(fc, rc); kept += v; }
      const score = kept / n;
      if (!best || score > best.fid) best = { fid: score, kept, total: n, scale: s, ox, oy, inside };
    }
  }
  return best || { fid: 0, kept: 0, total: n, scale: 1, ox: 0, oy: 0 };
}

// ---------------------------------------------------------------- phong cách (art style)
const CR = require('./color-rule.cjs');
function comps(grid, w, h, inSet) {   // thành phần liên thông 8 hướng cùng màu, chỉ trong inSet(x,y)
  const seen = Array.from({ length: h }, () => new Array(w).fill(false)); const out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (seen[y][x] || !inSet(x, y)) continue;
    const c = grid[y][x]; const st = [[x, y]]; seen[y][x] = true; let n = 0;
    while (st.length) {
      const [a, b] = st.pop(); n++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = a + dx, Y = b + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h || seen[Y][X] || !inSet(X, Y) || grid[Y][X] !== c) continue;
        seen[Y][X] = true; st.push([X, Y]);
      }
    }
    out.push({ c, n });
  }
  return out;
}
/** Hồ sơ phong cách của một vùng (mask[y][x]): màu viền tối, mật độ chi tiết (mảng ≥ 2 ô trên 100 ô), cỡ mảng trung bình, số tông theo họ sắc. */
function styleProfile(G, mask) {
  const g = toGrid(G); const w = G.w, h = G.h;
  const inSet = (x, y) => (mask ? mask[y][x] : true);
  const cs = comps(g, w, h, inSet).filter((c) => c.n >= 2);
  let cells = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inSet(x, y)) cells++;
  // màu viền = màu TỐI NHẤT (L*) trong các màu có mặt ở vùng có ≥ 12 ô; share = tỉ lệ ô của nó nằm sát màu khác
  const cnt = new Map(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inSet(x, y)) cnt.set(g[y][x], (cnt.get(g[y][x]) || 0) + 1);
  const cols = [...cnt].filter(([, n]) => n >= 12).map(([k, n]) => ({ k, n, hex: G.palette[k].toLowerCase(), L: CR.lab(G.palette[k])[0] })).sort((a, b) => a.L - b.L);
  const dark = cols[0] || null;
  let darkEdge = 0, darkN = 0;
  if (dark) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inSet(x, y) && g[y][x] === dark.k) { darkN++; if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < w && Y < h && g[Y][X] !== dark.k; })) darkEdge++; }
  // số tông mỗi họ sắc (lệch sắc < 25°)
  const fam = []; for (const c of cols) { const f = fam.find((q) => CR.hueDiff({ hue: { minChroma: 12 } }, q.hex, c.hex) !== null && CR.hueDiff({ hue: { minChroma: 12 } }, q.hex, c.hex) < 25); if (f) f.tones++; else fam.push({ hex: c.hex, tones: 1 }); }
  return { cells, regions: cs.length, density: cells ? (100 * cs.length) / cells : 0, avgRegion: cs.length ? cs.reduce((s, c) => s + c.n, 0) / cs.length : 0, outline: dark ? dark.hex : null, outlineShare: darkN ? darkEdge / darkN : 0, darkPer100: cells ? (100 * darkN) / cells : 0, tonesPerHue: fam.length ? fam.reduce((s, f) => s + f.tones, 0) / fam.length : 0, hueFamilies: fam.length };
}
/** So phong cách CHỦ THỂ và NỀN của bản cuối (căn theo kết quả subjectFidelity): nền đơn giản hơn hẳn chủ thể = lệch art style. */
function styleBalance(ref, fin, align) {
  const { mask } = subjectMask(ref); const a = align || subjectFidelity(ref, fin);
  const fm = Array.from({ length: fin.h }, () => new Array(fin.w).fill(false));
  for (let y = 0; y < ref.h; y++) for (let x = 0; x < ref.w; x++) if (mask[y][x]) for (let j = 0; j < a.scale; j++) for (let i = 0; i < a.scale; i++) { const X = a.ox + x * a.scale + i, Y = a.oy + y * a.scale + j; if (X >= 0 && Y >= 0 && X < fin.w && Y < fin.h) fm[Y][X] = true; }
  const bm = fm.map((r) => r.map((v) => !v));
  const S = styleProfile(fin, fm), B = styleProfile(fin, bm);
  const advice = [];
  const ratio = S.density ? B.density / S.density : 1;
  if (ratio < 0.75) advice.push(`NỀN ÍT CHI TIẾT hơn chủ thể (mật độ mảng ${B.density.toFixed(1)} so với ${S.density.toFixed(1)} mảng / 100 ô, tỉ lệ ${ratio.toFixed(2)}; cần ≥ 0,75): thêm chi tiết nhỏ cho vật ở nền (gân lá, vân gỗ, đốm sáng, hoa văn, vật phụ 2–4 ô)`);
  if (S.avgRegion && B.avgRegion > 1.6 * S.avgRegion) advice.push(`MẢNG NỀN PHẲNG và to hơn hẳn chủ thể (cỡ mảng TB ${B.avgRegion.toFixed(0)} so với ${S.avgRegion.toFixed(0)} ô): chia bằng 2–3 tông, vân, chấm sáng, bóng đổ`);
  if (S.darkPer100 && B.darkPer100 < 0.5 * S.darkPer100) advice.push(`VẬT Ở NỀN THIẾU VIỀN TỐI như chủ thể (viền ${B.darkPer100.toFixed(1)} so với ${S.darkPer100.toFixed(1)} ô viền / 100 ô): viền 1 ô màu tối cùng tông (màu viền mẫu ${S.outline}) quanh các vật gần (cây, nhà, mặt trời…), vật xa viền tối nhẹ hơn`);
  if (B.tonesPerHue && S.tonesPerHue && B.tonesPerHue < 0.8 * S.tonesPerHue) advice.push(`vật nền ít tông hơn chủ thể (${B.tonesPerHue.toFixed(1)} so với ${S.tonesPerHue.toFixed(1)} tông / họ màu): mỗi vật 2–3 tông (tối / vừa / sáng + điểm nhấn), cùng hướng sáng`);
  return { subject: S, background: B, ratio, advice };
}
/** Đều chi tiết: chia khung 3×3, so mật độ mảng (≥ 2 ô / 100 ô) giữa các khối: khối nghèo nhất / trung vị. Thấp = có vùng trống / phẳng hơn hẳn phần còn lại (lệch art style). */
function detailEvenness(G) {
  const g = toGrid(G); const w = G.w, h = G.h;
  const cs = comps(g, w, h, () => true).filter((c) => c.n >= 2);
  // gán mảng vào khối theo ô đầu tiên: dựng lại bằng duyệt lần nữa để có toạ độ
  const seen = Array.from({ length: h }, () => new Array(w).fill(false)); const dens = Array.from({ length: 9 }, () => 0); const area = Array.from({ length: 9 }, () => 0);
  const bi = (x, y) => Math.min(2, Math.floor((y * 3) / h)) * 3 + Math.min(2, Math.floor((x * 3) / w));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) area[bi(x, y)]++;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (seen[y][x]) continue; const c = g[y][x]; const st = [[x, y]]; seen[y][x] = true; let n = 0;
    while (st.length) { const [a, b] = st.pop(); n++; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = a + dx, Y = b + dy; if (X < 0 || Y < 0 || X >= w || Y >= h || seen[Y][X] || g[Y][X] !== c) continue; seen[Y][X] = true; st.push([X, Y]); } }
    if (n >= 2) dens[bi(x, y)]++;
  }
  const dd = dens.map((n, i) => (100 * n) / area[i]); const sorted = dd.slice().sort((a, b) => a - b); const med = sorted[4];
  const worst = dd.indexOf(sorted[0]);
  return { evenness: med ? sorted[0] / med : 1, worstBlock: worst, blocks: dd, median: med };
}
/** Mặt nạ chủ thể mẫu đặt vào KHUNG BẢN CUỐI (theo căn chỉnh của subjectFidelity): mask[y][x] = true nếu ô đó là chủ thể. Dùng để không phạt "mảnh vụn" thuộc chủ thể (bất khả xâm phạm) và đo đường mở khoá tới chủ thể. */
function subjectMaskInFinal(ref, fin, align) {
  const { mask } = subjectMask(ref); const a = align || subjectFidelity(ref, fin);
  const fm = Array.from({ length: fin.h }, () => new Array(fin.w).fill(false));
  for (let y = 0; y < ref.h; y++) for (let x = 0; x < ref.w; x++) if (mask[y][x]) {
    for (let j = 0; j < a.scale; j++) for (let i = 0; i < a.scale; i++) {
      const X = a.ox + x * a.scale + i, Y = a.oy + y * a.scale + j;
      if (X >= 0 && Y >= 0 && X < fin.w && Y < fin.h) fm[Y][X] = true;
    }
  }
  return { mask: fm, align: a };
}
module.exports = { subjectMask, subjectFidelity, subjectMaskInFinal, refProfile, styleProfile, styleBalance, detailEvenness };
