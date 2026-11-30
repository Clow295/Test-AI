/* Thư viện đo dùng chung của lab/cart: cỡ xe, xe số lẻ (không chia hết cho `step`), xe tí hon, số lần kéo, chuỗi xe cùng màu liền nhau (spam), bot ẩu / giỏi, bước phải nghĩ.
 * Chỉ ĐỌC game repo (qua BR đã nạp bằng createGame). Mọi hàm tất định theo seed. */
'use strict';

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const BUCKETS = [[0, 4], [5, 9], [10, 14], [15, 24], [25, 39], [40, 1e9]];

/* Chỉ số cỡ xe của một bố cục.
 *  carts, gems, avg, med, min, max · hist theo BUCKETS · r5 / r10: % xe chia hết cho 5 / 10 · tiny: % xe < tinyBelow (mặc định 10)
 *  odd = số xe KHÔNG chia hết cho step (mặc định 5); oddMin = số màu mà tổng gem không chia hết cho step (mỗi màu bắt buộc ≥ 1 xe lẻ nếu không đổi tranh)
 *  runCol = số cặp xe CÙNG MÀU liền nhau trong một cột (kéo liên tiếp cùng màu — spam); runSol = số lần đổ trong lời giải mà xe trước đó cùng màu
 *  tiny5 = số xe < 5 gem */
function cartMetrics(lay, opt) {
  const o = opt || {};
  const step = o.step || 5;
  const below = o.tinyBelow || 10;
  const cs = lay.blocks.map((b) => b.count).sort((a, b) => a - b);
  const n = cs.length;
  const byColor = {};
  for (const b of lay.blocks) {
    const c = (byColor[b.color] = byColor[b.color] || { gems: 0, odd: 0, carts: 0 });
    c.gems += b.count; c.carts++;
    if (b.count % step) c.odd++;
  }
  let oddTot = 0, oddMin = 0;
  for (const c of Object.values(byColor)) { oddTot += c.odd; if (c.gems % step) oddMin++; }
  const byId = new Map(lay.blocks.map((b) => [b.id, b]));
  let runCol = 0;
  for (const col of lay.columns || []) for (let i = 1; i < col.length; i++) if (byId.get(col[i]).color === byId.get(col[i - 1]).color) runCol++;
  return {
    carts: n, gems: cs.reduce((a, c) => a + c, 0), avg: mean(cs), med: n % 2 ? cs[n >> 1] : (cs[(n >> 1) - 1] + cs[n >> 1]) / 2, min: cs[0], max: cs[n - 1],
    hist: BUCKETS.map(([a, b]) => cs.filter((c) => c >= a && c <= b).length),
    r5: cs.filter((c) => c % 5 === 0).length / n, r10: cs.filter((c) => c % 10 === 0).length / n,
    tiny: cs.filter((c) => c < below).length / n, tiny5: cs.filter((c) => c < 5).length,
    odd: oddTot, oddMin, colors: Object.keys(byColor).length, runCol,
  };
}

// số lần đổ trong lời giải mà xe ngay trước đó (đã đổ) cùng màu — "spam cùng một màu"
function solRuns(BR, lay, moves) {
  const st = BR.Rules.createState(lay);
  let prev = -1, runs = 0, pours = 0;
  for (const m of moves) {
    if (st.status !== 'playing' || !st.blocks[m.id]) break;
    const col = st.blocks[m.id].color;
    if (!BR.Rules.play(st, m.id, m.park ? { park: true } : { at: m.at })) break;
    if (m.park) continue;
    pours++;
    if (col === prev) runs++;
    prev = col;
  }
  return { pours, runs };
}

/* N ván bot (mode 'casual' = thả đại, 'smart' = chọn nước không dư): thắng, số lần kéo TB mỗi ván thắng / mỗi ván, ô chờ đỉnh TB */
function botGames(BR, lay, mode, N, seed) {
  const rng = BR.util.mulberry32(seed);
  let win = 0, drags = 0, dragsWin = 0, peak = 0;
  for (let g = 0; g < N; g++) {
    const st = BR.Rules.createState(lay);
    let d = 0;
    for (let guard = 0; guard < 3000 && st.status === 'playing'; guard++) {
      if (!BR.Generator.botMove(st, mode, rng)) break;
      d++;
    }
    if (st.status === 'won') { win++; dragsWin += d; }
    drags += d; peak += st.maxSlotsUsed || 0;
  }
  return { win: win / N, dragsWin: win ? dragsWin / win : 0, drags: drags / N, peak: peak / N };
}

// bước phải nghĩ (lab/stuck/lib.cjs › think) gói gọn
function thinkOf(BR, lay, timeMs, seed) {
  const lib = require('../stuck/lib.cjs');
  const t = lib.think(BR, lay, { timeMs: timeMs || 6000, seed: seed || 1 });
  return { steps: t.steps, analyzed: t.analyzed, think: t.thinkSteps, density: t.thinkDensity, est: t.thinkStepsEst };
}

/* Một dòng chỉ số đầy đủ cho bố cục lay (đã sinh): cart + lời giải + (tuỳ chọn) bot + think */
function fullRow(BR, lay, opt) {
  const o = opt || {};
  const sol = BR.Rules.solve(lay);
  const m = cartMetrics(lay, o);
  const row = Object.assign({ ok: sol.ok, drags: sol.moves.length, parks: sol.parks, peak: sol.maxSlotsUsed, fail: lay.failRate, W: lay.W, H: lay.H }, m);
  const sr = solRuns(BR, lay, sol.moves);
  row.runSol = sr.runs;
  if (o.rollouts) { row.botS = botGames(BR, lay, 'smart', o.rollouts, 12); row.botC = botGames(BR, lay, 'casual', o.rollouts, 11); row.gap = row.botS.win - row.botC.win; }
  if (o.thinkMs) row.think = thinkOf(BR, lay, o.thinkMs, 1);
  if (o.senseMs) {
    const t = require('./sense.cjs').thinkSensible(BR, lay, { timeMs: o.senseMs, seed: 1 });
    row.sense = { steps: t.steps, analyzed: t.analyzed, forced: t.forced, open: t.open, think: t.think, thinkDens: t.thinkDens, decideDens: t.decideDens, pitfall: t.pitfall, breadth: t.breadth, est: t.thinkEst };
  }
  if (o.forksOn) {
    const t = require('./forks.cjs').forks(BR, lay, {});
    row.forks = { steps: t.steps, fit: t.fit, choice: t.choice, fitDens: t.fitDens, choiceDens: t.choiceDens, wasteShare: t.wasteShare, breadth: t.breadth };
  }
  if (o.decMs) {
    const t = require('./decisions.cjs').decisions(BR, lay, { timeMs: o.decMs, rollouts: o.decK || 16, seed: 7 });
    row.dec = { steps: t.steps, analyzed: t.analyzed, forced: t.forced, open: t.open, conseq: t.conseq, trap: t.trap, conseqDens: t.conseqDens, trapDens: t.trapDens, breadth: t.breadth, regret: t.regret, spread: t.spread, est: t.conseqEst, thirds: t.thirds };
  }
  return row;
}

module.exports = { mean, BUCKETS, cartMetrics, solRuns, botGames, thinkOf, fullRow };
