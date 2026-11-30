/* In danh sách xe của một màn theo thứ tự lời giải: node dump.cjs <màn> [rec|none|json] */
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
global.localStorage = global.localStorage || { getItem() {}, setItem() {}, removeItem() {} };
const n = +process.argv[2]; const sh = process.argv[3] || 'none';
const REC = { unlockMax: 2, openMax: 2, unlockSharp: 0.05, unlockTol: 0.04, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 } };
let def = BR.getLevelDef(n);
if (sh !== 'none') def = BR.Generator.applyShape(def, sh === 'rec' ? REC : JSON.parse(sh));
const lay = BR.Generator.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 4, sims: 20, finalSims: 20 });
const R = BR.Rules; const sol = R.solve(lay);
const byId = new Map(lay.blocks.map((b) => [b.id, b]));
const names = lay.palette;
const seen = new Set(); const rows = [];
let k = 0;
for (const m of sol.moves) { const b = byId.get(m.id); if (!seen.has(m.id)) { seen.add(m.id); rows.push(`${String(rows.length).padStart(2)} c${b.color} n=${String(b.count).padStart(3)}${b.count % 5 ? '*' : ' '} col${b.col}/${b.depth}${b.bundle ? ' bundle' : ''}${b.link != null ? ' link' + b.link : ''}${b.mystery ? ' ?' : ''}${m.park ? ' [park first]' : ''}`); } }
console.log('level', n, def.tier, lay.W + 'x' + lay.H, 'carts', lay.blocks.length, 'drags', sol.moves.length, 'parks', sol.parks);
console.log(rows.join('\n'));
