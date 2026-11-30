/* Quyết định có HẬU QUẢ — đo bằng Monte-Carlo (không dùng beam / greedy nên không bị "beam hết trần = chết" thổi phồng như lab/stuck think()).
 * Dọc lời giải mẫu, ở mỗi bước lấy các lựa chọn HỢP LÝ (đổ ≥ 1 gem và không làm thêm xe thừa nằm ô chờ; nếu nước mẫu là CẤT thì thêm các nước cất xe đầu cột khác — chọn đào cột nào) rồi
 * V(lựa chọn) = tỉ lệ thắng của K ván bot GIỎI chơi tiếp từ đó (cùng bộ đếm hạt giữa các lựa chọn).
 *   spread   = max V − min V trong bước (lựa chọn sai tốn bao nhiêu xác suất thắng)
 *   conseq   = bước có ≥ 2 lựa chọn hợp lý VÀ spread ≥ thr (mặc định 0,5) → "quyết định có hậu quả" (người chơi chọn sai là dễ thua)
 *   trap     = bước mà nước "hiển nhiên" (tô nhiều gem nhất) KHÔNG phải nước tốt nhất: V(hiển nhiên) ≤ max V − 0,3 (chỉ nhìn "đổ nhiều nhất" là sai → phải nghĩ)
 *   regret   = TB (max V − V TB các lựa chọn): chọn bừa trong các nước hợp lý tốn bao nhiêu
 *   breadth  = số lựa chọn hợp lý TB · forced = bước chỉ có 1 lựa chọn · open = ≥ 2 lựa chọn mà spread < thr (chọn gì cũng được)
 * Độ ồn: K ván → sai số V ±0,12 (K = 16) nên spread bị thổi nhẹ ở V ~ 0,5; so sánh các cấu hình trên NHIỀU màn, đừng đọc một màn. Tất định theo seed. */
'use strict';
const lib = require('../stuck/lib.cjs');

function decisions(BR, layout, o) {
  const R = BR.Rules;
  const opt = o || {};
  const K = opt.rollouts || 16;
  const thr = opt.thr != null ? opt.thr : 0.5;
  const maxCh = opt.maxChoices || 6;
  const deadline = Date.now() + (opt.timeMs || 20000);
  const seed = opt.seed || 7;
  const sol = R.solve(layout);
  const used = (st) => { let n = 0; for (const s of st.slots) if (s != null) n++; return n; };
  const play = (st, a) => (a.park ? R.play(st, a.id, { park: true }) : R.play(st, a.id, { at: a.at }));
  const V = (st0, tag) => {
    let w = 0;
    for (let k = 0; k < K; k++) {
      const st = R.cloneState(st0);
      const rng = BR.util.mulberry32((seed * 1000003 + tag * 7919 + k * 104729) >>> 0);
      for (let g = 0; g < 3000 && st.status === 'playing'; g++) if (!BR.Generator.botMove(st, 'smart', rng)) break;
      if (st.status === 'won') w++;
    }
    return w / K;
  };
  // trạng thái trước mỗi nước lời giải
  const pres = [];
  let st = R.createState(layout);
  for (const m of sol.moves) {
    if (st.status !== 'playing' || !st.blocks[m.id]) break;
    pres.push({ pre: R.cloneState(st), move: m });
    if (!play(st, m.park ? { id: m.id, park: true } : { id: m.id, at: m.at })) break;
  }
  const res = { thirds: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], steps: pres.length, analyzed: 0, forced: 0, open: 0, conseq: 0, trap: 0, trapDen: 0, breadthSum: 0, regretSum: 0, spreadSum: 0, sampled: false };
  const order = [];
  { let bits = 1; while ((1 << bits) < pres.length) bits++; const seen = new Set(); for (let i = 0; i < (1 << bits); i++) { let r = 0; for (let k = 0; k < bits; k++) if (i & (1 << k)) r |= 1 << (bits - 1 - k); if (r < pres.length && !seen.has(r)) { seen.add(r); order.push(r); } } }
  for (const oi of order) {
    if (Date.now() > deadline && res.analyzed > 0) { res.sampled = true; break; }
    const { pre, move } = pres[oi];
    res.analyzed++;
    const th = Math.min(2, Math.floor((3 * pre.board.filledCount) / Math.max(1, pre.board.total)));
    res.thirds[th][0]++;
    const u0 = used(pre), f0 = pre.board.filledCount;
    const solSt = R.cloneState(pre); play(solSt, move.park ? { id: move.id, park: true } : { id: move.id, at: move.at });
    const solKey = lib.stateKey(solSt);
    const ch = new Map();
    const add = (c, gems) => { const k = lib.stateKey(c); if (!ch.has(k)) ch.set(k, { state: c, gems }); };
    for (const a of lib.pourActions(BR, pre, 3)) {
      const c = R.cloneState(pre);
      if (!play(c, a)) continue;
      if (c.status === 'failed' || c.board.filledCount <= f0 || used(c) > u0) continue;
      add(c, c.board.filledCount - f0);
    }
    if (move.park) for (const a of lib.parkActions(BR, pre)) { const c = R.cloneState(pre); if (play(c, a) && c.status !== 'failed') add(c, 0); }
    if (!ch.has(solKey)) add(solSt, solSt.board.filledCount - f0);
    let list = [...ch.values()];
    res.breadthSum += list.length;
    if (list.length < 2) { res.forced++; continue; }
    // tối đa maxCh lựa chọn: luôn giữ nước mẫu + nước tô nhiều gem nhất, còn lại theo gem giảm dần
    const greedy = list.reduce((a, b) => (b.gems > a.gems ? b : a)); // (một đại diện của nước tô nhiều nhất — các nước đồng hạng được giữ nếu còn chỗ)
    const solC = ch.get(solKey);
    const keep = new Set([solC, greedy]);
    for (const c of list.slice().sort((a, b) => b.gems - a.gems)) { if (keep.size >= maxCh) break; keep.add(c); }
    list = [...keep];
    const vs = list.map((c) => V(c.state, oi)); // (cùng bộ hạt giữa các lựa chọn của một bước — review Codex 2026-11-29)
    const mx = Math.max(...vs), mn = Math.min(...vs), mean = vs.reduce((a, b) => a + b, 0) / vs.length;
    res.spreadSum += mx - mn;
    res.regretSum += mx - mean;
    // nước "hiển nhiên" = tô nhiều gem nhất; đồng hạng thì tính bẫy chỉ khi MỌI nước tô nhiều nhất đều kém nước tốt nhất ≥ 0,3
    const topGems = Math.max(...list.map((c) => c.gems));
    const bestOfObvious = Math.max(...list.map((c, i) => (c.gems === topGems ? vs[i] : -1)));
    res.trapDen++;
    const isTrap = bestOfObvious <= mx - 0.3;
    if (isTrap) res.trap++;
    if (mx - mn >= thr) { res.conseq++; res.thirds[th][1]++; } else res.open++;
    if (isTrap) res.thirds[th][2]++;
  }
  const a = Math.max(1, res.analyzed);
  res.conseqDens = res.conseq / a;
  res.trapDens = res.trap / a;
  res.breadth = res.breadthSum / a;
  res.regret = res.regretSum / a;
  res.spread = res.spreadSum / a;
  res.conseqEst = Math.round(res.conseqDens * res.steps);
  return res;
}

module.exports = { decisions };
