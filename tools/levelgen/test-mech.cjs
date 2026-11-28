/* Thử "số cơ chế đặt tay" (v0.9.183): đặt BR.LevelEdit.setMech → getLevelDef → Generator.generateBase (không pack) và LevelGen.generateSync.
 * node test-mech.cjs <màn> '<json mech>' [--gen]    vd: node test-mech.cjs 80 '{"ices":2,"locks":1,"links":3,"mystery":4,"shelves":1}' --gen
 * In: số thực (mechCounts) so với số yêu cầu, solve, checkLayout, (--gen) fail casual/human của phương án chọn. */
const path = require('path');
const { createGame, resolveRoot } = require('../playtest/lib/game-loader.cjs');
const { checkLayout } = require('../playtest/lib/invariants.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
const G = BR.Generator;
const n = +process.argv[2] || 80;
const mech = JSON.parse(process.argv[3] || '{}');
const doGen = process.argv.includes('--gen');
global.localStorage = global.localStorage || { getItem() { return null; }, setItem() {}, removeItem() {} };
BR.LevelEdit.setMech(n, mech);
const def = BR.getLevelDef(n);
console.log('màn', n, 'tier', def.tier, 'D', def.difficulty, 'cols', def.cols, 'mechTag', def.mechTag, 'short', JSON.stringify(def.mechShort));
const t0 = Date.now();
let lay;
if (doGen) {
  const r = BR.LevelGen.generateSync(n, { init: 12, iters: 20, raceN: 80, finalN: 40, finalists: 1 });
  lay = r.layout;
  console.log('LevelGen ms', Date.now() - t0, 'keys', Object.keys(r).join(','), 'ev', JSON.stringify(r.final || r.eval || r.ev || r.report.final || null).slice(0,300), 'target', JSON.stringify(r.report.target), 'rej', JSON.stringify(r.report.rejected));
} else {
  lay = G.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 6, sims: 20, finalSims: 20 });
  console.log('generateBase ms', Date.now() - t0);
}
const want = G.mechWant(def), got = G.mechCounts(lay);
console.log('yêu cầu', JSON.stringify(want));
console.log('thực tế', JSON.stringify(got));
const mm = G.mechMismatch(lay, def);
const sv = BR.Rules.solve(lay);
const lc = checkLayout(BR, lay, def);
console.log('mismatch', mm, '· solve', sv.ok, 'slots', sv.maxSlotsUsed, '· checkLayout errs', JSON.stringify(lc.errs));
console.log(mm || !sv.ok || lc.errs.length ? 'FAIL' : 'PASS');
if (doGen) { // round-trip Apply: toEdit → setLevel → game dựng lại
  const data = BR.LevelGen.toEdit(lay);
  BR.LevelEdit.setLevel(n, data);
  const g2 = G.generate(BR.getLevelDef(n), { noStore: true, noPack: true });
  const same = JSON.stringify(g2.ices.map((x) => x.cells)) === JSON.stringify(lay.ices.map((x) => x.cells)) && JSON.stringify(g2.blasters.map((x) => x.cells)) === JSON.stringify(lay.blasters.map((x) => x.cells));
  console.log('round-trip: edited', !!g2.edited, '· mismatch', G.mechMismatch(g2, BR.getLevelDef(n)), '· chướng ngại giống', same, '· solve', BR.Rules.solve(g2).ok);
}
if (doGen) {
  const g3 = G.generate(BR.getLevelDef(n), { noStore: true, noPack: true });
  const s0 = BR.Rules.solve(lay), s3 = BR.Rules.solve(g3);
  console.log('diag: unsolved', g3.unsolved, '· orig solve', s0.ok, s0.reason, '· edit solve', s3.ok, s3.reason, '· same carts', lay.blocks.length === g3.blocks.length, '· shelves', JSON.stringify(lay.shelves), JSON.stringify(g3.shelves), '· links', JSON.stringify(lay.blocks.filter(b=>b.link!=null).map(b=>[b.id,b.link])), JSON.stringify(g3.blocks.filter(b=>b.link!=null).map(b=>[b.id,b.link])));
}
