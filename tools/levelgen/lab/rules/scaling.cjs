/* Luật co giãn theo số màn + "BR làm gì khi nâng độ khó". NỘI BỘ.  node scaling.cjs */
'use strict';
const fs = require('fs'), path = require('path');
const { q, mean } = require('./features.cjs');
const D = path.resolve(__dirname, '../../../../private/pacing-fdd/data');
const BR = JSON.parse(fs.readFileSync(path.join(D, 'layout-features-br.json'), 'utf8')).filter((r) => r.n <= 150);
const CF = JSON.parse(fs.readFileSync(path.join(D, 'layout-features-cf.json'), 'utf8')).filter((r) => r.label !== 'Tut');
function fit(rows, f, tr) { // y = a + b*ln(n) (hoặc log y)
  const xs = rows.map((r) => Math.log(r.n)), ys = rows.map((r) => tr ? Math.log(r[f]) : r[f]);
  const mx = mean(xs), my = mean(ys); let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  const b = sxy / sxx, a = my - b * mx; return { a, b, r2: syy ? (sxy * sxy) / (sxx * syy) : 0 };
}
console.log('=== Co giãn theo màn n: giá trị ≈ A·n^B (log-log) cho BR L1–150 và CF L1–100 (không tut) ===');
console.log('đặc trưng'.padEnd(14), 'BR: A       B     R²   | CF: A       B     R²   | giá trị tại n=10/30/60:  BR            CF');
const FE = ['T', 'K', 'R', 'C', 'avgStack', 'cartMedian', 'moves', 'layers'];
const out = {};
for (const f of FE) {
  const b = fit(BR.filter((r) => r[f] > 0), f, true), c = fit(CF.filter((r) => r[f] > 0), f, true);
  const at = (m, n) => Math.exp(m.a) * Math.pow(n, m.b);
  out[f] = { br: { A: Math.exp(b.a), B: b.b, r2: b.r2 }, cf: { A: Math.exp(c.a), B: c.b, r2: c.r2 } };
  console.log(f.padEnd(14), Math.exp(b.a).toFixed(1).padStart(6), b.b.toFixed(2).padStart(6), b.r2.toFixed(2).padStart(5), ' |', Math.exp(c.a).toFixed(1).padStart(6), c.b.toFixed(2).padStart(6), c.r2.toFixed(2).padStart(5), ' |', [10, 30, 60].map((n) => at(b, n).toFixed(0) + '/' + at(c, n).toFixed(0)).join('  '));
}
fs.writeFileSync(path.join(D, 'scaling-laws.json'), JSON.stringify(out));
// BR nâng độ khó thế nào: màn Hard/VeryHard so với trung vị màn Normal trong ±6 màn
console.log('\n=== BR: màn Hard/VeryHard so với màn Normal lân cận (±6 màn, L≥10) — chênh trung vị, tính theo tỉ lệ (hoặc điểm) ===');
const norm = BR.filter((r) => r.label === 'Normal');
const hard = BR.filter((r) => r.label !== 'Normal' && r.n >= 10);
const ratioF = ['T', 'K', 'R', 'C', 'avgStack', 'cartMedian', 'moves', 'layers'];
const diffF = ['openShare', 'openColors', 'lateColorShare', 'headsUsableShare', 'exactShare', 'cartsPerRegion', 'deepShare', 'hiddenShare', 'mechKinds', 'tiny3Share', 'topColor'];
const res = {};
for (const f of ratioF.concat(diffF)) {
  const d = hard.map((h) => { const nb = norm.filter((r) => Math.abs(r.n - h.n) <= 6 && r[f] != null).map((r) => r[f]); if (!nb.length || h[f] == null) return null; const m = q(nb, 0.5); return ratioF.includes(f) ? (m ? h[f] / m : null) : h[f] - m; }).filter((x) => x != null);
  res[f] = q(d, 0.5);
  console.log(f.padEnd(18), ratioF.includes(f) ? '×' + q(d, 0.5).toFixed(2) : (q(d, 0.5) >= 0 ? '+' : '') + q(d, 0.5).toFixed(2), '  (P25–P75:', q(d, 0.25).toFixed(2), '…', q(d, 0.75).toFixed(2) + ', n=' + d.length + ')');
}
fs.writeFileSync(path.join(D, 'br-hard-deltas.json'), JSON.stringify(res));
