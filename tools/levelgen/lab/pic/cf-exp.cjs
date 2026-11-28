/* THÍ NGHIỆM CÓ KIỂM SOÁT trên Crystal Fill: cùng định nghĩa màn (số cột, cỡ xe, độ khó mục tiêu), chỉ đổi TRANH do picgen sinh theo tham số.
 * Đo: bot ẩu / người (ε .25, .1) / giỏi thua bao nhiêu + slack bộ giải + đặc trưng tranh SAU khi game xử lý (pfeat trên lay.colors).
 *   node cf-exp.cjs <shard>/<n> <out.json>   env: BASES="[49,35]" NS=250 SEED=1 ROOT=/home/longvv/Project/crystal-fill-sort-puzzle
 * Đọc game ở ROOT (chỉ đọc, chạy trong vm); không ghi vào repo game. */
'use strict';
const fs = require('fs'), path = require('path');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const { measure, layoutKey } = require('../../lib/eval-core.cjs');
const { gen, toEntry, rng } = require('./picgen.cjs');
const { analyze } = require('./pfeat.cjs');

const ROOT = process.env.ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const BASES = JSON.parse(process.env.BASES || '[49,35]');
const NS = +(process.env.NS || 250), SEED = +(process.env.SEED || 1);
const [si, sn] = process.argv[2].split('/').map(Number);
const BR = createGame(ROOT);
const HEX = BR.Pictures.gamePalette.map((g) => g.hex);

function sample(i) {
  const R = rng(SEED * 100003 + i * 7 + 1), u = (a, b) => a + (b - a) * R(), ri = (a, b) => Math.floor(u(a, b + 1));
  return { W: ri(20, 30), H: ri(26, 32), K: ri(4, 11), skew: u(0, 1.4), bgFrac: u(0.15, 0.6), bgBands: ri(1, 3), patches: u(1, 5), sym: R() < 0.5 ? u(0.8, 1) : u(0, 0.3),
    details: ri(0, 8), detailPair: u(0, 1), outline: R() < 0.7 ? 1 : 0, strat: u(0, 1), blobs: ri(2, 4), noise: u(0.05, 0.3), minReg: 3, openColors: process.env.OPEN ? [1, 2, 3, 5, 0][ri(0, 4)] : 0, seed: 1000 * SEED + i };
}
const toTop = (lay) => { const { W, H } = lay, o = new Int16Array(W * H); for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) o[r * W + x] = lay.colors[(H - 1 - r) * W + x]; return o; };

const out = []; let k = 0;
for (const base of BASES) for (let i = 0; i < NS; i++) {
  if ((k++) % sn !== si) continue;
  const prm = sample(i), pic = gen(prm);
  const idx = 3000 + (k % 400);
  try {
    BR.PICTURES[idx] = toEntry(pic, HEX, 'gen' + i + '.png');
    BR.Pictures.clearCache();
    const cp = BR.Pictures.get(idx);
    const def = Object.assign({}, BR.getLevelDef(base)); def.pic = cp; def.salt = 5000 + i;
    const lay = BR.Generator.generateBase(def, { noStore: true, noPack: true, budgetMs: 2500 });
    const lk = layoutKey(BR, lay);
    const f = analyze({ W: lay.W, H: lay.H, color: toTop(lay) });
    const m = {};
    for (const [kind, nn, eps] of [['casual', 120], ['human', 120, 0.25], ['human', 120, 0.1], ['smart', 60]]) m[kind + (eps || '')] = measure(BR, lay, lk, kind, { n: nn, eps }).fail;
    const sv = BR.Rules.solve(lay);
    out.push({ base, i, prm, solved: !!sv.ok, slack: (BR.CONFIG.slotCount - 1) - sv.maxSlotsUsed, parks: sv.parks, B: lay.blocks.length, cols: lay.columns.filter((c) => c.length).length, ...f, ...m });
  } catch (e) { out.push({ base, i, prm, error: String(e).slice(0, 160) }); }
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
