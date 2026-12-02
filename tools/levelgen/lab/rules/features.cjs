/* Đặc trưng TRANH + LAYOUT XE dùng chung cho BR (JSON gốc) và CF (layout của game) — NỘI BỘ.
 * Đầu vào chuẩn hoá:  { W, H, colors:Int[W*H] (-1 = không có ô), open:Bool[W*H] (ô mở lúc đầu), carts:[{col, stack, color, count, hidden, link, chain, lock, hammer, ice}], mech:{...} }
 * Mọi số đều tính theo cùng định nghĩa cho hai game (liền = 4 hướng) để so sánh được. */
'use strict';

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const D8 = D4.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
// L.diag: liền cả đường chéo (CF mặc định bật theo CONFIG.diagonal; BR 4 hướng)
function regionsOf(L) {
  const { W, H, colors } = L;
  const DIRS = L.diag ? D8 : D4;
  const seen = new Uint8Array(W * H);
  const regs = [];
  for (let i = 0; i < W * H; i++) {
    if (colors[i] < 0 || seen[i]) continue;
    const q = [i]; seen[i] = 1; const cells = [];
    while (q.length) {
      const c = q.pop(); cells.push(c);
      const x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of DIRS) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (!seen[j] && colors[j] === colors[i]) { seen[j] = 1; q.push(j); }
      }
    }
    regs.push({ color: colors[i], size: cells.length, cells });
  }
  return regs;
}

// Bóc lớp: mảng "mở" khi có ô mở; mảng mở xong thì ô kề nó mở (như luật loang). Trả độ sâu từng mảng.
function peel(L, regs) {
  const { W, H } = L;
  const DIRS = L.diag ? D8 : D4;
  const open = Uint8Array.from(L.open.map((v) => (v ? 1 : 0)));
  const rid = new Int32Array(W * H).fill(-1);
  regs.forEach((r, i) => r.cells.forEach((c) => { rid[c] = i; }));
  const depth = new Array(regs.length).fill(-1);
  let layer = 0;
  for (;;) {
    const sel = [];
    regs.forEach((r, i) => { if (depth[i] < 0 && r.cells.some((c) => open[c])) sel.push(i); });
    if (!sel.length) break;
    for (const i of sel) depth[i] = layer;
    for (const i of sel) for (const c of regs[i].cells) {
      const x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of DIRS) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H) open[yy * W + xx] = 1;
      }
    }
    layer++;
  }
  return { depth, layers: layer };
}

const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))] : 0; };
const mean = (a) => (a.length ? a.reduce((t, x) => t + x, 0) / a.length : 0);

function features(L) {
  const regs = regionsOf(L);
  const T = regs.reduce((t, r) => t + r.size, 0);
  const sizes = regs.map((r) => r.size);
  const byColor = {};
  for (const r of regs) byColor[r.color] = (byColor[r.color] || 0) + r.size;
  const cols = Object.keys(byColor);
  const K = cols.length;
  const share = cols.map((c) => byColor[c] / T).sort((a, b) => b - a);
  const { depth, layers } = peel(L, regs);
  const openColors = new Set();
  L.open.forEach((v, i) => { if (v && L.colors[i] >= 0) openColors.add(L.colors[i]); });
  const lateColorSet = new Set(cols.filter((c) => !openColors.has(+c)));
  const deep = regs.filter((r, i) => depth[i] >= 2).length;
  const carts = L.carts || [];
  const C = carts.length;
  const counts = carts.map((c) => c.count);
  const colIds = [...new Set(carts.map((c) => c.col))];
  const stack = {};
  for (const c of carts) stack[c.col] = Math.max(stack[c.col] || 0, c.stack + 1);
  const heads = carts.filter((c) => c.stack === 0);
  const headsUsable = heads.filter((c) => openColors.has(c.color)).length;
  const regsByColor = {};
  for (const r of regs) (regsByColor[r.color] = regsByColor[r.color] || []).push(r.size);
  // mảng khớp đúng 1 xe: cỡ mảng trùng cỡ một xe cùng màu (ghép tham lam, ước lượng nhanh)
  const cartsByColor = {};
  for (const c of carts) (cartsByColor[c.color] = cartsByColor[c.color] || []).push(c.count);
  let exact = 0;
  for (const col in regsByColor) {
    const cs = (cartsByColor[col] || []).slice();
    for (const s of regsByColor[col]) { const k = cs.indexOf(s); if (k >= 0) { exact++; cs.splice(k, 1); } }
  }
  const m = L.mech || {};
  const mechKinds = Object.keys(m).filter((k) => m[k] > 0).length;
  return {
    T, K, R: regs.length,
    meanRegion: T / Math.max(1, regs.length), medianRegion: q(sizes, 0.5),
    tiny3: sizes.filter((s) => s <= 3).length, tiny3Share: sizes.filter((s) => s <= 3).length / Math.max(1, regs.length),
    tiny8Cells: sizes.filter((s) => s <= 8).reduce((t, x) => t + x, 0) / Math.max(1, T),
    big20Cells: sizes.filter((s) => s >= 20).reduce((t, x) => t + x, 0) / Math.max(1, T),
    topColor: share[0] || 0, top2Color: (share[0] || 0) + (share[1] || 0),
    layers, meanDepth: mean(depth.filter((d) => d >= 0)), deepShare: deep / Math.max(1, regs.length),
    openCells: L.open.filter(Boolean).length, openShare: L.open.filter(Boolean).length / Math.max(1, T),
    openColors: openColors.size, lateColors: lateColorSet.size, lateColorShare: lateColorSet.size / Math.max(1, K),
    C, cols: colIds.length, avgStack: C / Math.max(1, colIds.length), maxStack: Math.max(0, ...Object.values(stack)),
    cartMean: mean(counts), cartMedian: q(counts, 0.5), cartMin: Math.min(...counts, 1e9), cartMax: Math.max(0, ...counts), cartBigShare: counts.filter((c) => c >= 20).length / Math.max(1, C),
    cartsPerRegion: C / Math.max(1, regs.length), gemsPerCart: T / Math.max(1, C), cartsPerColor: C / Math.max(1, K),
    exactShare: exact / Math.max(1, regs.length),
    heads: heads.length, headsUsable, headsUsableShare: headsUsable / Math.max(1, heads.length),
    hiddenShare: carts.filter((c) => c.hidden).length / Math.max(1, C),
    mechKinds, mech: m,
  };
}

module.exports = { regionsOf, peel, features, q, mean };
