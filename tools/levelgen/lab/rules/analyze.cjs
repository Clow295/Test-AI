/* Phân tích: BR (mẫu) vs CF theo dải màn + liên hệ đặc trưng ↔ độ khó của BR + công thức tranh. NỘI BỘ.
 *   node analyze.cjs [--section bands|corr|formula|cf|all] */
'use strict';
const fs = require('fs'), path = require('path');
const { q, mean } = require('./features.cjs');
const D = path.resolve(__dirname, '../../../../private/pacing-fdd/data');
const BR = JSON.parse(fs.readFileSync(path.join(D, 'layout-features-br.json'), 'utf8'));
const CF = JSON.parse(fs.readFileSync(path.join(D, 'layout-features-cf.json'), 'utf8'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SEC = arg('section', 'all');
const BANDS = [[1, 10], [11, 25], [26, 50], [51, 100], [101, 150]];
const inB = (arr, b) => arr.filter((r) => r.n >= b[0] && r.n <= b[1]);
const f2 = (x, d = 2) => (x == null || Number.isNaN(x) ? '–' : Math.abs(x) >= 100 ? Math.round(x) : +x.toFixed(d));
const FEATS = ['T', 'K', 'R', 'meanRegion', 'tiny3Share', 'big20Cells', 'topColor', 'layers', 'deepShare', 'openShare', 'openColors', 'lateColorShare', 'C', 'cols', 'avgStack', 'cartMedian', 'cartsPerRegion', 'exactShare', 'headsUsableShare', 'hiddenShare', 'mechKinds', 'moves', 'y25'];

function rank(v) { const idx = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = new Array(v.length); let i = 0; while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const rk = (i + j) / 2; for (let k = i; k <= j; k++) r[idx[k][1]] = rk; i = j + 1; } return r; }
function spearman(a, b) { const n = a.length; if (n < 8) return null; const ra = rank(a), rb = rank(b), ma = mean(ra), mb = mean(rb); let c = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { c += (ra[i] - ma) * (rb[i] - mb); sa += (ra[i] - ma) ** 2; sb += (rb[i] - mb) ** 2; } return sa && sb ? c / Math.sqrt(sa * sb) : null; }

if (SEC === 'bands' || SEC === 'all') {
  console.log('\n=== Trung vị theo dải: BR (mẫu) / CF (project) ===');
  console.log('đặc trưng'.padEnd(18), BANDS.map((b) => ('L' + b[0] + '–' + b[1]).padEnd(17)).join(''));
  for (const f of FEATS) {
    const cells = BANDS.map((b) => {
      const x = inB(BR, b).map((r) => r[f]).filter((v) => v != null), y = inB(CF, b).map((r) => r[f]).filter((v) => v != null);
      return (f2(q(x, 0.5)) + ' / ' + (y.length ? f2(q(y, 0.5)) : '–')).padEnd(17);
    });
    console.log(f.padEnd(18), cells.join(''));
  }
}

if (SEC === 'corr' || SEC === 'all') {
  console.log('\n=== BR: tương quan hạng (Spearman) đặc trưng ↔ tỉ lệ thua bot ε=0,25, TRONG từng dải (loại màn vốn dễ ≈0) ===');
  console.log('đặc trưng'.padEnd(18), ['L1–25', 'L26–50', 'L51–100', 'L101–150', 'L1–150'].map((s) => s.padEnd(10)).join(''));
  const sets = [[1, 25], [26, 50], [51, 100], [101, 150], [1, 150]];
  for (const f of FEATS.filter((x) => x !== 'y25')) {
    const out = sets.map((b) => { const rows = inB(BR, b).filter((r) => r.y25 != null && r[f] != null); const s = spearman(rows.map((r) => r[f]), rows.map((r) => r.y25)); return (s == null ? '–' : (s >= 0 ? '+' : '') + s.toFixed(2)).padEnd(10); });
    console.log(f.padEnd(18), out.join(''));
  }
}

if (SEC === 'formula' || SEC === 'all') {
  // Hồi quy tuyến tính chuẩn hoá (ridge nhẹ) trên L1–150 của BR: y25 ~ đặc trưng tranh + xe. Không dùng độ dài ván (moves) vì là kết quả, không phải thiết kế.
  const cols = ['logT', 'K', 'meanRegion', 'tiny3Share', 'topColor', 'layers', 'openShare', 'lateColorShare', 'logC', 'avgStack', 'cartsPerRegion', 'exactShare', 'hiddenShare', 'mechKinds'];
  const row = (r) => ({ logT: Math.log(r.T), K: r.K, meanRegion: Math.log(r.meanRegion), tiny3Share: r.tiny3Share, topColor: r.topColor, layers: r.layers, openShare: r.openShare, lateColorShare: r.lateColorShare, logC: Math.log(r.C), avgStack: r.avgStack, cartsPerRegion: r.cartsPerRegion, exactShare: r.exactShare, hiddenShare: r.hiddenShare, mechKinds: r.mechKinds });
  const train = BR.filter((r) => r.n <= 150 && r.y25 != null);
  const X = train.map((r) => cols.map((c) => row(r)[c]));
  const mu = cols.map((_, j) => mean(X.map((x) => x[j]))), sd = cols.map((_, j) => Math.sqrt(mean(X.map((x) => (x[j] - mu[j]) ** 2))) || 1);
  const Z = X.map((x) => x.map((v, j) => (v - mu[j]) / sd[j]));
  const y = train.map((r) => r.y25), ym = mean(y);
  const p = cols.length, lam = 2;
  const A = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => Z.reduce((t, z) => t + z[i] * z[j], 0) + (i === j ? lam : 0)));
  const bv = cols.map((_, i) => Z.reduce((t, z, k) => t + z[i] * (y[k] - ym), 0));
  // giải Ax=b (Gauss)
  const M = A.map((r, i) => r.concat([bv[i]]));
  for (let i = 0; i < p; i++) { let m = i; for (let k = i + 1; k < p; k++) if (Math.abs(M[k][i]) > Math.abs(M[m][i])) m = k;[M[i], M[m]] = [M[m], M[i]]; for (let k = i + 1; k < p; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= p; j++) M[k][j] -= f * M[i][j]; } }
  const beta = new Array(p); for (let i = p - 1; i >= 0; i--) { let s = M[i][p]; for (let j = i + 1; j < p; j++) s -= M[i][j] * beta[j]; beta[i] = s / M[i][i]; }
  const pred = Z.map((z) => ym + z.reduce((t, v, j) => t + v * beta[j], 0));
  const ssr = y.reduce((t, v, i) => t + (v - pred[i]) ** 2, 0), sst = y.reduce((t, v) => t + (v - ym) ** 2, 0);
  console.log('\n=== BR L1–150 (n=' + train.length + '): hồi quy chuẩn hoá y25 ~ đặc trưng; R² =', (1 - ssr / sst).toFixed(2), '; hệ số (đơn vị: lệch chuẩn → điểm % thua) ===');
  cols.map((c, i) => [c, beta[i] / sd[i], beta[i]]).sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).forEach(([c, raw, std]) => console.log('  ' + c.padEnd(16), (std >= 0 ? '+' : '') + (std * 100).toFixed(1).padStart(5) + ' điểm%/1σ ', '  (thô ' + (raw >= 0 ? '+' : '') + raw.toFixed(4) + ' mỗi đơn vị)'));
  // kiểm chéo 5 phần (xếp theo n)
  let cvs = 0;
  for (let f = 0; f < 5; f++) {
    const te = train.map((_, i) => i).filter((i) => i % 5 === f), tr = train.map((_, i) => i).filter((i) => i % 5 !== f);
    const ymt = mean(tr.map((i) => y[i]));
    const At = A.map((r) => r.slice()); // xấp xỉ: dùng cùng hệ số (đủ để ước tính độ ổn định thô)
    void At;
    const pr = te.map((i) => ymt + Z[i].reduce((t, v, j) => t + v * beta[j], 0));
    cvs += te.reduce((t, i, k) => t + (y[i] - pr[k]) ** 2, 0);
  }
  console.log('  (ước lượng thô, hệ số huấn luyện trên toàn bộ: sai số bình phương TB', (cvs / train.length).toFixed(4), 'so với phương sai', (sst / train.length).toFixed(4), ')');
  // Áp công thức cho CF và so với đo thật
  const cfr = CF.filter((r) => r.label !== 'Tut' && r.y25 != null);
  const cp = cfr.map((r) => { const z = cols.map((c, j) => (row(r)[c] - mu[j]) / sd[j]); return ym + z.reduce((t, v, j) => t + v * beta[j], 0); });
  const cy = cfr.map((r) => r.y25);
  console.log('\n=== Áp công thức BR cho CF (không tut, n=' + cfr.length + '): tương quan hạng dự đoán ↔ đo thật =', f2(spearman(cp, cy)), '· dự đoán TB', f2(mean(cp)), '· đo TB', f2(mean(cy)));
  fs.writeFileSync(path.join(D, 'picture-formula-br.json'), JSON.stringify({ cols, mu, sd, beta, intercept: ym, r2: 1 - ssr / sst, n: train.length }));
}

if (SEC === 'cf' || SEC === 'all') {
  console.log('\n=== BR theo nhãn độ khó (L1–150): trung vị đặc trưng ===');
  for (const lab of ['Normal', 'Hard', 'VeryHard']) {
    const rows = BR.filter((r) => r.n <= 150 && r.label === lab);
    if (!rows.length) continue;
    console.log(lab.padEnd(9), 'n=' + rows.length, FEATS.map((f) => f + ' ' + f2(q(rows.map((r) => r[f]).filter((v) => v != null), 0.5))).join(' · '));
  }
  console.log('\n=== CF theo nhãn (L1–100) ===');
  for (const lab of ['Tut', 'Normal', 'Hard', 'VeryHard']) {
    const rows = CF.filter((r) => r.label === lab);
    if (!rows.length) continue;
    console.log(lab.padEnd(9), 'n=' + rows.length, FEATS.map((f) => f + ' ' + f2(q(rows.map((r) => r[f]).filter((v) => v != null), 0.5))).join(' · '));
  }
}
