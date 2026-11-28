/* Sinh TRANH theo luật (nền + chủ thể + chi tiết), tham số hoá cho thí nghiệm độ khó và cho máy sinh màn.
 *   gen(params) → { W, H, K, color: Int16Array (hàng TRÊN xuống, 0..K-1), params }
 * Tham số (mặc định trong DEFAULT):
 *   W,H        cỡ lưới
 *   K          số màu mục tiêu (kể cả nền, viền)
 *   skew       độ lệch phân bố diện tích màu (0 = đều … 1,5 = một màu chiếm gần hết)  — cỡ mảng
 *   bgFrac     tỉ lệ nền (ô chạm mép) trên tổng ô;  bgBands số dải nền (1–3, ngang)
 *   patches    số mảng trung bình trên mỗi màu CỦA CHỦ THỂ (R/K chủ thể)  — độ vụn
 *   sym        0..1 xác suất mỗi phần (hình + seed + chi tiết) được phản chiếu qua trục dọc giữa  — đối xứng
 *   details    số chi tiết nhỏ (mắt, đốm) ; detailPair xác suất chi tiết có cặp gương
 *   outline    1 = viền chủ thể 1 ô bằng màu tối
 *   strat      0..1 màu của chủ thể xếp tầng theo chiều cao (đáy → đỉnh)  — ảnh hưởng độ sâu mở
 *   minReg     vùng nhỏ hơn thì gộp vào láng giềng
 *   seed       hạt */
'use strict';
const S = require('./subjects.cjs');
const DEFAULT = { W: 24, H: 32, K: 7, skew: 0.6, bgFrac: 0.35, bgBands: 1, patches: 2, sym: 0.6, details: 3, detailPair: 0.7, outline: 1, strat: 0.3, minReg: 3, subject: 'blob', seed: 1, blobs: 3, noise: 0.18 };

function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function gen(user) {
  const P = Object.assign({}, DEFAULT, user);
  const { W, H } = P; const N = W * H; const R = rng(P.seed * 7919 + 17);
  const K = Math.max(3, Math.min(14, Math.round(P.K)));
  const at = (x, y) => y * W + x;
  const mir = (x) => W - 1 - x;
  // ---- 1. trường hình dạng (tổng gaussian) → ngưỡng theo phân vị để đúng tỉ lệ nền
  const field = new Float64Array(N);
  const nb = Math.max(1, Math.round(P.blobs));
  const blobs = [];
  for (let b = 0; b < nb; b++) {
    const cx = W / 2 + (R() - 0.5) * W * 0.38, cy = H * (0.35 + 0.35 * R()) + (b - nb / 2) * H * 0.04;
    const sx = W * (0.14 + 0.16 * R()), sy = H * (0.12 + 0.18 * R()), a = 0.6 + 0.4 * R();
    blobs.push({ cx, cy, sx, sy, a });
    if (R() < P.sym) blobs.push({ cx: W - 1 - cx, cy, sx, sy, a }); // bản gương
  }
  // trục: nếu sym cao, chính giữa luôn có một khối
  if (P.sym > 0.3) blobs.push({ cx: (W - 1) / 2, cy: H * (0.4 + 0.2 * R()), sx: W * (0.12 + 0.12 * R()), sy: H * (0.12 + 0.14 * R()), a: 1 });
  // nhiễu giá trị: lưới thô nội suy, đối xứng theo sym
  const gw = 6, gh = 8, g = []; for (let i = 0; i < (gw + 1) * (gh + 1); i++) g.push(R());
  const gv = (u, v) => { const x = u * gw, y = v * gh, x0 = Math.min(gw - 1, x | 0), y0 = Math.min(gh - 1, y | 0), fx = x - x0, fy = y - y0; const a = g[y0 * (gw + 1) + x0], b = g[y0 * (gw + 1) + x0 + 1], c = g[(y0 + 1) * (gw + 1) + x0], d = g[(y0 + 1) * (gw + 1) + x0 + 1]; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; };
  const symShape = R() < P.sym;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0; for (const o of blobs) s = Math.max(s, o.a * Math.exp(-(((x - o.cx) / o.sx) ** 2 + ((y - o.cy) / o.sy) ** 2)));
    const xn = symShape ? Math.min(x, mir(x)) / (W / 2) : x / W;
    s += P.noise * (gv(xn, y / H) - 0.5);
    field[at(x, y)] = s;
  }
  const sorted = Array.from(field).sort((a, b) => a - b);
  const thr = sorted[Math.min(N - 1, Math.floor(P.bgFrac * N))];
  const subj = new Uint8Array(N); for (let i = 0; i < N; i++) subj[i] = field[i] > thr ? 1 : 0;
  // làm sạch hình: giữ thành phần liên thông lớn nhất của chủ thể
  { const lab = new Int32Array(N).fill(-1); let best = -1, bn = 0; let id = 0;
    for (let i = 0; i < N; i++) if (subj[i] && lab[i] < 0) { let n = 0; const q = [i]; lab[i] = id; while (q.length) { const v = q.pop(); n++; const x = v % W, y = (v / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = at(xx, yy); if (subj[j] && lab[j] < 0) { lab[j] = id; q.push(j); } } } if (n > bn) { bn = n; best = id; } id++; }
    for (let i = 0; i < N; i++) if (subj[i] && lab[i] !== best) subj[i] = 0; }

  let tpl = null;
  if (P.subject && S.T[P.subject]) {
    const sc = Math.max(0.62, Math.min(0.96, Math.sqrt(1 - P.bgFrac) + 0.12));
    tpl = S.paint(P.subject, W, H, sc, (R() - 0.5) * 2, (R() - 0.5) * 2);
    for (let i = 0; i < N; i++) subj[i] = tpl.mask[i];
  }
  // ---- 2. chia màu theo phân bố diện tích: weight_k ∝ (k+1)^-skew
  const w = []; for (let k = 0; k < K; k++) w.push(Math.pow(k + 1, -P.skew));
  // quyết định màu cho nền / viền / chủ thể
  const bgBands = Math.max(1, Math.min(3, Math.round(P.bgBands)));
  const outlineC = P.outline ? K - 1 : -1; // màu tối cuối
  const bgColors = []; for (let b = 0; b < bgBands; b++) bgColors.push(b); // các màu lớn nhất làm nền (nền thường là màu trội)
  const subjColors = []; for (let k = bgBands; k < K; k++) if (k !== outlineC) subjColors.push(k);
  const color = new Int16Array(N).fill(-1);
  // ---- 3. nền: dải ngang theo hàng, ranh giới nhiễu nhẹ; chi tiết nền (mây/sao)
  const bandEdges = []; for (let b = 1; b < bgBands; b++) bandEdges.push(Math.round(H * (b / bgBands + (R() - 0.5) * 0.12)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (subj[at(x, y)]) continue;
    let b = 0; for (const e of bandEdges) if (y >= e) b++;
    color[at(x, y)] = bgColors[b];
  }
  // ---- 4. chủ thể: Voronoi trọng số, seed phản chiếu theo sym; màu seed theo weight, tầng theo strat
  const subjCells = []; for (let i = 0; i < N; i++) if (subj[i]) subjCells.push(i);
  if (tpl) {
    const sc = subjColors.slice();
    const roleColor = { 1: sc[0], 2: sc[1] !== undefined ? sc[1] : sc[0], 4: sc[2] !== undefined ? sc[2] : sc[0], 3: outlineC >= 0 ? outlineC : (sc[3] !== undefined ? sc[3] : sc[0]), 5: outlineC >= 0 ? outlineC : (sc[3] !== undefined ? sc[3] : sc[0]) };
    for (let i = 0; i < N; i++) if (subj[i]) color[i] = roleColor[tpl.role[i]] !== undefined ? roleColor[tpl.role[i]] : sc[0];
    const extra = sc.slice(4).concat(sc.slice(0, 3));
    const nS = Math.max(0, Math.round(P.patches * (sc.length - 1)) ), cand = []; for (let i = 0; i < N; i++) if (subj[i] && (tpl.role[i] === 1 || tpl.role[i] === 2)) cand.push(i);
    const eseeds = [];
    for (let q = 0; q < nS && cand.length; q++) { const i = cand[(R() * cand.length) | 0], x = i % W, y = (i / W) | 0; const c = q < sc.length - 4 ? sc[4 + q] : extra[(R() * extra.length) | 0]; const r2 = (2 + R() * 2.2) ** 2; eseeds.push({ x, y, c, r2 }); if (R() < P.sym && x !== mir(x)) eseeds.push({ x: mir(x), y, c, r2 }); }
    for (const i of cand) { const x = i % W, y = (i / W) | 0; let bd = 1e9, bc = -1; for (const e of eseeds) { const d = (x - e.x) ** 2 + (y - e.y) ** 2; if (d <= e.r2 && d < bd) { bd = d; bc = e.c; } } if (bc >= 0) color[i] = bc; }
  } else {
  const nSeedWant = Math.max(subjColors.length, Math.round(P.patches * subjColors.length));
  const sw = subjColors.map((k) => w[k]); const sws = sw.reduce((a, b) => a + b, 0);
  const seeds = [];
  let yMin = H, yMax = 0; for (const i of subjCells) { const y = (i / W) | 0; yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); }
  const pickColor = () => { let r = R() * sws, i = 0; for (; i < sw.length - 1; i++) { r -= sw[i]; if (r <= 0) break; } return subjColors[i]; };
  const colorOrder = subjColors.slice().sort(() => R() - 0.5); // thứ tự tầng ngẫu nhiên
  const placeSeed = (c) => {
    // strat: màu c thích hàng theo thứ hạng của nó; lấy mẫu có trọng số quanh hàng đó
    const rank = colorOrder.indexOf(c) / Math.max(1, colorOrder.length - 1); // 0 = đỉnh … 1 = đáy
    const prefY = yMin + (yMax - yMin) * rank;
    for (let t = 0; t < 40; t++) {
      const i = subjCells[(R() * subjCells.length) | 0]; const y = (i / W) | 0;
      const acc = (1 - P.strat) + P.strat * Math.exp(-(((y - prefY) / Math.max(2, (yMax - yMin) * 0.22)) ** 2));
      if (R() < acc) return i;
    }
    return subjCells[(R() * subjCells.length) | 0];
  };
  const addSeed = (c) => {
    const i = placeSeed(c); const x = i % W, y = (i / W) | 0;
    seeds.push({ x, y, c, w: 0.6 + 0.8 * (sw[subjColors.indexOf(c)] / (sws / sw.length)) * R() });
    if (R() < P.sym && x !== mir(x)) seeds.push({ x: mir(x), y, c, w: seeds[seeds.length - 1].w });
  };
  for (const c of subjColors) addSeed(c); // mỗi màu ≥ 1 seed
  let guard = 0; while (seeds.length < nSeedWant && guard++ < 400) addSeed(pickColor());
  if (seeds.length) {
    for (const i of subjCells) { const x = i % W, y = (i / W) | 0; let bd = 1e18, bc = seeds[0].c; for (const s of seeds) { const d = ((x - s.x) ** 2 + (y - s.y) ** 2) / s.w; if (d < bd) { bd = d; bc = s.c; } } color[i] = bc; }
  } else for (const i of subjCells) color[i] = bgColors[0];
  }
  // ---- 5. viền chủ thể
  if (outlineC >= 0) for (const i of subjCells) { const x = i % W, y = (i / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H || !subj[at(xx, yy)]) { color[i] = outlineC; break; } } }
  // ---- 6. chi tiết nhỏ (mắt / đốm) trong chủ thể, có cặp gương
  const inner = subjCells.filter((i) => color[i] !== outlineC);
  const detC = subjColors.length ? subjColors : [bgColors[0]];
  for (let d = 0; d < P.details && inner.length; d++) {
    const i = inner[(R() * inner.length) | 0]; const x = i % W, y = (i / W) | 0; const sz = R() < 0.5 ? 1 : 2; const c = detC[(R() * detC.length) | 0];
    const dc = (R() < 0.5 && outlineC >= 0) ? outlineC : c;
    const stamp = (cx) => { for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) { const xx = cx + dx, yy = y + dy; if (xx >= 0 && xx < W && yy < H && subj[at(xx, yy)] && color[at(xx, yy)] !== outlineC) color[at(xx, yy)] = dc; } };
    stamp(x); if (R() < P.detailPair) stamp(mir(x) - (sz - 1));
  }
  // ---- 7. gộp vùng nhỏ (< minReg) vào láng giềng chung biên nhiều nhất
  for (let pass = 0; pass < 4; pass++) {
    const lab = new Int32Array(N).fill(-1), sizes = [], cells = [];
    for (let i = 0; i < N; i++) if (lab[i] < 0) { const id = sizes.length; let n = 0; const q = [i], cs = []; lab[i] = id; while (q.length) { const v = q.pop(); n++; cs.push(v); const x = v % W, y = (v / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = at(xx, yy); if (lab[j] < 0 && color[j] === color[i]) { lab[j] = id; q.push(j); } } } sizes.push(n); cells.push(cs); }
    let changed = 0;
    for (let g = 0; g < sizes.length; g++) if (sizes[g] < P.minReg && !(sizes[g] >= 1 && P.minReg <= 1)) {
      const cnt = new Map();
      for (const v of cells[g]) { const x = v % W, y = (v / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = at(xx, yy); if (lab[j] !== g) cnt.set(color[j], (cnt.get(color[j]) || 0) + 1); } }
      let bc = -1, bn = 0; for (const [c, n] of cnt) if (n > bn) { bn = n; bc = c; }
      if (bc >= 0) { for (const v of cells[g]) color[v] = bc; changed++; }
    }
    if (!changed) break;
  }
  // ---- 7b. openColors: 2 hàng ĐÁY (hàng mở sẵn của Crystal Fill) chỉ được dùng tối đa openColors màu → các màu còn lại "lộ muộn" (lateShare cao)
  if (P.openColors > 0) {
    const rowsOpen = []; for (let y = H - 2; y < H; y++) for (let x = 0; x < W; x++) rowsOpen.push(at(x, y));
    const cnt = new Map(); for (const i of rowsOpen) cnt.set(color[i], (cnt.get(color[i]) || 0) + 1);
    const keep = new Set([...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, P.openColors).map((e) => e[0]));
    for (let pass = 0; pass < 3; pass++) for (const i of rowsOpen) if (!keep.has(color[i])) {
      const x = i % W, y = (i / W) | 0; let bc = -1;
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (keep.has(color[at(xx, yy)])) { bc = color[at(xx, yy)]; break; } }
      if (bc < 0) bc = [...keep][0]; color[i] = bc;
    }
  }
  // ---- 8. đánh số lại màu dùng thật (liên tục 0..K'-1)
  const used = [...new Set(color)].sort((a, b) => a - b); const map = new Map(used.map((c, i) => [c, i]));
  for (let i = 0; i < N; i++) color[i] = map.get(color[i]);
  return { W, H, K: used.length, color, params: P };
}

/* → mục BR.PICTURES: [file, W, H, 'hex …', rows, '', ''] ; hexList: danh sách màu đủ xa nhau (dùng bảng màu game) */
const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function toEntry(pic, hexList, name) {
  const pal = []; for (let i = 0; i < pic.K; i++) pal.push(hexList[i % hexList.length].replace('#', ''));
  let rows = ''; for (let i = 0; i < pic.W * pic.H; i++) rows += ALPHA[pic.color[i]];
  return [name || 'gen.png', pic.W, pic.H, pal.join(' '), rows, '', 'gen'];
}
function ascii(pic) { const ch = '.:-=+*#%@ABCDEFGH'; let s = ''; for (let y = 0; y < pic.H; y++) { for (let x = 0; x < pic.W; x++) s += ch[pic.color[y * pic.W + x] % ch.length]; s += '\n'; } return s; }

module.exports = { gen, toEntry, ascii, DEFAULT, rng };
if (require.main === module) {
  const p = JSON.parse(process.argv[2] || '{}');
  const pic = gen(p);
  const { analyze } = require('./pfeat.cjs');
  console.log(ascii(pic));
  const f = analyze({ W: pic.W, H: pic.H, color: pic.color });
  console.log(Object.entries(f).map(([k, v]) => k + '=' + (+v).toFixed(2)).join(' '));
}
