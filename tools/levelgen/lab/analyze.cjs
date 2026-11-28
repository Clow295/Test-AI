const S = require('./stats.cjs');
const rows = S.load();
const EPS = [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1];
for (const r of rows) {
  r.slack = (r.slots - 1) - r.r_maxSlots;
  r.f_smartG = r.f_smart;
  const ys = [r.f_smart, r['e0.1'], r['e0.2'], r['e0.35'], r['e0.5'], r['e0.75'], r.f_casual];
  r.curve = ys;
  let a = 0; for (let i = 1; i < EPS.length; i++) a += (EPS[i] - EPS[i - 1]) * (ys[i] + ys[i - 1]) / 2;
  r.Dstar = a; // diện tích dưới đường cong lỗi ∈[0,1]
  r.Dlog = Math.log10(Math.max(a, 0.002));
}
const P = (t) => console.log(t);
P('== slack ==');
const sl = {}; for (const r of rows) { const k = r.slots + '/' + r.r_maxSlots + '→slack' + r.slack; sl[k] = (sl[k] || 0) + 1; } P(JSON.stringify(sl));
P('slack=0 count ' + rows.filter(r => r.slack <= 0).length);
P('\n== Spearman với D★ (area ε-curve) và f_human, f_casual ==');
const feats = ['n','diff','target','B','C','K','N','slots','meanGem','cvGem','minGem','tinyFrac','boxPerColor','regionsTotal','smallRegions','meanRegion','colLenMean','colLenCv','colSwitch','colorSpread','mystery','links','ices','blasters','shelves','mechKinds','open0','fronts0','good0','r_solMoves','r_parks','r_maxSlots','slack','r_colorSwitch','r_colorRunMean','r_cleanMean','r_forcedRate','r_parkRate','r_cleanSolRate','r_slotsMean','r_slotsTimeAtMax','b_wrongShare','b_wrongCost','b_wrongFatal','b_trapRate','b_altMoves'];
const out = [];
for (const f of feats) {
  const v = rows.map(r => r[f]); if (v.some(x => typeof x !== 'number' || isNaN(x))) continue;
  out.push([f, S.spearman(v, rows.map(r => r.Dstar)), S.spearman(v, rows.map(r => r.f_human)), S.spearman(v, rows.map(r => r.f_casual)), S.spearman(v, rows.map(r => r.f_smart))]);
}
out.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
P('feature'.padEnd(18) + 'D★     human  casual smart');
for (const o of out) P(o[0].padEnd(18) + o.slice(1).map(x => S.f3(x).padStart(6)).join(' '));
P('\n== Thiết kế vs đo ==');
P('Spearman(diff, D★)=' + S.f3(S.spearman(rows.map(r => r.diff), rows.map(r => r.Dstar))) + '  (diff, casual)=' + S.f3(S.spearman(rows.map(r => r.diff), rows.map(r => r.f_casual))) + ' (diff, human)=' + S.f3(S.spearman(rows.map(r => r.diff), rows.map(r => r.f_human))));
P('\n== Bot dẫn hướng so với smart (cùng tập màn; chênh = guided − smart) ==');
for (const [t, rs] of S.groupBy(rows, 'tier')) {
  const m = (k) => S.mean(rs.map(r => r['g_' + k]));
  P(t.padEnd(7) + ' smart ' + S.f3(m('smart')) + ' focus ' + S.f3(m('focus')) + ' column ' + S.f3(m('column')) + ' both ' + S.f3(m('both')));
}
const dl = (k) => rows.map(r => r['g_' + k] - r.g_smart);
for (const k of ['focus', 'column', 'both']) {
  const d = dl(k); const hard = rows.filter(r => r.f_human > 0.15);
  P(k + ': mean Δ=' + S.f3(S.mean(d)) + '  màn khó(human>0.15,n=' + hard.length + ') Δ=' + S.f3(S.mean(hard.map(r => r['g_' + k] - r.g_smart))) + ' ; #màn guided tệ hơn >0.1: ' + d.filter(x => x > 0.1).length + ', tốt hơn >0.1: ' + d.filter(x => x < -0.1).length);
}
P('\n== Mô hình ngân sách lỗi: Poisson(κ·ε) ≥ m ==');
// với mỗi màn: tìm (κ, m) tối thiểu SSE trên 5 điểm ε
function pois(l, m) { // P(X>=m)
  if (m <= 0) return 1; let s = 0, t = Math.exp(-l); for (let k = 0; k < m; k++) { s += t; t *= l / (k + 1); } return Math.max(0, 1 - s);
}
let fitErr = 0, fitN = 0; const ms = {};
for (const r of rows) {
  let best = [1e9, 0, 1];
  const obs = [[0.1, r['e0.1']], [0.2, r['e0.2']], [0.35, r['e0.35']], [0.5, r['e0.5']], [0.75, r['e0.75']]];
  for (let m = 1; m <= 6; m++) for (let k = 0.5; k <= 60; k *= 1.08) {
    let e = 0; for (const [x, y] of obs) e += (pois(k * x, m) - y) ** 2;
    if (e < best[0]) best = [e, k, m];
  }
  r.kappa = best[1]; r.m = best[2]; r.fitSSE = best[0]; fitErr += Math.sqrt(best[0] / 5); fitN++;
  ms[best[2]] = (ms[best[2]] || 0) + 1;
}
P('RMSE trung bình trên đường ε: ' + S.f3(fitErr / fitN) + ' ; phân bố m: ' + JSON.stringify(ms));
for (const f of ['kappa', 'm']) P('Spearman(' + f + ', D★)=' + S.f3(S.spearman(rows.map(r => r[f]), rows.map(r => r.Dstar))));
const hr = rows.filter(r => r.Dstar > 0.05);
for (const f of ['slack', 'r_maxSlots', 'r_parks', 'r_forcedRate', 'good0', 'solMoves', 'r_solMoves', 'C', 'B', 'mystery', 'ices', 'tinyFrac', 'cvGem']) {
  const a = hr.map(r => r[f]); if (a.some(x => typeof x !== 'number')) continue;
  P('  (trên màn D★>0.05, n=' + hr.length + ') ' + f.padEnd(14) + ' vs m ' + S.f3(S.spearman(a, hr.map(r => r.m))) + '   vs κ ' + S.f3(S.spearman(a, hr.map(r => r.kappa))));
}
require('fs').writeFileSync(__dirname + '/out/rows.json', JSON.stringify(rows));
