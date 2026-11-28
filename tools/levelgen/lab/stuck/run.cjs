/* Chạy bộ đo stuck trên các màn đã sinh (generator HIỆN TẠI của game repo, chỉ đọc).
 *   node run.cjs --levels 12,25,40 [--cands 6] [--sims 100] [--def '<json gộp lên def>'] [--stuck '<json mảng spec>']
 *                [--json out/xxx.json] [--quick] [--think-ms 18000] [--src <thư mục game>]
 * spec stuck: [{"at":0.5,"slots":3,"span":0.08}]
 * In MỘT bảng gọn; JSON đầy đủ (kèm series, failProgress thô, thinkAt) lưu vào --json. */
'use strict';
const fs = require('fs');
const path = require('path');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const L = require('./lib.cjs');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const flag = (k) => argv.includes('--' + k);

const SRC = arg('src', '/home/longvv/Project/crystal-fill-sort-puzzle');
const levels = arg('levels', '12,25,40').split(',').map((x) => +x.trim()).filter(Boolean);
const quick = flag('quick');
const cands = +arg('cands', 6);
const sims = +arg('sims', quick ? 20 : 100);
const thinkMs = +arg('think-ms', quick ? 6000 : 18000);
const defPatch = JSON.parse(arg('def', '{}'));
const stuckSpec = JSON.parse(arg('stuck', '[]'));
const jsonOut = arg('json', null);

const BR = createGame(SRC, ['levelgen']);

const pct = (x) => (x == null ? '  - ' : String(Math.round(x * 100)).padStart(3) + '%');
const f2 = (x) => (x == null ? ' -  ' : x.toFixed(2));
const pad = (s, n) => String(s).padStart(n);

const rows = [];
const full = { when: new Date().toISOString(), src: SRC, sims, cands, quick, def: defPatch, stuck: stuckSpec, levels: {} };

for (const n of levels) {
  const t0 = Date.now();
  const def = BR.getLevelDef(n);
  Object.assign(def, defPatch);
  const lay = BR.Generator.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: cands, sims: 20, finalSims: 20 });
  const tGen = Date.now() - t0;
  const prof = L.profile(BR, lay);
  const lad = L.ladder(BR, lay, { sims, seed: 1 });
  const th = L.think(BR, lay, { seed: 1, timeMs: thinkMs });
  const hits = stuckSpec.map((s) => L.stuckHit(prof, lad, s));
  const ms = Date.now() - t0;
  const meta = { carts: lay.blocks.length, slotCount: lay.slotCount, planSlots: lay.planSlots, W: lay.W, H: lay.H, solves: prof.won, genMs: tGen, totalMs: ms };
  full.levels[n] = { meta, profile: prof, ladder: lad, think: th, stuckHit: hits };
  rows.push({ n, meta, prof, lad, th, hits });
}

// ---- bảng
const hdr = ['lvl', 'xe', 'plan', 'cap', 'peak@at', ' rnd', ' cas', ' smt', ' grd', ' bem', 'fCas', 'fSmt', 'fGrd', 'fRnd', 'think/steps', 'fatal', 'ms'];
console.log(hdr.join(' | '));
console.log(hdr.map((h) => '-'.repeat(h.length)).join('-|-'));
for (const r of rows) {
  const { n, meta, prof, lad, th } = r;
  const est = th.sampled ? '~' + th.thinkStepsEst : String(th.thinkSteps);
  const cells = [
    pad(n, 3), pad(meta.carts, 2), pad(meta.planSlots, 4), pad(meta.slotCount, 3), pad(prof.peakUsed + '@' + Math.round(prof.peakAt * 100) + '%', 7),
    pct(lad.random.winRate), pct(lad.casual.winRate), pct(lad.smart.winRate), pct(lad.greedy.winRate), pct(lad.beam.winRate),
    f2(lad.casual.failProgressMean), f2(lad.smart.failProgressMean), f2(lad.greedy.failProgressMean), f2(lad.random.failProgressMean),
    pad(est + '/' + th.steps + (th.sampled ? ' (' + th.analyzed + ')' : ''), 11), pad(f2(th.fatalRatio), 5), pad(Math.round(meta.totalMs / 100) / 10 + 's', 5),
  ];
  console.log(cells.join(' | ') + (meta.solves ? '' : '   !! lời giải mẫu KHÔNG thắng'));
  for (const h of r.hits) {
    console.log(`      stuck@${h.at} slots>=${h.slots}: planned=${h.planned} windowPeak=${h.windowPeak} botFailNear=${pct(h.botFailNear).trim()} (trên ${h.botFails} ván thua casual+smart)`);
  }
}
console.log('f* = failProgressMean (tiến trình trung bình lúc thua); think = số bước phải nghĩ(FATAL) / số bước lời giải; fatal = tỉ lệ thay thế dẫn tới ngõ cụt');

if (jsonOut) {
  const p = path.resolve(__dirname, jsonOut);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(full));
  console.log('đã lưu', p);
}
