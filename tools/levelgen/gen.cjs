/* Sinh màn tất định → level-pack.js (đúng định dạng BR.LEVEL_PACK) + báo cáo.
 *   node gen.cjs --levels 101-110 [--seed 0] [--out out/gen] [--iters 16] [--init 8] [--coarse 64] [--twice] [--workers N] [--src dir]
 * --twice: sinh 2 lần bằng 2 pool tách biệt, so từng byte (kiểm tất định).
 * Kết quả: <out>.pack.js (gói), <out>.report.json (từng màn: đích, số đo, lịch sử loss, thời gian). */
const fs = require('fs');
const path = require('path');
const parse = require('../playtest/lib/args.cjs');
const { resolveRoot, createGame } = require('../playtest/lib/game-loader.cjs');
const { createPool } = require('./lib/pool.cjs');
const { serializePack } = require('./lib/pack.cjs');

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

async function runOnce(root, levels, opts, workers, quiet) {
  const pool = createPool({ root, size: workers });
  const t0 = Date.now();
  const res = await pool.map('genLevel', levels.map((n) => ({ n, opts })), (d, t) => { if (!quiet && (d % 10 === 0 || d === t)) process.stderr.write(`\r  ${d}/${t}`); });
  if (!quiet) process.stderr.write('\n');
  await pool.close();
  return { res, ms: Date.now() - t0 };
}

function buildPackText(BR, res, seed) {
  const items = {};
  for (const r of res) items[r.key] = r.packed;
  const header = `/* Crystal Fill — gói màn tạo sẵn, sinh bởi tools/levelgen/gen.cjs (tất định, seed ${seed}).\n * ${res.length} màn: ${res[0].n}–${res[res.length - 1].n}. Đo bằng bot ẩu / bot giỏi, xem gen.report.json. */\n`;
  return serializePack({ header, v: BR.Generator.storeVersion, made: 'levelgen seed ' + seed, items, trailingNewline: true });
}

async function main() {
  const args = parse(process.argv.slice(2));
  const levels = parseLevels(args.levels || '101-110');
  const seed = +(args.seed || 0);
  const opts = { salt: seed };
  for (const k of ['init', 'iters', 'coarse', 'raceN', 'batch', 'want', 'shortlist', 'finalN', 'finalists', 'finalHalf', 'finalMax']) if (args[k] != null) opts[k] = +args[k];
  const root = resolveRoot(args);
  const BR = createGame(root);
  const workers = args.workers ? +args.workers : undefined;

  const a = await runOnce(root, levels, opts, workers, false);
  let text = buildPackText(BR, a.res, seed);
  let identical = null;
  if (args.twice) {
    const b = await runOnce(root, levels, opts, workers, true);
    identical = buildPackText(BR, b.res, seed) === text;
    console.log(identical ? `TẤT ĐỊNH: 2 lần sinh giống hệt từng byte (${text.length} B)` : 'KHÔNG TẤT ĐỊNH: 2 lần sinh khác nhau');
    if (!identical) for (let i = 0; i < a.res.length; i++) if (JSON.stringify(a.res[i].packed) !== JSON.stringify(b.res[i].packed)) console.log('  khác ở màn', a.res[i].n);
  }

  const base = path.resolve(args.out || path.join(__dirname, 'out', 'gen'));
  fs.mkdirSync(path.dirname(base), { recursive: true });
  fs.writeFileSync(base + '.pack.js', text);
  fs.writeFileSync(base + '.report.json', JSON.stringify(a.res.map((r) => Object.assign({ ms: r.ms }, r.report)), null, 1));

  const pc = (x) => (x == null ? '   -  ' : (x * 100).toFixed(1).padStart(5) + '%');
  console.log('màn  tier     diff | đích ẩu/giỏi  | đo ẩu   người  giỏi   | thử mode        ms');
  for (const r of a.res) {
    const rp = r.report;
    console.log(String(r.n).padStart(4), String(rp.tier).padEnd(8), String(rp.difficulty).padStart(4), '|', pc(rp.target.casual), pc(rp.target.human), '|', pc(rp.final.casual), pc(rp.final.human), pc(rp.final.smart), '|', String(rp.tried).padStart(3), rp.mode.padEnd(16), r.ms);
  }
  const ms = a.res.map((r) => r.ms);
  console.log(`\n${a.res.length} màn · tổng ${(a.ms / 1000).toFixed(1)}s (${workers || 'auto'} worker) · TB ${(ms.reduce((x, y) => x + y, 0) / ms.length / 1000).toFixed(2)}s/màn · max ${(Math.max(...ms) / 1000).toFixed(2)}s`);
  const errH = a.res.filter((r) => r.report.mode === 'search').map((r) => Math.abs(r.report.final.human - r.report.target.human));
  const errC = a.res.filter((r) => r.report.mode === 'search').map((r) => Math.abs(r.report.final.casual - r.report.target.casual));
  const avg = (v) => (v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0);
  console.log(`|lệch đích| TB: ẩu ${(avg(errC) * 100).toFixed(1)}% · người ${(avg(errH) * 100).toFixed(1)}%`);
  console.log('→', base + '.pack.js');
  process.exit(identical === false ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
