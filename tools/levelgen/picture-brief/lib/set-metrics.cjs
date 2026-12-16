'use strict';
/* Số đo CẤP BỘ TRANH (dùng cho picture_set.cjs): tỉ lệ màu, độ chênh hue từng tranh, "dấu vân tay" art style và độ đồng nhất của cả bộ.
 *   colorRatio(G)            → K, top1, top3, effK, tỉ lệ ô từng màu
 *   hueReport(G)             → độ chênh hue nhỏ nhất, cặp cùng họ sắc (hue < tolerance) và ΔE / ΔL tệ nhất so với ngưỡng, cặp vi phạm
 *   styleFingerprint(G)      → các trục art style KHÔNG phụ thuộc độ khó (xem STYLE_AXES)
 *   styleDistance(fp, base)  → khoảng cách tới art style của game (RMS z-score robust theo trung vị / MAD)
 *   setSpread(fps)           → độ lệch chuẩn từng trục trong một bộ
 * Ngưỡng art style KHÔNG đặt tay: lấy từ tranh đã phát hành của game (style-baseline.json, sinh bởi `picture_set.cjs calibrate`). */
const fs = require('fs');
const path = require('path');
const CR = require('./color-rule.cjs');
const FID = require('./fidelity.cjs');
const { SPEC } = require('./evaluate.cjs');
const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

// các trục art style (đều không đổi theo độ khó: màu, sáng tối, viền, số tông mỗi họ màu, độ đều chi tiết)
const STYLE_AXES = [
  { id: 'chroma', vn: 'độ rực màu (C* trung bình theo diện tích)' },
  { id: 'light', vn: 'độ sáng (L* trung bình theo diện tích)' },
  { id: 'contrast', vn: 'tương phản sáng tối (độ lệch chuẩn L*)' },
  { id: 'outline', vn: 'viền tối (ô viền tối / 100 ô)' },
  { id: 'tones', vn: 'số tông mỗi họ màu' },
  { id: 'chunk', vn: 'cỡ mảng phẳng (ô / mảng ≥ 2 ô)' },
];

function counts(G) {
  const pal = (G.palette || G.colors).map((c) => c.toLowerCase());
  const n = new Array(pal.length).fill(0); let total = 0;
  for (const r of G.rows) for (const ch of r) { const k = A.indexOf(ch); if (k >= 0 && k < pal.length) { n[k]++; total++; } }
  const present = pal.map((hex, i) => ({ hex, i, n: n[i] })).filter((x) => x.n > 0).map((x) => ({ ...x, share: x.n / total }));
  return { pal, present, total };
}

function colorRatio(G) {
  const { present, total } = counts(G);
  const sh = present.map((p) => p.share).sort((a, b) => b - a);
  const H = -sh.reduce((s, p) => s + p * Math.log(p), 0);
  return { K: present.length, cells: total, top1: sh[0], top3: sh.slice(0, 3).reduce((s, v) => s + v, 0), effK: Math.exp(H), minShare: sh[sh.length - 1],
    ratios: present.slice().sort((a, b) => b.n - a.n).map((p) => ({ hex: p.hex, cells: p.n, share: +p.share.toFixed(4) })) };
}

/** Độ chênh hue: ngưỡng lấy từ picture-spec.json › colorRule.must (hue.tolerance = 25°: lệch < 25° coi cùng họ sắc;
 *  cùng họ sắc phải đạt ΔE2000 ≥ ngưỡng (theo số màu) VÀ ΔL* ≥ deltaL.min). Màu khác họ sắc (lệch ≥ 25°) luôn đạt. */
function hueReport(G) {
  const { present } = counts(G);
  const cfg = SPEC.colorRule.must; const strict = SPEC.colorRule.strict;
  const hexes = present.map((p) => p.hex);
  const j = CR.judgePalette(cfg, hexes); const js = CR.judgePalette(strict, hexes);
  const chroma = j.pairs.filter((p) => p.hueDiff !== null && !p.neutral);
  let minHue = null, minPair = null;
  for (const p of chroma) if (minHue === null || p.hueDiff < minHue) { minHue = p.hueDiff; minPair = p; }
  const same = j.pairs.filter((p) => p.sameHue);
  const worstDE = same.length ? same.reduce((a, b) => (b.dE < a.dE ? b : a)) : null;
  const worstDL = same.length ? same.reduce((a, b) => (b.dL < a.dL ? b : a)) : null;
  return {
    n: j.n, pairs: j.pairs.length, tolerance: cfg.hue.tolerance, needDE: +j.th.normal.toFixed(1), needDL: cfg.deltaL.min,
    minHueGap: minHue === null ? null : +minHue.toFixed(1), minHuePair: minPair ? [minPair.a, minPair.b] : null,
    sameFamilyPairs: same.length, differentFamilyPairs: j.pairs.length - same.length - j.pairs.filter((p) => p.hueDiff === null).length,
    worstSameDE: worstDE ? +worstDE.dE.toFixed(1) : null, worstSameDL: worstDL ? +worstDL.dL.toFixed(1) : null,
    bad: j.bad.length, badPairs: j.bad.map((p) => ({ a: p.a, b: p.b, hueDiff: p.hueDiff === null ? null : +p.hueDiff.toFixed(1), dE: +p.dE.toFixed(1), dL: +p.dL.toFixed(1), issues: p.issues })),
    strictBad: js.bad.length, pass: j.bad.length === 0,
  };
}

function styleFingerprint(G) {
  const { present, total } = counts(G);
  let sC = 0, sL = 0;
  const lc = present.map((p) => { const q = CR.lch(p.hex); sC += q.C * p.n; sL += q.L * p.n; return { ...q, n: p.n }; });
  const chroma = sC / total, light = sL / total;
  const contrast = Math.sqrt(lc.reduce((s, q) => s + q.n * (q.L - light) * (q.L - light), 0) / total);
  const sp = FID.styleProfile(G, null);
  const ev = FID.detailEvenness(G);
  return { chroma, light, contrast, outline: sp.darkPer100, tones: sp.tonesPerHue, chunk: sp.avgRegion,
    // thông tin thêm (không vào khoảng cách): mật độ mảng, độ đều chi tiết
    density: sp.density, avgRegion: sp.avgRegion, evenness: ev.evenness };
}

const median = (a) => { const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quantile = (a, q) => { const s = a.slice().sort((x, y) => x - y); const p = (s.length - 1) * q; const lo = Math.floor(p), hi = Math.ceil(p); return s[lo] + (s[hi] - s[lo]) * (p - lo); };
const sd = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / a.length); };

/** base.axes[id] = { med, mad }  (mad đã nhân 1,4826) */
function styleDistance(fp, base) {
  const z = {}; let s = 0;
  for (const ax of STYLE_AXES) { const b = base.axes[ax.id]; z[ax.id] = (fp[ax.id] - b.med) / (b.mad || 1e-9); s += z[ax.id] * z[ax.id]; }
  return { z, D: Math.sqrt(s / STYLE_AXES.length) };
}
function setSpread(fps) { const o = {}; for (const ax of STYLE_AXES) o[ax.id] = sd(fps.map((f) => f[ax.id])); return o; }

// bộ sinh số giả ngẫu nhiên có hạt (để lấy mẫu ngẫu nhiên tái hiện được)
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

module.exports = { STYLE_AXES, counts, colorRatio, hueReport, styleFingerprint, styleDistance, setSpread, median, quantile, sd, rng, A };
