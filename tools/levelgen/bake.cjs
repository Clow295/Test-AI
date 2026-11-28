/* Bake toàn bộ gói màn offline → level-pack.js đầy đủ (thay sinh lúc chạy bằng tìm kiếm theo giờ).
 *   node bake.cjs [--levels 1-1000] [--keep 100] [--rebake] [--seed 0] [--out out/bake] [--chunk 48] [--workers N] [--src dir]
 * - Màn 1..--keep lấy NGUYÊN từ gói hiện có của game (đã duyệt) trừ khi --rebake.
 * - Chạy theo đợt, mỗi đợt ghi <out>/cache-<seed>.json ⇒ ngắt giữa chừng rồi chạy lại sẽ làm tiếp (kết quả từng màn tất định nên cache an toàn;
 *   đổi gen-core / mutate / bands thì xoá cache hoặc đổi --out).
 * Kết quả: <out>/level-pack.js · <out>/bake.report.json · <out>/bake.csv (đích vs đo từng màn). */
const fs = require('fs');
const path = require('path');
const parse = require('../playtest/lib/args.cjs');
const { resolveRoot, createGame } = require('../playtest/lib/game-loader.cjs');
const { createPool } = require('./lib/pool.cjs');
const { parsePack, serializePack } = require('./lib/pack.cjs');

function parseLevels(s) {
  const out = [];
  for (const part of String(s).split(',')) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    for (let i = +m[1]; i <= (m[2] ? +m[2] : +m[1]); i++) out.push(i);
  }
  return out;
}

async function main() {
  const args = parse(process.argv.slice(2));
  const levels = parseLevels(args.levels || '1-1000');
  const keep = args.rebake ? 0 : +(args.keep != null ? args.keep : 100);
  const seed = +(args.seed || 0);
  const chunk = +(args.chunk || 48);
  const root = resolveRoot(args);
  const out = path.resolve(args.out || path.join(__dirname, 'out', 'bake'));
  fs.mkdirSync(out, { recursive: true });
  const BR = createGame(root);
  const G = BR.Generator;

  const oldPack = parsePack(fs.readFileSync(path.join(root, 'js', 'level-pack.js'), 'utf8'));
  if (oldPack.v !== G.storeVersion) throw new Error(`gói cũ v=${oldPack.v} ≠ storeVersion ${G.storeVersion}`);

  const cacheFile = path.join(out, `cache-${seed}.json`);
  const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
  const todo = levels.filter((n) => !(n <= keep) && !cache[n]);
  console.log(`${levels.length} màn · giữ gói cũ ${levels.filter((n) => n <= keep).length} · đã có trong cache ${levels.filter((n) => cache[n]).length} · cần sinh ${todo.length}`);

  if (todo.length) {
    const pool = createPool({ root, size: args.workers ? +args.workers : undefined });
    const t0 = Date.now();
    for (let i = 0; i < todo.length; i += chunk) {
      const part = todo.slice(i, i + chunk);
      const res = await pool.map('genLevel', part.map((n) => ({ n, opts: { salt: seed } })));
      for (const r of res) cache[r.n] = { key: r.key, packed: r.packed, report: slim(r.report), ms: r.ms };
      fs.writeFileSync(cacheFile, JSON.stringify(cache));
      const done = Math.min(todo.length, i + chunk), el = (Date.now() - t0) / 1000;
      console.log(`  ${done}/${todo.length} · ${el.toFixed(0)}s · còn ~${(((todo.length - done) * el) / done / 60).toFixed(1)} phút`);
    }
    await pool.close();
  }

  // --repair: sinh lại các màn lệch đích lớn bằng salt khác (--salt, mặc định 1), giữ bản có loss nhỏ hơn. Chạy được nhiều vòng (salt 1, 2, …).
  if (args.repair) {
    const { specFor, loss } = require('./lib/spec.cjs');
    const salt = +(args.salt || 1);
    const tC = +(args.repairC || 0.1), tH = +(args.repairH || 0.08);
    const lossOf = (n, f) => loss(specFor(BR.getLevelDef(n)), { casual: f.casual, human: f.human, smart: f.smart });
    const bad = levels.filter((n) => {
      const c = cache[n];
      if (!c || c.report.mode !== 'search' || !c.report.final) return false;
      return Math.abs(c.report.final.casual - c.report.target.casual) > tC || Math.abs(c.report.final.human - c.report.target.human) > tH;
    });
    console.log(`repair salt ${salt}: ${bad.length} màn lệch (ẩu > ${tC * 100}% hoặc người > ${tH * 100}%)`);
    if (bad.length) {
      const pool = createPool({ root, size: args.workers ? +args.workers : undefined });
      const t0 = Date.now();
      let better = 0;
      for (let i = 0; i < bad.length; i += chunk) {
        const part = bad.slice(i, i + chunk);
        const res = await pool.map('genLevel', part.map((n) => ({ n, opts: { salt: seed * 100 + salt } })));
        for (const r of res) {
          const old = cache[r.n];
          if (lossOf(r.n, r.report.final) < lossOf(r.n, old.report.final)) { cache[r.n] = { key: r.key, packed: r.packed, report: slim(r.report), ms: old.ms + r.ms }; better++; }
          else old.ms += r.ms;
        }
        fs.writeFileSync(cacheFile, JSON.stringify(cache));
        console.log(`  ${Math.min(bad.length, i + chunk)}/${bad.length} · cải thiện ${better} · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      }
      await pool.close();
    }
  }

  // ghép gói theo thứ tự màn
  const items = {};
  const rows = [['n', 'tier', 'difficulty', 'src', 'tgtCasual', 'tgtHuman', 'casual', 'human', 'smart', 'tried', 'ms']];
  let missing = 0;
  for (const n of levels) {
    const def = BR.getLevelDef(n);
    const key = G.genKey(def);
    if (n <= keep) {
      if (!oldPack.items[key]) { missing++; continue; }
      items[key] = oldPack.items[key];
      rows.push([n, def.tier, def.difficulty, 'old', '', '', '', '', '', '', '']);
    } else {
      const c = cache[n];
      if (!c) { missing++; continue; }
      if (c.key !== key) throw new Error(`màn ${n}: khoá đổi (${c.key} ≠ ${key}) — xoá cache`);
      items[key] = c.packed;
      const r = c.report, f = r.final || {};
      rows.push([n, r.tier, r.difficulty, r.mode, r.target.casual, r.target.human, f.casual, f.human, f.smart, r.tried, c.ms]);
    }
  }
  const first = levels[0], last = levels[levels.length - 1];
  const header = `/* Crystal Fill — gói màn tạo sẵn, sinh bởi tools/levelgen/bake.cjs (tất định, seed ${seed}).\n * ${Object.keys(items).length} màn: ${first}–${last}${keep ? `; màn 1–${keep} giữ nguyên từ gói đã duyệt` : ''}. Đo bằng bot ẩu / người / giỏi, xem bake.csv. */\n`;
  const text = serializePack({ header, v: G.storeVersion, made: `levelgen bake seed ${seed}`, items, trailingNewline: true });
  fs.writeFileSync(path.join(out, 'level-pack.js'), text);
  fs.writeFileSync(path.join(out, 'bake.csv'), rows.map((r) => r.map((x) => (typeof x === 'number' ? +x.toFixed(4) : x)).join(',')).join('\n') + '\n');
  fs.writeFileSync(path.join(out, 'bake.report.json'), JSON.stringify(levels.filter((n) => cache[n]).map((n) => cache[n].report), null, 1));
  console.log(`→ ${path.join(out, 'level-pack.js')} (${(text.length / 1024).toFixed(0)} KB, ${Object.keys(items).length} màn${missing ? `, THIẾU ${missing}` : ''})`);
  if (missing) process.exit(1);
}

function slim(r) { const o = Object.assign({}, r); delete o.pool; delete o.mid; delete o.history; return o; }

main().catch((e) => { console.error(e); process.exit(2); });
