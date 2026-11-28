/* node run.cjs --set shipped|all --shard i/n --out file.json [--casual 100] [--cap 30000]
 * Mỗi màn DyePop: đặc trưng tranh (bóc lớp) + cơ chế xô + đo: casual/human0.25 thua, bộ giải (ô chờ tối thiểu, nút duyệt). */
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('./sim.cjs');
const F = require('./features.cjs');
const ROOT = '/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/';
const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, v) => (x.startsWith('--') ? a.concat([[x.slice(2), v[i + 1]]]) : a), []));

function peelDye(M) {
  const s = S.initState(M);
  const depth = new Int16Array(M.N).fill(-1);
  for (let layer = 0; layer < 200; layer++) {
    const open = S.openCells(M, s);
    const cols = new Set();
    for (let i = 0; i < M.N; i++) if (open[i]) cols.add(M.col[i]);
    const sel = [];
    for (const c of cols) sel.push(...S.pourCells(M, s, c, M.N, open));
    if (!sel.length) break;
    for (const i of sel) depth[i] = layer;
    for (const i of sel) { s.filled[i] = 1; s.filledCount++; }
    for (const i of sel) for (const j of M.nb[i]) s.hid[j] = 0;
  }
  return depth;
}

function mech(L, M) {
  let hiddenB = 0, conn = 0, wallCells = 0, hidGrid = 0;
  for (const c of L.cols) for (const it of c) { if (it.b && it.b.t === 'hidden') hiddenB++; if (it.b && it.b.t === 'conn') conn++; }
  for (let i = 0; i < M.N; i++) { if (M.wall[i]) wallCells++; if (M.hid0[i]) hidGrid++; }
  const caps = M.cap;
  const meanCap = caps.reduce((a, b) => a + b, 0) / caps.length;
  // phân mảnh vùng vs xô theo màu
  const regC = new Map(), boxC = new Map();
  return { B: M.nItems, cols: M.ncol, hiddenB, connB: conn, wallCells, hidGrid, meanCap, minCap: Math.min(...caps), maxCap: Math.max(...caps) };
}

const set = args.set || 'shipped';
let levels;
if (set === 'shipped') levels = require(ROOT + 'DyePop_ThreeJS/levels.json').map((l) => ({ name: 'L' + l.lv, lv: l.lv, hard: !!l.hard, ...l }));
else {
  const all = require(ROOT + 'DyePop_LevelData/all_levels_full.json');
  levels = all.filter((l) => l.keylock_items === 0 && !(l.chocolate_targets || []).length && !l.grid.blk.some((v) => v === 2 || v === 3)).map((l, i) => ({
    name: l.resource_key, lv: null, hard: !!l.properties.hard, slots: l.slots, grid: l.grid,
    cols: l.columns.map((c) => c.map((it) => ({ c: it.color, n: it.count, b: it.blocker ? (it.blocker.type === 'Connected' ? { t: 'conn', lc_col: it.blocker.linked_col, lidx: it.blocker.connected_index } : { t: 'hidden' }) : undefined }))),
  }));
}
const [si, sn] = (args.shard || '0/1').split('/').map(Number);
const out = [];
levels.forEach((L, idx) => {
  if (idx % sn !== si) return;
  const M = S.makeLevel(L);
  const depth = peelDye(M);
  const st = F.structure({ W: M.w, H: M.h, color: M.col, depth, has: M.has, diag: false });
  const mc = mech(L, M);
  const nC = +(args.casual || 100);
  const t0 = Date.now();
  const casual = S.failRate(M, 'casual', nC, idx + 1);
  const human = S.failRate(M, 'human', Math.max(30, nC / 2 | 0), idx + 1, 0.25);
  const sl = {};
  for (const k of [1, 2, 3]) { sl['casual' + k] = S.failRate(M, 'casual', nC, idx + 1, 0, k); sl['human' + k] = S.failRate(M, 'human', Math.max(30, nC / 2 | 0), idx + 1, 0.25, k); }
  let L0 = null, nodes = 0, cut = false;
  for (let l = 0; l <= 5; l++) { const r = S.solve(M, l, +(args.cap || 30000)); nodes += r.nodes; if (r.ok) { L0 = l; break; } if (r.exhausted) cut = true; }
  out.push({ idx, name: L.name, lv: L.lv, hard: L.hard, ...st, ...mc, casual, human, ...sl, solveSlots: L0, solveNodes: nodes, solveCut: cut, ms: Date.now() - t0 });
  process.stderr.write('.');
});
fs.writeFileSync(path.resolve(args.out), JSON.stringify(out));
