/* Thử màn tuỳ biến trong Node: lấy tranh có sẵn → rows (hàng TRÊN trước) → install → dựng → giải → game lấy ra đúng màn đó. */
const path = require('path');
const { createGame, resolveRoot } = require('../playtest/lib/game-loader.cjs');
const C = require('./lib/custom.cjs');
const { checkLayout } = require('../playtest/lib/invariants.cjs');

const BR = createGame(resolveRoot({}));
const src = BR.Pictures.get(+(process.argv[2] || 150));
const rows = [];
for (let r = 0; r < src.H; r++) { const row = []; for (let x = 0; x < src.W; x++) row.push(src.colors[(src.H - 1 - r) * src.W + x]); rows.push(row); }
const c = { name: 'test', difficulty: +(process.argv[3] || 50), pic: { W: src.W, H: src.H, palette: src.palette, rows }, params: {}, rev: 1 };
const t0 = Date.now();
const b = C.buildFor(BR, c);
if (b.reject) { console.error('reject', b.reject); process.exit(1); }
console.log('dựng', Date.now() - t0, 'ms · xe', b.layout.blocks.length, '· cột', b.layout.columns.length, '· planSlots', b.layout.planSlots);
c.packed = C.packOf(BR, b.layout);
const def = C.install(BR, c);
const lay = BR.Generator.generate(def);
console.log('generate: fromPack', !!lay.fromPack, '· key', BR.Generator.genKey(def), '· xe', lay.blocks.length);
console.log('checkLayout', JSON.stringify(checkLayout(BR, lay, def).errs));
const sv = BR.Rules.solve(lay);
console.log('solve', sv.ok, sv.reason);
console.log('PASS', !!lay.fromPack && sv.ok);
