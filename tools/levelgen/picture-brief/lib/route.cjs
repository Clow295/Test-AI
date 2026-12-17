'use strict';
/* Đo "vụn" và "đường mở khoá" của một tranh (dùng chung cho bộ kiểm và picture_gen).
 *   regionInfo(G)                    → { W, H, Lmax, regions[{id,size,layer}], layerAt(x, yTop), cellsTotal }  (vùng liên thông 8 hướng cùng màu, cùng cách dựng với metrics.cjs)
 *   fragSmall(G, mask, maxSize)      → { share, cells, n }   tỉ lệ ô thuộc mảng ≤ maxSize ô; BỎ QUA mảng có ≥ 50 % ô thuộc mask (chủ thể mẫu: không được sửa)
 *   route(G, mask)                   → số đo đường mở khoá tới chủ thể (mask[y][x] = ô chủ thể):
 *        subjL0     tỉ lệ ô chủ thể nằm ở lớp 0 (mở ngay từ đầu) — chủ thể to mà mở ngay thì tranh dễ
 *        subjMean   tầng trung bình của ô chủ thể / Lmax (1 = mở cuối cùng)
 *        up, side, down   (tương đối so với khung) mảng giữa đường (tầng 1/3–2/3) ở CAO hơn mảng đầu, lệch ngang so với chủ thể, và CAO hơn chủ thể → đường đi "lên trên → sang bên → xuống chủ thể"
 *        winding    số điều kiện thoả trong {subjLate, up, side, down}
 *   chain(G, mask)                   → số đo CHUỖI MỞ KHOÁ của nền (tầng 0 tự do đủ to; không tầng nào chứa quá nhiều ô / mảng)
 * Đây là tín hiệu cấu trúc (không phải bot chơi thật): dùng làm CẢNH BÁO; độ khó thật vẫn do gen thử v5-RDT (--verify-gen) kết luận. */
const RD = require('./region-dag.cjs');
const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function regionInfo(G) {
  const W = G.w, H = G.h; const pal = (G.palette || G.colors || []).map((c) => String(c).toLowerCase());
  const colors = new Int8Array(W * H).fill(-1);
  for (let yt = 0; yt < H; yt++) for (let x = 0; x < W; x++) { const k = A.indexOf(G.rows[yt][x]); colors[(H - 1 - yt) * W + x] = k >= 0 && k < pal.length ? k : -1; }
  const dag = RD.analyzeRegionDAG({ W, H, colors, palette: pal, openRows: 2, diagonal: true }, { locks: 'pure' });
  const regions = dag.regions.map((r) => ({ id: r.id, size: r.size, layer: r.layer < 0 ? 0 : r.layer, color: r.color, adj: r.adj }));
  const layerAt = (x, yTop) => { const c = dag.comp[(H - 1 - yTop) * W + x]; return c >= 0 && regions[c] ? regions[c].layer : -1; };
  const sizeAt = (x, yTop) => { const c = dag.comp[(H - 1 - yTop) * W + x]; return c >= 0 && regions[c] ? regions[c].size : 0; };
  return { W, H, Lmax: dag.metrics.maxRegLayer || 0, regions, layerAt, sizeAt, comp: dag.comp, cellsTotal: dag.metrics.area };
}

function fragSmall(G, mask, maxSize, info) {
  const I = info || regionInfo(G); const W = I.W, H = I.H;
  const subj = new Map(); const tot = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = I.comp[(H - 1 - y) * W + x]; if (c < 0) continue;
    tot.set(c, (tot.get(c) || 0) + 1); if (mask && mask[y][x]) subj.set(c, (subj.get(c) || 0) + 1);
  }
  let cells = 0, n = 0, play = 0; const small = new Set();
  for (const [c, t] of tot) {
    const s = subj.get(c) || 0; if (mask && s >= t * 0.5) continue;   // mảng của chủ thể: không tính
    play += t;
    if (t <= maxSize) { cells += t; n++; small.add(c); }
  }
  // vị trí vài mảng vụn (x, y từ góc trái-trên) để agent biết sửa chỗ nào
  const spots = []; const seen = new Set();
  for (let y = 0; y < H && spots.length < 10; y++) for (let x = 0; x < W && spots.length < 10; x++) {
    const c = I.comp[(H - 1 - y) * W + x]; if (c < 0 || !small.has(c) || seen.has(c)) continue;
    seen.add(c); spots.push({ x, y, size: tot.get(c), ch: G.rows[y][x] });
  }
  return { share: play ? cells / play : 0, cells, n, play, spots };
}

function route(G, mask, info) {
  const I = info || regionInfo(G); const W = I.W, H = I.H; const Lmax = I.Lmax;
  let ns = 0, s0 = 0, sSum = 0, sx = 0, sy = 0;
  const grp = { early: { n: 0, x: 0, y: 0 }, mid: { n: 0, x: 0, y: 0 } };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const L = I.layerAt(x, y); if (L < 0) continue;
    const yUp = H - 1 - y;
    if (mask && mask[y][x]) { ns++; if (L === 0) s0++; sSum += L; sx += x; sy += yUp; continue; }
    const g = Lmax > 0 ? (L <= Lmax / 3 ? grp.early : L <= (2 * Lmax) / 3 ? grp.mid : null) : null;
    if (g) { g.n++; g.x += x; g.y += yUp; }
  }
  if (!ns) return null;
  const out = { Lmax, subjCells: ns, subjL0: s0 / ns, subjMean: Lmax > 0 ? sSum / ns / Lmax : 0 };
  out.subjLate = out.subjL0 <= 0.02 && out.subjMean >= 0.45;
  if (grp.early.n && grp.mid.n) {
    const ex = grp.early.x / grp.early.n, ey = grp.early.y / grp.early.n, mx = grp.mid.x / grp.mid.n, my = grp.mid.y / grp.mid.n, cx = sx / ns, cy = sy / ns;
    out.up = my - ey >= 0.10 * H; out.side = Math.abs(mx - cx) >= 0.12 * W; out.down = my - cy >= 0.04 * H;
    out.path = { earlyY: +(ey / H).toFixed(2), midY: +(my / H).toFixed(2), subjY: +(cy / H).toFixed(2), earlyX: +(ex / W).toFixed(2), midX: +(mx / W).toFixed(2), subjX: +(cx / W).toFixed(2) };
  } else { out.up = false; out.side = false; out.down = false; }
  out.winding = [out.subjLate, out.up, out.side, out.down].filter(Boolean).length;
  return out;
}

/** CHUỖI MỞ KHOÁ của nền (GD 16/12): tầng 0 = vùng tô TỰ DO ở đáy (phải ít mảng, mỗi mảng đủ to để tô liền mạch);
 *  mỗi tầng sau chỉ mở khi tầng trước tô xong → không tầng nào được chứa quá nhiều ô / mảng (khi đó nền "mở một lượt", hết chuỗi chặn nhau).
 *  Mảng thuộc chủ thể mẫu (≥ 50 % ô thuộc mask) không tính vào số đo tầng (không được sửa), nhưng tầng 0 luôn tính đủ.
 *  → { start:{n,minSize,share,cells,spots}, wave:{maxShare,maxK,maxWidth,widthK}, table:[{k,n,cells}], ctxCells } */
function chain(G, mask, info) {
  const I = info || regionInfo(G); const W = I.W, H = I.H;
  const subj = new Map();
  if (mask) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!mask[y][x]) continue; const c = I.comp[(H - 1 - y) * W + x]; if (c >= 0) subj.set(c, (subj.get(c) || 0) + 1); }
  const byK = new Map(); let ctx = 0, total = 0;
  const L0 = [];
  I.regions.forEach((r, i) => {
    total += r.size;
    const isSubj = (subj.get(i) || 0) >= r.size * 0.5;
    if (r.layer === 0) L0.push(r);
    if (isSubj) return;
    ctx += r.size;
    const b = byK.get(r.layer) || { k: r.layer, n: 0, cells: 0 }; b.n++; b.cells += r.size; byK.set(r.layer, b);
  });
  const table = [...byK.values()].sort((a, b) => a.k - b.k);
  let maxShare = 0, maxK = 0, maxWidth = 0, widthK = 0;
  for (const t of table) { if (ctx && t.cells / ctx > maxShare) { maxShare = t.cells / ctx; maxK = t.k; } if (t.n > maxWidth) { maxWidth = t.n; widthK = t.k; } }
  const cells0 = L0.reduce((a, r) => a + r.size, 0);
  // vị trí các mảng tầng 0 còn nhỏ (x, y từ góc trái-trên) để biết sửa chỗ nào
  const spots = [];
  if (L0.length) {
    const small = new Set(L0.map((r) => r.id)); const seen = new Set();
    for (let y = H - 1; y >= 0 && spots.length < 8; y--) for (let x = 0; x < W && spots.length < 8; x++) {
      const c = I.comp[(H - 1 - y) * W + x]; if (c < 0 || !small.has(c) || seen.has(c)) continue; seen.add(c); spots.push({ x, y, size: I.regions[c].size, ch: G.rows[y][x] });
    }
  }
  return { start: { n: L0.length, minSize: L0.length ? Math.min(...L0.map((r) => r.size)) : 0, share: total ? cells0 / total : 0, cells: cells0, spots },
    wave: { maxShare, maxK, maxWidth, widthK }, table, ctxCells: ctx };
}
/** ĐƯỜNG NỐI giữa tranh mẫu và phần mở rộng (GD 16/12: mở rộng cảnh, không dựng khung): với mỗi cạnh của hình chữ nhật mẫu nằm trong bản cuối mà CÓ phần thêm bên ngoài,
 *  tỉ lệ cặp ô (trong mẫu | ngoài mẫu) cùng màu hex. Khung ảnh ≈ 0; cảnh được kéo dài tự nhiên cao.  → { join, n, sides:{L,R,T,B:{join,n}}, extended } | null */
function seam(ref, fin, align) {
  if (!ref || !fin || !align || !align.scale) return null;
  const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'; const hex = (x, y) => String((fin.palette || [])[A.indexOf(fin.rows[y][x])] || '').toLowerCase();
  const x0 = align.ox, y0 = align.oy, x1 = x0 + ref.w * align.scale - 1, y1 = y0 + ref.h * align.scale - 1;
  const sides = { L: { s: 0, n: 0 }, R: { s: 0, n: 0 }, T: { s: 0, n: 0 }, B: { s: 0, n: 0 } };
  const pair = (xi, yi, xo, yo, k) => {
    if (xi < 0 || yi < 0 || xi >= fin.w || yi >= fin.h || xo < 0 || yo < 0 || xo >= fin.w || yo >= fin.h) return;
    sides[k].n++; if (hex(xi, yi) === hex(xo, yo)) sides[k].s++;
  };
  for (let y = y0; y <= y1; y++) { pair(x0, y, x0 - 1, y, 'L'); pair(x1, y, x1 + 1, y, 'R'); }
  for (let x = x0; x <= x1; x++) { pair(x, y0, x, y0 - 1, 'T'); pair(x, y1, x, y1 + 1, 'B'); }
  let n = 0, same = 0, extended = 0; const out = {};
  for (const [k, v] of Object.entries(sides)) { n += v.n; same += v.s; if (v.n) extended++; out[k] = { join: v.n ? v.s / v.n : null, n: v.n }; }
  return { join: n ? same / n : null, n, sides: out, extended };
}
/** DẢI VIỀN MÉP: tỉ lệ ô nền (không tính chủ thể) thuộc mảng MỎNG (không có khối 5×5 bên trong: dày ≤ 4 ô) mà ≥ 70 % ô nằm trong 3 ô sát mép tranh. Khung / viền / hàng ô vuông ở mép ≈ cao. */
function edgeStrip(G, mask, info, opt) {
  const o = Object.assign({ thick: 2, band: 3, edgeShare: 0.7, minCells: 4 }, opt || {});
  const I = info || regionInfo(G); const W = I.W, H = I.H, comp = I.comp;
  const same = (x, y, c) => x >= 0 && y >= 0 && x < W && y < H && comp[y * W + x] === c;
  let cur = new Int16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = comp[y * W + x]; if (c < 0) continue; let ok = 1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!same(x + dx, y + dy, c)) ok = 0; cur[y * W + x] = ok ? 2 : 1; }
  for (let it = 2; it < o.thick + 2; it++) {
    let ch = false; const nx = cur.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (cur[y * W + x] !== it) continue; let ok = 1; for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H || cur[yy * W + xx] < it) { ok = 0; break; } } if (ok) { nx[y * W + x] = it + 1; ch = true; } }
    cur = nx; if (!ch) break;
  }
  const n = I.regions.length; const maxd = new Array(n).fill(0), cells = new Array(n).fill(0), subj = new Array(n).fill(0), edge = new Array(n).fill(0), ex = new Array(n).fill(0);
  const EX = o.ext || null;   // mặt nạ phần MỞ RỘNG (ext[yt][x] = ô thêm vào ngoài tranh mẫu): có thì chỉ mảng mỏng nằm chủ yếu trong phần mở rộng bị tính vào tử số
  for (let yt = 0; yt < H; yt++) for (let x = 0; x < W; x++) {
    const i = (H - 1 - yt) * W + x; const c = comp[i]; if (c < 0) continue;
    cells[c]++; if (cur[i] > maxd[c]) maxd[c] = cur[i]; if (mask && mask[yt][x]) subj[c]++;
    if (EX && EX[yt][x]) ex[c]++;
    if (x < o.band || yt < o.band || x >= W - o.band || yt >= H - o.band) edge[c]++;
  }
  let ctx = 0, strip = 0, nStrip = 0;
  for (let c = 0; c < n; c++) {
    if (subj[c] >= cells[c] * 0.5) continue;
    ctx += cells[c];
    if (EX && ex[c] < cells[c] * 0.5) continue;       // có phần mở rộng: chỉ mảng mỏng nằm trong phần THÊM mới bị tính là dải viền (mẫu gốc không bị phạt)
    if (maxd[c] <= o.thick && edge[c] >= cells[c] * o.edgeShare && cells[c] >= o.minCells) { strip += cells[c]; nStrip++; }
  }
  return { share: ctx ? strip / ctx : 0, cells: strip, n: nStrip };
}
/** KHỐI HỘP trong phần MỞ RỘNG (GD 16/12: "khối hộp ở dưới cùng", "khối vuông ở trên đầu"): mảng nằm ≥ 80 % trong phần thêm, ≥ boxMin ô, hộp bao ≥ 3×3 mà
 *  lấp đầy ≥ boxFill hộp bao (gần chữ nhật) = ô chữ nhật vẽ bằng rect(), không phải mảng tự nhiên (mây, đồi, sóng… có biên lượn nên lấp hộp bao thấp).
 *  Trả { share (ô khối hộp / ô phần thêm), cells, n, spots }. ext[yt][x] = ô thuộc phần thêm. */
function boxy(G, ext, info, opt) {
  const o = Object.assign({ boxMin: 9, boxFill: 0.86 }, opt || {});
  const I = info || regionInfo(G); const W = I.W, H = I.H, comp = I.comp; const n = I.regions.length;
  const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const x0 = new Array(n).fill(1e9), x1 = new Array(n).fill(-1), y0 = new Array(n).fill(1e9), y1 = new Array(n).fill(-1), cells = new Array(n).fill(0), ex = new Array(n).fill(0), ch = new Array(n).fill('');
  let extAll = 0;
  for (let yt = 0; yt < H; yt++) for (let x = 0; x < W; x++) {
    if (ext && ext[yt][x]) extAll++;
    const c = comp[(H - 1 - yt) * W + x]; if (c < 0) continue;
    cells[c]++; if (ext && ext[yt][x]) ex[c]++;
    if (x < x0[c]) x0[c] = x; if (x > x1[c]) x1[c] = x; if (yt < y0[c]) y0[c] = yt; if (yt > y1[c]) y1[c] = yt; ch[c] = G.rows[yt][x];
  }
  let bc = 0, nb = 0; const spots = [];
  for (let c = 0; c < n; c++) {
    if (!ext || cells[c] < o.boxMin || ex[c] < cells[c] * 0.8) continue;
    const bw = x1[c] - x0[c] + 1, bh = y1[c] - y0[c] + 1;
    if (bw < 3 || bh < 3) continue;
    if (cells[c] / (bw * bh) >= o.boxFill) { bc += cells[c]; nb++; if (spots.length < 6) spots.push({ ch: ch[c], size: cells[c], x: x0[c], y: y0[c], w: bw, h: bh }); }
  }
  return { share: extAll ? bc / extAll : 0, cells: bc, n: nb, spots };
}
/** NỀN NHIỀU MÀU + MẢNG TO CẤT SÂU (GD 17/12). Màu VIỀN (tối, chạm ≥ 4 màu khác) không tính. Số đo trên các ô còn lại:
 *   topShare   màu lớn nhất chiếm bao nhiêu % ô        (spam vài màu chính → cao)
 *   nCols      số màu có ≥ 3 % ô                         (nhiều màu để tách mảng → cao)
 *   patchTop   một màu chiếm bao nhiêu % SỐ MẢNG ≥ 3 ô   (số mảng mỗi màu không đều → cao)
 *   dupLayer   % ô thuộc mảng có màu trùng với mảng khác CÙNG TẦNG mở khoá (hai mảng cùng màu mở một lúc → xe cùng màu tô cả hai → dễ)
 *   bigL0      % ô của mảng to (≥ bigMin ô) mở ngay từ đầu (tầng 0)   ·  bigMean  tầng TB của mảng to / Lmax (1 = cuối cùng) */
function colourSpread(G, info, o) {
  o = o || {};
  const I = info || regionInfo(G); const pal = (G.palette || G.colors || []).map((c) => String(c).toLowerCase());
  const { hexToOklab } = require('./profile.cjs');
  const R = I.regions; const area = R.reduce((s, r) => s + r.size, 0) || 1;
  const touch = new Map(); const cellsOf = new Map();
  for (const r of R) {
    cellsOf.set(r.color, (cellsOf.get(r.color) || 0) + r.size);
    const t = touch.get(r.color) || new Set(); for (const q of r.adj || []) if (R[q] && R[q].color !== r.color) t.add(R[q].color); touch.set(r.color, t);
  }
  const outline = new Set();
  for (const [c, n] of cellsOf) { const L = hexToOklab(pal[c] || '#888888').L; if (L < 0.36 && (touch.get(c) || new Set()).size >= 4 && n <= 0.35 * area) outline.add(c); }
  const keep = R.filter((r) => !outline.has(r.color));
  const cells = keep.reduce((s, r) => s + r.size, 0) || 1;
  const byCol = new Map(); for (const r of keep) byCol.set(r.color, (byCol.get(r.color) || 0) + r.size);
  const topShare = Math.max(0, ...byCol.values()) / cells;
  const nCols = [...byCol.values()].filter((n) => n >= 0.03 * cells).length;
  const r3 = keep.filter((r) => r.size >= 3);
  const pc = new Map(); for (const r of r3) pc.set(r.color, (pc.get(r.color) || 0) + 1);
  const patchTop = r3.length ? Math.max(0, ...pc.values()) / r3.length : 0;
  const key = new Map(); for (const r of r3) { const k = r.layer + ':' + r.color; key.set(k, (key.get(k) || 0) + 1); }
  let dup = 0, r3cells = 0; for (const r of r3) { r3cells += r.size; if (key.get(r.layer + ':' + r.color) > 1) dup += r.size; }
  const bigMin = o.bigMin || Math.max(30, Math.round(0.03 * area));
  const big = keep.filter((r) => r.size >= bigMin); const bigCells = big.reduce((s, r) => s + r.size, 0);
  const bigL0 = bigCells ? big.filter((r) => r.layer === 0).reduce((s, r) => s + r.size, 0) / bigCells : 0;
  const bigMean = bigCells && I.Lmax ? big.reduce((s, r) => s + r.size * r.layer, 0) / bigCells / I.Lmax : 1;
  return { outline: [...outline].map((c) => pal[c]), topShare, nCols, patchTop, dupLayer: r3cells ? dup / r3cells : 0, bigMin, nBig: big.length, bigCells: bigCells / cells, bigL0, bigMean, topColour: [...byCol.entries()].sort((a, b) => b[1] - a[1])[0] };
}
/** Số mảng ≥ 3 ô và số màu của một lưới (để lập "ngân sách chi tiết" khi chủ thể to). */
function budgetBasis(G) {
  const I = regionInfo(G);
  return { R3: I.regions.filter((r) => r.size >= 3).length, K: new Set(G.rows.join('')).size, Lmax: I.Lmax };
}
module.exports = { regionInfo, fragSmall, route, chain, seam, edgeStrip, boxy, budgetBasis, colourSpread };
