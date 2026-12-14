'use strict';
// BẢN CẮT của tools/levelgen/lab/outline/picture-profile.cjs (chỉ phần đo một tranh; bỏ nạp dữ liệu BR / CF và CLI).
// Đo một tranh: profilePicture(W, H, rowsTop, palette) — rowsTop = mảng hàng TRÊN→dưới, mỗi ô là chỉ số màu (hoặc -1); palette = mảng '#rrggbb'.
const PM = require('./metrics.cjs');
const RD = require('./region-dag.cjs');
// ---------- màu: OKLab, họ màu ----------
function hexToOklab(h) {
  h = String(h).replace('#', '');
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const R = lin(parseInt(h.slice(0, 2), 16) / 255), G = lin(parseInt(h.slice(2, 4), 16) / 255), B = lin(parseInt(h.slice(4, 6), 16) / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return { L, a, b, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

function colourFeatures(palette, present) {
  // present: chỉ số màu có mặt (không gồm tường)
  const lab = present.map((c) => hexToOklab(palette[c]));
  let minD = Infinity, near10 = 0, near06 = 0;
  for (let i = 0; i < lab.length; i++) for (let j = i + 1; j < lab.length; j++) {
    const d = Math.hypot(lab[i].L - lab[j].L, lab[i].a - lab[j].a, lab[i].b - lab[j].b);
    if (d < minD) minD = d;
    if (d < 0.10) near10++;
    if (d < 0.06) near06++;
  }
  const chroma = lab.filter((x) => x.C >= 0.04).map((x) => x.h).sort((p, q) => p - q);
  let fams = 0, maxFam = 0;
  if (chroma.length) {
    // tách họ màu tại các khoảng hở hue > 25° (vòng tròn)
    const gaps = chroma.map((h, i) => ({ i, g: i + 1 < chroma.length ? chroma[i + 1] - h : chroma[0] + 360 - h }));
    const cuts = gaps.filter((x) => x.g > 25).map((x) => x.i);
    if (!cuts.length) { fams = 1; maxFam = chroma.length; } else {
      fams = cuts.length;
      for (let k = 0; k < cuts.length; k++) {
        const a = cuts[k], b = cuts[(k + 1) % cuts.length];
        const n = b > a ? b - a : chroma.length - a + b;
        if (n > maxFam) maxFam = n;
      }
    }
  }
  const Ls = lab.map((x) => x.L);
  return {
    minOK: lab.length > 1 ? +minD.toFixed(4) : 1, nearPairs10: near10, nearPairs06: near06,
    hueFamilies: fams, maxHueFam: maxFam, neutrals: lab.filter((x) => x.C < 0.04).length,
    darkColors: lab.filter((x) => x.L < 0.35).length, lightSpread: Ls.length ? +(Math.max(...Ls) - Math.min(...Ls)).toFixed(3) : 0,
    chromaMean: lab.length ? +(lab.reduce((s, x) => s + x.C, 0) / lab.length).toFixed(3) : 0,
  };
}

// ---------- hồ sơ ----------
function profilePicture(W, H, rowsTop, palette, opts) {
  opts = opts || {};
  const base = PM.measurePicture(W, H, rowsTop, palette, opts);
  const N = W * H;
  const wallIdx = palette.findIndex((c) => String(c).toLowerCase() === '#1f1f1f');
  const colors = new Int8Array(N).fill(-1);
  for (let yt = 0; yt < H; yt++) for (let x = 0; x < W; x++) colors[(H - 1 - yt) * W + x] = rowsTop[yt][x];
  const dag = RD.analyzeRegionDAG({ W, H, colors, palette, openRows: 2, diagonal: true }, { locks: 'pure' });
  const P = palette.length;
  const cnt = new Array(P).fill(0);
  let play = 0, noCell = 0, wallCells = 0;
  for (let i = 0; i < N; i++) {
    const c = colors[i];
    if (c < 0) { noCell++; continue; }
    if (c === wallIdx) { wallCells++; continue; }
    cnt[c]++; play++;
  }
  const present = []; for (let c = 0; c < P; c++) if (cnt[c] > 0 && c !== wallIdx) present.push(c);
  const K = present.length;
  const sh = present.map((c) => cnt[c] / play).sort((a, b) => b - a);
  const ent = -sh.reduce((s, p) => s + p * Math.log(p), 0);
  const gini = (() => { // Gini của phân bố diện tích giữa các màu (0 = đều, →1 = một màu chiếm hết)
    const a = sh.slice().sort((x, y) => x - y); const n = a.length; if (n < 2) return 0;
    let cum = 0, s = 0; for (let i = 0; i < n; i++) { cum += a[i]; s += cum; }
    return +((n + 1 - 2 * (s / cum)) / n).toFixed(4);
  })();
  const tail2 = sh.filter((p) => p < 0.02);

  // mảng
  const regs = dag.regions;
  const sizes = regs.map((r) => r.size).sort((a, b) => b - a);
  const top = (n) => sizes.slice(0, n).reduce((s, v) => s + v, 0) / (play || 1);
  const sc = { T0: 0, T1: 0, T2: 0, T3: 0, T4: 0 }, scn = { T0: 0, T1: 0, T2: 0, T3: 0, T4: 0 };
  let frag3 = 0, frag3n = 0;
  for (const r of regs) { sc[r.sizeClass] += r.size; scn[r.sizeClass]++; if (r.size <= 3) { frag3 += r.size; frag3n++; } }
  // theo màu: số mảng, mảng lớn nhất, phần ô nằm ngoài mảng lớn nhất ("xé lẻ")
  const byC = new Map();
  for (const r of regs) { const a = byC.get(r.color) || []; a.push(r); byC.set(r.color, a); }
  let outsideLargest = 0, multi3 = 0, regsPerColMax = 0;
  for (const [, a] of byC) {
    const big = Math.max(...a.map((r) => r.size));
    outsideLargest += a.reduce((s, r) => s + r.size, 0) - big;
    if (a.filter((r) => r.size >= 3).length >= 2) multi3++;
    if (a.length > regsPerColMax) regsPerColMax = a.length;
  }
  // màu × tầng mở khoá
  let lateColorShare = 0, deepColorShare = 0, openColors = 0, clMean = 0, clMax = 0;
  for (const c of present) {
    const L = dag.colorLayer[c];
    if (L <= 0) openColors++;
    if (L >= 1) lateColorShare += cnt[c];
    if (L >= 2) deepColorShare += cnt[c];
    clMean += (L < 0 ? 0 : L) * cnt[c];
    if (L > clMax) clMax = L;
  }
  // điểm kẹt tiềm năng + hub (đúng công thức của analyzePictureV5)
  const cand = [];
  let nHubs = 0;
  for (const rg of regs) {
    const reachY = (rg.maxY + 1) / H, vSpan = (rg.maxY - rg.minY + 1) / H;
    if ((reachY >= 0.45 && rg.adj.length >= 5) || (vSpan >= 0.55 && rg.adj.length >= 4)) nHubs++;
    if (rg.size < 18) continue;
    let unlockPx = 0; for (const q of rg.unlocks || []) unlockPx += regs[q].size;
    cand.push({ size: rg.size, newC: rg.unlockNewColors, score: 4.0 * rg.unlockNewColors + 2.2 * rg.unlockRegions + 0.045 * rg.size + 0.015 * unlockPx + (rg.layer >= 1 && rg.layer <= 2 ? 4 : 0) });
  }
  cand.sort((a, b) => b.score - a.score);
  // đồ thị kề màu
  const cAdj = new Map();
  for (const r of regs) for (const q of r.adj) { if (regs[q].color === r.color) continue; (cAdj.get(r.color) || cAdj.set(r.color, new Set()).get(r.color)).add(regs[q].color); }
  let adjSum = 0; for (const c of present) adjSum += (cAdj.get(c) ? cAdj.get(c).size : 0);
  // đối xứng trái–phải
  let symEq = 0, symTot = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < (W >> 1); x++) {
    const a = colors[y * W + x], b = colors[y * W + (W - 1 - x)];
    if (a >= 0 && b >= 0) { symTot++; if (a === b) symEq++; }
  }
  const wv = dag.metrics.waveWidths;
  const out = Object.assign({}, base, {
    // A. khung / diện tích
    playArea: play, noCell, wallCells, fillRatio: +(play / N).toFixed(3), aspect: +(W / H).toFixed(3),
    // B. màu — số lượng + phân bố diện tích
    K2: sh.filter((p) => p >= 0.02).length, K5: sh.filter((p) => p >= 0.05).length,
    top1: +(sh[0] || 0).toFixed(4), top3: +sh.slice(0, 3).reduce((s, v) => s + v, 0).toFixed(4),
    effK: +Math.exp(ent).toFixed(2), evenness: K > 1 ? +(Math.exp(ent) / K).toFixed(3) : 1, gini,
    tailK2: tail2.length, tailShare2: +tail2.reduce((s, v) => s + v, 0).toFixed(4), minColorShare: +(sh[sh.length - 1] || 0).toFixed(4),
    // C. màu — phân bố trong không gian + tầng mở khoá
    openColors, lateColorShare: +(lateColorShare / (play || 1)).toFixed(4), deepColorShare: +(deepColorShare / (play || 1)).toFixed(4),
    colorLayerMean: +(clMean / (play || 1)).toFixed(3), colorLayerMax: clMax,
    scatter: +(outsideLargest / (play || 1)).toFixed(4), multiReg3Colors: multi3, multiReg3Ratio: K ? +(multi3 / K).toFixed(3) : 0,
    regsPerColor: K ? +(regs.length / K).toFixed(2) : 0, regsPerColorMax: regsPerColMax,
    colorAdjMean: K ? +(adjSum / K).toFixed(2) : 0, colorAdjDensity: K > 1 ? +(adjSum / (K * (K - 1))).toFixed(3) : 0,
    // D. mảng — phân bố cỡ
    top1Reg: +(sizes[0] / (play || 1) || 0).toFixed(4), top3Reg: +top(3).toFixed(4), top10Reg: +top(10).toFixed(4),
    shareT0: +(sc.T0 / (play || 1)).toFixed(4), shareT1: +(sc.T1 / (play || 1)).toFixed(4), shareT2: +(sc.T2 / (play || 1)).toFixed(4),
    shareT3: +(sc.T3 / (play || 1)).toFixed(4), shareT4: +(sc.T4 / (play || 1)).toFixed(4),
    nT0: scn.T0, nT1: scn.T1, nT2: scn.T2, nT3: scn.T3, nT4: scn.T4,
    frag3Share: +(frag3 / (play || 1)).toFixed(4), frag3N: frag3n,
    nReg8: regs.filter((r) => r.size >= 8).length, nReg18: regs.filter((r) => r.size >= 18).length,
    // E. cấu trúc mở khoá (DAG)
    w0: wv[0] || 0, w1: wv[1] || 0, nLayers: wv.length, minCutW: dag.metrics.minCutWidth == null ? -1 : dag.metrics.minCutWidth,
    areaL0Share: dag.metrics.areaL0Share,
    // F. điểm kẹt tiềm năng
    nCand18: cand.length, nCand18New: cand.filter((x) => x.newC >= 1).length,
    stuckTop3: cand.length ? +(cand.slice(0, 3).reduce((s, x) => s + x.score, 0) / Math.min(3, cand.length)).toFixed(2) : 0,
    nHubs,
    // G. bảng màu (nhận thức)
    sym: symTot ? +(symEq / symTot).toFixed(3) : 0,
  }, colourFeatures(palette, present));
  out.cls = dag.cls;
  // ---- THÊM CHO BỘ KIỂM TRA (không có trong bản lab)
  out.l0Big14 = regs.filter((r) => r.layer === 0 && r.size >= 14).length;
  out.l0Big16 = regs.filter((r) => r.layer === 0 && r.size >= 16).length;
  out.topRegions = regs.slice().sort((a, b) => b.size - a.size).slice(0, 8).map((r) => ({ color: palette[r.color], size: r.size, layer: r.layer, x0: r.minX, x1: r.maxX, y0: H - 1 - r.maxY, y1: H - 1 - r.minY }));
  out.smallRegions = regs.filter((r) => r.size <= 3).slice(0, 15).map((r) => ({ color: palette[r.color], size: r.size, cells: r.cells.map((i) => [i % W, H - 1 - ((i / W) | 0)]) }));
  out.nSmall2 = regs.filter((r) => r.size <= 2).length;
  out.nSmall3 = regs.filter((r) => r.size <= 3).length;
  out.colourCells = Object.fromEntries(present.map((c) => [palette[c], cnt[c]]));
  // lát ngang (cùng cách chia với sliceOverlap): cao round(H/10) hàng, tối thiểu 2, từ đáy lên
  out.slices = [];
  {
    const hb = Math.max(2, Math.round(H / 10));
    let prev = null;
    for (let y0 = 0; y0 < H; y0 += hb) {
      const set = new Set();
      for (let y = y0; y < Math.min(H, y0 + hb); y++) for (let x = 0; x < W; x++) { const k = colors[y * W + x]; if (k >= 0 && k !== wallIdx) set.add(palette[k]); }
      let jac = null;
      if (prev && set.size) { let inter = 0; for (const k of set) if (prev.has(k)) inter++; const uni = prev.size + set.size - inter; jac = uni ? inter / uni : 1; }
      out.slices.push({ rowsTop: [H - Math.min(H, y0 + hb), H - 1 - y0], colors: Array.from(set), jaccardWithPrev: jac == null ? null : +jac.toFixed(3) });
      prev = set;
    }
  }
  // mảng bị đếm vào sameNb3CellShare (kề ≥ 3 mảng CÙNG một màu): top 8 theo kích thước
  out.nb3Regions = [];
  for (const rg of regs) {
    const byColor = new Map();
    for (const q of rg.adj) byColor.set(regs[q].color, (byColor.get(regs[q].color) || 0) + 1);
    let mx = 0, mc = -1; for (const [c, v] of byColor) if (v > mx) { mx = v; mc = c; }
    if (mx >= 3) {
      const nbs = rg.adj.filter((q) => regs[q].color === mc).map((q) => ({ size: regs[q].size, x0: regs[q].minX, y0: H - 1 - regs[q].maxY }));
      out.nb3Regions.push({ color: palette[rg.color], size: rg.size, neighbours: mx, ofColor: palette[mc], x0: rg.minX, y0: H - 1 - rg.maxY, nbs });
    }
  }
  out.nb3Regions.sort((a, b) => b.size - a.size);
  out.nb3Total = out.nb3Regions.length;
  out.nb3Regions = out.nb3Regions.slice(0, 8);
  out.waves = [];
  const maxL = Math.max(-1, ...regs.map((r) => r.layer));
  for (let L = 0; L <= maxL; L++) {
    const rs = regs.filter((r) => r.layer === L).sort((a, b) => b.size - a.size);
    out.waves.push({ layer: L, count: rs.length, area: rs.reduce((t, r) => t + r.size, 0), top: rs.slice(0, 6).map((r) => ({ color: palette[r.color], size: r.size, x0: r.minX, y0: H - 1 - r.maxY })) });
  }
  return out;
}


module.exports = { profilePicture, hexToOklab };
