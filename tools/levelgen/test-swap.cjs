/* Thử auto-swap: node test-swap.cjs <picN> <difficulty> [at=0.6] [count=4] [sims=40]
 * Dựng màn tuỳ biến → chơi bot (ẩu / giỏi / người) có và không có swap → so tỉ lệ thua + ô chờ tối đa + số cặp đã đổi. */
const { createGame, resolveRoot } = require('../playtest/lib/game-loader.cjs');
const C = require('./lib/custom.cjs');
const S = require('./lib/swap.cjs');
const { playBot } = require('../playtest/lib/bots.cjs');

const BR = createGame(resolveRoot({}));
const [picN, diff, at, count, sims] = [+(process.argv[2] || 150), +(process.argv[3] || 50), +(process.argv[4] || 0.6), +(process.argv[5] || 4), +(process.argv[6] || 40)];
const src = BR.Pictures.get(picN);
const rows = [];
for (let r = 0; r < src.H; r++) { const row = []; for (let x = 0; x < src.W; x++) row.push(src.colors[(src.H - 1 - r) * src.W + x]); rows.push(row); }
const c = { name: 'test', difficulty: diff, pic: { W: src.W, H: src.H, palette: src.palette, rows }, params: process.env.PARAMS ? JSON.parse(process.env.PARAMS) : {}, rev: 1 };
const b = C.buildFor(BR, c);
if (b.reject) { console.error('reject', b.reject); process.exit(1); }
c.packed = C.packOf(BR, b.layout);
const def = C.install(BR, c);
const lay = BR.Generator.generate(def);
console.log('màn:', src.W + '×' + src.H, 'xe', lay.blocks.length, 'cột', lay.columns.length);

const logs = [];
BR.__lgSwapLog = (r) => logs.push(r);
S.installHook(BR);
function measure(label, cfg) {
  BR.__lgSwapCfg = cfg;
  const out = {};
  for (const k of ['casual', 'smart']) {
    let lose = 0, mx = 0, n = 0;
    for (let s = 1; s <= sims; s++) { const r = playBot(BR, lay, k, s * 7919); n++; if (r.status !== 'won') lose++; mx += r.maxSlots; }
    out[k] = { fail: +(lose / n).toFixed(3), maxSlots: +(mx / n).toFixed(2) };
  }
  console.log(label.padEnd(10), JSON.stringify(out));
}
logs.length = 0;
measure('không swap', null);
measure('swap+solve', { enabled: true, at, count, mustSolve: true, nodes: 1500, seed: 1 });
const done = logs.filter((l) => l.pairs.length);
console.log('  số ván kích hoạt:', logs.length, '· có đổi:', done.length, '· cặp TB:', (done.reduce((a, l) => a + l.pairs.length, 0) / Math.max(1, done.length)).toFixed(2),
  '· áp lực', done.length ? (done.reduce((a, l) => a + l.pressBefore, 0) / done.length).toFixed(2) + ' → ' + (done.reduce((a, l) => a + l.pressAfter, 0) / done.length).toFixed(2) : '-', '· badness', done.length ? (done.reduce((a, l) => a + l.badBefore, 0) / done.length).toFixed(2) + ' → ' + (done.reduce((a, l) => a + l.badAfter, 0) / done.length).toFixed(2) : '-');
logs.length = 0;
measure('swap trap', { enabled: true, at, count: count * 2, mustSolve: false, seed: 1, tries: 60 });
const done2 = logs.filter((l) => l.pairs.length);
console.log('  số ván kích hoạt:', logs.length, '· có đổi:', done2.length, '· cặp TB:', (done2.reduce((a, l) => a + l.pairs.length, 0) / Math.max(1, done2.length)).toFixed(2));
S.uninstallHook(BR);
