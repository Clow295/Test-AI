/* Block Reveal!: đặc trưng tranh (pfeat) × độ khó đo bằng bot (br-sim.json), có kiểm soát nhiễu (cỡ, số xe, cơ chế, số màn).
 * node br-pic.cjs  → out/pic-br.json + in bảng.  Chỉ đọc dữ liệu giải mã (private/blockreveal/analysis). */
'use strict';
const fs = require('fs'), path = require('path');
const { analyze } = require('./pfeat.cjs');
const ST = require('../stats.cjs');
const ROOT = '/home/longvv/.t3/projects/crystalfill/private/blockreveal/analysis/';
const main = JSON.parse(fs.readFileSync(ROOT + 'levels_main.json'));
const sim = JSON.parse(fs.readFileSync(path.join(__dirname, '../br/out/br-sim.json'))).levels;
const simBy = new Map(sim.map((s) => [s.level, s]));

const rows = [];
for (const m of main) {
  const p = JSON.parse(fs.readFileSync(ROOT + 'levels_json/P' + String(m.pool_id).padStart(3, '0') + '.json'));
  const s = simBy.get(m.level); if (!s) continue;
  const W = p.grid_w, H = p.grid_h, col = p.layers.color, act = p.layers.color_active;
  const color = new Int16Array(W * H).fill(-1), open0 = new Uint8Array(W * H);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const v = col[r][c]; if (v >= 0) { color[r * W + c] = v; if (act[r][c]) open0[r * W + c] = 1; } }
  const f = analyze({ W, H, color, open0 });
  const fl = s.flags, mechTotal = Object.values(fl).reduce((a, b) => a + (b > 0 ? 1 : 0), 0);
  rows.push({
    level: m.level, diff: m.difficulty_id, ...f,
    cars: s.cars, cols: s.cols, mechKinds: mechTotal, hiddenFrac: s.hiddenFrac,
    lossRandom: s.lossRandom, lossCasual: s.lossCasual, lossGreedy: s.lossGreedy, slack: s.slack, crit: s.path ? s.path.criticalPoints : 0,
    choice: s.path ? s.path.choicePoints : 0, effort: s.effort, unsolved: s.strongSolved && s.path ? 0 : 1, steps: s.path ? s.path.steps : 0,
  });
}
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out/pic-br.json'), JSON.stringify(rows));

// ---------- hồi quy phần dư
function resid(y, X) { // y rank, X: n×p (cột đã chuẩn hoá) + intercept
  const n = y.length, p = X[0].length + 1;
  const A = Array.from({ length: p }, () => new Array(p).fill(0)), b = new Array(p).fill(0);
  for (let i = 0; i < n; i++) { const x = [1, ...X[i]]; for (let j = 0; j < p; j++) { b[j] += x[j] * y[i]; for (let k = 0; k < p; k++) A[j][k] += x[j] * x[k]; } }
  for (let j = 1; j < p; j++) A[j][j] += 1e-6;
  const w = solveLin(A, b);
  return y.map((v, i) => { const x = [1, ...X[i]]; return v - x.reduce((s, xi, j) => s + xi * w[j], 0); });
}
function solveLin(A, y) { const n = y.length; const M = A.map((r, i) => r.concat([y[i]])); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;[M[c], M[p]] = [M[p], M[c]]; const d = M[c][c] || 1e-12; for (let k = c; k <= n; k++) M[c][k] /= d; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } } return M.map((r) => r[n]); }
const zs = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length, s = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) || 1; return a.map((v) => (v - m) / s); };

function partial(sub, xk, yk, ctl) {
  const ry = ST.rank ? ST.rank(sub.map((r) => r[yk])) : sub.map((r) => r[yk]);
  const rx = ST.rank ? ST.rank(sub.map((r) => r[xk])) : sub.map((r) => r[xk]);
  const C = sub.map((r) => ctl.map((k) => r[k]));
  const cz = ctl.map((_, j) => zs(C.map((r) => r[j])));
  const X = sub.map((_, i) => cz.map((c) => c[i]));
  const ey = resid(ry, X), ex = resid(rx, X);
  return ST.pearson(ex, ey);
}
const FEATS = ['T', 'K', 'R', 'RK', 'meanReg', 'regGini', 'reg1', 'reg10', 'smallAreaFrac', 'tinyRegFrac', 'bigAreaFrac', 'fragW', 'perim', 'regEntropy',
  'top1', 'top3', 'evenness', 'effK', 'colGini', 'tailK',
  'bgShare', 'bgColors', 'bgMax', 'subjShare', 'subjBBoxFill', 'subjCx', 'subjCy', 'subjColors', 'detailRegs', 'detailDensity', 'detailPerK',
  'symLR', 'symUD', 'symRot', 'symMax', 'symBestLR', 'subjSymLR', 'subjSymUD', 'subjSym', 'subjShapeLR', 'bgSymLR', 'detailPaired', 'regSymLR', 'regSelfLR',
  'D', 'normDepth', 'layer0Share', 'open0ColorFrac', 'pairsPerColor', 'meanLayerColors', 'deepShare', 'lateShare', 'colorStrat'];
const TARGETS = ['lossGreedy', 'lossCasual', 'lossRandom', 'slack', 'crit'];
const ctlBase = ['_lt', 'cars', 'cols', 'mechKinds', 'level'];
for (const r of rows) r._lt = Math.log(r.T);
const sub = rows.filter((r) => !r.unsolved);
const f2 = (x) => (x >= 0 ? ' ' : '') + x.toFixed(2);
console.log(`n=${sub.length}. Spearman thô (r) | phần dư sau khi trừ [log T, xe, cột, loại cơ chế, số màn] (p)`);
console.log('feature'.padEnd(15) + TARGETS.map((t) => (t + ' r/p').padEnd(17)).join(''));
const table = {};
for (const x of FEATS) {
  const line = [];
  table[x] = {};
  for (const y of TARGETS) {
    const r = ST.spearman(sub.map((q) => q[x]), sub.map((q) => q[y]));
    const ctl = ctlBase.filter((k) => k !== x && !(x === 'T' && k === '_lt'));
    const p = partial(sub, x, y, ctl);
    table[x][y] = { r, p };
    line.push((f2(r) + ' /' + f2(p)).padEnd(17));
  }
  console.log(x.padEnd(15) + line.join(''));
}
fs.writeFileSync(path.join(__dirname, 'out/pic-br-corr.json'), JSON.stringify(table));
// mô tả theo dải màn
const bands = [[1, 25], [26, 60], [61, 120], [121, 200], [201, 350]];
const mean = (a, k) => a.reduce((s, r) => s + r[k], 0) / a.length;
console.log('\nDải màn: T K RK meanReg bgShare symLR subjSym detailPaired top1 evenness | lossGreedy lossCasual');
for (const [a, b] of bands) { const g = rows.filter((r) => r.level >= a && r.level <= b); console.log(`${a}-${b} n=${g.length}`, ['T', 'K', 'RK', 'meanReg', 'bgShare', 'symLR', 'subjSym', 'detailPaired', 'top1', 'evenness', 'lossGreedy', 'lossCasual'].map((k) => mean(g, k).toFixed(2)).join('  ')); }
