/* Auto-swap: khi người chơi tô tới một mức tiến trình (vd. 60% tranh), các xe ĐANG ẨN (hàng sâu chưa lộ / xe "?" chưa lật) hoán đổi chỗ cho nhau
 * sao cho các xe sắp lộ là xe KHÔNG tô được ngay (màu chưa mở / ít ô mở) → người chơi phải cất, ô chờ nhanh đầy ("tốn nhiều nước, hết ô chờ").
 *
 * cfg = {
 *   enabled: true,
 *   at: 0.6,            tiến trình kích hoạt = ô đã tô / tổng ô
 *   count: 4,           số cặp xe tối đa được hoán đổi
 *   visibleRows: 3,     xe ở hàng ≥ visibleRows (đếm từ 0) coi là ẩn (game chỉ vẽ 3 hàng đầu mỗi cột); xe "?" chưa lật cũng ẩn
 *   mustSolve: true,    chỉ nhận hoán đổi mà bộ giải (tìm kiếm có ngân sách) vẫn tìm được đường thắng; false = cho phép bẫy không lối thoát
 *   nodes: 1500,        ngân sách nút tìm kiếm cho mỗi lần kiểm
 *   seed: 1
 * }
 * Thuật toán (tham lam, có kiểm):
 *   1. Với mỗi xe ẩn tính "độ tô được" pour(c) = min(count, ô mở của màu) / count ∈ [0,1] trên tranh HIỆN TẠI.
 *   2. Điểm xấu của cách xếp = Σ w(vị trí) · (1 − pour(xe ở đó)); w giảm dần theo độ sâu ⇒ xe khó tô nên lộ SỚM (hàng ẩn đầu tiên).
 *   3. Mỗi bước chọn cặp (i, j) tăng điểm xấu nhiều nhất; hoán đổi; nếu mustSolve mà không còn tìm được lời giải ⇒ hoàn tác, thử cặp kế (tối đa vài lần).
 * Không đụng: xe có xích (link), xe trên kệ (shelf), xe đã lộ / hàng sáng.
 * Hook chạy thật: installHook(BR) — bọc Rules.createState/play, tới ngưỡng thì hoán đổi trên ván và đẩy sự kiện 'shift' để màn hình xếp lại hàng. */
const { afterAction } = require('../../playtest/lib/bots.cjs');

const DEFAULT_CFG = { enabled: true, at: 0.6, count: 4, visibleRows: 3, mustSolve: true, nodes: 1500, seed: 1, tries: 24, playouts: 4 };

const progress = (st) => (st.board.total ? st.board.filledCount / st.board.total : 1);
const origPlayOf = (BR) => BR.Rules.__origPlay || BR.Rules.play;
const usedSlots = (st) => st.slots.filter((s) => s != null).length;

/* vị trí xe ẩn: [{col, idx, id}] */
function hiddenSlots(st, cfg) {
  const vr = cfg.visibleRows == null ? DEFAULT_CFG.visibleRows : cfg.visibleRows;
  const out = [];
  st.columns.forEach((col, j) => {
    col.forEach((id, idx) => {
      const b = st.blocks[id];
      if (!b || b.where !== 'queue' || b.link != null || b.shelf >= 0) return;
      if (idx >= vr || (b.mystery && !b.revealed && idx > 0)) out.push({ col: j, idx, id });
    });
  });
  return out;
}

/* độ tô được ngay của xe trên tranh hiện tại */
function pourable(BR, st, blk) {
  const reach = BR.Rules.reachCount(st.board, blk.color) || 0; // tổng ô tô được (cả vùng lan) của màu
  return Math.min(blk.count, reach) / blk.count;
}

/* điểm xấu: xe khó tô càng gần mặt (idx nhỏ) càng nặng điểm */
function badness(BR, st, slots, cfg) {
  const vr = cfg.visibleRows == null ? DEFAULT_CFG.visibleRows : cfg.visibleRows;
  let s = 0;
  for (const p of slots) s += (1 - pourable(BR, st, st.blocks[p.id])) / (1 + Math.max(0, p.idx - vr));
  return s;
}

/* hoán đổi vị trí hai xe trong st.columns (và blk.col) — thay đổi trực tiếp st */
function swapIds(st, a, b) {
  const ba = st.blocks[a], bb = st.blocks[b];
  const ca = st.columns[ba.col], cb = st.columns[bb.col];
  const ia = ca.indexOf(a), ib = cb.indexOf(b);
  ca[ia] = b; cb[ib] = a;
  const t = ba.col; ba.col = bb.col; bb.col = t;
}

/* ---------- bộ giải có ngân sách (DFS, chạy trên bản sao, chỉ để CHỨNG MINH giải được) ----------
 * limit = số xe tối đa được nằm ô chờ cùng lúc. Trả true nếu thấy đường thắng. */
function stateKey(st) {
  return st.columns.map((c) => c.join(',')).join('|') + '/' + st.slots.map((s) => (s == null ? '-' : s + ':' + st.blocks[s].count)).sort().join(',') + '/' + st.board.filledCount;
}
function cloneFree(BR, st) {
  const c = BR.Rules.cloneState(st);
  c.lgSwap = null;
  return c;
}
function canWin(BR, st0, limit, budget) {
  const R = BR.Rules, play = origPlayOf(BR);
  let nodes = 0;
  const seen = new Set();
  const step = (st, id, opts) => {
    const c = cloneFree(BR, st);
    const ev = play(c, id, opts);
    if (!ev) return null;
    afterAction(BR, c);
    return c;
  };
  function rec(st) {
    if (st.status === 'won') return true;
    if (st.status !== 'playing') return false;
    if (++nodes > budget) return false;
    const k = stateKey(st);
    if (seen.has(k)) return false;
    seen.add(k);
    // xe ô chờ tô được: nước ép buộc (luôn có lợi: giải phóng ô)
    for (const sid of st.slots) {
      if (sid != null && R.canPour(st, [sid])) {
        const c = step(st, sid, {});
        if (c) return rec(c);
      }
    }
    const kids = [];
    for (const id of R.listActions(st)) {
      const ids = R.groupIds(st, id);
      if (R.canPour(st, ids)) { const c = step(st, id, {}); if (c) kids.push([c.parks - st.parks, c]); }
      if (usedSlots(st) + ids.length <= limit) { const c = step(st, id, { park: true }); if (c) kids.push([1 + c.parks - st.parks, c]); }
    }
    kids.sort((a, b) => a[0] - b[0]);
    for (const [, c] of kids) if (rec(c)) return true;
    return false;
  }
  return rec(cloneFree(BR, st0));
}

/* ô chờ tối thiểu cần để thắng từ trạng thái này: 0..usable, hoặc Infinity (không thấy đường trong ngân sách) */
function minPeak(BR, st, budget) {
  const usable = BR.Rules.usableSlots(st.slotCap);
  for (let L = 0; L <= usable; L++) if (canWin(BR, st, L, budget || 1500)) return L;
  return Infinity;
}

/* ---------- chọn các cặp hoán đổi ----------
 * Trả { pairs:[[a,b],...], before, after, badBefore, badAfter, solved }  (st được GIỮ NGUYÊN — hoán đổi chạy trên bản sao). */
function chooseSwaps(BR, st, cfgIn) {
  const cfg = Object.assign({}, DEFAULT_CFG, cfgIn || {});
  const sim = cloneFree(BR, st);
  const slots = () => hiddenSlots(sim, cfg);
  let H = slots();
  const res = { pairs: [], hidden: H.length, badBefore: badness(BR, sim, H, cfg), badAfter: 0, solved: null };
  const rng = mulberry(cfg.seed);
  let fails = 0;
  while (res.pairs.length < cfg.count && fails < 4 && H.length > 1) {
    // cặp tăng điểm xấu nhiều nhất (xét mọi cặp; ≤ vài trăm xe ẩn ⇒ rẻ). Hoà → ngẫu nhiên theo seed
    let best = null;
    const used = new Set(res.pairs.flat());
    for (let i = 0; i < H.length; i++) {
      if (used.has(H[i].id)) continue;
      for (let j = i + 1; j < H.length; j++) {
        if (used.has(H[j].id)) continue;
        const a = sim.blocks[H[i].id], b = sim.blocks[H[j].id];
        if (a.color === b.color && a.count === b.count) continue;
        const wi = 1 / (1 + Math.max(0, H[i].idx - cfg.visibleRows)), wj = 1 / (1 + Math.max(0, H[j].idx - cfg.visibleRows));
        const pa = 1 - pourable(BR, sim, a), pb = 1 - pourable(BR, sim, b);
        const gain = (pb - pa) * wi + (pa - pb) * wj; // b lên vị trí i, a xuống j
        if (gain > 1e-9 && (!best || gain > best.gain + 1e-9 || (Math.abs(gain - best.gain) <= 1e-9 && rng() < 0.5))) best = { gain, i, j };
      }
    }
    if (!best) break;
    const a = H[best.i].id, b = H[best.j].id;
    swapIds(sim, a, b);
    if (cfg.mustSolve && !canWin(BR, sim, BR.Rules.usableSlots(sim.slotCap), cfg.nodes)) {
      swapIds(sim, a, b); // hoàn tác
      fails++;
      used.add(a); used.add(b); // không thử lại cặp này
      H = H.filter((p) => p.id !== a && p.id !== b);
      continue;
    }
    res.pairs.push([a, b]);
    H = slots();
  }
  // ---- giai đoạn 2: leo đồi theo ÁP LỰC đo bằng bot (ô chờ dùng + tỉ lệ thua từ chính trạng thái giữa ván) ----
  res.pressBefore = pressure(BR, st, cfg);
  const baseP = res.pressBefore;
  let bestP = playScore(BR, sim, cfg);
  if (res.pairs.length && bestP < baseP) { // heuristic độ-tô-được không giúp thật ⇒ bỏ
    for (const [a, b] of res.pairs.reverse()) swapIds(sim, a, b);
    res.pairs = []; bestP = baseP;
  }
  const cur = pairsOf(res.pairs);
  if (cfg.tries > 0) {
    const maxPairs = cfg.count;
    for (let t = 0; t < cfg.tries; t++) {
      const Hn = hiddenSlots(sim, cfg).filter((p) => !cur.has(p.id));
      if (Hn.length < 2) break;
      const a = Hn[Math.floor(rng() * Hn.length)], b = Hn[Math.floor(rng() * Hn.length)];
      if (a.id === b.id) continue;
      const ba = sim.blocks[a.id], bb = sim.blocks[b.id];
      if (ba.color === bb.color && ba.count === bb.count) continue;
      if (res.pairs.length >= maxPairs) break;
      swapIds(sim, a.id, b.id);
      const sc = playScore(BR, sim, cfg);
      if (sc > bestP + 1e-9 && (!cfg.mustSolve || canWin(BR, sim, BR.Rules.usableSlots(sim.slotCap), cfg.nodes))) {
        bestP = sc; res.pairs.push([a.id, b.id]); cur.add(a.id); cur.add(b.id);
      } else swapIds(sim, a.id, b.id);
    }
  }
  res.pressBefore = +baseP.toFixed(3);
  res.pressAfter = +bestP.toFixed(3);
  res.badAfter = badness(BR, sim, hiddenSlots(sim, cfg), cfg);
  res.solved = cfg.mustSolve ? canWin(BR, sim, BR.Rules.usableSlots(sim.slotCap), cfg.nodes) : null;
  return res;
}
const pairsOf = (pairs) => new Set(pairs.flat());

/* áp lực = trung bình trên vài ván bot (seed cố định ⇒ so sánh công bằng): ô chờ dùng tối đa / ô chờ + 2 · tỉ lệ thua */
function playScore(BR, st, cfg) {
  const n = cfg.playouts == null ? 4 : cfg.playouts;
  let sum = 0, k = 0;
  const cap = BR.Rules.usableSlots(st.slotCap) || 1;
  for (const kind of ['smart', 'casual']) {
    for (let i = 0; i < n; i++) {
      const c = cloneFree(BR, st);
      const rng = BR.util.mulberry32((cfg.seed * 7919 + i * 104729 + (kind === 'smart' ? 1 : 2)) >>> 0);
      let steps = 0;
      while (c.status === 'playing' && steps++ < 400) {
        const before = c.moves;
        if (!BR.Generator.botMove(c, kind, rng) || (c.moves === before && c.status === 'playing')) break;
        afterAction(BR, c);
      }
      sum += (c.maxSlotsUsed || 0) / cap + (c.status !== 'won' ? 2 : 0);
      k++;
    }
  }
  return sum / k;
}
function pressure(BR, st, cfg) { return playScore(BR, cloneFree(BR, st), cfg); }

function applyPairs(st, pairs) {
  let n = 0;
  for (const [a, b] of pairs) {
    const ba = st.blocks[a], bb = st.blocks[b];
    if (!ba || !bb || ba.where !== 'queue' || bb.where !== 'queue') continue;
    swapIds(st, a, b);
    n++;
  }
  return n;
}

/* ---------- hook chạy thật (trình duyệt + bot) ---------- */
function installHook(BR) {
  const R = BR.Rules;
  if (R.__origPlay) return;
  R.__origPlay = R.play;
  R.__origCreateState = R.createState;
  const origCreate = R.createState;
  const origPlay = R.play;
  R.createState = function (layout) {
    const st = origCreate.apply(this, arguments);
    const cfg = BR.__lgSwapCfg;
    if (cfg && cfg.enabled && BR.__lgSwapOn !== false) st.lgSwap = { cfg, done: false, log: null };
    return st;
  };
  R.play = function (st, id, opts) {
    const ev = origPlay.apply(this, arguments);
    const sw = st.lgSwap;
    if (ev && sw && !sw.done && st.status === 'playing' && progress(st) >= sw.cfg.at) {
      sw.done = true;
      const r = chooseSwaps(BR, st, sw.cfg);
      if (r.pairs.length) {
        applyPairs(st, r.pairs);
        sw.log = r;
        ev.push({ type: 'shift', lgSwap: true });
        ev.push({ type: 'lgSwap', pairs: r.pairs });
      } else sw.log = r;
      if (BR.__lgSwapLog) BR.__lgSwapLog(r, st);
    }
    return ev;
  };
}

function uninstallHook(BR) {
  const R = BR.Rules;
  if (!R.__origPlay) return;
  R.play = R.__origPlay;
  R.createState = R.__origCreateState;
  delete R.__origPlay;
  delete R.__origCreateState;
}

function mulberry(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

module.exports = { DEFAULT_CFG, progress, hiddenSlots, pourable, badness, swapIds, canWin, minPeak, chooseSwaps, applyPairs, installHook, uninstallHook };
