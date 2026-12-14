'use strict';
/**
 * v4-region-dag.cjs — Region-DAG 8 hướng + Art Lint + Despeckle ≤ 4 cho Level Studio (LevelGen v4 / RAGW-CG).
 *
 * Dưới luật live spillAny = false (js/config.js), nguyên tử thật là VÙNG liên thông 8 hướng cùng màu, KHÔNG phải "màu".
 * - Vật lý khớp js/rules.js: mở openRows hàng đáy (y=0 ở đáy), mở biên 4 hướng (applyCells), loang cùng màu 8 hướng (diagonal),
 *   tường (#1f1f1f / prefilledBlack) truyền sóng từ dưới lên (spreadWalls), băng/pháo (ices/blasters) khoá ô ở chế độ locks:'board'.
 * - Thuần hàm & tất định 100%: không đọc đồng hồ, không Math.random, không hardcode số màn.
 */

const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const NB4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const NB8 = NB4.concat([[-1, -1], [1, -1], [-1, 1], [1, 1]]);
const CLASSES = ['L1_Big_Shallow', 'L2_Big_Layered', 'L3_HighK_Strata', 'L4_Balanced_Core', 'L5_Interleaved', 'L6_Fragmented'];

/** Ngưỡng chống lạm dụng Tô trước chấm lẻ (Painted Prefill): giữ 100% chủ thể tranh, không tô tràn map. */
const PREFILL_SPECKLE_DEFAULTS = Object.freeze({
  maxSize: 4,         // cỡ chấm đơn lẻ tối đa (1–4 ô)
  maxShare: 0.05,     // trần mặc định 5% diện tích tranh
  hardMaxShare: 0.08, // trần cứng tuyệt đối 8% — vượt ngưỡng này phải vẽ lại thay vì tô sẵn
  maxCellsCap: 48,    // trần số ô tuyệt đối trên 1 màn (dù tranh lớn 32×32 cũng không quá 48 ô)
  warnShare: 0.05,    // từ >5% bắt đầu cảnh báo
});

/** Hạng cỡ vùng T0–T4 (PLAN v1.1): T0 1–5 · T1 6–18 · T2 19–42 · T3 43–80 · T4 > 80. */
function sizeClassOf(s) {
  return s <= 5 ? 'T0' : s <= 18 ? 'T1' : s <= 42 ? 'T2' : s <= 80 ? 'T3' : 'T4';
}

function wallColorOf(layout) {
  if (layout && layout.wallColor != null) return layout.wallColor;
  const pal = (layout && layout.palette) || [];
  for (let i = 0; i < pal.length; i++) {
    if (String(pal[i] || '').replace('#', '').toLowerCase() === '1f1f1f') return i;
  }
  return -1;
}

/** Chuyển entry của js/pictures.js ([file, W, H, paletteStr, rowsStr, ...]) + prefill tuỳ chọn sang layout nội bộ (y=0 ở đáy). */
function entryToLayout(entry, prefill) {
  const [name, W, H, palStr, rowsStr] = entry;
  const palette = String(palStr || '').split(' ').filter(Boolean).map((h) => (h.startsWith('#') ? h : '#' + h));
  const N = W * H;
  const colors = new Int8Array(N).fill(-1);
  for (let yTop = 0; yTop < H; yTop++) {
    const yBot = H - 1 - yTop;
    for (let x = 0; x < W; x++) {
      const ch = rowsStr[yTop * W + x];
      const ci = ch ? ALPHA.indexOf(ch) : -1;
      colors[yBot * W + x] = ci >= 0 && ci < palette.length ? ci : -1;
    }
  }
  const prefilledBlack = [];
  const prefilledPaint = [];
  if (prefill && Array.isArray(prefill.cells)) {
    const topDown = prefill.bottomUp !== true;
    const rawPaint = Array.isArray(prefill.paint) ? prefill.paint : null;
    for (let k = 0; k < prefill.cells.length; k++) {
      const i = prefill.cells[k];
      if (Number.isInteger(i) && i >= 0 && i < N) {
        prefilledBlack.push(topDown ? ((H - 1 - Math.floor(i / W)) * W + (i % W)) : i);
        if (rawPaint) {
          const pc = rawPaint[k];
          prefilledPaint.push(Number.isInteger(pc) && pc >= 0 && pc < palette.length ? pc : -1);
        }
      }
    }
  }
  const out = { name, W, H, colors, palette, openRows: 2, diagonal: true, ices: [], blasters: [], prefilledBlack };
  if (prefilledPaint.length === prefilledBlack.length && prefilledPaint.some((c) => c >= 0)) out.prefilledPaint = prefilledPaint;
  return out;
}

/** Gắn nhãn vùng liên thông (8 hướng nếu diag). Bỏ ô trống (<0), màu tường (wallColor), và mặt nạ tường (wallMask). */
function labelRegions(W, H, colors, wallColor, diag, wallMask) {
  const N = W * H;
  const comp = new Int32Array(N).fill(-1);
  const regions = [];
  const stack = new Int32Array(N);
  const dirs = diag ? NB8 : NB4;
  for (let i = 0; i < N; i++) {
    const c = colors[i];
    if (c < 0 || c === wallColor || (wallMask && wallMask[i]) || comp[i] >= 0) continue;
    const id = regions.length;
    const cells = [];
    let top = 0;
    comp[i] = id;
    stack[top++] = i;
    while (top > 0) {
      const u = stack[--top];
      cells.push(u);
      const ux = u % W;
      const uy = (u / W) | 0;
      for (let d = 0; d < dirs.length; d++) {
        const nx = ux + dirs[d][0];
        const ny = uy + dirs[d][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const v = ny * W + nx;
        if (comp[v] < 0 && !(wallMask && wallMask[v]) && colors[v] === c) {
          comp[v] = id;
          stack[top++] = v;
        }
      }
    }
    cells.sort((a, b) => a - b);
    regions.push({ id, color: c, size: cells.length, cells });
  }
  return { comp, regions };
}

/**
 * Phân tích Region-DAG của layout.
 * opts: { locks: 'board' (mặc định) | 'pure', diag, openRows, initOpen }.
 */
function analyzeRegionDAG(layout, opts) {
  opts = opts || {};
  const W = layout.W;
  const H = layout.H;
  const N = W * H;
  const colors = layout.colors;
  const diag = opts.diag != null ? !!opts.diag : layout.diagonal !== false;
  const openRows = Math.min(H, opts.openRows || layout.openRows || 2);
  const wallColor = wallColorOf(layout);
  const useLocks = (opts.locks || 'board') === 'board';

  const lock = new Uint8Array(N);
  if (useLocks) {
    for (const ic of layout.ices || []) for (const i of ic.cells || []) if (i >= 0 && i < N) lock[i] = 1;
    for (const bl of layout.blasters || []) for (const i of bl.cells || []) if (i >= 0 && i < N) lock[i] = 2;
  }
  const wall = new Uint8Array(N);
  for (const i of layout.prefilledBlack || []) if (i >= 0 && i < N) wall[i] = 1;
  if (wallColor >= 0) for (let i = 0; i < N; i++) if (colors[i] === wallColor) wall[i] = 1;

  const { comp, regions } = labelRegions(W, H, colors, wallColor, diag, wall);
  const R = regions.length;

  const open = new Uint8Array(N);
  const filled = new Uint8Array(N);
  const spread = new Uint8Array(N);
  if (opts.initOpen) {
    for (const i of opts.initOpen) if (i >= 0 && i < N) open[i] = 1;
  } else {
    for (let i = 0; i < openRows * W; i++) open[i] = 1;
  }
  for (let i = 0; i < N; i++) if (wall[i]) filled[i] = 1;

  const openCell = (j) => { if (j >= 0 && j < N) open[j] = 1; };
  const spreadWalls = () => {
    let guard = 0;
    for (;;) {
      let hit = false;
      for (let i = 0; i < N; i++) {
        if (!wall[i] || spread[i]) continue;
        if (i >= W && !open[i - W]) continue;
        spread[i] = 1;
        hit = true;
        const x = i % W;
        openCell(i);
        if (x > 0) openCell(i - 1);
        if (x + 1 < W) openCell(i + 1);
        if (i + W < N) openCell(i + W);
      }
      if (!hit || ++guard > N) break;
    }
  };
  spreadWalls();

  const layer = new Int16Array(R).fill(-1);
  const isOpenRegion = (r) => {
    const cs = regions[r].cells;
    for (let k = 0; k < cs.length; k++) {
      const i = cs[k];
      if (open[i] && !filled[i] && !lock[i]) return true;
    }
    return false;
  };
  let cur = [];
  for (let r = 0; r < R; r++) if (isOpenRegion(r)) { layer[r] = 0; cur.push(r); }
  let maxLayer = cur.length ? 0 : -1;
  for (let L = 0; cur.length && L < N; L++) {
    for (const r of cur) {
      for (const i of regions[r].cells) {
        if (lock[i]) continue;
        filled[i] = 1;
        open[i] = 1;
        const x = i % W;
        if (x > 0) openCell(i - 1);
        if (x + 1 < W) openCell(i + 1);
        if (i >= W) openCell(i - W);
        if (i + W < N) openCell(i + W);
      }
    }
    spreadWalls();
    const next = [];
    for (let r = 0; r < R; r++) if (layer[r] < 0 && isOpenRegion(r)) { layer[r] = L + 1; next.push(r); }
    if (next.length) maxLayer = L + 1;
    cur = next;
  }

  const adjSet = Array.from({ length: R }, () => new Set());
  let bndCells = 0;
  let activeCells = 0;
  let edgesAll = 0;
  let edgesBi = 0;
  for (let i = 0; i < N; i++) {
    const a = comp[i];
    if (a < 0) continue;
    activeCells++;
    const x = i % W;
    const y = (i / W) | 0;
    let isB = false;
    for (let d = 0; d < 4; d++) {
      const nx = x + NB4[d][0];
      const ny = y + NB4[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (colors[j] !== colors[i]) isB = true;
      const b = comp[j];
      if (b >= 0 && b !== a) { adjSet[a].add(b); adjSet[b].add(a); }
      if (b >= 0 && (d === 1 || d === 3)) { edgesAll++; if (b !== a) edgesBi++; }
    }
    if (isB) bndCells++;
  }
  const adj4 = adjSet.map((s) => Array.from(s).sort((p, q) => p - q));

  const P = Math.max((layout.palette && layout.palette.length) || 0, 1);
  const colorLayer = new Int16Array(P).fill(-1);
  const colorRegions = new Int32Array(P);
  const colorArea = new Int32Array(P);
  for (const rg of regions) {
    if (rg.color >= 0 && rg.color < P) {
      colorRegions[rg.color]++;
      colorArea[rg.color] += rg.size;
      if (layer[rg.id] >= 0 && (colorLayer[rg.color] < 0 || layer[rg.id] < colorLayer[rg.color])) {
        colorLayer[rg.color] = layer[rg.id];
      }
    }
  }

  let areaTotal = 0;
  for (const rg of regions) {
    const r = rg.id;
    rg.layer = layer[r];
    rg.sizeClass = sizeClassOf(rg.size);
    rg.adj = adj4[r];
    rg.parents = layer[r] > 0 ? adj4[r].filter((q) => layer[q] === layer[r] - 1) : [];
    rg.unlocks = layer[r] >= 0 ? adj4[r].filter((q) => layer[q] === layer[r] + 1) : [];
    const newCols = new Set();
    for (const q of rg.unlocks) if (colorLayer[regions[q].color] === layer[r] + 1) newCols.add(regions[q].color);
    rg.unlockNewColors = newCols.size;
    rg.unlockRegions = rg.unlocks.length;
    rg.isAnchor = layer[r] === 0;
    let sy = 0, sx = 0, minY = H, maxY = -1, minX = W, maxX = -1;
    for (const i of rg.cells) {
      const x = i % W;
      const y = (i / W) | 0;
      sy += y; sx += x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    rg.centroidY = sy / rg.size;
    rg.centroidX = sx / rg.size;
    rg.minY = minY; rg.maxY = maxY; rg.minX = minX; rg.maxX = maxX;
    areaTotal += rg.size;
  }

  const colorsPresent = [];
  for (let c = 0; c < P; c++) if (colorRegions[c] > 0) colorsPresent.push(c);
  const K = colorsPresent.length;
  const waveWidths = [];
  const waveAreas = [];
  for (let L = 0; L <= maxLayer; L++) { waveWidths.push(0); waveAreas.push(0); }
  for (const rg of regions) if (rg.layer >= 0) { waveWidths[rg.layer]++; waveAreas[rg.layer] += rg.size; }
  let minCutWave = -1;
  let minCutWidth = null;
  for (let L = 1; L < maxLayer; L++) {
    if (minCutWidth == null || waveWidths[L] < minCutWidth) { minCutWidth = waveWidths[L]; minCutWave = L; }
  }

  const sizes = regions.map((r) => r.size);
  let big25Area = 0, tiny5Count = 0, tiny5Area = 0, speckle4Count = 0, speckle4Cells = 0, lockedRegions = 0;
  for (const s of sizes) {
    if (s >= 25) big25Area += s;
    if (s <= 5) { tiny5Count++; tiny5Area += s; }
    if (s <= 4) { speckle4Count++; speckle4Cells += s; }
  }
  for (const rg of regions) if (rg.layer < 0) lockedRegions++;
  const splitColors = colorsPresent.filter((c) => colorRegions[c] >= 2).length;
  const regL0 = regions.filter((r) => r.layer === 0).length;
  let wallCells = 0;
  for (let i = 0; i < N; i++) if (wall[i]) wallCells++;
  const prefillSeen = new Set();
  for (const i of layout.prefilledBlack || []) {
    if (Number.isInteger(i) && i >= 0 && i < N && colors[i] >= 0 && colors[i] !== wallColor) prefillSeen.add(i);
  }
  const prefillCells = prefillSeen.size;
  const totalPlayableWithPrefill = areaTotal + prefillCells;
  const prefillShare = totalPlayableWithPrefill ? +(prefillCells / totalPlayableWithPrefill).toFixed(4) : 0;
  const speckle4AreaShare = totalPlayableWithPrefill ? +(speckle4Cells / totalPlayableWithPrefill).toFixed(4) : 0;

  const metrics = {
    R, K, RperK: K ? +(R / K).toFixed(3) : 0, meanReg: R ? +(areaTotal / R).toFixed(2) : 0, area: areaTotal,
    maxRegLayer: maxLayer, regL0Share: R ? +(regL0 / R).toFixed(4) : 0, areaL0Share: areaTotal ? +(waveAreas[0] / areaTotal).toFixed(4) : 0,
    waveWidths, waveAreas, minCutWave, minCutWidth,
    big25Share: areaTotal ? +(big25Area / areaTotal).toFixed(4) : 0,
    tiny5Count, tiny5Share: R ? +(tiny5Count / R).toFixed(4) : 0, tiny5AreaShare: areaTotal ? +(tiny5Area / areaTotal).toFixed(4) : 0,
    speckle4Count, speckle4Cells, speckle4AreaShare,
    prefillCells, prefillShare,
    bndRatio: edgesAll ? +(edgesBi / edgesAll).toFixed(4) : 0,
    bndCellRatio: activeCells ? +(bndCells / activeCells).toFixed(4) : 0,
    splitColorRatio: K ? +(splitColors / K).toFixed(4) : 0,
    lockedRegions, wallCells,
    maxRegionSize: sizes.length ? Math.max(...sizes) : 0,
    minRegionSize: sizes.length ? Math.min(...sizes) : 0,
  };
  metrics.speckleFlag = metrics.tiny5Share >= 0.25 && metrics.big25Share >= 0.85;
  const cls = classifyPictureLayout(metrics);
  return {
    W, H, diag, openRows, mode: useLocks ? 'board' : 'pure', wallColor,
    regions, comp, adj4, layer, colorLayer, colorRegions, colorArea, colorsPresent,
    metrics, cls: cls.cls, hasSpeckles: cls.hasSpeckles,
  };
}

/** 6 lớp hình học loại trừ nhau (EXP2) + cờ hasSpeckles. */
function classifyPictureLayout(m) {
  const hasSpeckles = m.tiny5Share >= 0.25 && m.big25Share >= 0.85;
  let cls;
  if (m.R >= 45 || m.meanReg < 17 || m.big25Share < 0.70 || (m.tiny5Share >= 0.50 && m.big25Share < 0.85)) cls = 'L6_Fragmented';
  else if (m.splitColorRatio >= 0.55 && (m.RperK >= 3.2 || m.bndRatio >= 0.34)) cls = 'L5_Interleaved';
  else if (m.K >= 9 && m.maxRegLayer >= 3 && m.regL0Share <= 0.35 && m.big25Share >= 0.75) cls = 'L3_HighK_Strata';
  else if (m.big25Share >= 0.84 && m.RperK <= 2.7 && m.maxRegLayer >= 3 && m.regL0Share <= 0.40) cls = 'L2_Big_Layered';
  else if (m.big25Share >= 0.78 && (m.maxRegLayer <= 2 || m.regL0Share > 0.40)) cls = 'L1_Big_Shallow';
  else cls = 'L4_Balanced_Core';
  return { cls, hasSpeckles };
}

const RECOMMENDED_TIERS = {
  L1_Big_Shallow: ['easy', 'normal'],
  L2_Big_Layered: ['easy', 'normal', 'hard'],
  L3_HighK_Strata: ['normal', 'hard', 'super'],
  L4_Balanced_Core: ['normal', 'hard'],
  L5_Interleaved: ['hard', 'super'],
  L6_Fragmented: [],
};

/** Khuyên số cột tối ưu theo EXP2 + benchmark thật: mặc định 3 cột để giữ áp lực bẫy; chỉ mở 4 cột ở Super Hard trên L3_HighK_Strata dày màu (K ≥ 11, L0 ≤ 25%). */
function recommendedColsFor(dag, tier) {
  const m = dag.metrics;
  if (tier === 'super' && m.K >= 11 && dag.cls === 'L3_HighK_Strata' && m.regL0Share <= 0.25) return 4;
  return 3;
}

/**
 * Art Lint: chấm hình học tranh + đề xuất bậc độ khó, số cột, chế độ phân xe (Exact/Adaptive),
 * cảnh báo chống lạm dụng tô trước (> 5–8%) và đề xuất Tô trước chấm lẻ giữ màu gốc (thay cho Despeckle phá chủ thể).
 */
function lintPicture(layout, tier, dagIn) {
  const dag = dagIn || analyzeRegionDAG(layout, { locks: 'pure' });
  const m = dag.metrics;
  const cls = dag.cls;
  const recTiers = RECOMMENDED_TIERS[cls] || ['normal'];
  const recCols = recommendedColsFor(dag, tier || 'normal');
  const recMode = (tier === 'hard' || tier === 'super') ? 'adaptive' : 'exact';
  const warnings = [];
  let status = 'ok';
  const pfPct = +(m.prefillShare * 100).toFixed(2);
  const spPct = +(m.speckle4AreaShare * 100).toFixed(2);

  // Kiểm tra chống lạm dụng tô trước quá nhiều ô
  if (m.prefillShare > PREFILL_SPECKLE_DEFAULTS.hardMaxShare) {
    status = 'warn_over_prefill';
    warnings.push(`Đang tô trước ${m.prefillCells} ô (${pfPct}% > trần cứng ${Math.round(PREFILL_SPECKLE_DEFAULTS.hardMaxShare * 100)}%) — lạm dụng tô trước sẽ làm loãng trải nghiệm, nên giảm bớt hoặc vẽ lại mảng lớn.`);
  } else if (m.prefillShare > PREFILL_SPECKLE_DEFAULTS.warnShare) {
    warnings.push(`Đang tô trước ${m.prefillCells} ô (${pfPct}% — sát ngưỡng an toàn 5%), hạn chế tô thêm ô mới.`);
  }

  if (cls === 'L6_Fragmented') {
    if (m.speckle4Count >= 4 && m.big25Share >= 0.55 && m.speckle4AreaShare <= PREFILL_SPECKLE_DEFAULTS.hardMaxShare) {
      if (status === 'ok') status = 'warn_speckle';
      warnings.push(`Tranh L6 có ${m.speckle4Count} chấm lẻ ≤ 4 ô (${m.speckle4Cells} ô = ${spPct}%, R=${m.R}) — nên dùng "Tô trước chấm lẻ giữ màu gốc (trần ≤ 5%)" để giữ nguyên chủ thể tranh.`);
    } else if (m.speckle4Count >= 4 && m.speckle4AreaShare > PREFILL_SPECKLE_DEFAULTS.hardMaxShare) {
      status = 'reject_redraw';
      warnings.push(`Tranh quá vụn L6_Fragmented (${m.speckle4Count} chấm lẻ = ${m.speckle4Cells} ô = ${spPct}% > trần an toàn 5–8%) — không nên lạm dụng tô trước, khuyên vẽ lại mảng lớn.`);
    } else {
      status = 'reject_redraw';
      warnings.push(`Tranh quá vụn L6_Fragmented (R=${m.R}, meanReg=${m.meanReg}, big25=${Math.round(m.big25Share * 100)}%) — không cứu được trong trần tô trước ≤ 5%, nên vẽ lại mảng lớn.`);
    }
  } else if (dag.hasSpeckles || m.speckle4Count >= 6) {
    if (status === 'ok') status = 'warn_speckle';
    warnings.push(`Phát hiện ${m.speckle4Count} chấm lẻ ≤ 4 ô (${m.speckle4Cells} ô = ${spPct}%) — khuyên "Tô trước chấm lẻ giữ màu gốc" (giới hạn ≤ 5% map, 0 đổi pixel tranh).`);
  }

  if (tier && !recTiers.includes(tier) && cls !== 'L6_Fragmented') {
    if (status === 'ok') status = 'warn_tier';
    if (cls === 'L1_Big_Shallow' && (tier === 'hard' || tier === 'super')) {
      warnings.push(`Tranh nông L1_Big_Shallow (Lmax=${m.maxRegLayer}, L0=${Math.round(m.regL0Share * 100)}%) khó tạo bẫy Δ_bait cho bậc ${tier} (trần D★ thấp) — nên đổi sang L3_HighK_Strata hoặc L2_Big_Layered.`);
    } else if (cls === 'L5_Interleaved' && (tier === 'easy' || tier === 'normal')) {
      warnings.push(`Tranh xen kẽ L5_Interleaved (R/K=${m.RperK}) có sàn độ khó D★ ≥ 0.13 dưới spillAny=false — chỉ hợp Hard/Super.`);
    } else if (cls === 'L2_Big_Layered' && tier === 'super' && m.K <= 9) {
      warnings.push('Tranh L2 với K ≤ 9 ở bậc Super: bắt buộc khoá 3 cột (4 cột sẽ tụt độ khó).');
    } else {
      warnings.push(`Layout ${cls} phù hợp nhất cho: ${recTiers.join(', ')}.`);
    }
  }

  return {
    layoutClass: cls,
    hasSpeckles: dag.hasSpeckles,
    speckleCount: m.speckle4Count,
    speckleCells: m.speckle4Cells,
    speckleAreaShare: m.speckle4AreaShare,
    prefillCells: m.prefillCells,
    prefillShare: m.prefillShare,
    status,
    recommendedTiers: recTiers,
    recommendedCols: recCols,
    recommendedMode: recMode,
    warnings,
    metrics: m,
  };
}

/**
 * Lập kế hoạch Tô trước chấm lẻ giữ đúng màu gốc (Capped Painted Prefill) — KHÔNG sửa 1 pixel nào của tranh gốc!
 *
 * Nguyên tắc chống lạm dụng:
 *  - Trần mặc định maxShare = 5% diện tích tranh (kẹp cứng trong [1%, 8%]) và maxCellsCap ≤ 48 ô (gồm cả ô tô trước cũ).
 *  - Ưu tiên tham lam tối đa hiệu quả / mỗi ô tô trước:
 *      1) Chấm nhỏ nhất trước (1 → 2 → 3 → 4 ô): bỏ nhiều vùng rác nhất với ít ô nhất.
 *      2) Ưu tiên chấm ở phía trên 2 hàng mở đầu (minY >= openRows) để giữ 2 hàng đáy tương tác nguyên vẹn đầu màn.
 *      3) Bỏ qua ô nằm dưới băng/máy hút (blockedCells, chỉ số top-down) & không xoá sạch màu đang gắn Máy hút (blasterColors).
 *  - Giữ nguyên paint cũ của các ô đã tô trước; các chấm mới được gắn paint = màu gốc của ô (paintOriginal=true) nên chủ thể tranh 100% nguyên vẹn!
 */
function planSmartPrefillSpeckles(entry, opts) {
  opts = opts || {};
  const maxSize = Math.max(1, Math.min(4, Math.round(Number(opts.maxSize != null ? opts.maxSize : PREFILL_SPECKLE_DEFAULTS.maxSize) || 4)));
  const rawMaxShare = Number(opts.maxShare != null ? opts.maxShare : PREFILL_SPECKLE_DEFAULTS.maxShare);
  const maxShare = Math.max(0.01, Math.min(PREFILL_SPECKLE_DEFAULTS.hardMaxShare, Number.isFinite(rawMaxShare) ? rawMaxShare : PREFILL_SPECKLE_DEFAULTS.maxShare));
  const paintOriginal = opts.paintOriginal !== false;
  const openRows = Math.max(1, Math.round(Number(opts.openRows || 2)));
  const existing = opts.prefill && Array.isArray(opts.prefill.cells) ? opts.prefill : null;

  const layBefore = entryToLayout(entry, existing);
  const W = layBefore.W;
  const H = layBefore.H;
  const N = W * H;
  const wallColor = wallColorOf(layBefore);
  const beforeDag = analyzeRegionDAG(layBefore, { locks: 'pure', openRows });
  const beforeLint = lintPicture(layBefore, opts.tier, beforeDag);

  // Giữ toàn bộ ô tô trước hiện có cùng màu paint cũ (chỉ số top-down, chuẩn project.json)
  const paintByTop = new Map();
  if (existing) {
    const topDown = existing.bottomUp !== true;
    const rawPaint = Array.isArray(existing.paint) ? existing.paint : null;
    for (let k = 0; k < existing.cells.length; k++) {
      const i = existing.cells[k];
      if (!Number.isInteger(i) || i < 0 || i >= N) continue;
      const iTop = topDown ? i : ((H - 1 - Math.floor(i / W)) * W + (i % W));
      if (!paintByTop.has(iTop)) {
        const pc = rawPaint && Number.isInteger(rawPaint[k]) ? rawPaint[k] : -1;
        paintByTop.set(iTop, pc);
      }
    }
  }
  const existingCount = paintByTop.size;

  // Tổng số ô chơi được của tranh (không tính ô trống và tường màu #1F1F1F)
  let totalPlayable = 0;
  for (let i = 0; i < N; i++) if (layBefore.colors[i] >= 0 && layBefore.colors[i] !== wallColor) totalPlayable++;

  const rawMaxCells = opts.maxCells != null ? Math.round(Number(opts.maxCells)) : PREFILL_SPECKLE_DEFAULTS.maxCellsCap;
  const maxCellsCap = Math.max(1, Math.min(PREFILL_SPECKLE_DEFAULTS.maxCellsCap, Number.isFinite(rawMaxCells) ? rawMaxCells : PREFILL_SPECKLE_DEFAULTS.maxCellsCap));
  const budgetCells = Math.max(0, Math.min(maxCellsCap, Math.floor(totalPlayable * maxShare), Math.max(0, totalPlayable - 1)));
  const overBudgetExisting = existingCount > budgetCells;

  // Tập ô bị chướng ngại khoá (blockedCells: top-down từ publishedPrefills[n].blocked)
  const blockedTop = new Set();
  if (Array.isArray(opts.blockedCells)) {
    const blockedTopDown = opts.blockedBottomUp !== true;
    for (const i of opts.blockedCells) {
      if (!Number.isInteger(i) || i < 0 || i >= N) continue;
      blockedTop.add(blockedTopDown ? i : ((H - 1 - Math.floor(i / W)) * W + (i % W)));
    }
  }
  const blasterColors = new Set(Array.isArray(opts.blasterColors) ? opts.blasterColors : []);
  const colorRem = Int32Array.from(beforeDag.colorArea);

  const candidates = [];
  let skippedByBlockedRegions = 0;
  let skippedByBlasterRegions = 0;
  let candidateCells = 0;

  for (const rg of beforeDag.regions) {
    if (rg.size > maxSize) continue;
    let hitsBlocked = false;
    const topCells = [];
    for (const iBot of rg.cells) {
      const x = iBot % W;
      const yBot = (iBot / W) | 0;
      const iTop = (H - 1 - yBot) * W + x;
      if (blockedTop.has(iTop)) { hitsBlocked = true; break; }
      topCells.push(iTop);
    }
    if (hitsBlocked) { skippedByBlockedRegions++; continue; }
    candidates.push({ rg, topCells, inOpenRows: rg.minY < openRows ? 1 : 0 });
    candidateCells += rg.size;
  }

  // Sắp tham lam: chấm nhỏ nhất trước (1 → 2 → 3 → 4), rồi ngoài 2 hàng mở đầu trước, rồi id tăng dần
  candidates.sort((a, b) => a.rg.size - b.rg.size || a.inOpenRows - b.inOpenRows || a.rg.id - b.rg.id);

  let addedRegions = 0;
  let addedCells = 0;
  let skippedByCapRegions = 0;
  let skippedByCapCells = 0;
  const addedBySize = { 1: 0, 2: 0, 3: 0, 4: 0 };

  for (const cand of candidates) {
    const { rg, topCells } = cand;
    if (blasterColors.has(rg.color) && colorRem[rg.color] - rg.size <= 0) {
      skippedByBlasterRegions++;
      continue;
    }
    if (paintByTop.size + rg.size > budgetCells) {
      skippedByCapRegions++;
      skippedByCapCells += rg.size;
      continue;
    }
    for (const iTop of topCells) paintByTop.set(iTop, paintOriginal ? rg.color : -1);
    colorRem[rg.color] -= rg.size;
    addedRegions++;
    addedCells += rg.size;
    if (addedBySize[rg.size] != null) addedBySize[rg.size]++;
  }

  const cells = Array.from(paintByTop.keys()).sort((a, b) => a - b);
  const paint = cells.map((iTop) => paintByTop.get(iTop));
  const hasAnyPaint = paint.some((c) => c >= 0);
  const prefillOut = hasAnyPaint ? { cells, paint } : { cells };

  const layAfter = entryToLayout(entry, prefillOut);
  const afterDag = analyzeRegionDAG(layAfter, { locks: 'pure', openRows });
  const afterLint = lintPicture(layAfter, opts.tier, afterDag);

  const totalPrefillCells = cells.length;
  const totalPrefillShare = totalPlayable ? +(totalPrefillCells / totalPlayable).toFixed(4) : 0;
  const candidateShare = totalPlayable ? +(candidateCells / totalPlayable).toFixed(4) : 0;
  const capExceeded = skippedByCapRegions > 0 || overBudgetExisting;

  let verdict = 'clean';
  if (candidates.length === 0 && skippedByBlockedRegions === 0) {
    verdict = afterLint.layoutClass === 'L6_Fragmented' ? 'redraw_needed' : 'clean';
  } else if (afterLint.layoutClass === 'L6_Fragmented' || candidateShare > PREFILL_SPECKLE_DEFAULTS.hardMaxShare) {
    verdict = 'redraw_needed';
  } else if (capExceeded) {
    verdict = 'partial_cap';
  } else {
    verdict = 'resolved';
  }

  return {
    prefill: prefillOut,
    maxSize,
    maxShare,
    hardMaxShare: PREFILL_SPECKLE_DEFAULTS.hardMaxShare,
    paintOriginal,
    totalPlayable,
    budgetCells,
    existingPrefillCells: existingCount,
    overBudgetExisting,
    candidateRegions: candidates.length,
    candidateCells,
    candidateShare,
    addedRegions,
    addedCells,
    addedBySize,
    skippedByCapRegions,
    skippedByCapCells,
    skippedByBlockedRegions,
    skippedByBlasterRegions,
    totalPrefillCells,
    totalPrefillShare,
    capExceeded,
    verdict,
    beforeLint,
    afterLint,
  };
}

/**
 * Hấp thụ mọi vùng ≤ maxSize ô vào màu láng giềng 4 hướng đông nhất (giữ nguyên tường & ô prefilledBlack).
 * Tất định: xét theo (size, id). Trả { pic, changedCells, changedShare, absorbedRegions, passes }.
 */
function despecklePicture(pic, maxSize) {
  maxSize = maxSize == null ? 4 : maxSize;
  const W = pic.W;
  const H = pic.H;
  const N = W * H;
  const wallColor = pic.wall != null ? pic.wall : wallColorOf(pic);
  const wallMask = new Uint8Array(N);
  for (const i of pic.prefilledBlack || []) if (i >= 0 && i < N) wallMask[i] = 1;
  if (wallColor >= 0) for (let i = 0; i < N; i++) if (pic.colors[i] === wallColor) wallMask[i] = 1;

  const colors = Int8Array.from(pic.colors);
  const orig = pic.colors;
  let absorbed = 0;
  let passes = 0;

  for (let guard = 0; guard < 50; guard++) {
    const { comp, regions } = labelRegions(W, H, colors, wallColor, true, wallMask);
    const small = regions.filter((r) => r.size <= maxSize).sort((a, b) => a.size - b.size || a.id - b.id);
    if (!small.length) break;
    let did = 0;
    for (const rg of small) {
      const votes = new Map();
      for (const i of rg.cells) {
        const x = i % W;
        const y = (i / W) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + NB4[d][0];
          const ny = y + NB4[d][1];
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx;
          if (comp[j] === rg.id || colors[j] < 0 || wallMask[j] || colors[j] === rg.color) continue;
          votes.set(colors[j], (votes.get(colors[j]) || 0) + 1);
        }
      }
      if (!votes.size) continue;
      let best = -1;
      let bv = -1;
      for (const [c, v] of votes) if (v > bv || (v === bv && c < best)) { bv = v; best = c; }
      if (rg.cells.some((i) => colors[i] !== rg.color)) continue;
      for (const i of rg.cells) colors[i] = best;
      did++;
      absorbed++;
    }
    passes++;
    if (!did) break;
  }

  let changed = 0;
  let active = 0;
  for (let i = 0; i < N; i++) {
    if (orig[i] >= 0 && !wallMask[i]) active++;
    if (colors[i] !== orig[i]) changed++;
  }
  const out = Object.assign({}, pic, {
    colors,
    palette: (pic.palette || []).slice(),
    name: (pic.name || '') + '~despeckle' + maxSize,
  });
  return { pic: out, changedCells: changed, changedShare: active ? +(changed / active).toFixed(4) : 0, absorbedRegions: absorbed, passes };
}

/** Chạy Despeckle ≤ maxSize trực tiếp trên một entry của js/pictures.js; trả entry mới chuẩn validateEntry + báo cáo trước/sau. */
function despeckleEntry(entry, maxSize, prefill) {
  const layBefore = entryToLayout(entry, prefill);
  const beforeLint = lintPicture(layBefore);
  const res = despecklePicture(layBefore, maxSize == null ? 4 : maxSize);
  const W = layBefore.W;
  const H = layBefore.H;
  const chars = new Array(W * H);
  for (let yTop = 0; yTop < H; yTop++) {
    const yBot = H - 1 - yTop;
    for (let x = 0; x < W; x++) {
      const c = res.pic.colors[yBot * W + x];
      chars[yTop * W + x] = c >= 0 && c < ALPHA.length ? ALPHA[c] : entry[4][yTop * W + x];
    }
  }
  const nextEntry = entry.slice();
  nextEntry[4] = chars.join('');
  const afterLint = lintPicture(entryToLayout(nextEntry, prefill));
  return {
    entry: nextEntry,
    changedCells: res.changedCells,
    changedShare: res.changedShare,
    absorbedRegions: res.absorbedRegions,
    passes: res.passes,
    beforeLint,
    afterLint,
  };
}

class RegionFlow {
  constructor(dag) {
    this.dag = dag;
    const R = dag.regions.length;
    this.filled = new Uint8Array(R);
    this.opened = new Uint8Array(R);
    for (const rg of dag.regions) if (rg.layer === 0) this.opened[rg.id] = 1;
  }
  isOpen(r) { return !!this.opened[r]; }
  isFilled(r) { return !!this.filled[r]; }
  fill(r) {
    this.filled[r] = 1;
    this.opened[r] = 1;
    for (const q of this.dag.adj4[r]) this.opened[q] = 1;
  }
  clone() {
    const f = new RegionFlow(this.dag);
    f.filled = this.filled.slice();
    f.opened = this.opened.slice();
    return f;
  }
  openRegions() {
    const out = [];
    for (let r = 0; r < this.filled.length; r++) if (this.opened[r] && !this.filled[r]) out.push(r);
    return out;
  }
}

/** So sánh Color-DAG v3 với Region-DAG 8 hướng trên cùng một layout. */
function compareColorVsRegion(layout, v3ProfileMod, regionDag) {
  const V3P = v3ProfileMod || require('./v3-profile.cjs');
  const dagC = V3P.analyzeUnlockDAG_v3(layout);
  const prof = V3P.profilePicture(layout, dagC);
  const rd = regionDag || analyzeRegionDAG(layout, { locks: 'board' });
  return {
    colorMaxLayer: dagC.maxReachableLayer,
    colorType: prof.type,
    colorTypeReason: prof.typeReason,
    colorUnreached: dagC.unreachedColors,
    regionMaxLayer: rd.metrics.maxRegLayer,
    underEstimated: rd.metrics.maxRegLayer > dagC.maxReachableLayer,
    gap: rd.metrics.maxRegLayer - dagC.maxReachableLayer,
    typeS: prof.type === 'S',
    typeSFalse: prof.type === 'S' && rd.metrics.maxRegLayer >= 3,
  };
}

module.exports = {
  ALPHA, CLASSES, NB4, NB8, RECOMMENDED_TIERS, PREFILL_SPECKLE_DEFAULTS,
  sizeClassOf, wallColorOf, entryToLayout, labelRegions, analyzeRegionDAG,
  classifyPictureLayout, recommendedColsFor, lintPicture, planSmartPrefillSpeckles,
  despecklePicture, despeckleEntry, RegionFlow, compareColorVsRegion,
};
