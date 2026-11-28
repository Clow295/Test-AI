/* LUẬT TRANH → tham số picgen theo bậc độ khó (bản nháp v1, rút từ thí nghiệm e1–e3; cập nhật khi có số mới).
 * Ý nghĩa tham số: xem đầu picgen.cjs. Mỗi tham số chọn ngẫu nhiên TRONG dải của bậc → nhiều tranh khác nhau, cùng "họ độ khó". */
'use strict';
const { rng } = require('./picgen.cjs');
const SUBJ = require('./subjects.cjs').NAMES;

// dải theo bậc: [min, max]
const BANDS = {
  easy:   { K: [5, 6],  patches: [1, 1.6],  bgFrac: [0.4, 0.55],  bgBands: [1, 1], sym: [0.7, 1], details: [1, 3], skew: [0.6, 1.1], strat: [0, 0.3] },
  normal: { K: [6, 8],  patches: [1.6, 2.6], bgFrac: [0.3, 0.45], bgBands: [1, 2], sym: [0.5, 1], details: [2, 5], skew: [0.4, 0.9], strat: [0.2, 0.6] },
  hard:   { K: [9, 11], patches: [3, 4.2], bgFrac: [0.2, 0.35], bgBands: [1, 2], sym: [0, 1],   details: [4, 8], skew: [0.2, 0.7], strat: [0.4, 0.8] },
  super:  { K: [10, 12], patches: [4, 5.5],   bgFrac: [0.15, 0.3], bgBands: [2, 3], sym: [0, 1],   details: [6, 10], skew: [0, 0.5], strat: [0.5, 1] },
};
function make(tier, seed, over) {
  const b = BANDS[tier], R = rng(seed * 31 + 5), u = ([a, c]) => a + (c - a) * R(), ri = ([a, c]) => Math.floor(a + (c - a + 1) * R());
  const symHigh = R() < 0.6;
  const useTpl = process.env.TEMPLATES === '1' || (over && over.templates);
  const openC = process.env.OPENC !== undefined ? +process.env.OPENC : 0; // 0 = không ép; >0 = số màu tối đa ở 2 hàng đáy
  return Object.assign({
    W: ri([22, 30]), H: ri([28, 32]), K: ri(b.K), patches: u(b.patches), bgFrac: u(b.bgFrac), bgBands: ri(b.bgBands), sym: symHigh ? Math.max(0.8, u(b.sym)) : Math.min(0.3, u(b.sym)),
    details: ri(b.details), detailPair: u([0.3, 1]), outline: R() < 0.7 ? 1 : 0, strat: u(b.strat), skew: u(b.skew), blobs: ri([2, 4]), noise: u([0.08, 0.28]), minReg: 3, seed, openColors: openC, subject: useTpl ? SUBJ[Math.floor(R() * SUBJ.length)] : 'blob',
  }, over || {});
}
// tranh ngẫu nhiên không theo luật (đối chứng), cùng miền như cf-exp.sample
function sampleRandom(seed) {
  const R = rng(seed * 100003 + 7), u = (a, b) => a + (b - a) * R(), ri = (a, b) => Math.floor(u(a, b + 1));
  return { W: ri(20, 30), H: ri(26, 32), K: ri(4, 11), skew: u(0, 1.4), bgFrac: u(0.15, 0.6), bgBands: ri(1, 3), patches: u(1, 5), sym: R() < 0.5 ? u(0.8, 1) : u(0, 0.3),
    details: ri(0, 8), detailPair: u(0, 1), outline: R() < 0.7 ? 1 : 0, strat: u(0, 1), blobs: ri(2, 4), noise: u(0.05, 0.3), minReg: 3, seed };
}
/* NGƯỠNG CHẤP NHẬN (từ g1: tranh dưới ngưỡng thì máy sinh màn không chạm nổi độ khó đích: R ≤ 15 ở hard/super làm ẩu thua thiếu 0,2–0,37) */
const MIN = { easy: { K: 4, R: 8 }, normal: { K: 6, R: 16 }, hard: { K: 10, R: 32 }, super: { K: 11, R: 34 } }; // ls2 (120 màn, mỗi lần thử): hard K≥10 ok 36–47% vs K=9 11%; R≥34 40–60% vs 18–23%; super K≥12 46%, R 34–40 56%
const MAX = { easy: { R: 20 }, normal: {}, hard: {}, super: {} }; // easy: ít mảng cho nhanh + dễ đọc
const { gen } = require('./picgen.cjs'), { analyze } = require('./pfeat.cjs');
/* sinh tới khi đạt ngưỡng (rejection sampling, ~1–3 lần); trả {pic, feat, tries} */
function makeAccepted(tier, seed, over) {
  const mn = MIN[tier], mx = MAX[tier] || {}; let last;
  for (let t = 0; t < 40; t++) {
    const prm = make(tier, seed * 977 + t, Object.assign({ seed: seed * 977 + t }, over || {}));
    const pic = gen(prm), f = analyze({ W: pic.W, H: pic.H, color: pic.color }); last = { pic, feat: f, tries: t + 1, prm };
    if (f.K >= mn.K && f.R >= mn.R && (!mx.R || f.R <= mx.R)) return last;
  }
  return last;
}
module.exports = { BANDS, MIN, MAX, PRESETS: { make, makeAccepted }, sampleRandom };
