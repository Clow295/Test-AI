// Thử giả thuyết: bỏ giới hạn thời gian (budgetMs rất lớn) → cùng (màn, seed) cho cùng kết quả ở mọi lần/mọi máy.
// node proto-determinism.cjs 201,776,415,559,292   [--budget 1e9] [--cand N]
const path = require('path');
const { createGame, resolveRoot } = require('../playtest/lib/game-loader.cjs');
const argv = process.argv.slice(2);
const levels = (argv[0] || '201,776').split(',').map(Number);
const budget = Number((argv.find((a, i) => argv[i - 1] === '--budget')) || 1e9);
const cand = Number((argv.find((a, i) => argv[i - 1] === '--cand')) || 0) || undefined;
const root = resolveRoot({});
function gen(n) {
  const BR = createGame(root); // context mới mỗi lần = cache sạch
  const def = BR.getLevelDef(n);
  const t0 = Date.now();
  const lay = BR.Generator.generateBase(def, { noStore: true, noPack: true, budgetMs: budget, candidates: cand });
  const p = BR.Generator.packLayout(lay);
  p.genMs = 0;
  return { json: JSON.stringify(p), ms: Date.now() - t0, fail: lay.failRate };
}
for (const n of levels) {
  const a = gen(n), b = gen(n);
  console.log(`màn ${n}: ${a.json === b.json ? 'GIỐNG' : 'KHÁC'} · ${a.ms} / ${b.ms} ms · failRate ${a.fail.toFixed(3)} / ${b.fail.toFixed(3)} · ${a.json.length} B`);
}
