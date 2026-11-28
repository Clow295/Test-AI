/* Đặc trưng CẤU TRÚC TRANH, độc lập cơ chế xô: dùng chung cho DyePop và Crystal Fill.
 * Đầu vào chung: {W,H,color[] (−1 = ô không tô), depth[] (lớp bóc, −1 = không bóc được), has[], diag}
 * "Lớp bóc" (peel layer): vòng 0 = mọi ô đang mở; tô hết vùng cùng màu chạm ô mở → mở ô kề → vòng 1 …
 * = số vòng phụ thuộc tối thiểu nếu xô luôn đủ gem (cận dưới độ sâu của tranh). */
'use strict';

function regionsOf(W, H, color, has, diag) {
  const N = W * H, id = new Int32Array(N).fill(-1);
  const sizes = [], rcolor = [];
  const nbr = (i) => {
    const r = (i / W) | 0, c = i % W, a = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      if (!diag && dr && dc) continue;
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < H && cc >= 0 && cc < W) a.push(rr * W + cc);
    }
    return a;
  };
  for (let i = 0; i < N; i++) {
    if (!has[i] || id[i] >= 0) continue;
    const g = sizes.length; let n = 0; const q = [i]; id[i] = g;
    while (q.length) { const x = q.pop(); n++; for (const j of nbr(x)) if (has[j] && id[j] < 0 && color[j] === color[i]) { id[j] = g; q.push(j); } }
    sizes.push(n); rcolor.push(color[i]);
  }
  return { id, sizes, rcolor };
}

function structure(P) {
  const { W, H, color, depth, has, diag } = P;
  const N = W * H;
  const tiles = [];
  for (let i = 0; i < N; i++) if (has[i]) tiles.push(i);
  const T = tiles.length;
  const colors = new Set(tiles.map((i) => color[i]));
  const K = colors.size;
  const rg = regionsOf(W, H, color, has, diag);
  const R = rg.sizes.length;
  const reachable = tiles.filter((i) => depth[i] >= 0);
  const D = reachable.length ? Math.max(...reachable.map((i) => depth[i])) + 1 : 0;
  const meanDepth = reachable.length ? reachable.reduce((s, i) => s + depth[i], 0) / reachable.length : 0;
  const layerCells = new Array(D).fill(0);
  const layerColors = Array.from({ length: D }, () => new Set());
  const colorLayers = new Map();
  for (const i of reachable) {
    const d = depth[i];
    layerCells[d]++; layerColors[d].add(color[i]);
    if (!colorLayers.has(color[i])) colorLayers.set(color[i], new Set());
    colorLayers.get(color[i]).add(d);
  }
  let pairs = 0; for (const s of colorLayers.values()) pairs += s.size; // cặp (màu, lớp)
  const sizes = rg.sizes.slice().sort((a, b) => b - a);
  const singles = sizes.filter((x) => x <= 2).length;
  // vùng bị kẹp: vùng mà mọi láng giềng khác màu (độ phân mảnh biên): chu vi / diện tích
  let perim = 0;
  for (const i of tiles) {
    const r = (i / W) | 0, c = i % W;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= H || cc < 0 || cc >= W) { perim++; continue; }
      const j = rr * W + cc;
      if (!has[j] || color[j] !== color[i]) perim++;
    }
  }
  // chia theo màu: số vùng mỗi màu
  const regPerColor = new Map();
  for (const c of rg.rcolor) regPerColor.set(c, (regPerColor.get(c) || 0) + 1);
  const maxColorShare = Math.max(...[...colors].map((c) => tiles.filter((i) => color[i] === c).length)) / T;
  return {
    T, K, R, D, meanDepth, normDepth: D > 1 ? meanDepth / (D - 1) : 0,
    layer0Share: D ? layerCells[0] / T : 0, open0Colors: D ? layerColors[0].size : 0,
    pairs, pairsPerColor: pairs / K, meanLayerColors: D ? layerColors.reduce((s, x) => s + x.size, 0) / D : 0,
    regPerColor: R / K, meanRegion: T / R, medRegion: sizes[(sizes.length / 2) | 0], maxRegionShare: sizes[0] / T,
    singleFrac: singles / R, perimRatio: perim / T, maxColorShare, deepShare: reachable.filter((i) => depth[i] >= 2).length / T,
    unreachable: T - reachable.length,
  };
}

module.exports = { regionsOf, structure };
