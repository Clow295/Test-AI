'use strict';
/* Rule màu "dễ nhầm" của game (bản CJS của tools/color-confusion-{lib,core}.mjs trong repo game, commit ca02d48, config ở picture-spec.json › colorRule).
 * Hai lớp: (1) cặp KHÁC hue → pass (ghi chú nếu ΔE thường vẫn gần); (2) cặp CÙNG họ sắc (lệch sắc LCh < hue.tolerance) phải đạt
 * ΔE2000 mắt thường ≥ ngưỡng theo số màu N VÀ chênh L* ≥ deltaL.min (nhóm xám / trắng / đen: neutral.minDeltaL).
 * Mù màu (Machado 2009): chỉ cảnh báo khi cvd.enforce = false. KHÁC bản gốc: bản gốc chụp màu hiển thị thật của xe / slot trong game
 * (4 trạng thái); ở đây chỉ có hex của lưới → coi cả 4 trạng thái = chính hex (proxy). Muốn số đo thật: chạy `node tools/color-confusion.mjs` trong repo game. */
const MACHADO = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const VISIONS = ['normal', 'deuteranopia', 'protanopia', 'tritanopia'];
const VISION_VN = { normal: 'mắt thường', deuteranopia: 'mù lục', protanopia: 'mù đỏ', tritanopia: 'mù lam' };
const hexToRgb = (hex) => { const h = String(hex).replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const toLin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const fromLin = (v) => { const c = Math.max(0, Math.min(1, v)); return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055); };
function simulate(hex, vision) {
  if (vision === 'normal') return hex.toLowerCase();
  const m = MACHADO[vision]; const lin = hexToRgb(hex).map(toLin);
  return rgbToHex(m.map((row) => fromLin(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])));
}
function lab(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function deltaE2000(l1, l2) {
  const [L1, a1, b1] = l1; const [L2, a2, b2] = l2;
  const rad = Math.PI / 180; const deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1); const C2 = Math.hypot(a2, b2); const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + Math.pow(25, 7))));
  const a1p = (1 + G) * a1; const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1); const C2p = Math.hypot(a2p, b2);
  const hp = (b, a) => (b === 0 && a === 0 ? 0 : ((Math.atan2(b, a) * deg) + 360) % 360);
  const h1p = hp(b1, a1p); const h2p = hp(b2, a2p);
  const dLp = L2 - L1; const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2);
  const Lbp = (L1 + L2) / 2; const Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) { if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2; else hbp = (h1p + h2p + (h1p + h2p < 360 ? 360 : -360)) / 2; }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.2 * Math.cos((4 * hbp - 63) * rad);
  const dTheta = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
  const Rc = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(Lbp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
  const Sc = 1 + 0.045 * Cbp; const Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt(Math.pow(dLp / Sl, 2) + Math.pow(dCp / Sc, 2) + Math.pow(dHp / Sh, 2) + Rt * (dCp / Sc) * (dHp / Sh));
}
function lch(hex) { const [L, a, b] = lab(hex); return { L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 }; }
const labCache = new Map();
const labOf = (hex, v) => { const k = v + hex; let r = labCache.get(k); if (!r) { r = lab(simulate(hex, v)); labCache.set(k, r); } return r; };

function thresholdFor(cfg, n) {
  const t = cfg.thresholds;
  if (n <= t[0].n) return { normal: t[0].normal, cvd: t[0].cvd };
  const last = t[t.length - 1];
  if (n >= last.n) return { normal: last.normal, cvd: last.cvd };
  for (let i = 1; i < t.length; i++) if (n <= t[i].n) {
    const k = (n - t[i - 1].n) / (t[i].n - t[i - 1].n);
    return { normal: t[i - 1].normal + k * (t[i].normal - t[i - 1].normal), cvd: t[i - 1].cvd + k * (t[i].cvd - t[i - 1].cvd) };
  }
  return { normal: last.normal, cvd: last.cvd };
}
function hueDiff(cfg, h1, h2) {
  const p = lch(h1), q = lch(h2);
  const n1 = p.C < cfg.hue.minChroma, n2 = q.C < cfg.hue.minChroma;
  if (n1 || n2) return n1 && n2 ? 0 : null;
  const d = Math.abs(p.h - q.h);
  return d > 180 ? 360 - d : d;
}
const isNeutral = (cfg, hex) => lch(hex).C < cfg.hue.minChroma;

/** Đánh giá bảng màu (mảng hex, chỉ màu CÓ MẶT). Trả { n, th, pairs[], bad[], warn, sameHuePairs, neutralCount, class, worst }. */
function judgePalette(cfg, hexes) {
  const cols = hexes.map((h) => h.toLowerCase());
  const th = thresholdFor(cfg, cols.length);
  const pairs = [];
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) {
    const a = cols[i], b = cols[j];
    const hd = hueDiff(cfg, a, b);
    const same = hd !== null && hd < cfg.hue.tolerance;
    const neutral = isNeutral(cfg, a) && isNeutral(cfg, b);
    const dL = Math.abs(labOf(a, 'normal')[0] - labOf(b, 'normal')[0]);
    const de = {}; for (const v of VISIONS) de[v] = deltaE2000(labOf(a, v), labOf(b, v));
    const dlMin = neutral ? cfg.neutral.minDeltaL : cfg.deltaL.min;
    const issues = [], warns = [];
    let tentative = false;
    if (same) {
      for (const v of VISIONS) {
        const need = v === 'normal' ? th.normal : th.cvd;
        if (de[v] >= need) continue;
        const text = `${VISION_VN[v]}: ΔE ${de[v].toFixed(1)} < ${need.toFixed(1)}`;
        if (v === 'normal' || cfg.cvd.enforce) issues.push(text); else warns.push(text);
      }
      if (cfg.deltaL.enforce && dL < dlMin) issues.push(`chênh sáng L* ${dL.toFixed(1)} < ${dlMin}${neutral ? ' (nhóm xám)' : ''}`);
      else if (dL < cfg.deltaL.warn) warns.push(`chênh sáng L* ${dL.toFixed(1)} < ${cfg.deltaL.warn}`);
    } else tentative = de.normal < th.normal;
    pairs.push({ a, b, sameHue: same, neutral, hueDiff: hd, dE: de.normal, dL, issues, warns, tentative, pass: !issues.length });
  }
  const bad = pairs.filter((p) => !p.pass);
  const sameN = pairs.filter((p) => p.sameHue).length;
  const neutrals = cols.filter((c) => isNeutral(cfg, c)).length;
  return { n: cols.length, th, pairs, bad, sameHuePairs: sameN, neutralCount: neutrals, manyNeutral: neutrals >= cfg.neutral.manyFrom,
    cvdWarn: pairs.filter((p) => p.warns.some((w) => /mù/.test(w))).length, lWarn: pairs.filter((p) => p.warns.some((w) => /L\*/.test(w))).length,
    tentative: pairs.filter((p) => p.tentative).length, class: bad.length ? 'fail' : sameN ? 'de' : 'hue' };
}

// ======================= sửa / lập bảng màu cho đạt rule =======================
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lin01 = (x, full, zero) => clamp01(1 - (x - full) / (zero - full));
const warm = (h) => h >= 330 || h < 110;
function labToRgb(L, a, b) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const finv = (t) => (t * t * t > 216 / 24389 ? t * t * t : (116 * t - 16) / (24389 / 27));
  const x = finv(fx) * 0.95047, y = finv(fy), z = finv(fz) * 1.08883;
  const l = [3.2404542 * x - 1.5371385 * y - 0.4985314 * z, -0.969266 * x + 1.8760108 * y + 0.041556 * z, 0.0556434 * x - 0.2040259 * y + 1.0572252 * z];
  return { rgb: l.map(fromLin), inGamut: l.every((v) => v >= -0.0005 && v <= 1.0005) };
}
function lchToHex(L, C, h) {
  const rad = (h * Math.PI) / 180; let c = Math.max(0, C);
  for (let i = 0; i < 40; i++) { const r = labToRgb(L, c * Math.cos(rad), c * Math.sin(rad)); if (r.inGamut || c <= 0) return rgbToHex(r.rgb); c -= Math.max(0.5, c * 0.04); }
  return rgbToHex(labToRgb(L, 0, 0).rgb);
}
function maxChroma(L, h) {
  const rad = (h * Math.PI) / 180; let lo = 0, hi = 160;
  for (let i = 0; i < 24; i++) { const c = (lo + hi) / 2; if (labToRgb(L, c * Math.cos(rad), c * Math.sin(rad)).inGamut) lo = c; else hi = c; }
  return lo;
}
const neonness = (hex) => { const p = lch(hex); return p.C / Math.max(1, maxChroma(p.L, p.h)); };

// Giới hạn khi SỬA một màu (mặc định theo cfg.suggest.limits của game; gen tranh mới được nới độ sáng vì không phải giữ tranh gốc)
const FIX_LIMITS = { maxHue: 30, chromaKeep: 0.85, chromaGain: 1.3, maxUp: 30, maxDown: 30 };
function allowedCandidate(cfg, orig, nw, lim) {
  const o = lch(orig), c = lch(nw), dl = c.L - o.L;
  if (dl > lim.maxUp || -dl > lim.maxDown) return false;
  const nO = o.C < cfg.hue.minChroma, nN = c.C < cfg.hue.minChroma;
  if (nO) return nN;
  if (nN) return false;
  let dh = Math.abs(o.h - c.h); if (dh > 180) dh = 360 - dh;
  if (dh > lim.maxHue) return false;
  if (warm(o.h) !== warm(c.h) && dh > 8) return false;
  return c.C >= lim.chromaKeep * o.C && c.C <= lim.chromaGain * o.C;
}
const L_GRID = [-30, -24, -18, -12, -8, -4, 0, 4, 8, 12, 18, 24, 30];
const H_GRID = [-30, -20, -10, 0, 10, 20, 30];
const C_SCALE = [0.85, 1, 1.15, 1.3];
function candidatesFor(cfg, hex, lim, taken) {
  const o = lch(hex); const out = new Set(); const neutral = o.C < cfg.hue.minChroma;
  for (const dl of L_GRID) {
    const L = Math.max(4, Math.min(97, o.L + dl));
    const list = neutral ? [lchToHex(L, o.C, o.h)] : H_GRID.flatMap((dh) => C_SCALE.map((cs) => lchToHex(L, o.C * cs, o.h + dh)));
    for (const h of list) if (h !== hex && !taken.has(h) && allowedCandidate(cfg, hex, h, lim)) out.add(h);
  }
  return [...out];
}
const SPEC_LIMITS = (() => { try { return require('../picture-spec.json').limits; } catch (e) { return { rgbL1Min: 60, oklabMin: 0.06 }; } })();
const { hexToOklab } = require('./profile.cjs');
/** Hai màu quá gần cho bộ nhập tranh (Level Studio / game gộp làm một): RGB L1 < rgbL1Min hoặc OKLab < oklabMin — luật colorDistance của bộ kiểm. */
function tooClose(a, b) {
  const A = hexToRgb(a), B = hexToRgb(b);
  if (Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]) < SPEC_LIMITS.rgbL1Min) return true;
  const x = hexToOklab(a), y = hexToOklab(b);
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b) < SPEC_LIMITS.oklabMin;
}
function pairMargin(cfg, th, a, b) {
  if (tooClose(a, b)) return { same: true, pass: false, margin: -1 };
  const hd = hueDiff(cfg, a, b); const same = hd !== null && hd < cfg.hue.tolerance;
  if (!same) return { same: false, pass: true, margin: 1 };
  const neutral = isNeutral(cfg, a) && isNeutral(cfg, b);
  const dlMin = neutral ? cfg.neutral.minDeltaL : cfg.deltaL.min;
  const de = deltaE2000(labOf(a, 'normal'), labOf(b, 'normal'));
  const dL = Math.abs(labOf(a, 'normal')[0] - labOf(b, 'normal')[0]);
  const m = Math.min((de - th.normal) / th.normal, (dL - dlMin) / dlMin);
  return { same: true, pass: m >= 0, margin: m };
}
/** Điểm art 0–100 của một phương án màu so với bản gốc (cfg.art): value / hue / chroma / edges / feel. level = { colors:[{hex,cells}], edges:[{i,j,n}] } */
function artScore(cfg, level, cur) {
  const orig = level.colors.map((c) => c.hex); const W = cfg.art.weights;
  const changed = []; orig.forEach((h, i) => { if (cur[i] !== h) changed.push(i); });
  const total = level.colors.reduce((s, c) => s + c.cells, 0) || 1;
  if (!changed.length) return { score: 100, verdict: 'ổn', changed: [] };
  const Lo = orig.map((h) => lab(h)[0]), Lc = cur.map((h) => lab(h)[0]);
  let flips = 0, considered = 0;
  for (let i = 0; i < orig.length; i++) for (let j = i + 1; j < orig.length; j++) {
    if (Math.abs(Lo[i] - Lo[j]) < 4) continue; considered++;
    if (Math.sign(Lo[i] - Lo[j]) !== Math.sign(Lc[i] - Lc[j]) || Math.abs(Lc[i] - Lc[j]) < 2) flips++;
  }
  const order = considered ? clamp01(1 - (3 * flips) / considered) : 1;
  const shift = changed.reduce((s, i) => s + Math.min(1, Math.abs(Lc[i] - Lo[i]) / 20), 0) / changed.length;
  const value = 0.6 * order + 0.4 * (1 - shift);
  const info = changed.map((i) => {
    const a = lch(orig[i]), b = lch(cur[i]); const na = a.C < cfg.hue.minChroma, nb = b.C < cfg.hue.minChroma;
    let hue = 1, chroma = 1;
    if (!na && !nb) {
      let dh = Math.abs(a.h - b.h); if (dh > 180) dh = 360 - dh;
      hue = lin01(dh, 8, 30); if (warm(a.h) !== warm(b.h)) hue *= 0.3;
      const r = b.C / Math.max(a.C, 1); chroma = r < 1 ? lin01(1 - r, 0.05, 0.35) : lin01(r - 1.25, 0, 0.5);
    } else if (na !== nb) { hue = 0; chroma = 0; }
    return { i, from: orig[i], to: cur[i], hue, chroma, cells: level.colors[i].cells };
  });
  const hueS = info.reduce((s, x) => s + x.hue, 0) / info.length, chromaS = info.reduce((s, x) => s + x.chroma, 0) / info.length;
  let E = 0, loss = 0;
  for (const e of level.edges || []) {
    E += e.n; const before = deltaE2000(lab(orig[e.i]), lab(orig[e.j])), after = deltaE2000(lab(cur[e.i]), lab(cur[e.j]));
    loss += e.n * clamp01((Math.min(before, 25) - after) / 25);
  }
  const edges = E ? clamp01(1 - (2 * loss) / E) : 1;
  const mean = (hexes) => { const m = [0, 0, 0]; hexes.forEach((h, i) => { const l = lab(h); for (let k = 0; k < 3; k++) m[k] += l[k] * level.colors[i].cells; }); return m.map((v) => v / total); };
  const feel = lin01(deltaE2000(mean(orig), mean(cur)), 3, 12);
  const score = 100 * (W.value * value + W.hue * hueS + W.chroma * chromaS + W.edges * edges + W.feel * feel);
  return { score, verdict: score >= cfg.art.good ? 'ổn' : score >= cfg.art.ok ? 'cân nhắc' : 'rủi ro', changed: info, parts: { value, hue: hueS, chroma: chromaS, edges, feel } };
}
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/**
 * Sửa bảng màu cho đạt rule bằng tôi luyện mô phỏng (leo đồi bị kẹt vì các họ sắc lân cận phụ thuộc nhau): mỗi màu không khoá chỉ được dịch trong giới hạn
 * (lệch sắc ≤ maxHue, sáng / tối ≤ maxUp / maxDown, độ đậm 0,85–1,3 × gốc, không đổi ấm ↔ lạnh, không thành xám); mục tiêu = số cặp vi phạm + thiếu hụt + phạt nhỏ theo độ dịch.
 * level = { colors:[{hex,cells}], edges }; lock = mảng hex không được đổi. Trả { cur, changes, fails, art, complete }.
 */
function fixPalette1(cfg, level, opt = {}) {
  const lim = Object.assign({}, FIX_LIMITS, opt.limits || {});
  const lock = new Set((opt.lock || []).map((x) => x.toLowerCase()));
  const orig = level.colors.map((c) => c.hex.toLowerCase());
  const n = orig.length; const th = thresholdFor(cfg, n);
  const cfgS = Object.assign({}, cfg, { hue: Object.assign({}, cfg.hue, { tolerance: cfg.hue.tolerance + 6, minChroma: cfg.hue.minChroma + 4 }) });
  const cand = orig.map((h, i) => (lock.has(h) ? [h] : [h, ...candidatesFor(cfg, h, lim, new Set())]));
  const move = cand.map((list, i) => list.map((h) => { const a = lch(orig[i]), b = lch(h); let dh = Math.abs(a.h - b.h); if (dh > 180) dh = 360 - dh; return h === orig[i] ? 0 : 0.35 + Math.abs(b.L - a.L) / 60 + dh / 60 + Math.abs(b.C - a.C) / 80; }));
  const pen = (arr) => {
    let f = 0, d = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (arr[i] === arr[j]) { f++; d += 1; continue; }
      const r = pairMargin(cfg, th, arr[i], arr[j]); if (!r.pass) { f++; d += -r.margin; }
      else if (r.same && !pairMargin(cfgS, th, arr[i], arr[j]).pass) d += 0.3;   // sát ranh giới: đệm nhỏ
    }
    return { f, d };
  };
  const rnd = mulberry(opt.seed || 12345);
  let idx = orig.map(() => 0);
  const score = (ix) => { const arr = ix.map((k, i) => cand[i][k]); const p = pen(arr); let m = 0; ix.forEach((k, i) => { m += move[i][k]; }); return { sc: p.f * 4 + p.d * 2 + 0.08 * m, f: p.f, arr }; };
  let cur = score(idx); let best = { ix: idx.slice(), ...cur };
  const iters = opt.iters || 6000; const free = orig.map((_, i) => i).filter((i) => cand[i].length > 1);
  for (let it = 0; it < iters && free.length && best.f > 0; it++) {
    const T = 1.5 * (1 - it / iters) + 0.02;
    const i = free[Math.floor(rnd() * free.length)];
    const k = Math.floor(rnd() * cand[i].length); if (k === idx[i]) continue;
    const nx = idx.slice(); nx[i] = k;
    const sc = score(nx);
    if (sc.sc <= cur.sc || rnd() < Math.exp((cur.sc - sc.sc) / T)) { idx = nx; cur = sc; if (sc.sc < best.sc) best = { ix: nx.slice(), ...sc }; }
  }
  const curHex = best.arr || orig;
  const fin = pen(curHex);
  return { cur: curHex, changes: curHex.map((h, i) => ({ from: orig[i], to: h })).filter((x) => x.from !== x.to), fails: fin.f, art: artScore(cfg, level, curHex), complete: fin.f === 0 };
}
/** Nhiều lần tôi luyện với hạt khác nhau: lấy phương án ít cặp vi phạm nhất, hoà thì điểm art cao hơn. */
function fixPalette(cfg, level, opt = {}) {
  let best = null;
  for (let t = 0; t < (opt.starts || 6); t++) {
    const r = fixPalette1(cfg, level, Object.assign({}, opt, { seed: 12345 + 977 * t }));
    if (!best || r.fails < best.fails || (r.fails === best.fails && r.art.score > best.art.score)) best = r;
    if (best.fails === 0 && best.art.score >= (cfg.art.ok || 70) && t >= 1) break;
  }
  return best;
}
/** Lập bảng màu K màu đạt rule, mở rộng từ `seeds` (giữ nguyên): nhiều lần chọn ngẫu nhiên có hạt cố định, lấy lần đủ K màu và "đẹp" nhất (đậm vừa, không neon, dàn đều sắc / sáng). */
function planPalette(cfg, k, seeds = [], opt = {}) {
  const base = seeds.map((x) => x.toLowerCase());
  const th = thresholdFor(cfg, k);
  const pool = new Set();
  for (let l = 14; l <= 94; l += 4) for (const c of [22, 36, 50, 64]) for (let h = 0; h < 360; h += 10) {
    const hex = lchToHex(l, c, h); const p = lch(hex);
    if (Math.abs(p.L - l) > 3 || p.C < c * 0.8 || neonness(hex) > 0.9) continue;
    pool.add(hex);
  }
  for (const l of [10, 16, 22]) pool.add(lchToHex(l, 8, 270));       // nét viền tối hơi ngả xanh
  for (const l of [96]) pool.add(lchToHex(l, 3, 90));                // trắng
  const P = [...pool];
  const ok = (set, hex) => set.every((s) => pairMargin(cfg, th, s, hex).pass);
  const dist = (a, b) => { const x = lab(a), y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  let bestSet = null; let bestScore = -1;
  for (let t = 0; t < (opt.tries || 120); t++) {
    const rnd = mulberry(1000 + t); const set = base.slice();
    while (set.length < k) {
      const opts = P.filter((h) => !set.includes(h) && ok(set, h));
      if (!opts.length) break;
      // chọn trong top theo độ xa (có nhiễu) để vừa đa dạng vừa không kẹt
      const scored = opts.map((h) => ({ h, s: (set.length ? Math.min(...set.map((x) => dist(x, h))) : 50) * (0.6 + rnd() * 0.8) })).sort((a, b) => b.s - a.s);
      set.push(scored[Math.floor(rnd() * Math.min(4, scored.length))].h);
    }
    const sc = set.length * 1000 + (set.length > 1 ? Math.min(...set.flatMap((a, i) => set.slice(i + 1).map((b) => dist(a, b)))) : 0);
    if (sc > bestScore) { bestScore = sc; bestSet = set; }
    if (set.length >= k && t >= 15) break;
  }
  return bestSet || base;
}
module.exports = { judgePalette, thresholdFor, lab, lch, deltaE2000, simulate, hueDiff, isNeutral, fixPalette, planPalette, artScore, lchToHex, pairMargin };
