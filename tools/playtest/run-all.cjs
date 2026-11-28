/* Chạy cả bộ: tải game → logic (1000 màn) → cases (luật) → e2e (trình duyệt). Gộp kết quả vào out/summary.md.
 *   node run-all.cjs [--levels 1-1000] [--sims 6] [--skip e2e,logic] [--url ...] [--autotest]
 * Thoát mã 1 nếu bất kỳ tầng nào lỗi. */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const parse = require('./lib/args.cjs');

const args = parse(process.argv.slice(2));
const skip = new Set(String(args.skip || '').split(',').filter(Boolean));
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

const pass = (k) => (args[k] != null && args[k] !== true ? [`--${k}`, String(args[k])] : args[k] === true ? [`--${k}`] : []);
const steps = [
  ['fetch', 'fetch-game.cjs', []],
  ['logic', 'logic.cjs', [...pass('levels'), ...pass('sims'), ...pass('seed'), ...pass('workers'), ...pass('determinism'), '--quiet']],
  ['cases', 'cases.cjs', []],
  ['e2e', 'e2e.cjs', [...pass('url'), ...pass('autotest')]],
];
const res = [];
for (const [name, file, a] of steps) {
  if (skip.has(name)) { res.push([name, 'skip', 0]); continue; }
  console.log(`\n===== ${name} =====`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, file), ...a], { stdio: 'inherit', cwd: __dirname });
  res.push([name, r.status === 0 ? 'PASS' : 'FAIL', Date.now() - t0]);
}
const rd = (f) => { try { return fs.readFileSync(path.join(OUT, f), 'utf8'); } catch (e) { return ''; } };
const L = ['# Crystal Fill — playtest tổng hợp', '', `_${new Date().toISOString()}_`, '', '| Tầng | Kết quả | Thời gian |', '|---|---|---|'];
for (const [n, s, ms] of res) L.push(`| ${n} | ${s === 'PASS' ? '✅ PASS' : s === 'skip' ? '⏭ skip' : '❌ FAIL'} | ${(ms / 1000).toFixed(0)}s |`);
for (const f of ['logic-summary.md', 'e2e-summary.md']) { const s = rd(f); if (s) L.push('', '---', '', s); }
fs.writeFileSync(path.join(OUT, 'summary.md'), L.join('\n') + '\n');
console.log('\n' + L.slice(0, 4 + res.length + 1).join('\n') + `\n\nTổng hợp: ${path.join(OUT, 'summary.md')}`);
process.exit(res.some((r) => r[1] === 'FAIL') ? 1 : 0);
