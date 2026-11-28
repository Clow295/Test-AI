/* Thử mốc stuck + giới hạn gem từng xe + puzzle (v0.9.184) — Generator.generateBase với def gộp thêm khoá mới.
 * node test-stuck.cjs <màn> '<json def gộp>' [cands] [sims]
 *   vd: node test-stuck.cjs 60 '{"stuck":[{"at":0.55,"slots":3}],"cartMin":8,"cartMax":24,"puzzle":true}'
 * In: số xe, giới hạn xe (limitReport), mốc stuck (stuckReport + đường cong ô chờ), kế hoạch tô (cartPlan tóm tắt), bot ẩu / giỏi. */
const { createGame } = require('../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
global.localStorage = global.localStorage || { getItem() { return null; }, setItem() {}, removeItem() {} };
const G = BR.Generator;
const n = +process.argv[2] || 60;
const extra = JSON.parse(process.argv[3] || '{}');
const cands = +process.argv[4] || 6;
const sims = +process.argv[5] || 40;
const def = Object.assign(BR.getLevelDef(n), extra);
const t0 = Date.now();
const lay = G.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: cands, sims, finalSims: sims });
const sol = BR.Rules.solve(lay);
console.log('màn', n, 'tier', def.tier, 'D', def.difficulty, 'targetFail', def.targetFail, 'planParks', def.planParks, '· ms', Date.now() - t0, '· xe', lay.blocks.length, 'solve', sol.ok, 'maxSlots', sol.maxSlotsUsed);
console.log('thua: tổng', (lay.failRate * 100).toFixed(0) + '%', 'ẩu', lay.botCasual != null ? (lay.botCasual * 100).toFixed(0) + '%' : '-', 'giỏi', lay.botSmart != null ? (lay.botSmart * 100).toFixed(0) + '%' : '-');
const lim = G.limitReport(lay, def);
if (lim) {
  console.log('giới hạn xe:', lim.ok ? 'ĐẠT' : 'VI PHẠM ' + lim.bad.length, '· không tránh được', lim.unavoidable, '· sửa', lay.limitFixes || 0, 'lần');
  console.log('  màu: ' + lim.colors.map((c) => c.color + ':' + c.carts + 'xe[' + c.min + '–' + c.max + ']').join('  '));
  if (lim.bad.length) console.log('  vi phạm:', JSON.stringify(lim.bad.slice(0, 6)));
}
const st = G.stuckReport(lay, def, sol.moves);
if (st) {
  console.log('stuck:', st.ok ? 'ĐẠT' : 'KHÔNG ĐẠT', '· đỉnh', st.peak, '@', st.peakAt.toFixed(2), '· ngoài mốc', st.outside, '· kéo lên', lay.stuckPlanted || 0, 'xe');
  for (const i of st.items) console.log('  mốc ' + i.at + ' cần ' + i.slots + ' (ý muốn ' + i.want + ') được ' + i.got + (i.ok ? ' ✓' : ' ✗') + (i.only ? ' · là chỗ căng nhất' : ''));
  console.log('  đường cong ô chờ (20 khúc):', st.curve.join(''));
}
const plan = G.cartPlan(lay, sol.moves);
const multi = plan.carts.filter((c) => new Set([].concat(...c.pours.map((p) => p.patches.map((x) => x.patch)))).size > 1).length;
console.log('kế hoạch tô:', plan.patches.length, 'mảng ·', plan.carts.length, 'xe ·', multi, 'xe tô ≥ 2 mảng · xe cất', plan.carts.filter((c) => c.parks).length);
for (const c of plan.carts.slice(0, 8)) {
  const areas = {};
  for (const p of c.pours) for (const x of p.patches) areas[x.patch] = (areas[x.patch] || 0) + x.gems;
  console.log('  xe', c.id, 'màu', c.color, c.count + ' gem', 'cột', c.col, '→', Object.keys(areas).map((k) => '#' + k + '(' + plan.patches[k].size + ' ô, ' + areas[k] + ' gem)').join(' + ') || '(không tô?)', c.parks ? '· cất ' + c.parks : '');
}
