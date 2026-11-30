/* Khảo sát tranh của 1000 màn: cỡ, số pixel, số màu, tier, độ khó; bảng theo tier. Chỉ đọc game repo.
 *   node survey.cjs [--src <repo>] [--json out.json] */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const SRC = arg('src', '/home/longvv/Project/crystal-fill-sort-puzzle');
const BR = createGame(SRC, []);
const N = BR.LEVEL_COUNT;
const rows = [];
for (let n = 1; n <= N; n++) {
  const d = BR.builtinLevelDef(n);
  const p = d.pic;
  const cnt = {};
  let px = 0;
  const colors = p.colors || [];
  for (const c of colors) if (c != null && c >= 0) { cnt[c] = (cnt[c] || 0) + 1; px++; }
  const per = Object.values(cnt).sort((a, b) => b - a);
  rows.push({ n, W: p.W, H: p.H, px, k: per.length, per, tier: d.tier, diff: d.difficulty, tut: !!BR.Difficulty.isTutorial(n), cols: d.cols, boxMin: d.boxMin, planParks: d.planParks });
}
const out = arg('json', null);
if (out) fs.writeFileSync(out, JSON.stringify(rows));
const q = (a, f) => { a = a.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * f))]; };
const by = {};
for (const r of rows) (by[r.tier] = by[r.tier] || []).push(r);
console.log('levels', N, 'keys', Object.keys(rows[0]).join(','));
for (const t of Object.keys(by)) {
  const a = by[t];
  const px = a.map((r) => r.px), k = a.map((r) => r.k);
  console.log(t.padEnd(8), 'n', String(a.length).padStart(4), 'px min/med/p90/max', q(px, 0), q(px, 0.5), q(px, 0.9), q(px, 1 - 1e-9), ' colours min/med/max', q(k, 0), q(k, 0.5), q(k, 1 - 1e-9), 'planParks', [...new Set(a.map((r) => r.planParks))].join('/'), 'cols', [...new Set(a.map((r) => r.cols))].join('/'));
}
const sizes = {};
for (const r of rows) { const s = r.W + 'x' + r.H; sizes[s] = (sizes[s] || 0) + 1; }
console.log('sizes', Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 14).map((e) => e.join(':')).join('  '));
// vài mốc
for (const n of [1, 5, 10, 12, 25, 40, 60, 80, 100, 120, 180, 250, 400, 700, 1000]) { const r = rows[n - 1]; console.log('L' + n, r.W + 'x' + r.H, 'px', r.px, 'k', r.k, r.tier, 'diff', r.diff, 'cols', r.cols, 'mod5 per-colour', r.per.map((x) => x % 5).join('')); }
