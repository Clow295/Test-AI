/* Mô phỏng luật DyePop (theo DyePop_ThreeJS/js/game.js — bản port, độ trung thực so với bản gốc Unity CHƯA kiểm chứng)
 * + bot (casual / smart / human ε) + bộ giải DFS có giới hạn nút.  Chỉ đọc dữ liệu, không ghi đâu cả.
 *
 * Luật chính (theo port):
 *  - Ô "mở" = ô có màu, chưa tô, kề vùng đi được; vùng đi được = BFS từ 4 mép bảng qua ô không-màu hoặc đã tô.
 *    Tường (blk=5) và ô ẩn (blk=1) chặn. Ô ẩn lộ ra khi một ô kề nó được tô.
 *  - Chạm xô đầu cột: đổ BFS từ TẤT CẢ ô mở cùng màu qua ô cùng màu chưa tô (không chọn chỗ), tối đa `rem` ô.
 *    Còn dư / không đổ được → vào ô chờ trống đầu tiên (hết chỗ: port làm rơi xô → ở đây coi là nước đi KHÔNG hợp lệ).
 *  - Xô nối dây: cả hai phải ở đầu cột, chạm một phát đổ cả hai.
 *  - Sau mỗi nước, xô trong ô chờ tự đổ khi có ô mở cùng màu (lặp tới ổn định).
 *  - Thắng: tô hết ô có màu. Thua: ô chờ đầy + không xô ô chờ nào đổ được + không nước đầu cột nào hợp lệ.
 */
'use strict';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeLevel(L) {
  const { w, h, occ, col, blk } = L.grid;
  const N = w * h;
  const wall = new Uint8Array(N), hid0 = new Uint8Array(N), has = new Uint8Array(N);
  let total = 0;
  for (let i = 0; i < N; i++) {
    wall[i] = blk[i] === 5 ? 1 : 0;
    if (!wall[i] && occ[i] === 1 && col[i] >= 0) { has[i] = 1; total++; if (blk[i] === 1) hid0[i] = 1; }
  }
  const nb = new Array(N);
  for (let i = 0; i < N; i++) {
    const r = (i / w) | 0, c = i % w, a = [];
    if (r > 0) a.push(i - w);
    if (r < h - 1) a.push(i + w);
    if (c > 0) a.push(i - 1);
    if (c < w - 1) a.push(i + 1);
    nb[i] = a;
  }
  // xô
  const cols = L.cols, offs = [], color = [], cap = [], partner = [], hidden = [];
  let o = 0;
  for (const c of cols) { offs.push(o); o += c.length; }
  for (let ci = 0; ci < cols.length; ci++) for (let ii = 0; ii < cols[ci].length; ii++) {
    const it = cols[ci][ii];
    color.push(it.c); cap.push(it.n);
    partner.push(it.b && it.b.t === 'conn' ? offs[it.b.lc_col] + it.b.lidx : -1);
    hidden.push(it.b && it.b.t === 'hidden' ? 1 : 0);
  }
  for (let id = 0; id < o; id++) { const p = partner[id]; if (p >= 0) partner[p] = id; } // dữ liệu chỉ đánh dấu MỘT đầu của dây
  const colOf = new Int16Array(o);
  for (let ci = 0; ci < cols.length; ci++) for (let ii = 0; ii < cols[ci].length; ii++) colOf[offs[ci] + ii] = ci;
  return { w, h, N, wall, hid0, has, col, total, nb, cols, ncol: cols.length, offs, color, cap, partner, hidden, colOf, nItems: o, slots: L.slots || 5 };
}

function initState(M, slotLimit) {
  return {
    filled: new Uint8Array(M.N), hid: Uint8Array.from(M.hid0),
    ptr: new Int16Array(M.ncol), rem: Int16Array.from(M.cap),
    slots: [], filledCount: 0, S: slotLimit || M.slots, peak: 0, dropped: false,
  };
}
function cloneState(s) {
  return { filled: s.filled.slice(), hid: s.hid.slice(), ptr: s.ptr.slice(), rem: s.rem.slice(), slots: s.slots.slice(), filledCount: s.filledCount, S: s.S, peak: s.peak, dropped: false };
}

/* Ô mở: trả về Uint8Array đánh dấu. */
function openCells(M, s) {
  const { w, h, N, wall, has, nb } = M;
  const walk = new Uint8Array(N), open = new Uint8Array(N);
  const q = [];
  const push = (i) => {
    if (walk[i] || wall[i] || s.hid[i]) return;
    if (!has[i] || s.filled[i]) { walk[i] = 1; q.push(i); } else open[i] = 1;
  };
  for (let c = 0; c < w; c++) { push(c); push((h - 1) * w + c); }
  for (let r = 0; r < h; r++) { push(r * w); push(r * w + w - 1); }
  let hd = 0, nOpen = 0;
  const drain = () => { while (hd < q.length) { const i = q[hd++]; for (const j of nb[i]) push(j); } };
  drain();
  for (let i = 0; i < N; i++) if (open[i]) nOpen++;
  if (!nOpen) { for (let i = 0; i < N; i++) if (!wall[i] && !s.hid[i] && !has[i]) push(i); drain(); }
  return open;
}

function pourCells(M, s, color, max, open) {
  const { N, has, nb, col } = M;
  const seeds = [];
  for (let i = 0; i < N; i++) if (open[i] && col[i] === color) seeds.push(i);
  if (!seeds.length) return [];
  const seen = new Uint8Array(N), q = [];
  for (const i of seeds) { seen[i] = 1; q.push(i); }
  const sel = [];
  let hd = 0;
  while (hd < q.length && sel.length < max) {
    const i = q[hd++];
    sel.push(i);
    for (const j of nb[i]) if (!seen[j] && has[j] && !s.filled[j] && !s.hid[j] && col[j] === color) { seen[j] = 1; q.push(j); }
  }
  return sel;
}

function applyPour(M, s, cells) {
  for (const i of cells) { s.filled[i] = 1; s.filledCount++; }
  for (const i of cells) for (const j of M.nb[i]) if (s.hid[j]) s.hid[j] = 0;
}

function parkItem(s, id) {
  if (s.slots.length >= s.S) { s.dropped = true; return false; }
  s.slots.push(id);
  if (s.slots.length > s.peak) s.peak = s.slots.length;
  return true;
}

function runAuto(M, s) {
  for (;;) {
    let did = false;
    for (let k = 0; k < s.slots.length; k++) {
      const id = s.slots[k];
      const open = openCells(M, s);
      const t = pourCells(M, s, M.color[id], s.rem[id], open);
      if (t.length) {
        applyPour(M, s, t); s.rem[id] -= t.length;
        if (s.rem[id] <= 0) s.slots.splice(k, 1);
        did = true; break;
      }
    }
    if (!did) return;
  }
}

/* Nhóm kích hoạt của cột ci: [id] hoặc [id, partner]; null nếu không hợp lệ (đối tác chưa lên đầu cột). */
function groupOf(M, s, ci) {
  if (s.ptr[ci] >= M.cols[ci].length) return null;
  const id = M.offs[ci] + s.ptr[ci];
  const p = M.partner[id];
  if (p >= 0) {
    const pc = M.colOf[p];
    const sameColAdj = pc === ci && Math.abs(p - id) === 1 && Math.min(p, id) === id; // dây nối 2 xô liền nhau TRONG MỘT CỘT (dữ liệu có; port sẽ kẹt) → coi như lên cùng lúc
    if (M.offs[pc] + s.ptr[pc] !== p && !sameColAdj) return null;
    return id < p ? [id, p] : [p, id];
  }
  return [id];
}

function activate(M, s, group) {
  for (const id of group) s.ptr[M.colOf[id]]++;
  for (const id of group) {
    const open = openCells(M, s);
    const t = pourCells(M, s, M.color[id], s.rem[id], open);
    if (t.length) {
      applyPour(M, s, t); s.rem[id] -= t.length;
      if (s.rem[id] > 0) parkItem(s, id);
    } else parkItem(s, id);
  }
  runAuto(M, s);
}

function won(M, s) { return s.filledCount >= M.total; }

/* Danh sách nước hợp lệ: {group, ns (trạng thái sau nước), pour (có tô ô nào không), full (đổ hết xô)}. */
function legalMoves(M, s) {
  const out = [];
  const seen = new Set();
  for (let ci = 0; ci < M.ncol; ci++) {
    const g = groupOf(M, s, ci);
    if (!g) continue;
    const key = g.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    const ns = cloneState(s);
    activate(M, ns, g);
    if (ns.dropped) continue;
    const gain = ns.filledCount - s.filledCount;
    out.push({ ci, group: g, ns, gain, pour: gain > 0 });
  }
  return out;
}

function status(M, s, moves) {
  if (won(M, s)) return 'win';
  if (!moves.length) return 'lose';
  const allEmpty = s.ptr.every((p, ci) => p >= M.cols[ci].length);
  if (allEmpty) {
    const open = openCells(M, s);
    const can = s.slots.some((id) => pourCells(M, s, M.color[id], s.rem[id], open).length > 0);
    if (!can) return 'lose';
  }
  return 'play';
}

/* Đặc trưng thế cờ cho bot smart (1 tầng). */
function evalState(M, s, moves) {
  if (won(M, s)) return 1e6;
  if (!moves.length) return -1e6;
  const free = s.S - s.slots.length;
  let pourable = 0;
  const colorsOpen = new Set();
  for (const m of moves) if (m.pour) { pourable++; }
  const open = openCells(M, s);
  for (let i = 0; i < M.N; i++) if (open[i]) colorsOpen.add(M.col[i]);
  let stuckSlots = 0;
  for (const id of s.slots) if (!colorsOpen.has(M.color[id])) stuckSlots++;
  return 5 * free + 3 * pourable + 1.5 * colorsOpen.size - 2 * stuckSlots + 0.02 * s.filledCount;
}

function pickMove(M, s, moves, kind, rng, eps) {
  if (kind === 'casual' || (kind === 'human' && rng() < eps)) {
    const pours = moves.filter((m) => m.pour);
    const pool = pours.length && rng() < 0.85 ? pours : moves; // người ẩu vẫn ưu tiên xô đổ được
    return pool[(rng() * pool.length) | 0];
  }
  let best = null, bs = -Infinity;
  for (const m of moves) {
    const sc = evalState(M, m.ns, legalMoves(M, m.ns)) + rng() * 0.5;
    if (sc > bs) { bs = sc; best = m; }
  }
  return best;
}

function play(M, kind, seed, eps, slots) {
  const rng = mulberry32(seed);
  let s = initState(M, slots);
  let steps = 0, parks = 0;
  for (;;) {
    const moves = legalMoves(M, s);
    const st = status(M, s, moves);
    if (st === 'win') return { won: true, steps, peak: s.peak, parks };
    if (st === 'lose' || steps > 400) return { won: false, steps, peak: s.peak, parks };
    const m = pickMove(M, s, moves, kind, rng, eps);
    if (!m.pour) parks++;
    s = m.ns; steps++;
  }
}

function failRate(M, kind, n, seed0, eps, slots) {
  let f = 0;
  for (let i = 0; i < n; i++) if (!play(M, kind, seed0 * 7919 + i * 104729 + 13, eps, slots).won) f++;
  return f / n;
}

/* DFS có nhớ (key = bitset ô tô + con trỏ cột + ô chờ). Trả {ok, nodes, exhausted}. */
function solve(M, S, cap) {
  let nodes = 0, cut = false;
  const dead = new Set();
  const keyOf = (s) => {
    let h1 = 0x811c9dc5, h2 = 0x1b873593;
    const f = s.filled;
    for (let i = 0; i < f.length; i++) { if (f[i]) { h1 = Math.imul(h1 ^ i, 16777619); h2 = (h2 + Math.imul(i + 1, 0x9e3779b1)) | 0; } }
    return h1 + ':' + h2 + ':' + Array.from(s.ptr).join(',') + ':' + s.slots.map((id) => id + '/' + s.rem[id]).sort().join(',');
  };
  const rec = (s) => {
    if (won(M, s)) return true;
    if (nodes++ > cap) { cut = true; return false; }
    const k = keyOf(s);
    if (dead.has(k)) return false;
    const moves = legalMoves(M, s);
    moves.sort((a, b) => (b.pour - a.pour) || (b.gain - a.gain));
    for (const m of moves) {
      if (rec(m.ns)) return true;
      if (cut) return false;
    }
    dead.add(k);
    return false;
  };
  const ok = rec(initState(M, S));
  return { ok, nodes, exhausted: cut };
}

module.exports = { mulberry32, makeLevel, initState, openCells, pourCells, legalMoves, status, pickMove, play, failRate, solve };
