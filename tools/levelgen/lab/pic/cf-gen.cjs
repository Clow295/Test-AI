/* KIỂM "đạt chuẩn": tranh sinh theo luật theo bậc (preset) → máy sinh màn thật (BR.LevelGen.generateSync: sinh + leo đồi bố cục xe tới độ khó mục tiêu)
 * so với tranh ngẫu nhiên không theo luật. Đo: có vào dải dung sai không (|ẩu−đích| ≤ tolCasual, |người−đích| ≤ tolHuman), độ lệch, bot giỏi thua, thời gian.
 *   node cf-gen.cjs <shard>/<n> <out.json>   env: NS=60 SEED=1 ROOT=… KINDS="rule,rand" */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const { gen, toEntry, rng } = require('./picgen.cjs');
const { analyze } = require('./pfeat.cjs');
const { PRESETS, sampleRandom } = require('./rules.cjs');

const ROOT = process.env.ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const NS = +(process.env.NS || 60), SEED = +(process.env.SEED || 1), KINDS = (process.env.KINDS || 'rule,rand').split(',');
const TIERS = JSON.parse(process.env.TIERS || '{"easy":16,"normal":49,"hard":35,"super":150}');
const [si, sn] = process.argv[2].split('/').map(Number);
const BR = createGame(ROOT, ['levelgen']);
const HEX = BR.Pictures.gamePalette.map((g) => g.hex);
const toTop = (lay) => { const { W, H } = lay, o = new Int16Array(W * H); for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) o[r * W + x] = lay.colors[(H - 1 - r) * W + x]; return o; };
const OPTS = JSON.parse(process.env.OPTS || '{"init":16,"iters":20,"raceN":80,"finalN":32}');

const out = []; let k = 0;
for (const [tier, base] of Object.entries(TIERS)) for (const kind of KINDS) for (let i = 0; i < NS; i++) {
  if ((k++) % sn !== si) continue;
  const acc = kind === 'rule2' ? PRESETS.makeAccepted(tier, SEED * 1000 + i) : null;
  const prm = acc ? acc.prm : kind === 'rule' ? PRESETS.make(tier, SEED * 1000 + i) : sampleRandom(SEED * 1000 + i);
  const pic = acc ? acc.pic : gen(prm), idx = 3000 + (k % 400);
  try {
    BR.PICTURES[idx] = toEntry(pic, HEX, 'g' + i + '.png'); BR.Pictures.clearCache();
    const def = Object.assign({}, BR.getLevelDef(base)); def.pic = BR.Pictures.get(idx); def.salt = 9000 + i;
    if (tier === 'super' && !process.env.KEEPMECH) { def.ices = 0; def.shelves = 0; def.locks = 0; def.blasters = 0; }
    const t = Date.now(); const r = BR.LevelGen.generateSync(def, Object.assign({ salt: 0 }, OPTS)); const ms = Date.now() - t;
    const rp = r.report, spec = BR.LevelGen.specFor(def), fin = rp.final;
    const f = analyze({ W: r.layout.W, H: r.layout.H, color: toTop(r.layout) });
    const dc = fin.casual - rp.target.casual, dh = fin.human - rp.target.human;
    out.push({ tier, kind, i, prm, ms, tried: rp.tried, target: rp.target, casual: fin.casual, human: fin.human, smart: fin.smart, dc, dh,
      ok: Math.abs(dc) <= spec.tolCasual && Math.abs(dh) <= spec.tolHuman ? 1 : 0, okSmart: fin.smart <= spec.maxSmart ? 1 : 0, loss: fin.loss, B: r.layout.blocks.length, ...f });
  } catch (e) { out.push({ tier, kind, i, error: String(e).slice(0, 200) }); }
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
