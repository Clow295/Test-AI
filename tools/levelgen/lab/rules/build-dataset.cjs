/* Dựng bảng đặc trưng tranh + layout cho BR (350 màn Main, JSON gốc) và CF (100 màn của game) kèm độ khó đo bằng bot.
 *   node build-dataset.cjs [--cf-root <repo game>] [--cf-eps <cf-tempo json>]    → private/pacing-fdd/data/layout-features-{br,cf}.json
 * Độ khó: y25 = tỉ lệ thua bot "người thật" ε=0,25 (BR: playtest p1.e25; CF: cf-tempo.cjs). */
'use strict';
const fs = require('fs'), path = require('path');
const { features } = require('./features.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../../../..');
const AN = path.join(ROOT, 'private/blockreveal/analysis');
const OUT = path.join(ROOT, 'private/pacing-fdd/data');

// ---- BR ----
const main = JSON.parse(fs.readFileSync(path.join(AN, 'levels_main.json'), 'utf8'));
const br = [];
for (const m of main) {
  const p = JSON.parse(fs.readFileSync(path.join(AN, 'levels_json', 'P' + String(m.pool_id).padStart(3, '0') + '.json'), 'utf8'));
  const W = p.grid_w, H = p.grid_h;
  const colors = [], open = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { colors.push(p.layers.color[r][c]); open.push(!!p.layers.color_active[r][c] && p.layers.color[r][c] >= 0); }
  const carts = p.portable_blocks.filter((b) => b.Count > 0).map((b) => ({ col: b.ColumnIndex, stack: b.StackIndex, color: b.Color, count: b.Count, hidden: !!b.Hidden, link: !!b.LinkId, chain: !!b.ChainId }));
  const mech = { hidden: m.pb_hidden, link: m.pb_link_blocks, chain: m.pb_chain_blocks, tube: m.pb_tube_blocks, ice: m.pb_ice_blocks, pipe: m.pb_pipe_blocks, lock: m.pb_lock_blocks, hammer: m.pb_hammer_blocks, cellIce: m.cell_ice_cells, key: m.cell_key_cells, vacuum: m.n_vacuums, wood: m.n_wood_planes, shutter: m.n_shutters, obstacle: m.n_real_obstacles, frame: m.n_frames, curtain: m.n_curtains };
  const f = features({ W, H, colors, open, carts, mech });
  let y25 = null, y10 = null, moves = null, peakHold = null;
  try { const pt = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/levelgen/lab/br/out/playtest', 'L' + String(m.level).padStart(3, '0') + '.json'), 'utf8')); y25 = 1 - pt.p1.e25.win; y10 = 1 - pt.p1.e10.win; moves = pt.p1.e10.moves; peakHold = pt.p1.e10.peakHold; } catch (e) { /* chưa có */ }
  br.push(Object.assign({ n: m.level, label: m.difficulty, W, H, y25, y10, moves, peakHold }, f));
}
fs.writeFileSync(path.join(OUT, 'layout-features-br.json'), JSON.stringify(br));

// ---- CF ----
const { createGame } = require(path.join(ROOT, 'tools/playtest/lib/game-loader.cjs'));
const CFROOT = path.resolve(arg('cf-root', '/home/longvv/Project/crystal-fill-sort-puzzle'));
const BRG = createGame(CFROOT); BRG.Difficulty.load();
const G = BRG.Generator;
let eps = {};
try { for (const r of JSON.parse(fs.readFileSync(arg('cf-eps', path.join(OUT, 'cf-now2.json')), 'utf8'))) eps[r.level] = r; } catch (e) { /* không có số đo */ }
const cf = [];
for (let n = 1; n <= 100; n++) {
  const def = BRG.getLevelDef(n);
  const lay = G.generate(def, { noStore: true, budgetMs: 4000, candidates: 8, sims: 20, finalSims: 20 });
  const W = lay.W, H = lay.H;
  const colors = Array.from(lay.colors);
  const open = colors.map((c, i) => i < Math.min(H, lay.openRows) * W);
  const byId = {}; lay.blocks.forEach((b) => { byId[b.id] = b; });
  const carts = lay.blocks.map((b) => ({ col: b.col, stack: b.depth, color: b.color, count: b.count, hidden: !!b.mystery, link: b.link != null, chain: false }));
  const mech = { hidden: carts.filter((c) => c.hidden).length, link: carts.filter((c) => c.link).length, cellIce: (lay.ices || []).reduce((t, x) => t + x.cells.length, 0), blaster: (lay.blasters || []).length, shelf: (lay.shelves || []).length };
  const f = features({ W, H, colors, open, carts, mech, diag: !!lay.diagonal });
  const f4 = features({ W, H, colors, open, carts, mech, diag: false });
  const e = eps[n];
  const tag = BRG.Difficulty.tagFlags ? BRG.Difficulty.tagFlags(def) : {};
  cf.push(Object.assign({ n, label: def.tutorial ? 'Tut' : tag.superHard ? 'VeryHard' : tag.hard ? 'Hard' : 'Normal', W, H, slotCount: lay.slotCount, y0: e ? e.curve[0] : null, y25: e ? e.curve[2] : null, y10: e ? e.curve[1] : null, y50: e ? e.curve[3] : null, y90: e ? e.curve[5] : null, moves: e ? e.moves[1] : null, drought: e ? e.maxSilent[3] : null, spamSafe: !!def.spamSafe, targetFail: def.targetFail, diag: !!lay.diagonal, R4: f4.R, tiny3Share4: f4.tiny3Share }, f));
}
fs.writeFileSync(path.join(OUT, 'layout-features-cf.json'), JSON.stringify(cf));
console.log('BR', br.length, 'CF', cf.length, '→', OUT);
