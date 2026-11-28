#!/usr/bin/env node
/* Playtest LOGIC: tạo từng màn như game thật rồi cho bot chơi, kiểm bất biến, đo độ khó. Không cần trình duyệt.
 *
 *   node logic.cjs                       # cả 1000 màn, 6 ván/kiểu bot
 *   node logic.cjs --levels 1-120 --sims 10
 *   node logic.cjs --levels 5,9,250 --workers 4 --seed 7
 *   node logic.cjs --src ../../some/local/game     # test bản local thay vì .cache/site (tải bằng fetch-game.cjs)
 *   node logic.cjs --determinism 25      # cứ 25 màn thì tạo lại ở context mới để so (màn >100 tạo theo thời gian → dễ khác nhau)
 *
 * Ra: out/logic-report.json (đầy đủ), out/levels.csv (số liệu thiết kế từng màn — đầu vào cho tool auto-gen), out/logic-summary.md
 * Mã thoát 1 nếu có lỗi nghiêm trọng (bất biến, màn không giải được, kẹt, màn hướng dẫn thua…). */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { createGame, resolveRoot } = require('./lib/game-loader.cjs');
const { checkLayout } = require('./lib/invariants.cjs');
const bots = require('./lib/bots.cjs');
const parseArgs = require('./lib/args.cjs');

function parseLevels(spec, total) {
  if (!spec || spec === true) return Array.from({ length: total }, (_, i) => i + 1);
  const out = new Set();
  for (const part of String(spec).split(',')) {
    const m = part.match(/^(\d+)-(\d+)$/);
    if (m) for (let i = +m[1]; i <= Math.min(+m[2], total); i++) out.add(i);
    else if (+part >= 1 && +part <= total) out.add(+part);
  }
  return [...out].sort((a, b) => a - b);
}

const sig = (L) => {
  let h = 2166136261;
  const mix = (v) => { h = Math.imul(h ^ (v | 0), 16777619); };
  L.colors.forEach(mix);
  L.blocks.forEach((b) => { mix(b.id); mix(b.color); mix(b.count); mix(b.col); mix(b.link == null ? -1 : b.link); });
  L.columns.forEach((c) => c.forEach(mix));
  return (h >>> 0).toString(16);
};

function testLevel(BR, n, o, BR2) {
  const row = { n, errors: [], warnings: [], notes: [] };
  const def = BR.getLevelDef(n);
  Object.assign(row, { tier: def.tier, difficulty: def.difficulty, tutorial: !!def.tutorial, spamSafe: !!def.spamSafe, intro: def.intro || '', targetFail: def.targetFail });
  let layout;
  const t0 = performance.now();
  try {
    layout = BR.Generator.generate(def, { noStore: true });
  } catch (e) {
    row.errors.push('generate ném lỗi: ' + (e && e.message));
    return row;
  }
  row.genMs = Math.round(performance.now() - t0);
  row.fromPack = !!layout.fromPack;
  Object.assign(row, {
    W: layout.W, H: layout.H, cells: layout.W * layout.H, colors: new Set(layout.colors).size,
    blocks: layout.blocks.length, cols: layout.columns.length, links: layout.blocks.filter((b) => b.link != null).length / 2,
    mystery: layout.blocks.filter((b) => b.mystery).length, ices: (layout.ices || []).length, blasters: (layout.blasters || []).length,
    shelves: (layout.shelves || []).length, slotCount: layout.slotCount, layoutFailRate: layout.failRate,
    minGem: Math.min(...layout.blocks.map((b) => b.count)), maxGem: Math.max(...layout.blocks.map((b) => b.count)),
  });
  if (row.genMs > o.slowMs) row.warnings.push(`tạo màn chậm ${row.genMs}ms`);

  const before = JSON.stringify(layout.colors) + JSON.stringify(layout.columns) + JSON.stringify(layout.blocks);
  const lc = checkLayout(BR, layout, def);
  row.errors.push(...lc.errs.map((e) => 'layout: ' + e));
  row.warnings.push(...lc.warns.map((e) => 'layout: ' + e));

  // lời giải đi kèm màn
  try {
    const sv = BR.Rules.solve(layout);
    row.solveOk = !!sv.ok;
    row.solveParks = sv.parks;
    row.solveMaxSlots = sv.maxSlotsUsed;
    row.solveMoves = sv.moves.length;
    if (!sv.ok) row.errors.push('Rules.solve không thắng: ' + sv.reason);
  } catch (e) {
    row.errors.push('Rules.solve ném lỗi: ' + e.message);
  }

  // bot
  const S = o.sims;
  const seed0 = (o.seed * 1000003 + n * 9176) >>> 0;
  const agg = {};
  const add = (rep) => {
    const a = (agg[rep.kind] = agg[rep.kind] || { games: 0, won: 0, failed: 0, stuck: 0, moves: 0, maxSlots: 0 });
    a.games++;
    if (rep.status === 'won') a.won++;
    if (rep.status === 'failed') a.failed++;
    if (rep.stuck) a.stuck++;
    a.moves += rep.moves;
    a.maxSlots = Math.max(a.maxSlots, rep.maxSlots);
    for (const v of rep.violations) row.errors.push(v);
    for (const w of rep.warnings) if (row.warnings.length < 12) row.warnings.push(w);
    if (rep.stuck && rep.status === 'playing') row.errors.push(`[${rep.kind}] ván kẹt ở trạng thái playing (tô ${rep.filled}/${rep.total})`);
  };
  try {
    for (let s = 0; s < S; s++) {
      add(bots.playBot(BR, layout, 'casual', seed0 + s));
      add(bots.playBot(BR, layout, 'smart', seed0 + 100 + s));
      add(bots.playSpam(BR, layout, seed0 + 200 + s));
    }
    for (let s = 0; s < Math.max(2, S >> 1); s++) {
      add(bots.playChaos(BR, layout, seed0 + 300 + s, false));
      add(bots.playChaos(BR, layout, seed0 + 400 + s, true));
    }
    add(bots.playParkAll(BR, layout, seed0 + 500));
  } catch (e) {
    row.errors.push('bot ném lỗi: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e));
  }
  const rate = (k) => (agg[k] && agg[k].games ? 1 - agg[k].won / agg[k].games : null);
  row.casualFail = rate('casual');
  row.smartFail = rate('smart');
  row.spamFail = rate('spam');
  row.chaosFail = rate('chaos');
  row.boosterFail = rate('booster');
  row.parkAllFailed = agg.parkAll ? agg.parkAll.failed : 0;
  row.avgMoves = agg.smart ? Math.round(agg.smart.moves / agg.smart.games) : null;
  row.maxSlotsSeen = Math.max(...Object.values(agg).map((a) => a.maxSlots), 0);

  // yêu cầu theo loại màn
  if (def.tutorial || def.spamSafe) {
    if (row.smartFail > 0) row.errors.push(`màn hướng dẫn/spamSafe mà bot giỏi vẫn thua ${(row.smartFail * 100).toFixed(0)}%`);
    if (row.spamFail > 0) row.errors.push(`màn hướng dẫn/spamSafe mà kéo bừa vẫn thua ${(row.spamFail * 100).toFixed(0)}%`);
    if (row.casualFail > 0) row.warnings.push(`màn hướng dẫn: bot ẩu thua ${(row.casualFail * 100).toFixed(0)}%`);
  }
  if (row.smartFail === 1 && S >= 4) row.warnings.push('bot giỏi thua 100% (nhưng lời giải có) → có thể quá khó với người thật');
  if (row.parkAllFailed === 0 && row.blocks > row.slotCount + 1) row.errors.push('cất liên tục mà không thua (ô chờ không giới hạn?)');

  // không được làm bẩn layout dùng chung
  const after = JSON.stringify(layout.colors) + JSON.stringify(layout.columns) + JSON.stringify(layout.blocks);
  if (before !== after) row.errors.push('bot làm đổi layout dùng chung (layout bị mutate)');

  // cloneState độc lập
  try {
    const st = BR.Rules.createState(layout);
    const keep = bots.snapshot(st);
    const c = BR.Rules.cloneState(st);
    const id = BR.Rules.listActions(c)[0];
    if (id != null) BR.Rules.play(c, id, { park: true });
    if (bots.snapshot(st) !== keep) row.errors.push('cloneState không độc lập: chơi trên bản sao làm đổi ván gốc');
  } catch (e) {
    row.errors.push('cloneState ném lỗi: ' + e.message);
  }

  // tất định: tạo lại ở context mới
  if (BR2 && o.determinism && n % o.determinism === 1) {
    try {
      const L2 = BR2.Generator.generate(BR2.getLevelDef(n), { noStore: true });
      row.deterministic = sig(L2) === sig(layout);
      if (!row.deterministic) row.warnings.push(layout.fromPack ? 'gói màn tạo sẵn nhưng tạo lại ra màn khác' : 'màn tạo theo thời gian: mỗi máy/lần mở ra màn KHÁC NHAU (không tất định)');
    } catch (e) {
      row.errors.push('tạo lại để so tất định lỗi: ' + e.message);
    }
  }
  return row;
}

async function worker() {
  const { root, levels, opts } = workerData;
  const BR = createGame(root);
  const BR2 = opts.determinism ? createGame(root) : null;
  for (const n of levels) {
    let row;
    try { row = testLevel(BR, n, opts, BR2); } catch (e) { row = { n, errors: ['testLevel ném lỗi: ' + e.stack], warnings: [] }; }
    parentPort.postMessage({ row });
  }
  parentPort.postMessage({ done: true });
}

function pct(x) { return x == null ? '  - ' : (x * 100).toFixed(0).padStart(3) + '%'; }
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

function summarize(rows, meta) {
  const L = [];
  L.push(`# Crystal Fill — báo cáo playtest logic`);
  L.push('');
  L.push(`- Bản game: **${meta.version}** · nguồn: ${meta.src} · ${rows.length} màn · ${meta.sims} ván/kiểu bot · seed ${meta.seed} · ${(meta.ms / 1000).toFixed(0)}s`);
  const bad = rows.filter((r) => r.errors.length);
  const warn = rows.filter((r) => r.warnings.length);
  L.push(`- **Lỗi nghiêm trọng: ${bad.length} màn** · cảnh báo: ${warn.length} màn`);
  L.push('');
  const tiers = [...new Set(rows.map((r) => r.tier))];
  L.push('## Theo bậc độ khó');
  L.push('| bậc | màn | giải được | thua ẩu | thua giỏi | thua kéo-bừa | thua chaos+booster | xe TB | gen TB(ms) | màn lỗi |');
  L.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const t of tiers) {
    const r = rows.filter((x) => x.tier === t);
    const ok = r.filter((x) => x.solveOk).length;
    L.push(`| ${t} | ${r.length} | ${ok}/${r.length} | ${pct(mean(r.map((x) => x.casualFail).filter((v) => v != null)))} | ${pct(mean(r.map((x) => x.smartFail).filter((v) => v != null)))} | ${pct(mean(r.map((x) => x.spamFail).filter((v) => v != null)))} | ${pct(mean(r.map((x) => x.boosterFail).filter((v) => v != null)))} | ${(mean(r.map((x) => x.blocks).filter((v) => v != null)) || 0).toFixed(1)} | ${(mean(r.map((x) => x.genMs).filter((v) => v != null)) || 0).toFixed(0)} | ${r.filter((x) => x.errors.length).length} |`);
  }
  L.push('');
  L.push('## Lỗi nghiêm trọng (gộp theo loại)');
  const groups = new Map();
  for (const r of bad) for (const e of r.errors) {
    const k = e.replace(/\d+/g, '#').slice(0, 110);
    if (!groups.has(k)) groups.set(k, { n: 0, levels: [], sample: e });
    const g = groups.get(k);
    g.n++;
    if (g.levels.length < 8 && !g.levels.includes(r.n)) g.levels.push(r.n);
  }
  if (!groups.size) L.push('_Không có._');
  for (const [, g] of [...groups].sort((a, b) => b[1].n - a[1].n).slice(0, 40)) L.push(`- ×${g.n} — \`${g.sample.slice(0, 200)}\` — màn ${g.levels.join(', ')}`);
  L.push('');
  L.push('## Cảnh báo (gộp)');
  const wg = new Map();
  for (const r of warn) for (const w of r.warnings) {
    const k = w.replace(/\d+/g, '#').slice(0, 90);
    if (!wg.has(k)) wg.set(k, { n: 0, levels: [], sample: w });
    const g = wg.get(k);
    g.n++;
    if (g.levels.length < 8 && !g.levels.includes(r.n)) g.levels.push(r.n);
  }
  if (!wg.size) L.push('_Không có._');
  for (const [, g] of [...wg].sort((a, b) => b[1].n - a[1].n).slice(0, 25)) L.push(`- ×${g.n} — ${g.sample.slice(0, 160)} — màn ${g.levels.join(', ')}`);
  L.push('');
  // độ khó đo được có tăng theo độ khó thiết kế không
  const pts = rows.filter((r) => r.smartFail != null && r.casualFail != null);
  const rank = (a) => { const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = new Array(a.length); idx.forEach(([, i], k) => { r[i] = k; }); return r; };
  const spearman = (xs, ys) => { const rx = rank(xs); const ry = rank(ys); const n = xs.length; const mx = (n - 1) / 2; let num = 0; let dx = 0; let dy = 0; for (let i = 0; i < n; i++) { num += (rx[i] - mx) * (ry[i] - mx); dx += (rx[i] - mx) ** 2; dy += (ry[i] - mx) ** 2; } return num / Math.sqrt(dx * dy || 1); };
  if (pts.length > 10) {
    L.push('## Độ khó đo được vs thiết kế');
    L.push(`- Spearman(difficulty thiết kế, thua ẩu) = ${spearman(pts.map((r) => r.difficulty), pts.map((r) => r.casualFail)).toFixed(2)} · (…, thua giỏi) = ${spearman(pts.map((r) => r.difficulty), pts.map((r) => r.smartFail)).toFixed(2)}`);
    const hardEasy = pts.filter((r) => r.difficulty >= 60 && r.casualFail === 0 && r.smartFail === 0).map((r) => r.n);
    L.push(`- Màn "khó" (difficulty ≥ 60) mà cả 2 bot đều thắng 100%: ${hardEasy.length}${hardEasy.length ? ' — ' + hardEasy.slice(0, 20).join(', ') : ''}`);
    const slow = rows.filter((r) => r.genMs > meta.slowMs).map((r) => `${r.n}(${r.genMs}ms)`);
    L.push(`- Màn tạo chậm (> ${meta.slowMs}ms): ${slow.length}${slow.length ? ' — ' + slow.slice(0, 15).join(', ') : ''}`);
    const nd = rows.filter((r) => r.deterministic === false).map((r) => r.n);
    const dd = rows.filter((r) => r.deterministic != null).length;
    if (dd) L.push(`- Tất định (tạo lại ở context mới ra đúng màn cũ): ${dd - nd.length}/${dd}${nd.length ? ' — KHÁC: ' + nd.slice(0, 20).join(', ') : ''}`);
  }
  return L.join('\n') + '\n';
}

const CSV_COLS = ['n', 'tier', 'difficulty', 'intro', 'W', 'H', 'cells', 'colors', 'blocks', 'cols', 'links', 'mystery', 'ices', 'blasters', 'shelves', 'slotCount', 'minGem', 'maxGem', 'solveParks', 'solveMaxSlots', 'solveMoves', 'targetFail', 'layoutFailRate', 'casualFail', 'smartFail', 'spamFail', 'chaosFail', 'boosterFail', 'avgMoves', 'genMs', 'fromPack', 'deterministic', 'errors', 'warnings'];
function toCsv(rows) {
  const esc = (v) => (v == null ? '' : typeof v === 'number' ? (Number.isInteger(v) ? v : +v.toFixed(3)) : String(v).includes(',') ? '"' + String(v).replace(/"/g, '""') + '"' : v);
  return [CSV_COLS.join(',')].concat(rows.map((r) => CSV_COLS.map((c) => esc(c === 'errors' ? r.errors.length : c === 'warnings' ? r.warnings.length : r[c])).join(','))).join('\n') + '\n';
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = resolveRoot(args);
  if (!fs.existsSync(path.join(root, 'js', 'rules.js'))) {
    console.error(`Chưa có mã game ở ${root}. Chạy: node fetch-game.cjs`);
    process.exit(2);
  }
  const probe = createGame(root);
  const opts = {
    sims: +(args.sims || 6), seed: +(args.seed || 1), slowMs: +(args.slow || 4000),
    determinism: args.determinism === true ? 25 : +(args.determinism || 0),
  };
  const levels = parseLevels(args.levels, probe.LEVEL_COUNT);
  const nw = Math.max(1, Math.min(+(args.workers || os.availableParallelism() - 1), levels.length));
  console.log(`game ${probe.CONFIG.version} · ${levels.length} màn · ${nw} worker · ${opts.sims} ván/bot`);
  const t0 = Date.now();
  // xen kẽ để mỗi worker có cả màn nhẹ lẫn nặng
  const chunks = Array.from({ length: nw }, () => []);
  levels.forEach((n, i) => chunks[i % nw].push(n));
  const rows = [];
  let finished = 0;
  await new Promise((resolve) => {
    for (const ch of chunks) {
      const w = new Worker(__filename, { workerData: { root, levels: ch, opts } });
      w.on('message', (m) => {
        if (m.row) {
          rows.push(m.row);
          if (!args.quiet && (rows.length % 20 === 0 || rows.length === levels.length)) process.stdout.write(`\r  ${rows.length}/${levels.length}  lỗi ${rows.filter((r) => r.errors.length).length}`);
        }
        if (m.done && ++finished === nw) resolve();
      });
      w.on('error', (e) => { console.error('\nworker lỗi:', e); if (++finished === nw) resolve(); });
    }
  });
  process.stdout.write('\n');
  rows.sort((a, b) => a.n - b.n);
  const meta = { version: probe.CONFIG.version, src: root, sims: opts.sims, seed: opts.seed, ms: Date.now() - t0, slowMs: opts.slowMs, generatedAt: new Date().toISOString() };
  const outDir = path.resolve(args.out || path.join(__dirname, 'out'));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'logic-report.json'), JSON.stringify({ meta, rows }, null, 1));
  fs.writeFileSync(path.join(outDir, 'levels.csv'), toCsv(rows));
  const md = summarize(rows, meta);
  fs.writeFileSync(path.join(outDir, 'logic-summary.md'), md);
  console.log(md.split('\n').slice(0, 60).join('\n'));
  const bad = rows.filter((r) => r.errors.length).length;
  console.log(`\n→ ${outDir}/{logic-report.json, levels.csv, logic-summary.md}`);
  process.exit(bad ? 1 : 0);
}

if (isMainThread) main(); else worker();
