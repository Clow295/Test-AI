/* Chấm độ khó các màn của game đã nạp (gói tạo sẵn nếu có) bằng bot với seed cố định, sai số ≤ --half (mặc định ±3%, Wilson 95%).
 *   node evaluate.cjs --levels 1-100 [--kinds casual,smart,human,spam] [--half 0.03] [--max 1100] [--faithful 1] [--src dir]
 *                     [--out out/eval.csv] [--twice]  (đo 2 lần, báo nếu số đo khác nhau → kiểm tất định)
 * Với màn trong gói: so (casual+smart)/2 với failRate ghi trong gói (mốc kiểm chéo, gói bake bằng Generator.evaluate không có afterAction). */
const fs = require('fs');
const path = require('path');
const parse = require('../playtest/lib/args.cjs');
const { resolveRoot } = require('../playtest/lib/game-loader.cjs');
const { createPool } = require('./lib/pool.cjs');

function parseLevels(s) {
  const out = [];
  for (const part of String(s).split(',')) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = a; i <= b; i++) out.push(i);
  }
  return out;
}

async function main() {
  const args = parse(process.argv.slice(2));
  const levels = parseLevels(args.levels || '1-100');
  const kinds = {};
  for (const k of String(args.kinds || 'casual,smart,human,spam').split(',')) kinds[k] = { half: +(args.half || 0.03), min: +(args.min || 32), max: +(args.max || 1100) };
  const faithful = args.faithful == null ? true : args.faithful !== '0' && args.faithful !== 'false';
  const root = resolveRoot(args);
  const pool = createPool({ root, size: args.workers ? +args.workers : undefined });
  const items = levels.map((n) => ({ n, kinds, faithful, eps: args.eps ? +args.eps : undefined, gen: args.budget ? { budgetMs: +args.budget } : undefined }));
  const t0 = Date.now();
  const run = () => pool.map('evalLevel', items, (d, t) => { if (d % 25 === 0 || d === t) process.stderr.write(`\r  ${d}/${t}`); });
  const res = await run();
  process.stderr.write('\n');
  let nondet = 0;
  if (args.twice) {
    const res2 = await run();
    process.stderr.write('\n');
    for (let i = 0; i < res.length; i++) if (JSON.stringify(res[i].ev) !== JSON.stringify(res2[i].ev)) { nondet++; console.log('KHÁC giữa 2 lần đo: màn', res[i].n); }
  }
  await pool.close();

  const f = (x) => (x == null ? '   -  ' : (x * 100).toFixed(1).padStart(5) + '%');
  const rows = [];
  console.log('màn  tier        diff  tgt   pack   casual  smart   human   spam    ±max  ván/bot');
  for (const r of res) {
    const e = r.ev;
    const halfMax = Math.max(...['casual', 'smart', 'human', 'spam'].filter((k) => e[k]).map((k) => e[k].half));
    const mixed = e.casual && e.smart ? (e.casual.fail + e.smart.fail) / 2 : null;
    rows.push({ n: r.n, tier: r.tier, difficulty: r.difficulty, targetFail: r.targetFail, packFail: r.packFail, casual: e.casual && e.casual.fail, smart: e.smart && e.smart.fail, human: e.human && e.human.fail, spam: e.spam && e.spam.fail, mixed, halfMax, solvable: e.solve.ok });
    if (levels.length <= 120 || !e.solve.ok)
      console.log(String(r.n).padStart(4), String(r.tier).padEnd(10), String(r.difficulty).padStart(4), f(r.targetFail), f(r.fromPack ? r.packFail : null), f(e.casual && e.casual.fail), f(e.smart && e.smart.fail), f(e.human && e.human.fail), f(e.spam && e.spam.fail), (halfMax * 100).toFixed(1).padStart(5) + '%', e.casual ? e.casual.n : '');
  }
  const ok = rows.every((r) => r.solvable);
  console.log(`\n${rows.length} màn · ${((Date.now() - t0) / 1000).toFixed(1)}s · giải được: ${rows.filter((r) => r.solvable).length}/${rows.length}${args.twice ? ` · khác giữa 2 lần: ${nondet}` : ''}`);
  const withPack = res.filter((r) => r.fromPack && r.ev.casual && r.ev.smart);
  if (withPack.length) {
    const d = withPack.map((r) => (r.ev.casual.fail + r.ev.smart.fail) / 2 - r.packFail);
    const mean = d.reduce((a, b) => a + b, 0) / d.length;
    const mae = d.reduce((a, b) => a + Math.abs(b), 0) / d.length;
    console.log(`so với failRate trong gói (${withPack.length} màn): lệch TB ${(mean * 100).toFixed(1)}% · |lệch| TB ${(mae * 100).toFixed(1)}%`);
  }
  const outFile = path.resolve(args.out || path.join(__dirname, 'out', 'eval.csv'));
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const cols = Object.keys(rows[0]);
  fs.writeFileSync(outFile, [cols.join(','), ...rows.map((r) => cols.map((c) => (typeof r[c] === 'number' ? +r[c].toFixed(4) : r[c] == null ? '' : r[c])).join(','))].join('\n') + '\n');
  console.log('→', outFile);
  process.exit(ok && !nondet ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(2); });
