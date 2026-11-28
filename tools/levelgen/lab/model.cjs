/* Khớp công thức độ khó đo được (D★) và dự đoán (D̂) từ lab/out/lab.json. Chạy: node lab/model.cjs
 *   D★  = ∫0..1 F(ε)dε   — diện tích dưới đường "thua theo mức ẩu ε" của bot người (smart + nhiễu ε); 0 = không thể thua, 1 = luôn thua.
 *   d★  = 100·(D★/0.6)^(1/1.8)  — đổi sang thang 0–100 của difficulty-data.js (hiệu chỉnh trên 1000 màn: diff vs D★ trung bình theo dải).
 *   D̂   = (a0 + Σ a_i·f_i)²  — hồi quy ridge trên căn D★ (đặc trưng thiết kế + 2 số từ lời giải).  */
const fs = require('fs'); const path = require('path');
const S = require('./stats.cjs');
const rows = S.load();
const EPS = [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1];
for (const r of rows) {
  r.slack = (r.slots - 1) - r.r_maxSlots; // ô chờ dùng được = slots−1 (fullSlotsLose)
  const ys = [r.f_smart, r['e0.1'], r['e0.2'], r['e0.35'], r['e0.5'], r['e0.75'], r.f_casual];
  let a = 0; for (let i = 1; i < EPS.length; i++) a += (EPS[i] - EPS[i - 1]) * (ys[i] + ys[i - 1]) / 2;
  r.Dstar = a;
  r.dstar = 100 * Math.pow(Math.min(1, a / 0.6), 1 / 1.8);
}
const FEATS = ['C', 'slack', 'mechKinds', 'ices', 'blasters', 'shelves', 'r_cleanSolRate'];
const X = (rs) => rs.map(r => FEATS.map(f => r[f]));
const yv = (rs) => rs.map(r => Math.sqrt(r.Dstar));
const toD = (z) => Math.max(0, z) ** 2;
const toDesign = (D) => 100 * Math.pow(Math.min(1, D / 0.6), 1 / 1.8);
// kiểm chéo 5 nếp
const K = 5; const cvPred = new Array(rows.length);
for (let k = 0; k < K; k++) {
  const tr = rows.filter((_, i) => i % K !== k), idx = rows.map((_, i) => i).filter(i => i % K === k);
  const m = S.ridge(X(tr), yv(tr), 1e-2);
  for (const i of idx) cvPred[i] = m.icpt + X([rows[i]])[0].reduce((s, v, j) => s + m.coef[j] * v, 0);
}
const m = S.ridge(X(rows), yv(rows), 1e-2);
const cvD = cvPred.map(toD);
const model = { feats: FEATS, icpt: m.icpt, coef: m.coef, form: 'D̂=(icpt+Σcoef·f)^2 ; d̂=100·(D̂/0.6)^(1/1.8)', trainR2_sqrt: m.r2, cvSpearman_Dstar: S.spearman(cvD, rows.map(r => r.Dstar)), cvPearson_sqrtD: S.pearson(cvPred, yv(rows)), cvSpearman_vs_designed: S.spearman(cvD, rows.map(r => r.diff)), spearman_designed_vs_Dstar: S.spearman(rows.map(r => r.diff), rows.map(r => r.Dstar)), cvMAE_d: S.mean(cvD.map((D, i) => Math.abs(toDesign(D) - rows[i].dstar))), n: rows.length };
// vô hiệu hoá màn tut (D=0) khi báo MAE
const nt = rows.map((r, i) => i).filter(i => rows[i].tier !== 'tut');
model.cvMAE_d_noTut = S.mean(nt.map(i => Math.abs(toDesign(cvD[i]) - rows[i].dstar)));
model.cvSpearman_noTut = S.spearman(nt.map(i => cvD[i]), nt.map(i => rows[i].Dstar));
// độ lệch giữa độ khó thiết kế (diff) và độ khó đo (d★): danh sách màn lệch nhiều
const off = rows.filter(r => r.tier !== 'tut').map(r => ({ n: r.n, tier: r.tier, diff: r.diff, dstar: +r.dstar.toFixed(1), gap: +(r.dstar - r.diff).toFixed(1) }));
model.gapMean = S.mean(off.map(o => o.gap)); model.gapSd = S.sd(off.map(o => o.gap));
model.tooEasy = off.filter(o => o.gap < -35).length; model.tooHard = off.filter(o => o.gap > 35).length;
model.tooEasyList = off.filter(o => o.gap < -35).sort((a, b) => a.gap - b.gap).slice(0, 15);
model.tooHardList = off.filter(o => o.gap > 35).sort((a, b) => b.gap - a.gap).slice(0, 15);
fs.writeFileSync(path.join(__dirname, 'out', 'difficulty-model.json'), JSON.stringify(model, null, 1));
console.log(JSON.stringify({ ...model, tooEasyList: undefined, tooHardList: undefined, coef: FEATS.map((f, i) => [f, +m.coef[i].toFixed(4)]) }, null, 1));
console.log('tooEasy(gap<-35)', model.tooEasyList.map(o => o.n + ':' + o.diff + '→' + o.dstar).join(' '));
console.log('tooHard(gap>35)', model.tooHardList.map(o => o.n + ':' + o.diff + '→' + o.dstar).join(' '));
