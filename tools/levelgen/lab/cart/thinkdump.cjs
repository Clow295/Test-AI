/* Giải phẫu các bước "phải nghĩ": node thinkdump.cjs <màn> [rec|none|json] [maxPrint] */
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const lib = require('../stuck/lib.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
global.localStorage = global.localStorage || { getItem() {}, setItem() {}, removeItem() {} };
const R = BR.Rules;
const n = +process.argv[2]; const sh = process.argv[3] || 'none'; const maxPrint = +(process.argv[4] || 8);
const REC = { unlockMax: 2, openMax: 2, unlockSharp: 0.05, unlockTol: 0.04, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 } };
let def = BR.getLevelDef(n);
if (sh !== 'none') def = BR.Generator.applyShape(def, sh === 'rec' ? REC : JSON.parse(sh));
const lay = BR.Generator.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 4, sims: 20, finalSims: 20 });
const rng = BR.util.mulberry32(1);
const applyA = (st, a) => { const ev = a.park ? R.play(st, a.id, { park: true }) : R.play(st, a.id, { at: a.at }); if (ev) lib.after(BR, st); return ev; };
const steps = [];
lib.replay(BR, lay, ({ pre, move, post, index }) => steps.push({ pre, move, post, index }));
let forced = 0, harmless = 0, think = 0, printed = 0;
const kinds = { leftover: 0, other: 0 };
const desc = (st, a) => `c${a.color} cart#${a.cart} n=${a.count} -> vùng ${a.size}${a.fromSlot ? ' (từ ô chờ)' : ''}`;
for (const s of steps) {
  const pre = s.pre;
  const acts = lib.pourActions(BR, pre, 3);
  const seen = new Map();
  for (const a of acts) { const c = R.cloneState(pre); if (!applyA(c, a)) continue; const k = lib.stateKey(c); if (!seen.has(k)) seen.set(k, { a, c }); }
  const solKey = lib.stateKey(s.post);
  const usedN = (st) => st.slots.filter((y) => y != null).length;
  const list = [...seen.values()].filter((x) => x.c.status !== 'failed' && x.c.board.filledCount > pre.board.filledCount && (lib.stateKey(x.c) === lib.stateKey(s.post) || usedN(x.c) <= usedN(pre)));
  const alts = list.filter((x) => lib.stateKey(x.c) !== solKey);
  if (list.length <= 1 && !alts.length) { forced++; continue; }
  const fatalAlts = [];
  for (const x of alts.slice(0, 6)) {
    const g = lib.greedyRun(BR, R.cloneState(x.c), rng);
    let ok = g.status === 'won';
    if (!ok) ok = lib.beamRun(BR, R.cloneState(x.c), { width: 8, nodeCap: 3000, timeMs: 3000, maxReg: 3 }).won;
    if (!ok) fatalAlts.push(x);
  }
  if (fatalAlts.length) {
    think++;
    if (printed++ < maxPrint) {
      const p = pre.board.filledCount / pre.board.total;
      const used = pre.slots.filter((x) => x != null).length;
      console.log(`bước ${s.index} tiến trình ${(p * 100).toFixed(0)}% ô chờ ${used} · ${list.length} lựa chọn · lời giải: ${s.move.park ? 'CẤT xe#' + s.move.id + ' c' + pre.blocks[s.move.id].color + ' n=' + pre.blocks[s.move.id].count : 'đổ xe#' + s.move.id + ' c' + pre.blocks[s.move.id].color + ' n=' + pre.blocks[s.move.id].count}`);
      for (const x of list) console.log('    ' + (fatalAlts.includes(x) ? '✗ CHẾT ' : lib.stateKey(x.c) === solKey ? '✓ mẫu   ' : '· ổn    ') + desc(pre, x.a) + ' | gem tô ' + (x.c.board.filledCount - pre.board.filledCount) + ' · ô chờ sau ' + x.c.slots.filter((y) => y != null).length);
    }
  } else harmless++;
}
console.log(`màn ${n}: ${steps.length} bước · bị ép (1 lựa chọn) ${forced} · nhiều lựa chọn đều ổn ${harmless} · phải nghĩ ${think}`);
