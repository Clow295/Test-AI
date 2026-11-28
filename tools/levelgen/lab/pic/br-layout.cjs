/* Block Reveal!: đặc trưng BỐ CỤC XE (cột, cỡ xe, thứ tự màu trong cột so với độ sâu mở của tranh) × độ khó bot (br-sim.json).
 * So sánh sức giải thích của: chỉ TRANH · chỉ BỐ CỤC XE · cả hai (hồi quy hạng, kiểm chéo 5 phần).
 *   node br-layout.cjs → out/layout-br.json + in bảng.  Chỉ đọc dữ liệu giải mã. */
'use strict';
const fs = require('fs'), path = require('path');
const F = require('../dyepop/features.cjs');
const { peelRegions } = require('./pfeat.cjs');
const ST = require('../stats.cjs');
const ROOT = '/home/longvv/.t3/projects/crystalfill/private/blockreveal/analysis/';
const main = JSON.parse(fs.readFileSync(ROOT + 'levels_main.json'));
const sim = new Map(JSON.parse(fs.readFileSync(path.join(__dirname, '../br/out/br-sim.json'))).levels.map((s) => [s.level, s]));
const pic = new Map(JSON.parse(fs.readFileSync(path.join(__dirname, 'out/pic-br.json'))).map((r) => [r.level, r]));
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

const rows = [];
for (const m of main) {
  const s = sim.get(m.level), pr = pic.get(m.level); if (!s || !pr || pr.unsolved) continue;
  const p = JSON.parse(fs.readFileSync(ROOT + 'levels_json/P' + String(m.pool_id).padStart(3, '0') + '.json'));
  const W = p.grid_w, H = p.grid_h, col = p.layers.color, act = p.layers.color_active, N = W * H;
  const color = new Int16Array(N).fill(-1), open0 = new Uint8Array(N), has = new Uint8Array(N);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const v = col[r][c]; if (v >= 0) { color[r * W + c] = v; has[r * W + c] = 1; if (act[r][c]) open0[r * W + c] = 1; } }
  const rg = F.regionsOf(W, H, color, has, false), depth = peelRegions(W, H, color, has, open0, rg);
  // theo màu: số ô, độ sâu TB, độ sâu nhỏ nhất, kích thước các vùng
  const cinfo = new Map();
  for (let i = 0; i < N; i++) if (has[i]) { const o = cinfo.get(color[i]) || { n: 0, d: 0, dmin: 99, open: 0 }; o.n++; o.d += depth[i] < 0 ? 0 : depth[i]; o.dmin = Math.min(o.dmin, depth[i] < 0 ? 99 : depth[i]); if (open0[i]) o.open++; cinfo.set(color[i], o); }
  for (const o of cinfo.values()) o.dm = o.d / o.n;
  const maxD = Math.max(1, ...[...cinfo.values()].map((o) => o.dm));
  // vùng mở ngay theo màu (tổng cỡ vùng có ô mở)
  const availOf = new Map(); const seen = new Set();
  for (let i = 0; i < N; i++) if (has[i] && open0[i]) { const g = rg.id[i]; if (seen.has(g)) continue; seen.add(g); availOf.set(color[i], (availOf.get(color[i]) || 0) + rg.sizes[g]); }
  // xe
  const pbs = p.portable_blocks.filter((b) => !b.IsBlockPipe || true);
  const colsMap = new Map(); for (const b of pbs) (colsMap.get(b.ColumnIndex) || colsMap.set(b.ColumnIndex, []).get(b.ColumnIndex)).push(b);
  const cols = [...colsMap.values()].map((c) => c.sort((a, b) => a.StackIndex - b.StackIndex));
  const B = pbs.length, C = cols.length, counts = pbs.map((b) => b.Count);
  const heights = cols.map((c) => c.length);
  // thứ tự: trong mỗi cột, tương quan giữa vị trí (0 = đầu) và độ sâu TB của màu → >0 = xe lộ sớm đứng đầu (aligned)
  const als = [], misFront = [];
  for (const c of cols) {
    const x = c.map((_, i) => i), y = c.map((b) => (cinfo.get(b.Color) || { dm: 0 }).dm);
    if (c.length >= 3 && sd(y) > 0) als.push(ST.spearman(x, y));
  }
  // toàn cục: vị trí xếp lớp (stack index chuẩn hoá theo cột) vs độ sâu màu
  const gx = [], gy = [];
  for (const c of cols) c.forEach((b, i) => { gx.push(i / Math.max(1, c.length - 1)); gy.push((cinfo.get(b.Color) || { dm: 0 }).dm); });
  const globalAlign = sd(gy) > 0 ? ST.spearman(gx, gy) : 0;
  // đầu cột: đổ được ngay? (màu có ô mở); tràn (Count > vùng mở)
  const fronts = cols.map((c) => c[0]);
  const frontOpen = fronts.filter((b) => (cinfo.get(b.Color) || { open: 0 }).open > 0).length;
  const frontOver = fronts.filter((b) => (cinfo.get(b.Color) || { open: 0 }).open > 0 && b.Count > (availOf.get(b.Color) || 0)).length;
  // 2 xe đầu mỗi cột: bao nhiêu xe có màu chưa mở sớm (độ sâu nhỏ nhất ≥ 2)
  const first2 = cols.flatMap((c) => c.slice(0, 2));
  const first2Late = first2.filter((b) => (cinfo.get(b.Color) || { dmin: 0 }).dmin >= 2).length / Math.max(1, first2.length);
  // xe cùng màu liền nhau trong cột; số xe/màu; đa dạng màu trong cột
  let adjSame = 0, pairsN = 0; for (const c of cols) for (let i = 1; i < c.length; i++) { pairsN++; if (c[i].Color === c[i - 1].Color) adjSame++; }
  const colorColsSpread = mean([...cinfo.keys()].map((k) => new Set(cols.map((c, ci) => (c.some((b) => b.Color === k) ? ci : -1)).filter((v) => v >= 0)).size));
  const cartsPerColor = B / cinfo.size;
  const meanRegion = pr.meanReg;
  const cm = mean(counts), cs = sd(counts);
  const hidden = pbs.filter((b) => b.Hidden).length;
  rows.push({
    level: m.level, diff: m.difficulty_id,
    // bố cục xe
    B, C, hMean: mean(heights), hMax: Math.max(...heights), hSd: sd(heights), cartsPerCol: B / C,
    cMean: cm, cSd: cs, cCV: cs / cm, cMin: Math.min(...counts), cMax: Math.max(...counts), cSmall: counts.filter((x) => x <= 4).length / B, cBig: counts.filter((x) => x >= 0.5 * (pr.T / Math.max(1, cinfo.size))).length / B,
    cartVsRegion: cm / Math.max(1, meanRegion), cartsPerColor, colorColsSpread, adjSame: pairsN ? adjSame / pairsN : 0,
    alignCol: als.length ? mean(als) : 0, alignGlobal: globalAlign,
    frontOpenFrac: frontOpen / C, frontOverFrac: frontOver / C, frontLate: 1 - frontOpen / C, first2Late,
    hiddenFrac: hidden / B,
    // độ khó
    lossGreedy: s.lossGreedy, lossCasual: s.lossCasual, lossRandom: s.lossRandom, slack: s.slack, crit: pr.crit, choice: pr.choice, steps: pr.steps,
    // tranh (đã tính ở pic-br)
    T: pr.T, K: pr.K, R: pr.R, RK: pr.RK, meanReg: pr.meanReg, bgShare: pr.bgShare, symLR: pr.symLR, lateShare: pr.lateShare, D: pr.D, deepShare: pr.deepShare, layer0Share: pr.layer0Share, top1: pr.top1, effK: pr.effK, mechKinds: pr.mechKinds,
  });
}
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out/layout-br.json'), JSON.stringify(rows));

const LAY = ['B', 'C', 'hMean', 'hMax', 'hSd', 'cMean', 'cCV', 'cMin', 'cMax', 'cSmall', 'cBig', 'cartVsRegion', 'cartsPerColor', 'colorColsSpread', 'adjSame', 'alignCol', 'alignGlobal', 'frontOpenFrac', 'frontOverFrac', 'first2Late', 'hiddenFrac'];
const PIC = ['T', 'K', 'R', 'RK', 'meanReg', 'bgShare', 'symLR', 'lateShare', 'D', 'deepShare', 'layer0Share', 'top1', 'effK'];
const TARGETS = ['lossGreedy', 'lossCasual', 'lossRandom', 'slack', 'crit'];
for (const r of rows) { r._lt = Math.log(r.T); r._lb = Math.log(r.B); r._lc = Math.log(r.cMean); }
const f2 = (x) => (x >= 0 ? ' ' : '') + x.toFixed(2);
function resid(y, X) { const n = y.length, p = X[0].length + 1; const A = Array.from({ length: p }, () => new Array(p).fill(0)), b = new Array(p).fill(0); for (let i = 0; i < n; i++) { const x = [1, ...X[i]]; for (let j = 0; j < p; j++) { b[j] += x[j] * y[i]; for (let k = 0; k < p; k++) A[j][k] += x[j] * x[k]; } } for (let j = 1; j < p; j++) A[j][j] += 1e-6; const w = ST.solve(A, b); return y.map((v, i) => { const x = [1, ...X[i]]; return v - x.reduce((s, xi, j) => s + xi * w[j], 0); }); }
const zs = (a) => { const m = mean(a), s = sd(a) || 1; return a.map((v) => (v - m) / s); };
function partial(sub, xk, yk, ctl) { const ry = ST.rank(sub.map((r) => r[yk])), rx = ST.rank(sub.map((r) => r[xk])); const cz = ctl.map((k) => zs(sub.map((r) => r[k]))); const X = sub.map((_, i) => cz.map((c) => c[i])); return ST.pearson(resid(rx, X), resid(ry, X)); }
console.log(`n=${rows.length}. Spearman thô r | phần dư p sau khi trừ [log T, số màn, loại cơ chế] (KHÔNG trừ số xe/cột vì đó là chính bố cục)`);
console.log('feature'.padEnd(16) + TARGETS.map((t) => (t + ' r/p').padEnd(17)).join(''));
for (const x of LAY) {
  console.log(x.padEnd(16) + TARGETS.map((y) => { const r = ST.spearman(rows.map((q) => q[x]), rows.map((q) => q[y])); const p = partial(rows, x, y, ['_lt', 'level', 'mechKinds']); return (f2(r) + ' /' + f2(p)).padEnd(17); }).join(''));
}
// sức giải thích: hồi quy hạng + ridge, kiểm chéo 5 phần
function cv(feats, y, k = 5) {
  const idx = rows.map((_, i) => i).sort((a, b) => ((a * 2654435761) >>> 0) - ((b * 2654435761) >>> 0));
  const ry = ST.rank(rows.map((r) => r[y])); const Xr = feats.map((f) => ST.rank(rows.map((r) => r[f])));
  let sse = 0, sst = 0; const my = mean(ry);
  for (let fold = 0; fold < k; fold++) {
    const te = idx.filter((_, i) => i % k === fold), tr = idx.filter((_, i) => i % k !== fold);
    const X = tr.map((i) => Xr.map((c) => c[i])), Y = tr.map((i) => ry[i]);
    const m = ST.ridge(X, Y, 0.05);
    for (const i of te) { const p = m.icpt + Xr.reduce((s, c, j) => s + m.coef[j] * c[i], 0); sse += (ry[i] - p) ** 2; sst += (ry[i] - my) ** 2; }
  }
  return 1 - sse / sst;
}
const CTL = ['level', 'mechKinds'];
console.log('\nR² kiểm chéo (hạng) — mỗi cột là một bộ đặc trưng:');
console.log('mục tiêu'.padEnd(12) + 'chỉ số màn+cơ chế | + TRANH | + BỐ CỤC XE | + CẢ HAI');
for (const y of TARGETS) {
  const a = cv(CTL, y), b = cv(CTL.concat(PIC), y), c = cv(CTL.concat(LAY), y), d = cv(CTL.concat(PIC, LAY), y);
  console.log(y.padEnd(12) + [a, b, c, d].map((v) => f2(v).padEnd(18)).join(''));
}
// theo nhãn / dải: bố cục xe
const mm = (a, k) => mean(a.map((x) => x[k]));
console.log('\nBố cục xe theo nhãn Difficulty (TB): B, C, hMean, cMean, cCV, alignCol, frontOpenFrac, first2Late, adjSame');
for (const d of [0, 1, 2]) { const g = rows.filter((r) => r.diff === d); console.log(['Normal', 'Hard', 'VeryHard'][d].padEnd(9), 'n', g.length, ['B', 'C', 'hMean', 'cMean', 'cCV', 'alignCol', 'frontOpenFrac', 'first2Late', 'adjSame'].map((k) => k + ' ' + mm(g, k).toFixed(2)).join('  ')); }
console.log('\nTheo dải màn: B, C, hMean, cMean, cCV, alignCol, frontOpenFrac | lossGreedy');
for (const [a, b] of [[1, 25], [26, 60], [61, 120], [121, 200], [201, 350]]) { const g = rows.filter((r) => r.level >= a && r.level <= b); console.log(`${a}-${b}`.padEnd(8), 'n', g.length, ['B', 'C', 'hMean', 'cMean', 'cCV', 'alignCol', 'frontOpenFrac', 'lossGreedy'].map((k) => k + ' ' + mm(g, k).toFixed(2)).join('  ')); }
