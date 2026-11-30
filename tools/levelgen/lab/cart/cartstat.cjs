/* Đo TRẢI NGHIỆM xe (cart) của bố cục đã sinh / đã bake: số xe, cỡ xe, xe số lẻ (không đuôi 0/5), xe tí hon, số lần kéo (drag), xe cùng màu liền nhau, bước phải nghĩ. Chỉ đọc game repo.
 *   node cartstat.cjs --levels 12,25,40 [--pack] [--cands 4] [--def '<json gộp lên def>'] [--shape rec|none|'<json>'] [--rollouts 30] [--think 6000] [--json out.json] [--src <repo>]
 *   --pack: dùng pack đã bake (nếu có, không sinh lại); mặc định sinh mới (noPack). --shape rec = cấu hình gợi ý của editor v0.9.187 (`REC` dưới đây).
 * Cột (xem lib.cjs): xe, gemTB, <10 (% xe < 10 gem), %5 (% xe chia hết 5), lẻ (xe không chia hết 5 / tối thiểu bắt buộc theo tổng gem mỗi màu), kéo (lần kéo trong lời giải mẫu), cất,
 * liền (cặp xe cùng màu liền nhau trong cột / lần đổ cùng màu liên tiếp trong lời giải), đỉnh (ô chờ), thua (tỉ lệ thua máy sinh đo), giỏi / ẩu (bot thắng), nghĩ (bước phải nghĩ / số bước), mật độ. */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const L = require('./lib.cjs');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const flag = (k) => argv.indexOf('--' + k) >= 0;
const SRC = arg('src', '/home/longvv/Project/crystal-fill-sort-puzzle');
const levels = arg('levels', '12,25,40,60,80,120,180').split(',').map((x) => +x.trim()).filter(Boolean);
const cands = +arg('cands', 4);
const rollouts = +arg('rollouts', 0);
const thinkMs = +arg('think', 0);
const senseMs = +arg('sense', 0);
const decMs = +arg('dec', 0);
const forksOn = flag('forks');
const usePack = flag('pack');
const defPatch = JSON.parse(arg('def', '{}'));
const shapeArg = arg('shape', 'none');
const jsonOut = arg('json', null);
const BR = createGame(SRC, ['levelgen']);
global.localStorage = global.localStorage || { getItem() { return null; }, setItem() {}, removeItem() {} };

const REC = { unlockMax: 2, openMax: 2, unlockSharp: 0.05, unlockTol: 0.04, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 } };
const shape = shapeArg === 'none' ? null : shapeArg === 'rec' ? REC : JSON.parse(shapeArg);
const pct = (x) => Math.round(x * 100) + '%';
const f1 = (x) => x.toFixed(1);

const out = {};
for (const n of levels) {
  let def = Object.assign(BR.getLevelDef(n), defPatch);
  if (shape) def = BR.Generator.applyShape(def, shape);
  const t0 = Date.now();
  const lay = BR.Generator.generateBase(def, usePack ? { noStore: true, budgetMs: 1e9, candidates: cands, sims: 20, finalSims: 20 } : { noStore: true, noPack: true, budgetMs: 1e9, candidates: cands, sims: 20, finalSims: 20 });
  const row = Object.assign({ n, tier: def.tier, target: def.targetFail, ms: Date.now() - t0, polish: lay.polishRep || null }, L.fullRow(BR, lay, { rollouts, thinkMs, senseMs, decMs, forksOn }));
  out[n] = row;
  console.log(`màn ${n} ${row.tier} ${row.W}x${row.H} · ${row.carts} xe, gem TB ${f1(row.avg)} (trung vị ${row.med}, min ${row.min}, max ${row.max}) · hist[<5,5-9,10-14,15-24,25-39,40+] ${row.hist.join('/')} · chia hết 5: ${pct(row.r5)} · <10 gem: ${pct(row.tiny)} · xe lẻ ${row.odd} (tối thiểu ${row.oddMin}) · liền ${row.runCol}/${row.runSol} · kéo ${row.drags} (cất ${row.parks}) ô chờ đỉnh ${row.peak} · thua đo ${row.fail != null ? pct(row.fail) : '-'} (mục tiêu ${row.target != null ? pct(row.target) : '-'}) · ${row.ms}ms`);
  if (row.botS) console.log(`   bot giỏi thắng ${pct(row.botS.win)} kéo/ván thắng ${f1(row.botS.dragsWin)} · bot ẩu thắng ${pct(row.botC.win)} kéo/ván ${f1(row.botC.drags)} · khoảng cách tay nghề ${pct(row.gap)}${row.think ? ` · phải nghĩ ${row.think.think}/${row.think.analyzed} bước (mật độ ${pct(row.think.density)})` : ''}`);
  if (row.forks) console.log(`   so số (cấu trúc lựa chọn): bước phải so xe↔vùng ${row.forks.fit}/${row.forks.steps} (${pct(row.forks.fitDens)}) · ≥ 2 nước sạch ${pct(row.forks.choiceDens)} · nước đổ là phí ${pct(row.forks.wasteShare)} · nước đổ / bước ${row.forks.breadth.toFixed(1)}`);
  if (row.dec) console.log(`   quyết định có hậu quả: ${row.dec.conseq}/${row.dec.analyzed} bước (${pct(row.dec.conseqDens)}) · nước hiển nhiên sai ${pct(row.dec.trapDens)} · lựa chọn hợp lý TB ${row.dec.breadth.toFixed(1)} · bị ép ${row.dec.forced} · chọn gì cũng ổn ${row.dec.open} · chọn bừa mất ${pct(row.dec.regret)} xác suất thắng`);
  if (row.sense) console.log(`   lựa chọn hợp lý: TB ${row.sense.breadth.toFixed(1)}/bước · bị ép ${row.sense.forced} · chọn gì cũng ổn ${row.sense.open} · phải nghĩ THẬT ${row.sense.think}/${row.sense.analyzed} (mật độ ${pct(row.sense.thinkDens)}, có lựa chọn ${pct(row.sense.decideDens)}, bẫy ${pct(row.sense.pitfall)})`);
  if (!row.botS && row.think) console.log(`   phải nghĩ ${row.think.think}/${row.think.analyzed} bước (mật độ ${pct(row.think.density)})`);
}
const rows = Object.values(out);
if (rows.length > 1) {
  const A = (k) => L.mean(rows.map((r) => r[k]));
  console.log(`TB ${rows.length} màn: xe ${f1(A('carts'))} · gem TB ${f1(A('avg'))} · chia hết 5 ${pct(A('r5'))} · <10 gem ${pct(A('tiny'))} · xe lẻ ${f1(A('odd'))} (tối thiểu ${f1(A('oddMin'))}) · liền ${f1(A('runCol'))}/${f1(A('runSol'))} · kéo ${f1(A('drags'))}` + (rows[0].botS ? ` · giỏi ${pct(L.mean(rows.map((r) => r.botS.win)))} ẩu ${pct(L.mean(rows.map((r) => r.botC.win)))}` : '') + (rows[0].think ? ` · mật độ nghĩ ${pct(L.mean(rows.map((r) => r.think.density)))}` : ''));
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
