/* Ảnh hưởng của TRANH khi CỐ ĐỊNH chính sách thứ tự xe: mỗi tranh sinh theo tham số (picgen) → layout nền (generateBase, không leo đồi) → áp
 * chính sách thứ tự cố định: aligned · rand1 · rand2 (ngẫu nhiên có hạt) → đo bot. Máy sinh không còn bù độ khó qua bố cục.
 *   node cf-pic-order.cjs <shard>/<n> out.json   env: BASES="[49,35]" NS=150 SEED=1 */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const { measure, layoutKey } = require('../../lib/eval-core.cjs');
const F = require('../dyepop/features.cjs');
const { gen, toEntry, rng } = require('./picgen.cjs');
const { analyze, peelRegions } = require('./pfeat.cjs');
const ROOT = process.env.ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const BASES = JSON.parse(process.env.BASES || '[49,35]'), NS = +(process.env.NS || 150), SEED = +(process.env.SEED || 1);
const [si, sn] = process.argv[2].split('/').map(Number);
const BR = createGame(ROOT);
const HEX = BR.Pictures.gamePalette.map((g) => g.hex);
function sample(i) { const R = rng(SEED * 100003 + i * 7 + 1), u = (a, b) => a + (b - a) * R(), ri = (a, b) => Math.floor(u(a, b + 1));
  return { W: ri(20, 30), H: ri(26, 32), K: ri(4, 11), skew: u(0, 1.4), bgFrac: u(0.15, 0.6), bgBands: ri(1, 3), patches: u(1, 5), sym: R() < 0.5 ? u(0.8, 1) : u(0, 0.3),
    details: ri(0, 8), detailPair: u(0, 1), outline: R() < 0.7 ? 1 : 0, strat: u(0, 1), blobs: ri(2, 4), noise: u(0.05, 0.3), minReg: 3, openColors: process.env.OPEN ? [1, 2, 3, 5, 0][ri(0, 4)] : 0, seed: 1000 * SEED + i }; }
const toTop = (lay) => { const { W, H } = lay, o = new Int16Array(W * H); for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) o[r * W + x] = lay.colors[(H - 1 - r) * W + x]; return o; };
function depthMap(lay) {
  const W = lay.W, H = lay.H, N = W * H, color = toTop(lay), has = new Uint8Array(N).fill(1), open0 = new Uint8Array(N);
  for (let r = H - lay.openRows; r < H; r++) for (let x = 0; x < W; x++) open0[r * W + x] = 1;
  const rg = F.regionsOf(W, H, color, has, false), depth = peelRegions(W, H, color, has, open0, rg), ci = new Map();
  for (let i = 0; i < N; i++) { const o = ci.get(color[i]) || { n: 0, d: 0 }; o.n++; o.d += depth[i] < 0 ? 0 : depth[i]; ci.set(color[i], o); }
  for (const o of ci.values()) o.dm = o.d / o.n; return ci;
}
function reorder(lay, mode, ci, R) {
  const key = (id) => ci.get(lay.blocks[id].color).dm;
  const cs = lay.columns.map((c) => { if (mode === 'aligned') return c.slice().sort((a, b) => key(a) - key(b)); const a = c.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; });
  const depth = {}; cs.forEach((c) => c.forEach((id, i) => { depth[id] = i; }));
  return Object.assign({}, lay, { columns: cs, blocks: lay.blocks.map((b) => Object.assign({}, b, { depth: depth[b.id] !== undefined ? depth[b.id] : b.depth })) });
}
const out = []; let k = 0;
for (const base of BASES) for (let i = 0; i < NS; i++) {
  if ((k++) % sn !== si) continue;
  const prm = sample(i), pic = gen(prm), idx = 3000 + (k % 400);
  try {
    BR.PICTURES[idx] = toEntry(pic, HEX, 'g' + i + '.png'); BR.Pictures.clearCache();
    const def = Object.assign({}, BR.getLevelDef(base)); def.pic = BR.Pictures.get(idx); def.salt = 5000 + i; def.linkRatio = 0; def.mysteryRatio = 0; def.ices = 0; def.shelves = 0; def.locks = 0; def.blasters = 0;
    const lay0 = BR.Generator.generateBase(def, { noStore: true, noPack: true, budgetMs: 2500 }), ci = depthMap(lay0), R = rng(i * 31 + base);
    const f = analyze({ W: lay0.W, H: lay0.H, color: toTop(lay0) });
    for (const [name, mode] of [['aligned', 'aligned'], ['rand1', 'rand'], ['rand2', 'rand']]) {
      const lay = reorder(lay0, mode, ci, R), lk = layoutKey(BR, lay);
      out.push({ base, i, variant: name, B: lay.blocks.length, C: lay.columns.filter((c) => c.length).length, ...f,
        casual: measure(BR, lay, lk, 'casual', { n: 120 }).fail, human: measure(BR, lay, lk, 'human', { n: 120, eps: 0.25 }).fail, smart: measure(BR, lay, lk, 'smart', { n: 50 }).fail });
    }
  } catch (e) { out.push({ base, i, error: String(e).slice(0, 120) }); }
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
