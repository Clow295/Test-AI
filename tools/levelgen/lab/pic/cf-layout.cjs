/* Crystal Fill: đặc trưng BỐ CỤC XE của màn sinh ra (cùng bộ với br-layout.cjs) + độ khó đạt được + đặc trưng tranh, để so với Block Reveal!.
 *   node cf-layout.cjs <shard>/<n> out.json   env: LEVELS="6,8,…" OPTS='{"init":16,"iters":20,"raceN":80,"finalN":32}' */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const F = require('../dyepop/features.cjs');
const { analyze, peelRegions } = require('./pfeat.cjs');
const ST = require('../stats.cjs');
const ROOT = process.env.ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const LEVELS = (process.env.LEVELS || '').split(',').map(Number).filter(Boolean);
const OPTS = Object.assign({ salt: 0 }, JSON.parse(process.env.OPTS || '{"init":16,"iters":20,"raceN":80,"finalN":32}'));
const [si, sn] = process.argv[2].split('/').map(Number);
const BR = createGame(ROOT, ['levelgen']);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

function layoutFeatures(lay) {
  const W = lay.W, H = lay.H, N = W * H;
  const color = new Int16Array(N), has = new Uint8Array(N).fill(1), open0 = new Uint8Array(N);
  for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) { color[r * W + x] = lay.colors[(H - 1 - r) * W + x]; if (r >= H - lay.openRows) open0[r * W + x] = 1; }
  const rg = F.regionsOf(W, H, color, has, false), depth = peelRegions(W, H, color, has, open0, rg);
  const cinfo = new Map();
  for (let i = 0; i < N; i++) { const o = cinfo.get(color[i]) || { n: 0, d: 0, dmin: 99, open: 0 }; o.n++; o.d += depth[i] < 0 ? 0 : depth[i]; o.dmin = Math.min(o.dmin, depth[i] < 0 ? 99 : depth[i]); if (open0[i]) o.open++; cinfo.set(color[i], o); }
  for (const o of cinfo.values()) o.dm = o.d / o.n;
  const availOf = new Map(), seen = new Set();
  for (let i = 0; i < N; i++) if (open0[i]) { const g = rg.id[i]; if (seen.has(g)) continue; seen.add(g); availOf.set(color[i], (availOf.get(color[i]) || 0) + rg.sizes[g]); }
  const blocks = lay.blocks, cols = lay.columns.filter((c) => c.length).map((c) => c.map((id) => blocks[id]));
  const B = blocks.length, C = cols.length, counts = blocks.map((b) => b.count), heights = cols.map((c) => c.length);
  const als = [];
  for (const c of cols) { const x = c.map((_, i) => i), y = c.map((b) => (cinfo.get(b.color) || { dm: 0 }).dm); if (c.length >= 3 && sd(y) > 0) als.push(ST.spearman(x, y)); }
  const gx = [], gy = []; for (const c of cols) c.forEach((b, i) => { gx.push(i / Math.max(1, c.length - 1)); gy.push((cinfo.get(b.color) || { dm: 0 }).dm); });
  const fronts = cols.map((c) => c[0]);
  const frontOpen = fronts.filter((b) => (cinfo.get(b.color) || { open: 0 }).open > 0).length;
  const frontOver = fronts.filter((b) => (cinfo.get(b.color) || { open: 0 }).open > 0 && b.count > (availOf.get(b.color) || 0)).length;
  const first2 = cols.flatMap((c) => c.slice(0, 2));
  let adj = 0, pn = 0; for (const c of cols) for (let i = 1; i < c.length; i++) { pn++; if (c[i].color === c[i - 1].color) adj++; }
  const nC = cinfo.size, T = N, meanReg = T / rg.sizes.length;
  return { B, C, hMean: mean(heights), hMax: Math.max(...heights), hSd: sd(heights), cMean: mean(counts), cCV: sd(counts) / mean(counts), cMin: Math.min(...counts), cMax: Math.max(...counts),
    cSmall: counts.filter((x) => x <= 4).length / B, cBig: counts.filter((x) => x >= 0.5 * (T / nC)).length / B, cartVsRegion: mean(counts) / meanReg, cartsPerColor: B / nC,
    colorColsSpread: mean([...cinfo.keys()].map((k) => new Set(cols.map((c, ci) => (c.some((b) => b.color === k) ? ci : -1)).filter((v) => v >= 0)).size)), adjSame: pn ? adj / pn : 0,
    alignCol: als.length ? mean(als) : 0, alignGlobal: sd(gy) > 0 ? ST.spearman(gx, gy) : 0, frontOpenFrac: frontOpen / C, frontOverFrac: frontOver / C,
    first2Late: first2.filter((b) => (cinfo.get(b.color) || { dmin: 0 }).dmin >= 2).length / Math.max(1, first2.length), hiddenFrac: blocks.filter((b) => b.mystery).length / B };
}
const toTop = (lay) => { const { W, H } = lay, o = new Int16Array(W * H); for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) o[r * W + x] = lay.colors[(H - 1 - r) * W + x]; return o; };
const out = [];
LEVELS.forEach((n, li) => {
  if (li % sn !== si) return;
  try {
    const def = BR.getLevelDef(n), g = BR.LevelGen.generateSync(def, OPTS), lay = g.layout, fin = g.report.final, tg = g.report.target;
    out.push({ level: n, tier: def.tier, difficulty: def.difficulty, ...layoutFeatures(lay), ...analyze({ W: lay.W, H: lay.H, color: toTop(lay) }),
      lossCasual: fin.casual, lossHuman: fin.human, lossSmart: fin.smart, tc: tg.casual, th: tg.human, mech: (def.ices || 0) + (def.shelves || 0) + (def.locks || 0) + (def.blasters || 0) });
  } catch (e) { out.push({ level: n, error: String(e).slice(0, 120) }); }
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
