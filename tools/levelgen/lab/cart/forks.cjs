/* "Phải so số": dọc lời giải mẫu, mỗi bước liệt kê MỌI nước đổ (xe kéo được × tối đa 3 vùng lớn nhất của màu xe), đổ thử trên bản sao và phân loại:
 *   sạch  = tô ≥ 1 gem và KHÔNG sinh thêm xe thừa nằm ô chờ (xe hết gem, hoặc phần dư nhảy sang vùng khác)
 *   phí   = tô ≥ 1 gem nhưng để lại xe thừa nằm ô chờ (xe to hơn vùng đã chọn — "đổ vào vùng nhỏ")
 * fit    = bước có CẢ nước sạch lẫn nước phí → người chơi phải so số trên xe với cỡ vùng mới chọn đúng (đây là chỗ "tính toán" của game)
 * choice = bước có ≥ 2 nước sạch (đúng nhiều cách → phải chọn)
 * wasteShare = tỉ lệ nước đổ là phí (độ "bẫy" của các lựa chọn hiện ra) · breadth = số nước đổ TB mỗi bước
 * Chỉ ĐỌC game (BR); tất định. Không dùng bot — đo cấu trúc lựa chọn, không đo độ khó. */
'use strict';
const lib = require('../stuck/lib.cjs');

function forks(BR, layout, o) {
  const R = BR.Rules;
  const sol = R.solve(layout);
  const used = (st) => { let n = 0; for (const s of st.slots) if (s != null) n++; return n; };
  const st = R.createState(layout);
  const res = { steps: 0, fit: 0, choice: 0, opts: 0, waste: 0, clean: 0, cleanSteps: 0 };
  for (const m of sol.moves) {
    if (st.status !== 'playing' || !st.blocks[m.id]) break;
    let clean = 0, waste = 0;
    const u0 = used(st), f0 = st.board.filledCount;
    const seen = new Set();
    for (const a of lib.pourActions(BR, st, 3)) {
      const c = R.cloneState(st);
      if (!R.play(c, a.id, { at: a.at })) continue;
      if (c.board.filledCount <= f0) continue;
      const k = lib.stateKey(c);
      if (seen.has(k)) continue;
      seen.add(k);
      if (used(c) > u0) waste++; else clean++;
    }
    if (clean + waste > 0) {
      res.steps++;
      res.opts += clean + waste;
      res.waste += waste;
      res.clean += clean;
      if (clean >= 1) res.cleanSteps++;
      if (clean >= 1 && waste >= 1) res.fit++;
      if (clean >= 2) res.choice++;
    }
    if (!R.play(st, m.id, m.park ? { park: true } : { at: m.at })) break;
  }
  const a = Math.max(1, res.steps);
  res.fitDens = res.fit / a;
  res.choiceDens = res.choice / a;
  res.wasteShare = res.opts ? res.waste / res.opts : 0;
  res.breadth = res.opts / a;
  return res;
}

module.exports = { forks };
