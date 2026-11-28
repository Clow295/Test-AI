/* THÍ NGHIỆM THỨ TỰ XE trong cột (Crystal Fill): cùng tranh, cùng tập xe, cùng thành phần từng cột — chỉ hoán thứ tự trong cột.
 * Biến thể: orig · aligned (màu lộ sớm lên đầu cột) · anti (màu lộ muộn lên đầu) · rand×3. Đo bot ẩu / người / giỏi thua + đặc trưng thứ tự.
 * Dọn cơ chế liên kết (chuỗi xe, “?”, hộp băng, kệ, khoá, máy hút) để hoán thứ tự không phá luật.
 *   node cf-order.cjs <shard>/<n> out.json   env: LEVELS="…" */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const { measure, layoutKey } = require('../../lib/eval-core.cjs');
const F = require('../dyepop/features.cjs');
const { peelRegions } = require('./pfeat.cjs');
const ST = require('../stats.cjs');
const { rng } = require('./picgen.cjs');
const ROOT = process.env.ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const LEVELS = (process.env.LEVELS || '').split(',').map(Number).filter(Boolean);
const [si, sn] = process.argv[2].split('/').map(Number);
const BR = createGame(ROOT, ['levelgen']);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

function depthInfo(lay) {
  const W = lay.W, H = lay.H, N = W * H, color = new Int16Array(N), has = new Uint8Array(N).fill(1), open0 = new Uint8Array(N);
  for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) { color[r * W + x] = lay.colors[(H - 1 - r) * W + x]; if (r >= H - lay.openRows) open0[r * W + x] = 1; }
  const rg = F.regionsOf(W, H, color, has, false), depth = peelRegions(W, H, color, has, open0, rg), ci = new Map();
  for (let i = 0; i < N; i++) { const o = ci.get(color[i]) || { n: 0, d: 0, dmin: 99, open: 0 }; o.n++; o.d += depth[i] < 0 ? 0 : depth[i]; o.dmin = Math.min(o.dmin, depth[i] < 0 ? 99 : depth[i]); if (open0[i]) o.open++; ci.set(color[i], o); }
  for (const o of ci.values()) o.dm = o.d / o.n; return ci;
}
function feats(lay, ci) {
  const cols = lay.columns.filter((c) => c.length).map((c) => c.map((id) => lay.blocks[id])), als = [];
  for (const c of cols) { const x = c.map((_, i) => i), y = c.map((b) => ci.get(b.color).dm); const sy = Math.sqrt(mean(y.map((v) => (v - mean(y)) ** 2))); if (c.length >= 3 && sy > 0) als.push(ST.spearman(x, y)); }
  const frontOpen = cols.filter((c) => ci.get(c[0].color).open > 0).length / cols.length;
  const first2 = cols.flatMap((c) => c.slice(0, 2));
  return { alignCol: als.length ? mean(als) : 0, frontOpenFrac: frontOpen, first2Late: first2.filter((b) => ci.get(b.color).dmin >= 2).length / first2.length };
}
function reorder(lay, mode, ci, R) {
  const cols = lay.columns.map((c) => c.slice());
  const key = (id) => ci.get(lay.blocks[id].color).dm;
  const cs = cols.map((c) => {
    if (mode === 'aligned') return c.slice().sort((a, b) => key(a) - key(b));
    if (mode === 'anti') return c.slice().sort((a, b) => key(b) - key(a));
    if (mode.startsWith('soft')) { // anti mềm: sắp theo (−độ sâu + nhiễu·τ·sd) — τ càng nhỏ càng gần anti
      const tau = +mode.slice(4), ds = cols.flat().map(key), m = mean(ds), sdv = Math.sqrt(mean(ds.map((v) => (v - m) ** 2))) || 1;
      return c.map((id) => [id, -key(id) + tau * sdv * (R() * 2 - 1) * 1.7]).sort((a, b) => a[1] - b[1]).map((x) => x[0]); }
    if (mode === 'rand') { const a = c.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    return c;
  });
  const depth = {}; cs.forEach((c, ci2) => c.forEach((id, i) => { depth[id] = i; }));
  return Object.assign({}, lay, { columns: cs, blocks: lay.blocks.map((b) => Object.assign({}, b, { depth: depth[b.id] !== undefined ? depth[b.id] : b.depth })) });
}
const out = [];
LEVELS.forEach((n, li) => {
  if (li % sn !== si) return;
  try {
    const def = Object.assign({}, BR.getLevelDef(n)); // dọn cơ chế để hoán thứ tự không phá luật
    def.linkRatio = 0; def.mysteryRatio = 0; def.ices = 0; def.shelves = 0; def.locks = 0; def.blasters = 0; def.salt = 7000 + n;
    const g = BR.LevelGen.generateSync(def, { salt: 0, init: 16, iters: 20, raceN: 80, finalN: 32 }), lay0 = g.layout, ci = depthInfo(lay0), R = rng(n * 31 + 7);
    const variants = [['orig', lay0], ['aligned', reorder(lay0, 'aligned', ci, R)], ['soft2', reorder(lay0, 'soft2', ci, R)], ['soft1', reorder(lay0, 'soft1', ci, R)], ['soft0.5', reorder(lay0, 'soft0.5', ci, R)], ['anti', reorder(lay0, 'anti', ci, R)], ['rand1', reorder(lay0, 'rand', ci, R)], ['rand2', reorder(lay0, 'rand', ci, R)]];
    for (const [name, lay] of variants) {
      const lk = layoutKey(BR, lay);
      const m = { casual: measure(BR, lay, lk, 'casual', { n: 150 }).fail, human: measure(BR, lay, lk, 'human', { n: 150, eps: 0.25 }).fail, smart: measure(BR, lay, lk, 'smart', { n: 60 }).fail };
      out.push({ level: n, tier: def.tier, variant: name, ...feats(lay, ci), ...m, C: lay.columns.filter((c) => c.length).length, B: lay.blocks.length });
    }
  } catch (e) { out.push({ level: n, error: String(e).slice(0, 120) }); }
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
