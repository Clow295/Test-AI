/* Lõi chấm độ khó TẤT ĐỊNH: mọi ván dùng seed suy từ (hash layout, kiểu bot, chỉ số ván) → cùng layout luôn ra cùng số đo,
 * không phụ thuộc đồng hồ / thứ tự gọi. Không kiểm bất biến từng nước (đó là việc của playtest/lib/invariants) nên nhanh (~2 ms/ván).
 *
 *  casual  Generator.botMove 'casual'     người chơi ẩu
 *  smart   Generator.botMove 'smart'      người chơi giỏi
 *  human   smart, mỗi nước có xác suất eps chơi như casual   "người thật": giỏi nhưng hay lỡ tay
 *  spam    luôn thả auto, không chọn chỗ, không cất khi còn xe tô được
 */
const { afterAction } = require('../../playtest/lib/bots.cjs');

const KINDS = ['casual', 'smart', 'human', 'spam'];
const HUMAN_EPS = 0.25;

// ---- băm layout (không tính các trường chỉ để báo cáo) ----
function layoutKey(BR, layout) {
  const p = BR.Generator.packLayout(layout);
  const q = Object.assign({}, p, { genMs: 0, failRate: 0, seed: 0 });
  return BR.util.hashString(JSON.stringify(q)) >>> 0;
}

function gameSeed(lk, kind, i) {
  return (BR_HASH(lk, kind, i)) >>> 0;
}
function BR_HASH(lk, kind, i) {
  // băm số nguyên nhỏ, không cần BR (tất định, độc lập môi trường)
  let h = (lk ^ (KINDS.indexOf(kind) + 1) * 0x9e3779b1) | 0;
  h = Math.imul(h ^ (i + 0x7f4a7c15), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h;
}

function playOne(BR, layout, kind, seed, opts) {
  const R = BR.Rules;
  const faithful = !opts || opts.faithful !== false;
  const eps = opts && opts.eps != null ? opts.eps : HUMAN_EPS;
  const st = R.createState(layout);
  if (faithful) st.plainEnd = true;
  const rng = BR.util.mulberry32(seed >>> 0);
  let guard = 0;
  const G = BR.Generator;
  while (st.status === 'playing' && guard++ < 3000) {
    let ok;
    if (kind === 'spam') {
      ok = spamMove(BR, st, rng);
    } else if (kind === 'human') {
      ok = G.botMove(st, rng() < eps ? 'casual' : 'smart', rng);
    } else {
      ok = G.botMove(st, kind, rng);
    }
    if (!ok) break;
    if (faithful) afterAction(BR, st);
  }
  return { won: st.status === 'won', moves: st.moves, maxSlots: st.maxSlotsUsed, parks: st.parks };
}

function spamMove(BR, st, rng) {
  const R = BR.Rules;
  let id = null;
  for (const sid of st.slots) if (sid != null && R.canPour(st, [sid])) { id = sid; break; }
  if (id == null) {
    const acts = R.listActions(st).filter((x) => R.canPour(st, R.groupIds(st, x)));
    if (acts.length) id = acts[Math.floor(rng() * acts.length)];
  }
  if (id != null && R.play(st, id, {})) return true;
  const acts = R.listActions(st);
  if (!acts.length) return false;
  return !!R.play(st, acts[0], { park: true });
}

// khoảng tin cậy Wilson 95% (nửa độ rộng) — đúng cả khi p = 0 hoặc 1
function wilsonHalf(f, n) {
  if (!n) return 1;
  const z = 1.96;
  const p = f / n;
  const d = 1 + (z * z) / n;
  return (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
}

/* Đo một kiểu bot. opts: { n } số ván cố định, hoặc { half, min, max } lấy mẫu thích nghi tới khi nửa độ rộng ≤ half.
 * Trả { fail, n, half, moves } */
function measure(BR, layout, lk, kind, opts) {
  const fixed = opts.n != null;
  const min = fixed ? opts.n : opts.min || 32;
  const max = fixed ? opts.n : opts.max || 1100;
  const half = opts.half || 0.03;
  let n = 0, fails = 0, moves = 0;
  while (n < max) {
    const upto = n < min ? min : Math.min(max, n + 32);
    for (; n < upto; n++) {
      const r = playOne(BR, layout, kind, gameSeed(lk, kind, n), opts);
      if (!r.won) fails++;
      moves += r.moves;
    }
    if (fixed || wilsonHalf(fails, n) <= half) break;
  }
  return { fail: fails / n, n, half: wilsonHalf(fails, n), moves: moves / n };
}

// khoảng Wilson [lo, hi]
function wilson(f, n) {
  if (!n) return [0, 1];
  const z = 1.96, p = f / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/* Đua một layout với dải đích [bandLo, bandHi] của một kiểu bot: chơi từng đợt `batch` ván (seed theo layout, tất định), dừng ngay khi
 * khoảng tin cậy Wilson nằm hẳn ngoài dải ('low' / 'high' — phương án sai rõ ràng chỉ tốn vài chục ván), hoặc khi đủ `maxN` ván ('in' nếu còn vắt qua dải).
 * Trả { fail, n, status, lo, hi }. Dùng được lặp lại: truyền `prev` (kết quả đua trước) để chơi tiếp tới maxN lớn hơn. */
function race(BR, layout, kind, bandLo, bandHi, opts) {
  const lk = opts.key != null ? opts.key : layoutKey(BR, layout);
  const batch = opts.batch || 16, maxN = opts.maxN || 160;
  let n = opts.prev ? opts.prev.n : 0, fails = opts.prev ? Math.round(opts.prev.fail * opts.prev.n) : 0;
  let status = 'in';
  for (;;) {
    const upto = Math.min(maxN, n + batch);
    for (; n < upto; n++) if (!playOne(BR, layout, kind, gameSeed(lk, kind, n), opts).won) fails++;
    const [lo, hi] = wilson(fails, n);
    if (hi < bandLo) { status = 'low'; break; }
    if (lo > bandHi) { status = 'high'; break; }
    if (n >= maxN) { status = 'in'; break; }
  }
  const [lo, hi] = wilson(fails, n);
  return { fail: fails / n, n, status, lo, hi };
}

/* Chấm đầy đủ. opts.kinds: { casual: {n|half…}, smart: …, human: …, spam: … } — kiểu nào không có thì bỏ qua.
 * Trả { key, casual, smart, human, spam (mỗi cái là {fail,n,half,moves}), solve:{ok,parks,maxSlots,moves} } */
function evaluateLayout(BR, layout, opts, cache) {
  const lk = layoutKey(BR, layout);
  const kinds = opts.kinds;
  // seedKey: dùng chung một chuỗi seed ván cho nhiều layout (số ngẫu nhiên chung → so sánh cặp ít nhiễu hơn khi leo đồi)
  const sk = opts.seedKey != null ? opts.seedKey >>> 0 : lk;
  const sig = JSON.stringify([kinds, opts.faithful !== false, opts.eps || HUMAN_EPS, sk]);
  const ck = lk + '|' + sig;
  if (cache && cache.has(ck)) return cache.get(ck);
  const out = { key: lk };
  const chk = BR.Rules.solve(layout);
  out.solve = { ok: !!chk.ok, parks: chk.parks != null ? chk.parks : null, maxSlots: chk.maxSlotsUsed != null ? chk.maxSlotsUsed : null, moves: chk.moves ? chk.moves.length : null };
  for (const k of KINDS) if (kinds[k]) out[k] = measure(BR, layout, sk, k, Object.assign({}, kinds[k], { faithful: opts.faithful, eps: opts.eps }));
  if (cache) cache.set(ck, out);
  return out;
}

module.exports = { KINDS, HUMAN_EPS, layoutKey, gameSeed, playOne, measure, race, evaluateLayout, wilsonHalf, wilson };
