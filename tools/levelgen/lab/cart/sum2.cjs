/* Bảng so sánh gọn nhiều cấu hình (mỗi cấu hình một file out/<tên>-all.json): node sum2.cjs vBase vA vB ... */
const fs = require('fs');
const names = process.argv.slice(2);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (x) => Math.round(x * 100) + '%';
const f1 = (x) => (x == null || Number.isNaN(x) ? '-' : x.toFixed(1));
const rows = {};
for (const nm of names) rows[nm] = Object.values(JSON.parse(fs.readFileSync('out/' + nm + '-all.json')));
const cols = [
  ['xe', (r) => r.carts, f1], ['gemTB', (r) => r.avg, f1], ['<10', (r) => r.tiny, pct], ['%5', (r) => r.r5, pct], ['lẻ', (r) => r.odd, f1], ['liềnC', (r) => r.runCol, f1], ['liềnG', (r) => r.runSol, f1],
  ['kéo', (r) => r.drags, f1], ['cất', (r) => r.parks, f1], ['thua', (r) => r.fail, pct], ['lệch', (r) => Math.abs((r.fail || 0) - (r.target || 0)), pct],
  ['giỏi', (r) => r.botS && r.botS.win, pct], ['ẩu', (r) => r.botC && r.botC.win, pct], ['cách', (r) => r.gap, pct],
  ['soSố', (r) => r.forks && r.forks.fitDens, pct], ['nướcPhí', (r) => r.forks && r.forks.wasteShare, pct], ['hậuquả', (r) => r.dec && r.dec.conseqDens, pct], ['saiHN', (r) => r.dec && r.dec.trapDens, pct], ['mất', (r) => r.dec && r.dec.regret, pct], ['ms', (r) => r.ms, (x) => Math.round(x / 1000) + 's'],
];
console.log('cfg'.padEnd(8) + cols.map((c) => c[0].padStart(7)).join(''));
for (const nm of names) {
  const rs = rows[nm];
  console.log(nm.padEnd(8) + cols.map(([, f, fmt]) => String(fmt(mean(rs.map((r) => f(r) || 0)))).padStart(7)).join('') + '   (' + rs.length + ' màn)');
}
