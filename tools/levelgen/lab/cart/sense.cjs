/* "Phải nghĩ THẬT" — chỉ tính lựa chọn HỢP LÝ. think() của lab/stuck đếm cả nước ngớ ngẩn (xe 52 gem đổ vào vùng 9 ô trong khi có vùng 103 ô) là "bẫy" → mật độ nghĩ phình lên mà người chơi thật
 * không phải nghĩ. Ở đây một lựa chọn chỉ được tính khi nó (a) tô ≥ 1 gem và (b) KHÔNG sinh thêm xe thừa nằm ô chờ (số ô chờ có xe sau nước ≤ trước nước; đổ từ ô chờ cho hết xe cũng được) — tức nước một
 * người chơi tỉnh táo cân nhắc.
 * Mỗi bước dọc lời giải mẫu:
 *   choices = số nước đổ hợp lý khác nhau (theo trạng thái sau nước; mỗi xe tối đa 3 vùng lớn nhất) ∪ nước lời giải
 *   alts    = hợp lý nhưng KHÁC nước lời giải. Thử từng alt (≤ maxAlts, nhiều gem trước): greedy chơi tiếp thắng → ổn; thua thì beam (width 8) cứu; vẫn thua = CHẾT (ước lượng).
 *   forced  = không có alt (chỉ một nước hợp lý) · open = có alt, không alt nào chết (chọn gì cũng được) · think = có ≥ 1 alt chết (chọn sai là thua dù nước trông hợp lý)
 * pitfall = tỉ lệ alt chết trong các alt đã thử (độ "bẫy" của một lựa chọn hợp lý) · breadth = số lựa chọn hợp lý TB mỗi bước.
 * Cộng thêm decideDens = (open + think) / steps: số bước có ≥ 2 lựa chọn hợp lý (người chơi phải chọn); thinkDens = think / steps. */
'use strict';
const lib = require('../stuck/lib.cjs');

function thinkSensible(BR, layout, o) {
  const R = BR.Rules;
  const opt = o || {};
  const maxAlts = opt.maxAlts || 6;
  const beamNodes = opt.beamNodes || 3000;
  const deadline = Date.now() + (opt.timeMs || 20000);
  const rng = BR.util.mulberry32(opt.seed || 1);
  const steps = [];
  lib.replay(BR, layout, ({ pre, move, post }) => steps.push({ pre, move, post }));
  const used = (st) => { let n = 0; for (const s of st.slots) if (s != null) n++; return n; };
  const apply = (st, a) => { const ev = a.park ? R.play(st, a.id, { park: true }) : R.play(st, a.id, { at: a.at }); if (ev) lib.after(BR, st); return ev; };
  const res = { steps: steps.length, analyzed: 0, forced: 0, open: 0, think: 0, tested: 0, fatal: 0, breadthSum: 0, sampled: false };
  // lấy mẫu đều nếu hết giờ (van der Corput như think())
  const order = [];
  { let bits = 1; while ((1 << bits) < steps.length) bits++; const seen = new Set(); for (let i = 0; i < (1 << bits); i++) { let r = 0; for (let k = 0; k < bits; k++) if (i & (1 << k)) r |= 1 << (bits - 1 - k); if (r < steps.length && !seen.has(r)) { seen.add(r); order.push(r); } } }
  for (const oi of order) {
    if (Date.now() > deadline && res.analyzed > 0) { res.sampled = true; break; }
    const { pre, move, post } = steps[oi];
    res.analyzed++;
    const solKey = lib.stateKey(post);
    const u0 = used(pre);
    const f0 = pre.board.filledCount;
    const sens = new Map();
    for (const a of lib.pourActions(BR, pre, 3)) {
      const c = R.cloneState(pre);
      if (!apply(c, a)) continue;
      if (c.status === 'failed' || c.board.filledCount <= f0 || used(c) > u0) continue;
      const k = lib.stateKey(c);
      if (!sens.has(k)) sens.set(k, { state: c, gems: c.board.filledCount - f0 });
    }
    if (!sens.has(solKey)) sens.set(solKey, { state: post, gems: post.board.filledCount - f0, sol: true });
    res.breadthSum += sens.size;
    const alts = [...sens.entries()].filter(([k]) => k !== solKey).map(([, v]) => v);
    if (!alts.length) { res.forced++; continue; }
    alts.sort((x, y) => y.gems - x.gems);
    let fatal = 0;
    for (const ch of alts.slice(0, maxAlts)) {
      res.tested++;
      const g = lib.greedyRun(BR, R.cloneState(ch.state), rng);
      let ok = g.status === 'won';
      if (!ok) ok = lib.beamRun(BR, R.cloneState(ch.state), { width: 8, nodeCap: beamNodes, timeMs: 3000, maxReg: 3 }).won;
      if (!ok) { fatal++; res.fatal++; }
    }
    if (fatal) res.think++; else res.open++;
  }
  const a = Math.max(1, res.analyzed);
  res.thinkDens = res.think / a;
  res.decideDens = (res.open + res.think) / a;
  res.pitfall = res.tested ? res.fatal / res.tested : 0;
  res.breadth = res.breadthSum / a;
  res.thinkEst = Math.round(res.thinkDens * res.steps);
  return res;
}

module.exports = { thinkSensible };
