const S = require('./stats.cjs');
const rows = JSON.parse(require('fs').readFileSync(__dirname + '/out/rows.json', 'utf8'));
const P = console.log;
// logit-ish target: log10 D★ (đã có Dlog)
const y = rows.map(r => Math.sqrt(r.Dstar));
const sets = {
  'A. thô (C,B,K)': ['C','B','K'],
  'B. +cơ chế': ['C','B','K','ices','mechKinds','shelves','blasters','mystery','links'],
  'C. +cỡ hộp': ['C','B','K','ices','mechKinds','shelves','blasters','mystery','links','meanGem','tinyFrac','cvGem','boxPerColor','colLenMean'],
  'D. +chuỗi nước (replay)': ['C','B','K','ices','mechKinds','shelves','blasters','mystery','links','meanGem','tinyFrac','cvGem','boxPerColor','colLenMean','slack','r_cleanSolRate','r_forcedRate','r_cleanMean','r_colorRunMean','fronts0','good0'],
  'E. D + bait': ['C','B','K','ices','mechKinds','shelves','blasters','mystery','links','meanGem','tinyFrac','cvGem','boxPerColor','colLenMean','slack','r_cleanSolRate','r_forcedRate','r_cleanMean','r_colorRunMean','fronts0','good0','b_wrongShare','b_wrongCost','b_wrongFatal'],
};
const tr = rows.filter((_, i) => i % 2 === 0), te = rows.filter((_, i) => i % 2 === 1);
for (const [name, fs] of Object.entries(sets)) {
  const X = (rs) => rs.map(r => fs.map(f => r[f]));
  const m = S.ridge(X(tr), tr.map(r => Math.sqrt(r.Dstar)), 1e-2);
  const pr = X(te).map(x => m.icpt + x.reduce((s, v, j) => s + m.coef[j] * v, 0));
  const yt = te.map(r => Math.sqrt(r.Dstar));
  P(name.padEnd(28) + 'train R²=' + S.f3(m.r2) + '  test Spearman=' + S.f3(S.spearman(pr, yt)) + '  test Pearson²=' + S.f3(S.pearson(pr, yt) ** 2));
}
// hệ số chuẩn hoá của D
{
  const fs = sets['D. +chuỗi nước (replay)'];
  const m = S.ridge(rows.map(r => fs.map(f => r[f])), y, 1e-2);
  P('\nHệ số chuẩn hoá (z) mô hình D, theo |độ lớn|:');
  fs.map((f, i) => [f, m.std[i]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).forEach(([f, v]) => P('  ' + f.padEnd(16) + S.f3(v)));
}
// Heuristic cũ của game: scoring? so sánh với diff (thiết kế) — diff = target. Corr(diff, D★) = 0.89 đã có.
P('\n== Đường cong nhịp (pacing) hiện có: diff & D★ theo dải 100 màn ==');
for (let b = 0; b < 10; b++) {
  const rs = rows.filter(r => r.n > b * 100 && r.n <= (b + 1) * 100);
  const hard = rs.filter(r => r.tier === 'hard' || r.tier === 'super').length;
  P(`${String(b * 100 + 1).padStart(4)}–${(b + 1) * 100}: diff ${S.f3(S.mean(rs.map(r => r.diff)))}  D★ ${S.f3(S.mean(rs.map(r => r.Dstar)))}  human ${S.f3(S.mean(rs.map(r => r.f_human)))}  casual ${S.f3(S.mean(rs.map(r => r.f_casual)))}  hard+super ${hard}%  sd(D★) ${S.f3(S.sd(rs.map(r => r.Dstar)))}`);
}
// attempts-proxy: người chơi “thường”: thất bại = trung bình f_human ε=0.25 ≈ nội suy giữa e0.2 và e0.35
const att = (r) => { const f = r['e0.2'] + (r['e0.35'] - r['e0.2']) * (0.25 - 0.2) / 0.15; return 1 / Math.max(0.02, 1 - f); };
rows.forEach(r => r.att = att(r));
P('\nAttempts proxy (ε=0.25): theo tier'); for (const [t, rs] of S.groupBy(rows, 'tier')) P('  ' + t.padEnd(7) + S.f3(S.mean(rs.map(r => r.att))) + ' (max ' + S.f3(Math.max(...rs.map(r => r.att))) + ')');
// Sau spike: lần thử của màn kế tiếp
const next = [], spike = [];
for (let i = 0; i < rows.length - 1; i++) if (rows[i].tier === 'hard' || rows[i].tier === 'super') { spike.push(rows[i].att); next.push(rows[i + 1].att); }
P('Mean att spike ' + S.f3(S.mean(spike)) + '  → màn kế ' + S.f3(S.mean(next)) + ' (tỉ lệ ' + S.f3(S.mean(next) / S.mean(spike)) + '; mục tiêu lý thuyết 0.48)');
// chuỗi D★ theo vị trí trong chu kỳ 10
const cyc = {}; rows.forEach(r => { const k = (r.n - 1) % 10; (cyc[k] = cyc[k] || []).push(r.diff); });
P('diff TB theo vị trí (n-1)%10: ' + Object.keys(cyc).map(k => S.f3(S.mean(cyc[k]))).join(' '));
// tự tương quan lag-1 của diff
const d = rows.map(r => r.diff); P('lag-1 autocorr diff ' + S.f3(S.pearson(d.slice(0, -1), d.slice(1))) + ' ; D★ ' + S.f3(S.pearson(rows.slice(0, -1).map(r => r.Dstar), rows.slice(1).map(r => r.Dstar))));
// Intro của cơ chế
P('\nMàn giới thiệu cơ chế (intro):');
rows.filter(r => r.intro).slice(0, 12).forEach(r => P('  n=' + r.n + ' intro=' + r.intro + ' tier=' + r.tier + ' diff=' + r.diff + ' D★=' + S.f3(r.Dstar)));
// Cải tiến số lượng gem / màu: effect trong từng bậc C
P('\n== Số màu C: D★ & human fail ==');
const byC = S.groupBy(rows, r => r.C); [...byC.keys()].sort((a, b) => a - b).forEach(c => { const rs = byC.get(c); P('  C=' + c + ' n=' + rs.length + ' D★ ' + S.f3(S.mean(rs.map(r => r.Dstar))) + ' meanGem ' + S.f3(S.mean(rs.map(r => r.meanGem))) + ' B ' + S.f3(S.mean(rs.map(r => r.B))) + ' diff ' + S.f3(S.mean(rs.map(r => r.diff)))); });
// trong cùng C & cùng tier normal: ảnh hưởng của meanGem, tinyFrac, slack
const nn = rows.filter(r => r.tier === 'normal');
P('\nTier normal (n=' + nn.length + ') — Spearman với D★ SAU khi gạt C bằng cách chia nhóm C:');
for (const f of ['meanGem','tinyFrac','cvGem','slack','r_cleanSolRate','r_forcedRate','r_colorRunMean','r_cleanMean','fronts0','b_wrongShare','colLenMean','boxPerColor']) {
  let w = 0, tot = 0; for (const [c, rs] of S.groupBy(nn, r => r.C)) if (rs.length >= 20) { w += rs.length * S.spearman(rs.map(r => r[f]), rs.map(r => r.Dstar)); tot += rs.length; }
  P('  ' + f.padEnd(16) + S.f3(w / tot));
}
// bait: màn smart thua >10%
P('\nMàn smart thua >10%: ' + rows.filter(r => r.f_smart > 0.1).length + '; >25%: ' + rows.filter(r => r.f_smart > 0.25).length + ' ; màn human thua>50%: ' + rows.filter(r => r.f_human > 0.5).length);
require('fs').writeFileSync(__dirname + '/out/rows.json', JSON.stringify(rows));
