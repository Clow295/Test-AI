/* Nghiệm thu gói màn mới: chạy lại bộ playtest (logic 1000 màn + ca luật) trên bản game có gói mới, so với số đo gốc.
 *   node verify.cjs --pack out/bake/level-pack.js [--baseline ../playtest/out/levels.csv] [--sims 12] [--out out/verify] [--determinism 25]
 * Tiêu chí (kế hoạch): 100% giải được · 0 lỗi nghiêm trọng · cases đạt · Spearman(difficulty, thua) ≥ 0.8 · 0 màn "Khó" mà cả 2 bot thắng 100% · mỗi màn nạp < 1 s.
 * Thoát mã 1 nếu một tiêu chí không đạt. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const parse = require('../playtest/lib/args.cjs');
const { resolveRoot } = require('../playtest/lib/game-loader.cjs');

function readCsv(f) {
  const [h, ...ls] = fs.readFileSync(f, 'utf8').trim().split('\n');
  const cols = h.split(',');
  return ls.map((l) => { const v = l.split(','); const o = {}; cols.forEach((c, i) => (o[c] = v[i])); return o; });
}
function rank(a) { const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = new Array(a.length); for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2; i = j + 1; } return r; }
function spearman(x, y) { const a = rank(x), b = rank(y), n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return c / Math.sqrt(va * vb || 1); }

function stats(rows) {
  const d = rows.map((r) => +r.difficulty), c = rows.map((r) => +r.casualFail), s = rows.map((r) => +r.smartFail);
  const hardEasy = rows.filter((r) => +r.difficulty >= 60 && +r.casualFail === 0 && +r.smartFail === 0).map((r) => +r.n);
  const tiers = {};
  for (const r of rows) { const t = (tiers[r.tier] = tiers[r.tier] || { n: 0, c: 0, s: 0 }); t.n++; t.c += +r.casualFail; t.s += +r.smartFail; }
  return {
    n: rows.length,
    unsolved: rows.filter((r) => /unsolv|không giải/i.test(r.errors || '')).length,
    errs: rows.filter((r) => +r.errors && +r.errors > 0 || (r.errors && !/^\d+$/.test(r.errors))).length,
    spC: spearman(d, c), spS: spearman(d, s), hardEasy,
    maxGen: Math.max(...rows.map((r) => +r.genMs)), fromPack: rows.filter((r) => r.fromPack === 'true').length,
    tiers: Object.fromEntries(Object.entries(tiers).map(([k, t]) => [k, { n: t.n, casual: t.c / t.n, smart: t.s / t.n }])),
  };
}

function main() {
  const args = parse(process.argv.slice(2));
  if (!args.pack) { console.error('thiếu --pack <level-pack.js>'); process.exit(2); }
  const root = resolveRoot(args);
  const out = path.resolve(args.out || path.join(__dirname, 'out', 'verify'));
  const site = path.join(out, 'site');
  fs.rmSync(site, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.cpSync(root, site, { recursive: true });
  fs.copyFileSync(path.resolve(args.pack), path.join(site, 'js', 'level-pack.js'));

  const pt = path.join(__dirname, '..', 'playtest');
  const run = (file, a) => spawnSync(process.execPath, [path.join(pt, file), '--src', site, '--out', out, ...a], { stdio: 'inherit', cwd: pt });
  const lg = run('logic.cjs', ['--sims', String(args.sims || 12), '--quiet', ...(args.determinism ? ['--determinism', String(args.determinism)] : [])]);
  const cs = run('cases.cjs', []);

  const base = readCsv(path.resolve(args.baseline || path.join(pt, 'out', 'levels.csv')));
  const now = readCsv(path.join(out, 'levels.csv'));
  const A = stats(base), B = stats(now);
  const pc = (x) => (x * 100).toFixed(1) + '%';
  const L = ['# Nghiệm thu gói màn', '', `gói: ${args.pack}`, '', '| | trước | sau |', '|---|---:|---:|',
    `| số màn | ${A.n} | ${B.n} |`, `| màn nạp từ gói | ${A.fromPack} | ${B.fromPack} |`, `| màn có lỗi | ${A.errs} | ${B.errs} |`,
    `| Spearman(difficulty, thua ẩu) | ${A.spC.toFixed(2)} | ${B.spC.toFixed(2)} |`, `| Spearman(difficulty, thua giỏi) | ${A.spS.toFixed(2)} | ${B.spS.toFixed(2)} |`,
    `| màn Khó mà 2 bot thắng 100% | ${A.hardEasy.length} | ${B.hardEasy.length} |`, `| thời gian nạp lớn nhất (ms) | ${A.maxGen} | ${B.maxGen} |`, '',
    '| bậc | màn | thua ẩu trước | sau | thua giỏi trước | sau |', '|---|---:|---:|---:|---:|---:|'];
  for (const t of Object.keys(B.tiers)) L.push(`| ${t} | ${B.tiers[t].n} | ${A.tiers[t] ? pc(A.tiers[t].casual) : '-'} | ${pc(B.tiers[t].casual)} | ${A.tiers[t] ? pc(A.tiers[t].smart) : '-'} | ${pc(B.tiers[t].smart)} |`);
  const checks = [
    ['logic (0 lỗi nghiêm trọng, giải được 100%)', lg.status === 0],
    ['cases', cs.status === 0],
    ['Spearman(difficulty, thua ẩu) ≥ 0.8', B.spC >= 0.8],
    ['0 màn Khó mà 2 bot thắng 100%', B.hardEasy.length === 0],
    ['mỗi màn nạp < 1000 ms', B.maxGen < 1000],
    ['mọi màn nạp từ gói', B.fromPack === B.n],
  ];
  L.push('', '## Tiêu chí', ...checks.map(([k, ok]) => `- ${ok ? '✅' : '❌'} ${k}`));
  if (B.hardEasy.length) L.push('', 'Màn Khó dễ: ' + B.hardEasy.join(', '));
  fs.writeFileSync(path.join(out, 'verify.md'), L.join('\n') + '\n');
  console.log('\n' + L.join('\n'));
  process.exit(checks.every((c) => c[1]) ? 0 : 1);
}
main();
