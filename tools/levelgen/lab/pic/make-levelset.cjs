/* DỰNG BỘ MÀN: với mỗi số màn, bậc lấy từ định nghĩa màn của game → sinh tranh theo luật (makeAccepted) → BR.LevelGen.generateSync (bố cục xe + leo đồi) →
 * nếu lỗi dựng hoặc ngoài dải đích (|ẩu−đích| ≤ tolCasual, |người−đích| ≤ tolHuman, giỏi ≤ maxSmart) thì thử tranh khác (tối đa TRIES).
 *   node make-levelset.cjs <shard>/<n> <out.json>    env: LEVELS="16,22,…" TRIES=4 SEED=1 OPTS='{"init":16,"iters":20,"raceN":80,"finalN":32}'
 * Xuất: out.json = [{n, tier, attempts[], best{…}, pic{entry}}]; gộp bằng run-exp.sh (EXP=make-levelset.cjs) rồi `levelset-report.cjs`. Không ghi vào repo game. */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const { toEntry } = require('./picgen.cjs');
const { analyze } = require('./pfeat.cjs');
const { measure, layoutKey } = require('../../lib/eval-core.cjs');
const { PRESETS } = require('./rules.cjs');
const ROOT = process.env.ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const LEVELS = (process.env.LEVELS || '16,22,26,31,27,42,49,64,10,20,35,88,100,120,150,200').split(',').map(Number);
const TRIES = +(process.env.TRIES || 4), SEED = +(process.env.SEED || 1);
const OPTS = Object.assign({ salt: 0 }, JSON.parse(process.env.OPTS || '{"init":16,"iters":20,"raceN":80,"finalN":32}'));
const [si, sn] = process.argv[2].split('/').map(Number);
const BR = createGame(ROOT, ['levelgen']);
const HEX = BR.Pictures.gamePalette.map((g) => g.hex);
const toTop = (lay) => { const { W, H } = lay, o = new Int16Array(W * H); for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) o[r * W + x] = lay.colors[(H - 1 - r) * W + x]; return o; };
const out = [];
LEVELS.forEach((n, li) => {
  if (li % sn !== si) return;
  const base = BR.getLevelDef(n);
  // SPECTIER=1: chọn họ tranh theo độ khó ĐÍCH (ẩu) của màn chứ không theo tên bậc: ≤0,06 easy · ≤0,33 normal · ≤0,62 hard · còn lại super
  const tc = BR.LevelGen.specFor(base).casual;
  const tier = process.env.SPECTIER ? (tc <= 0.06 ? 'easy' : tc <= 0.33 ? 'normal' : tc <= 0.62 ? 'hard' : 'super') : (base.tier === 'tut' ? 'easy' : base.tier);
  const attempts = []; let best = null;
  for (let t = 0; t < TRIES; t++) {
    const acc = PRESETS.makeAccepted(tier, SEED * 100000 + n * 13 + t);
    const entry = toEntry(acc.pic, HEX, `rule-${tier}-L${n}.png`);
    const rec = { try: t, seed: acc.prm.seed, K: acc.feat.K, R: acc.feat.R, meanReg: +acc.feat.meanReg.toFixed(1), symLR: +acc.feat.symLR.toFixed(2), bgShare: +acc.feat.bgShare.toFixed(2) };
    try {
      BR.PICTURES[n] = entry; BR.Pictures.clearCache();
      const def = BR.getLevelDef(n), t0 = Date.now(), r = BR.LevelGen.generateSync(def, OPTS);
      const rp = r.report, spec = BR.LevelGen.specFor(def), fin = rp.final;
      rec.ms = Date.now() - t0; rec.target = rp.target; rec.casual = fin.casual; rec.human = fin.human; rec.smart = fin.smart; rec.blocks = r.layout.blocks.length;
      rec.ok = Math.abs(fin.casual - rp.target.casual) <= spec.tolCasual && Math.abs(fin.human - rp.target.human) <= spec.tolHuman && fin.smart <= spec.maxSmart ? 1 : 0;
      if (rec.ok && process.env.VERIFY) { // xác nhận bằng bộ ván MỚI (seed khác), dung sai + nhiễu đo n=400
        const lk = (layoutKey(BR, r.layout) ^ 0x5bd1e995) >>> 0, tg = rp.target;
        const c = measure(BR, r.layout, lk, 'casual', { n: 400 }).fail, h = measure(BR, r.layout, lk, 'human', { n: 400, eps: 0.25 }).fail, sm = measure(BR, r.layout, lk, 'smart', { n: 100 }).fail;
        rec.ver = { c, h, sm }; rec.ok = Math.abs(c - tg.casual) <= spec.tolCasual + 0.03 && Math.abs(h - tg.human) <= spec.tolHuman + 0.02 && sm <= spec.maxSmart ? 1 : 0;
        if (rec.ok && process.env.VERIFY === '2') { // lần xác nhận thứ hai với bộ ván khác nữa: phải qua cả hai
          const lk2 = (layoutKey(BR, r.layout) ^ 0x27d4eb2f) >>> 0;
          const c2 = measure(BR, r.layout, lk2, 'casual', { n: 400 }).fail, h2 = measure(BR, r.layout, lk2, 'human', { n: 400, eps: 0.25 }).fail, sm2 = measure(BR, r.layout, lk2, 'smart', { n: 100 }).fail;
          rec.ver2 = { c: c2, h: h2, sm: sm2 }; rec.ok = Math.abs(c2 - tg.casual) <= spec.tolCasual + 0.03 && Math.abs(h2 - tg.human) <= spec.tolHuman + 0.02 && sm2 <= spec.maxSmart ? 1 : 0;
        }
      }
      rec.dev = Math.abs(fin.casual - rp.target.casual) / spec.tolCasual + Math.abs(fin.human - rp.target.human) / spec.tolHuman;
      rec.final = { W: r.layout.W, H: r.layout.H, K: r.layout.palette.length };
      if (!best || rec.ok > best.rec.ok || (rec.ok === best.rec.ok && rec.dev < best.rec.dev)) best = { rec, entry };
    } catch (e) { rec.error = String(e).slice(0, 110); if (!best) best = null; }
    attempts.push(rec);
    if (rec.ok) break;
  }
  out.push({ n, tier, tc, mech: { ices: base.ices, shelves: base.shelves, locks: base.locks, blasters: base.blasters }, attempts, ok: best ? best.rec.ok : 0, best: best ? best.rec : null, entry: best ? best.entry : null });
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
