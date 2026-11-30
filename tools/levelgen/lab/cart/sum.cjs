/* Tóm tắt các file out/<prefix>-<n>.json thành một bảng: node sum.cjs base rec [--levels 12,25,...] */
const fs = require('fs');
const args = process.argv.slice(2);
const li = args.indexOf('--levels');
const lv = li >= 0 ? args[li + 1].split(',').map(Number) : null;
const names = args.filter((a, i) => a[0] !== '-' && (li < 0 || (i !== li + 1)));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (x) => Math.round(x * 100) + '%';
const f1 = (x) => (x == null ? '-' : x.toFixed(1));
const all = {};
for (const nm of names) {
  const rows = [];
  for (const f of fs.readdirSync('out').filter((f) => f.startsWith(nm + '-') && f.endsWith('.json'))) {
    const n = +f.slice(nm.length + 1, -5);
    if (lv && !lv.includes(n)) continue;
    try { const j = JSON.parse(fs.readFileSync('out/' + f)); for (const r of Object.values(j)) rows.push(r); } catch (e) {}
  }
  rows.sort((a, b) => a.n - b.n);
  all[nm] = rows;
}
const cols = [
  ['màn', (r) => r.n], ['xe', (r) => r.carts], ['gemTB', (r) => f1(r.avg)], ['<10', (r) => pct(r.tiny)], ['%5', (r) => pct(r.r5)], ['lẻ', (r) => r.odd + '/' + r.oddMin],
  ['liền', (r) => (r.runCol != null ? r.runCol + '/' + r.runSol : '-')],
  ['kéo', (r) => r.drags], ['cất', (r) => r.parks], ['đỉnh', (r) => r.peak], ['thua', (r) => (r.fail != null ? pct(r.fail) : '-')], ['đích', (r) => (r.target != null ? pct(r.target) : '-')],
  ['giỏi', (r) => (r.botS ? pct(r.botS.win) : '-')], ['ẩu', (r) => (r.botC ? pct(r.botC.win) : '-')], ['nghĩ', (r) => (r.think ? r.think.think + '/' + r.think.steps : '-')], ['mật độ', (r) => (r.think ? pct(r.think.density) : '-')], ['chọn', (r) => (r.sense ? pct(r.sense.decideDens) : '-')], ['nghĩ*', (r) => (r.sense ? pct(r.sense.thinkDens) : '-')], ['bẫy', (r) => (r.sense ? pct(r.sense.pitfall) : '-')], ['hậu quả', (r) => (r.dec ? pct(r.dec.conseqDens) : '-')], ['sai-hn', (r) => (r.dec ? pct(r.dec.trapDens) : '-')], ['chọnTB', (r) => (r.dec ? r.dec.breadth.toFixed(1) : '-')], ['mất', (r) => (r.dec ? pct(r.dec.regret) : '-')],
];
for (const nm of names) {
  const rows = all[nm];
  console.log('== ' + nm + ' (' + rows.length + ' màn)');
  console.log(cols.map((c) => c[0].padStart(6)).join(' '));
  for (const r of rows) console.log(cols.map((c) => String(c[1](r)).padStart(6)).join(' '));
  const A = (f) => mean(rows.map(f));
  console.log('   TB: xe ' + f1(A((r) => r.carts)) + ' · gemTB ' + f1(A((r) => r.avg)) + ' · <10 ' + pct(A((r) => r.tiny)) + ' · %5 ' + pct(A((r) => r.r5)) + ' · lẻ ' + f1(A((r) => r.odd)) + ' · liền ' + f1(A((r) => r.runCol || 0)) + '/' + f1(A((r) => r.runSol || 0)) + ' · kéo ' + f1(A((r) => r.drags)) + ' · cất ' + f1(A((r) => r.parks)) + ' · thua ' + pct(A((r) => r.fail || 0)) + ' (đích ' + pct(A((r) => r.target || 0)) + ', lệch ' + pct(A((r) => Math.abs((r.fail || 0) - (r.target || 0)))) + ')' + (rows[0] && rows[0].botS ? ' · giỏi ' + pct(A((r) => r.botS.win)) + ' ẩu ' + pct(A((r) => r.botC.win)) : '') + (rows[0] && rows[0].dec ? ' · hậu quả ' + pct(A((r) => r.dec.conseqDens)) + ' (' + f1(A((r) => r.dec.conseq)) + ' bước/màn, ' + f1(A((r) => r.dec.conseq / Math.max(1, r.drags) * 100)) + '/100 lần kéo) · hiển-nhiên-sai ' + pct(A((r) => r.dec.trapDens)) + ' · chọn bừa mất ' + pct(A((r) => r.dec.regret)) : '') + (rows[0] && rows[0].sense ? ' · có lựa chọn ' + pct(A((r) => r.sense.decideDens)) + ' · nghĩ THẬT ' + pct(A((r) => r.sense.thinkDens)) + ' (' + f1(A((r) => r.sense.think)) + ' bước, bẫy ' + pct(A((r) => r.sense.pitfall)) + ')' : '') + (rows[0] && rows[0].think ? ' · mật độ nghĩ ' + pct(A((r) => r.think.density)) + ' (' + f1(A((r) => r.think.think)) + ' bước)' : ''));
}
