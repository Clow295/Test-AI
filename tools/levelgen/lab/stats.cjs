/* Thống kê tối thiểu không phụ thuộc thư viện: Spearman, Pearson, hồi quy ridge, nhóm theo khoá. */
const fs = require('fs');
const path = require('path');
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
function rank(a) {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const r = new Array(a.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const rk = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = rk;
    i = j + 1;
  }
  return r;
}
function pearson(a, b) {
  const ma = mean(a), mb = mean(b);
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < a.length; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}
const spearman = (a, b) => pearson(rank(a), rank(b));
// giải hệ tuyến tính (Gauss, chọn trụ)
function solve(A, y) {
  const n = y.length; const M = A.map((r, i) => r.concat([y[i]]));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r) => r[n]);
}
/* ridge: X (n×p, KHÔNG gồm cột 1), chuẩn hoá cột → hệ số theo đơn vị gốc + intercept. */
function ridge(X, y, lambda = 1e-3) {
  const n = X.length, p = X[0].length;
  const mu = [], sg = [];
  for (let j = 0; j < p; j++) { const c = X.map((r) => r[j]); mu.push(mean(c)); sg.push(sd(c) || 1); }
  const Z = X.map((r) => r.map((v, j) => (v - mu[j]) / sg[j]));
  const my = mean(y);
  const A = Array.from({ length: p }, () => new Array(p).fill(0)); const b = new Array(p).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < p; j++) { b[j] += Z[i][j] * (y[i] - my); for (let k = 0; k < p; k++) A[j][k] += Z[i][j] * Z[i][k]; }
  for (let j = 0; j < p; j++) A[j][j] += lambda * n;
  const w = solve(A, b);
  const coef = w.map((v, j) => v / sg[j]);
  const icpt = my - coef.reduce((s, c, j) => s + c * mu[j], 0);
  const pred = X.map((r) => icpt + r.reduce((s, v, j) => s + coef[j] * v, 0));
  const ssr = y.reduce((s, v, i) => s + (v - pred[i]) ** 2, 0), sst = y.reduce((s, v) => s + (v - my) ** 2, 0);
  return { coef, icpt, pred, r2: 1 - ssr / sst, std: w };
}
function groupBy(rows, key) { const m = new Map(); for (const r of rows) { const k = typeof key === 'function' ? key(r) : r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; }
function load(file) {
  const d = JSON.parse(fs.readFileSync(file || path.join(__dirname, 'out', 'lab.json'), 'utf8'));
  return d.rows.filter((r) => !r.error).map((r) => {
    const x = { n: r.n, tier: r.tier, diff: r.difficulty, target: r.target, intro: r.intro || '' };
    for (const [k, v] of Object.entries(r.S)) x[k] = v;
    for (const [k, v] of Object.entries(r.rep)) x['r_' + k] = v;
    for (const [k, v] of Object.entries(r.bait)) x['b_' + k] = v;
    for (const [k, v] of Object.entries(r.fail)) x['f_' + k] = v;
    for (const [k, v] of Object.entries(r.guided)) x['g_' + k] = v;
    for (const [k, v] of Object.entries(r.eps)) x['e' + k] = v;
    return x;
  });
}
const f3 = (x) => (typeof x === 'number' ? (Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(3)) : String(x));
module.exports = { mean, sd, rank, pearson, spearman, ridge, solve, groupBy, load, f3 };
