// BẢN SAO của tools/levelgen/lab/outline/picture-metrics.cjs (chỉ đổi đường dẫn require) — đừng sửa tay, sửa bản gốc rồi chép lại.
'use strict';
// Đo cấu trúc một tranh (không cần chạy bot). measurePicture(W, H, rowsTop, palette, {diag}) → object số.
//   rowsTop: mảng hàng TRÊN→dưới, mỗi ô là chỉ số màu (số) hoặc -1 (không ô)
//   palette: mảng '#rrggbb' (màu '#1f1f1f' = tường, DAG coi là tường)
// Chỉ số quy ước (gắn với bảng "Rule màu và tranh" của GD):
//   K          số màu có mặt (không tính tường)
//   R          số mảng (vùng liên thông cùng màu; diag=true là kề 8 hướng), R3 = mảng ≥ 3 ô
//   interleave1 = splitColorRatio  (tỉ lệ màu bị tách thành ≥ 2 mảng)      [định nghĩa đan xen #1]
//   interleave2 = 1 − maxRegShare-ish → ở đây dùng bndCellRatio (tỉ lệ ô nằm ở biên mảng) [#2]
//   strips     = olCount: mảng mỏng (dày ≤ 2) ≥ 25 ô chạm ≥ 5 mảng khác ("dải dài/outline")
//   sliceOverlap = Jaccard trung bình giữa tập màu của 2 lát ngang liền nhau (từ đáy lên): thấp = khó làm màn khó dễ hơn
//   sliceNew    = tỉ lệ màu mới (chưa xuất hiện ở các lát phía dưới) mỗi lát
//   vertShare / horzShare = tỉ lệ diện tích thuộc mảng chạy dọc / ngang (bbox cao ≥ 1.5 rộng …)
//   laneUp     = số mảng chạm đáy mà cao ≥ 60% tranh ("đường thẳng lên đỉnh")
//   mMean      = tầng (số mảng phải qua) trung bình theo diện tích, mMax = tầng sâu nhất
const RD = require('./region-dag.cjs');

function thickness(dag) {
  const { W, H, comp } = dag, N = W * H;
  const maxDt = new Int16Array(dag.regions.length);
  const dt = new Int16Array(N).fill(-1);
  const q = [];
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < N; i++) {
    if (comp[i] < 0) continue;
    const x = i % W, y = (i / W) | 0;
    let edge = false;
    for (const [dx, dy] of D4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || comp[ny * W + nx] !== comp[i]) { edge = true; break; }
    }
    if (edge) { dt[i] = 1; q.push(i); }
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of D4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (comp[j] === comp[i] && dt[j] < 0) { dt[j] = dt[i] + 1; q.push(j); }
    }
  }
  for (let i = 0; i < N; i++) if (comp[i] >= 0 && dt[i] > maxDt[comp[i]]) maxDt[comp[i]] = dt[i];
  return maxDt;
}

function measurePicture(W, H, rowsTop, palette, opts) {
  opts = opts || {};
  const colors = new Int8Array(W * H).fill(-1);
  for (let yt = 0; yt < H; yt++) for (let x = 0; x < W; x++) colors[(H - 1 - yt) * W + x] = rowsTop[yt][x];
  const layout = { W, H, colors, palette, openRows: 2, diagonal: opts.diag !== false };
  const dag = RD.analyzeRegionDAG(layout, Object.assign({ locks: 'pure' }, opts.dag || {}));
  const R = dag.regions, m = dag.metrics;
  const mt = thickness(dag);
  const wallIdx = palette.findIndex((c) => String(c).toLowerCase() === '#1f1f1f');
  // ---- chỉ số cơ bản
  const area = m.area;
  const R3 = R.filter((r) => r.size >= 3).length;
  const sizes = R.map((r) => r.size).sort((a, b) => a - b);
  const maxReg = sizes.length ? sizes[sizes.length - 1] : 0;
  // ---- kề cùng màu / hub / dải dài
  let sameNb3Cells = 0, maxSameNb = 0, maxDeg = 0, hubId = -1, strips = 0, stripCells = 0, degSum = 0;
  for (const rg of R) {
    const byColor = new Map();
    for (const q of rg.adj) byColor.set(R[q].color, (byColor.get(R[q].color) || 0) + 1);
    let mx = 0; for (const v of byColor.values()) if (v > mx) mx = v;
    if (mx > maxSameNb) maxSameNb = mx;
    if (mx >= 3) sameNb3Cells += rg.size;
    degSum += rg.adj.length;
    if (rg.adj.length > maxDeg) { maxDeg = rg.adj.length; hubId = rg.id; }
    if (rg.size >= 25 && mt[rg.id] <= 2 && rg.adj.length >= 5) { strips++; stripCells += rg.size; }
  }
  const hub = hubId >= 0 ? R[hubId] : null;
  // ---- chiều đi + đường thẳng lên đỉnh + tầng M
  let vert = 0, horz = 0, laneUp = 0, laneUpCells = 0, mSum = 0, mMax = 0;
  for (const rg of R) {
    const bw = rg.maxX - rg.minX + 1, bh = rg.maxY - rg.minY + 1;
    if (bh >= 4 && bh >= 1.5 * bw) vert += rg.size;
    else if (bw >= 4 && bw >= 1.5 * bh) horz += rg.size;
    if (rg.minY === 0 && bh >= 0.6 * H) { laneUp++; laneUpCells += rg.size; }
    mSum += rg.size * (rg.layer || 0);
    if ((rg.layer || 0) > mMax) mMax = rg.layer || 0;
  }
  // ---- lát cắt ngang từ đáy lên
  const hb = Math.max(2, Math.round(H / 10));
  const bands = [];
  for (let y0 = 0; y0 < H; y0 += hb) {
    const set = new Set();
    for (let y = y0; y < Math.min(H, y0 + hb); y++) for (let x = 0; x < W; x++) { const c = colors[y * W + x]; if (c >= 0 && c !== wallIdx) set.add(c); }
    bands.push(set);
  }
  let jac = 0, nw = 0, nb = 0; const seen = new Set(bands[0] || []);
  for (let b = 1; b < bands.length; b++) {
    const A = bands[b - 1], B = bands[b];
    if (!B.size) continue;
    let inter = 0; for (const c of B) if (A.has(c)) inter++;
    const uni = A.size + B.size - inter;
    jac += uni ? inter / uni : 1;
    let fresh = 0; for (const c of B) if (!seen.has(c)) fresh++;
    nw += fresh / B.size; nb++;
    for (const c of B) seen.add(c);
  }
  const bot = bands[0] ? bands[0].size : 0;
  const w1 = m.waveWidths && m.waveWidths[1] != null ? m.waveWidths[1] : 0;
  const r4 = RD.analyzeRegionDAG(Object.assign({}, layout, { diagonal: false }), { locks: 'pure' });
  return {
    W, H, area, K: m.K, R: m.R, R3, R4dir: r4.metrics.R,
    meanReg: +m.meanReg.toFixed(2), medReg: sizes.length ? sizes[sizes.length >> 1] : 0, maxRegShare: area ? +(maxReg / area).toFixed(3) : 0,
    big25Share: m.big25Share, tiny5Share: m.tiny5Share,
    interleave1: m.splitColorRatio, interleave2: m.bndCellRatio, bndRatio: m.bndRatio,
    strips, stripShare: area ? +(stripCells / area).toFixed(3) : 0,
    sameNb3CellShare: area ? +(sameNb3Cells / area).toFixed(3) : 0, maxSameNb, maxDeg, meanDeg: R.length ? +(degSum / R.length).toFixed(2) : 0,
    hubShare: hub && area ? +(hub.size / area).toFixed(3) : 0, hubUnlock: hub ? hub.unlockRegions : 0,
    w1Share: m.R ? +(w1 / m.R).toFixed(3) : 0, regL0Share: m.regL0Share, Lmax: m.maxRegLayer, mMean: area ? +(mSum / area).toFixed(2) : 0, mMax,
    sliceOverlap: nb ? +(jac / nb).toFixed(3) : 1, sliceNew: nb ? +(nw / nb).toFixed(3) : 0, bottomColorShare: m.K ? +(bot / m.K).toFixed(3) : 0,
    vertShare: area ? +(vert / area).toFixed(3) : 0, horzShare: area ? +(horz / area).toFixed(3) : 0, laneUp, laneUpShare: area ? +(laneUpCells / area).toFixed(3) : 0,
    cls: dag.cls, wallCells: m.wallCells || 0,
  };
}

const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function fromLevelJson(j) {
  const p = j.picture;
  const rows = p.rows.map((s) => Array.from(s).map((ch) => { const k = ALPHA.indexOf(ch); return k >= 0 && k < p.colors.length ? k : -1; }));
  return measurePicture(p.w, p.h, rows, p.colors);
}
module.exports = { measurePicture, fromLevelJson, ALPHA };
