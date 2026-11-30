/* Sinh màn và đo độ khó tất định — port từ tools/levelgen; không cần thư viện ngoài. */
(function () {
'use strict';
const BR = window.BR;
function afterAction(BR, st) {
  const R = BR.Rules;
  // như Game: dồn ô chờ, rồi hàng đợi hết thì cả đợt xe ô chờ tự sort (Rules.sweep)
  R.compactSlots(st);
  for (let guard = 0; guard < 5; guard++) {
    if (st.status !== 'playing' || st.columns.some((c) => c.length > 0)) return;
    if (Object.keys(st.blocks).length < (BR.CONFIG.autoSortMinCarts || 0)) return;
    const can = st.slots.some((sid) => sid != null && R.canPlay(st, sid, false) && R.canPour(st, [sid]));
    if (!can) return;
    R.sweep(st);
    R.compactSlots(st);
  }
}


/* Các bất biến phải đúng ở MỌI thời điểm của một ván — bot gọi sau mỗi nước đi, mọi vi phạm được ghi lại kèm số nước.
 * Trả về mảng chuỗi lỗi (rỗng = ổn). `warnOnly` gom các mục chưa chắc là bug (vd. bảo toàn gem khi có máy bắn). */

function checkLayout(BR, layout, def) {
  const errs = [];
  const warns = [];
  const N = layout.W * layout.H;
  const P = layout.palette ? layout.palette.length : 0;
  if (!(layout.W > 0 && layout.H > 0)) errs.push('kích thước tranh không hợp lệ');
  if (layout.colors.length !== N) errs.push(`colors.length ${layout.colors.length} ≠ W*H ${N}`);
  for (let i = 0; i < layout.colors.length; i++) if (!(layout.colors[i] >= 0 && layout.colors[i] < P)) { errs.push(`ô ${i} màu ${layout.colors[i]} ngoài bảng màu (${P})`); break; }
  if (!(layout.slotCount >= 1)) errs.push('slotCount < 1');
  if (!(layout.openRows >= 1)) errs.push('openRows < 1');

  const ids = new Set();
  const byId = new Map();
  for (const b of layout.blocks) {
    if (ids.has(b.id)) errs.push('trùng id xe ' + b.id);
    ids.add(b.id);
    byId.set(b.id, b);
    if (!(b.count > 0)) errs.push(`xe ${b.id} count ${b.count} ≤ 0`);
    if (!(b.color >= 0 && b.color < P)) errs.push(`xe ${b.id} màu ${b.color} ngoài bảng màu`);
  }
  // mỗi xe nằm đúng 1 cột; cột khớp b.col
  const seen = new Map();
  layout.columns.forEach((c, j) => c.forEach((id) => {
    if (!byId.has(id)) errs.push(`cột ${j} chứa id lạ ${id}`);
    if (seen.has(id)) errs.push(`xe ${id} nằm ở 2 cột`);
    seen.set(id, j);
    if (byId.has(id) && byId.get(id).col !== j) errs.push(`xe ${id} col=${byId.get(id).col} nhưng đứng cột ${j}`);
  }));
  for (const b of layout.blocks) if (b.col >= 0 && !seen.has(b.id)) errs.push(`xe ${b.id} không nằm cột nào`);
  if (layout.columns.some((c) => !c.length) && layout.blocks.length) warns.push('có cột rỗng');

  // bảo toàn gem: tổng count mỗi màu = số ô màu đó (máy bắn có thể làm lệch, xem warn)
  const need = new Array(P).fill(0);
  const have = new Array(P).fill(0);
  for (const c of layout.colors) need[c]++;
  for (const bl of layout.blasters || []) need[bl.color] += bl.ammo; // máy bắn: mỗi viên đạn ăn 1 gem → phải có thêm 1 gem để tô lại
  for (const b of layout.blocks) have[b.color] += b.count;
  for (let c = 0; c < P; c++) {
    if (need[c] === have[c]) continue;
    errs.push(`màu ${c}: ô(+đạn máy)=${need[c]} nhưng tổng gem xe=${have[c]}`);
  }

  // xích: đối xứng
  for (const b of layout.blocks) {
    if (b.link == null) continue;
    const o = byId.get(b.link);
    if (!o) errs.push(`xe ${b.id} nối tới xe không tồn tại ${b.link}`);
    else if (o.link !== b.id) errs.push(`xích không đối xứng ${b.id}↔${b.link}`);
    else if (o.color === b.color && false) warns.push('xích cùng màu');
  }

  // chướng ngại
  const used = new Map();
  const claim = (cells, what) => {
    for (const i of cells) {
      if (!(i >= 0 && i < N)) { errs.push(`${what} ô ${i} ngoài tranh`); continue; }
      if (used.has(i)) errs.push(`${what} đè lên ${used.get(i)} tại ô ${i}`);
      used.set(i, what);
    }
  };
  (layout.ices || []).forEach((ic, k) => {
    claim(ic.cells, 'băng#' + k);
    if (!(ic.count > 0)) errs.push(`băng#${k} count ${ic.count} ≤ 0`);
  });
  (layout.blasters || []).forEach((bl, k) => {
    claim(bl.cells, 'máy#' + k);
    if (!(bl.ammo > 0)) errs.push(`máy#${k} ammo ${bl.ammo} ≤ 0`);
    const kk = Math.round(Math.sqrt(bl.cells.length));
    if (kk * kk !== bl.cells.length) errs.push(`máy#${k} ${bl.cells.length} ô không vuông`);
    for (const i of bl.cells) if (layout.colors[i] !== bl.color) { errs.push(`máy#${k} ô ${i} khác màu máy`); break; }
  });
  (layout.shelves || []).forEach((s, k) => {
    for (const c of s.cols) if (!(c >= 0 && c < layout.columns.length)) errs.push(`kệ#${k} cột ${c} không tồn tại`);
  });

  if (def && def.tutorial && !def.hint && !def.tutScript) warns.push('màn hướng dẫn không có hint/script');
  return { errs, warns };
}


/* Đặc tả mục tiêu độ khó của một màn: dải thua mong muốn của bot ẩu (casual) và bot "người" (human = smart + lỡ tay), cùng các cổng cứng.
 * Bảng dải theo độ khó thiết kế (0–100) nội suy tuyến tính — hiệu chỉnh từ out/levels.csv ở bước calibrate (xem calibrate.cjs, ghi đè bằng bands.json).
 *
 * Số đo hiện có (gói 1–100, 1000 màn trong levels.csv): bot giỏi (smart) thắng ~100% mọi bậc → không phân biệt được độ khó;
 * casual: easy ~10% · normal ~22% · hard ~55% · super ~80%; human (eps 0.25): ~1% · ~3% · ~12% · ~35%.
 * Bảng mặc định dưới đây kéo dải human lên để màn Khó/Siêu khó có "độ khó thật" cho người chơi giỏi. */

const DEFAULT_BANDS = {
  // d: [casual, human]
  points: [
    [0, 0.0, 0.0],
    [10, 0.02, 0.0],
    [25, 0.12, 0.01],
    [40, 0.26, 0.04],
    [55, 0.42, 0.10],
    [70, 0.60, 0.20],
    [85, 0.78, 0.33],
    [100, 0.92, 0.48],
  ],
  tolCasual: 0.07, // sai lệch cho phép (và là thang của hàm phạt)
  tolHuman: 0.04,
  maxSmart: 0.4, // bot giỏi thua quá mức này = gần như không qua được dù chơi đúng
};

function loadBands() { return DEFAULT_BANDS; }

function interp(points, d, col) {
  if (d <= points[0][0]) return points[0][col];
  for (let i = 1; i < points.length; i++) {
    if (d <= points[i][0]) {
      const a = points[i - 1], b = points[i];
      return a[col] + ((b[col] - a[col]) * (d - a[0])) / (b[0] - a[0]);
    }
  }
  return points[points.length - 1][col];
}

/* spec cho def (kết quả BR.getLevelDef) */
function specFor(def, bands) {
  const B = bands || loadBands();
  const zero = !!(def.tutorial || def.spamSafe || !(def.targetFail > 0));
  const d = def.difficulty || 0;
  return {
    zero, // màn phải qua 100% (hướng dẫn / spamSafe / mục tiêu thua 0): đi đường generateBase tất định
    casual: zero ? 0 : interp(B.points, d, 1),
    human: zero ? 0 : interp(B.points, d, 2),
    tolCasual: B.tolCasual,
    tolHuman: B.tolHuman,
    maxSmart: B.maxSmart,
  };
}

/* phạt: 0 = trúng đích; ~1 = lệch đúng một "tol" ở một trục */
function loss(spec, m) {
  const c = (m.casual - spec.casual) / spec.tolCasual;
  const h = (m.human - spec.human) / spec.tolHuman;
  let p = c * c + h * h;
  if (m.smart != null && m.smart > spec.maxSmart) p += 25 * (m.smart - spec.maxSmart) / 0.1;
  return p;
}

// phạt chỉ theo bot ẩu — dùng khi sàng thô (rẻ: ván thua nhiều nên đo ít ván vẫn rõ)
function lossCasual(spec, m) {
  const c = (m.casual - spec.casual) / spec.tolCasual;
  return c * c;
}


/* Genome của một phương án màn = { seed, mods } — mods là các nấc chỉnh tham số def đưa vào Generator.buildLayout.
 * Cùng (def, genome) luôn dựng ra đúng một layout (buildLayout tất định khi deadline = Infinity).
 * Đột biến: chỉnh 1–2 nấc theo hướng "khó hơn / dễ hơn" (dir = +1 / −1, có 25% đi ngược để thoát cực trị) + đổi seed. */

const KNOBS = [
  // [tên, loại, bước, min, max] — mult: nhân; add: cộng; int: cộng số nguyên
  ['merge', 'mult', 0.25, 0.5, 1.8],
  ['advance', 'mult', 0.25, 0.4, 1.8],
  ['advMax', 'int', 2, -8, 8],
  ['parks', 'int', 1, -2, 2],
  ['bundle', 'int', 1, -2, 2],
  ['disorder', 'add', 0.12, -0.4, 0.4],
  ['link', 'mult', 0.35, 0.3, 2.2],
  ['mystery', 'mult', 0.35, 0.3, 2.2],
  ['split', 'mult', 0.25, 0.6, 1.6],
];

// nấc nào làm màn KHÓ hơn khi tăng (+1) hay giảm (−1)
const HARDER_SIGN = { merge: 1, advance: 1, advMax: 1, parks: 1, bundle: 1, disorder: 1, link: 1, mystery: 1, split: 1 };

function neutral() {
  const m = {};
  for (const [k, kind] of KNOBS) m[k] = kind === 'mult' ? 1 : 0;
  m.shift = 0;
  return m;
}

/* áp mods lên def → def mới (không sửa def gốc). usable = số ô chờ thường tối đa (R.usableSlots) */
function applyMods(def, mods, usable) {
  const d = Object.assign({}, def);
  // `shift`: dịch "độ khó hiệu dụng" t (= difficulty/100) → các tham số tuyến tính theo t của getLevelDef dời theo (đòn bẩy mạnh nhất)
  const sh = mods.shift || 0;
  if (sh) {
    const t0 = Math.max(0, Math.min(1, (def.difficulty || 0) / 100));
    const t1 = Math.max(0, Math.min(1, t0 + sh));
    const dl = (a, b) => (b - a) * (t1 - t0);
    def = Object.assign({}, def, {
      disorder: Math.max(0, (def.disorder || 0) + dl(0.1, 0.85)),
      mergeChance: (def.mergeChance || 0) > 0 || t1 > 0 ? Math.max(0, (def.mergeChance || 0) + dl(0.05, 0.9)) : 0,
      advanceChance: Math.max(0, (def.advanceChance || 0) + dl(0.1, 1)),
      advanceMax: Math.max(2, Math.round((def.advanceMax || 0) + dl(3, 20))),
      planParks: Math.max(1, Math.round((def.planParks || 0) + dl(1, 5.4))),
      splitChance: Math.max(0, (def.splitChance || 0) + dl(0.2, 0.55)),
    });
    Object.assign(d, def);
  }
  const mc = (def.mergeChance || 0) * mods.merge;
  d.mergeChance = Math.min(1, mc);
  d.advanceChance = Math.min(1.3, (def.advanceChance || 0) * mods.advance);
  d.advanceMax = Math.max(2, (def.advanceMax || 0) + mods.advMax);
  d.planParks = Math.max(1, Math.min(usable, (def.planParks || 0) + mods.parks));
  d.bundleMax = Math.max(0, (def.bundleMax || 0) + mods.bundle);
  d.disorder = Math.max(0, Math.min(1, (def.disorder || 0) + mods.disorder));
  if (def.linkRatio > 0) d.linkRatio = Math.min(1, def.linkRatio * mods.link);
  if (def.mysteryRatio > 0) d.mysteryRatio = Math.min(1, def.mysteryRatio * mods.mystery);
  d.splitChance = Math.min(0.95, (def.splitChance || 0) * mods.split);
  return d;
}

function clampKnob(k, v) {
  const spec = KNOBS.find((x) => x[0] === k);
  return Math.max(spec[3], Math.min(spec[4], v));
}

/* dir: +1 muốn khó hơn, −1 muốn dễ hơn, 0 ngẫu nhiên. rng: mulberry32 */
function mutate(genome, dir, rng, def) {
  const mods = Object.assign({}, genome.mods);
  // 60%: chỉ dịch t theo hướng cần (bước 0.04–0.2); phần còn lại chỉnh nấc nhỏ như cũ
  if (dir !== 0 && rng() < 0.6) {
    mods.shift = Math.max(-0.6, Math.min(0.6, (mods.shift || 0) + dir * (0.04 + rng() * 0.16)));
    const seed0 = rng() < 0.5 ? genome.seed : (Math.imul(genome.seed ^ 0x9e3779b9, 0x85ebca6b) + Math.floor(rng() * 0xffffff)) >>> 0;
    return { seed: seed0, mods };
  }
  const nChange = rng() < 0.65 ? 1 : 2;
  const avail = KNOBS.filter(([k]) => (k !== 'link' || def.linkRatio > 0) && (k !== 'mystery' || def.mysteryRatio > 0));
  for (let i = 0; i < nChange; i++) {
    const [k, kind, step] = avail[Math.floor(rng() * avail.length)];
    let s = dir === 0 ? (rng() < 0.5 ? -1 : 1) : dir * HARDER_SIGN[k];
    if (dir !== 0 && rng() < 0.25) s = -s;
    if (kind === 'mult') mods[k] = clampKnob(k, mods[k] * (s > 0 ? 1 + step : 1 / (1 + step)));
    else mods[k] = clampKnob(k, mods[k] + s * step);
  }
  const seed = rng() < 0.35 ? genome.seed : (Math.imul(genome.seed ^ 0x9e3779b9, 0x85ebca6b) + Math.floor(rng() * 0xffffff)) >>> 0;
  return { seed, mods };
}

/* Đột biến CẤU TRÚC trên layout đã dựng: dời 1–`moves` xe sang cột khác, chèn theo thứ tự sIndex (cột luôn tăng dần theo sIndex ⇒
 * thứ tự lời giải vẫn chạy được). Không đụng xe có xích, cột kệ (tầng kệ phụ thuộc depth). Trả layout mới (không sửa layout gốc) hoặc null.
 * Người gọi vẫn phải qua cổng cứng (Rules.solve, checkLayout) — ở đây chỉ tạo ứng viên. */
function mutateColumns(layout, rng, moves) {
  const blocks = layout.blocks.map((b) => Object.assign({}, b));
  const columns = layout.columns.map((c) => c.slice());
  const shelfCols = new Set();
  for (const s of layout.shelves || []) for (const c of s.cols) shelfCols.add(c);
  const freeCols = columns.map((_, j) => j).filter((j) => !shelfCols.has(j));
  if (freeCols.length < 2) return null;
  const movable = blocks.filter((b) => b.link == null && !shelfCols.has(b.col));
  if (!movable.length) return null;
  const k = Math.max(1, moves || 1);
  for (let t = 0; t < k; t++) {
    const b = movable[Math.floor(rng() * movable.length)];
    const others = freeCols.filter((j) => j !== b.col);
    const to = others[Math.floor(rng() * others.length)];
    const from = b.col;
    columns[from] = columns[from].filter((id) => id !== b.id);
    const col = columns[to];
    let pos = 0;
    while (pos < col.length && blocks[col[pos]].sIndex < b.sIndex) pos++;
    col.splice(pos, 0, b.id);
    b.col = to;
    for (const j of [from, to]) columns[j].forEach((id, d) => { blocks[id].col = j; blocks[id].depth = d; });
  }
  if (columns.some((c) => !c.length)) return null; // không để cột rỗng
  const out = Object.assign({}, layout, { blocks, columns });
  delete out.solution;
  return out;
}


/* Lõi chấm độ khó TẤT ĐỊNH: mọi ván dùng seed suy từ (hash layout, kiểu bot, chỉ số ván) → cùng layout luôn ra cùng số đo,
 * không phụ thuộc đồng hồ / thứ tự gọi. Không kiểm bất biến từng nước (đó là việc của playtest/lib/invariants) nên nhanh (~2 ms/ván).
 *
 *  casual  Generator.botMove 'casual'     người chơi ẩu
 *  smart   Generator.botMove 'smart'      người chơi giỏi
 *  human   smart, mỗi nước có xác suất eps chơi như casual   "người thật": giỏi nhưng hay lỡ tay
 *  spam    luôn thả auto, không chọn chỗ, không cất khi còn xe tô được
 */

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
function* botMeasure(BR, layout, lk, kind, opts) {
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
      yield;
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
function* race(BR, layout, kind, bandLo, bandHi, opts) {
  const lk = opts.key != null ? opts.key : layoutKey(BR, layout);
  const batch = opts.batch || 16, maxN = opts.maxN || 160;
  let n = opts.prev ? opts.prev.n : 0, fails = opts.prev ? Math.round(opts.prev.fail * opts.prev.n) : 0;
  let status = 'in';
  for (;;) {
    const upto = Math.min(maxN, n + batch);
    for (; n < upto; n++) { if (!playOne(BR, layout, kind, gameSeed(lk, kind, n), opts).won) fails++; yield; }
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
function* evaluateLayout(BR, layout, opts, cache) {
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
  for (const k of KINDS) if (kinds[k]) out[k] = yield* botMeasure(BR, layout, sk, k, Object.assign({}, kinds[k], { faithful: opts.faithful, eps: opts.eps }));
  if (cache) cache.set(ck, out);
  return out;
}


/* Lõi sinh màn tất định: (BR, n, opts) → { layout, packed, report }.
 *
 * Sinh ngược (Generator.buildLayout: tranh → chuỗi nước thắng → xe → cột) + generate-and-test + leo đồi theo SỐ VÒNG LẶP:
 *   A. khởi tạo  `init` phương án (seed như game: hash(genKey) + c·7919)
 *   B. leo đồi   `iters` vòng: chọn cha trong nhóm gần đích → đột biến (80% dời xe giữa các cột, 20% dựng lại với tham số/seed mới)
 *                → cổng cứng → ĐUA bot ẩu (race): phương án lệch đích rõ ràng bị loại sau vài chục ván, phương án trong dải được chơi tiếp tới `raceN`
 *   C. chốt      vài phương án tốt nhất đo kỹ trên bộ ván mới (bot ẩu + người + giỏi), chọn loss nhỏ nhất; bot giỏi thua > maxSmart bị phạt nặng
 * Không có đồng hồ nào ảnh hưởng kết quả (deadline = Infinity) ⇒ cùng (n, opts, bands) → cùng gói, byte-giống.
 *
 * Màn hướng dẫn / spamSafe / mục tiêu 0: dùng Generator.generateBase với ngân sách vô hạn (đã tất định, có luật riêng của game).
 *
 * Cổng cứng (loại phương án): buildLayout không lỗi · Rules.solve.ok (+ trần ô chờ của lời giải) · checkLayout sạch (gồm bảo toàn gem + đạn máy bắn) · đủ cơ chế def yêu cầu. */

const DEFAULTS = { init: 32, iters: 60, raceN: 160, batch: 16, want: 2, shortlist: 3, finalN: 64, finalists: 2, finalHalf: 0.05, finalMax: 300, salt: 0 };

function mechanicsOk(def, layout, G) {
  // v0.9.183: màn đặt số cơ chế tay (def.mechTag) → phải ĐÚNG số (băng · khoá · máy hút · kệ · cặp xích · xe "?"), không chỉ "có mặt"
  if (def.mechTag && G && G.mechMismatch) { const mm = G.mechMismatch(layout, def); return mm ? 'sai số cơ chế ' + mm : null; }
  if (def.blasters > 0 && !(layout.blasters && layout.blasters.length)) return 'thiếu máy bắn';
  if (def.ices > 0 && !(layout.ices && layout.ices.length)) return 'thiếu băng';
  if (def.shelves > 0 && !(layout.shelves && layout.shelves.length)) return 'thiếu kệ';
  if (def.mysteryRatio > 0 && !layout.blocks.some((b) => b.mystery)) return 'thiếu xe ?';
  if (def.linkRatio > 0 && !layout.blocks.some((b) => b.link != null)) return 'thiếu xích';
  return null;
}

function buildCandidate(BR, def, parsed, genome) {
  const G = BR.Generator, R = BR.Rules;
  const usable = R.usableSlots(BR.CONFIG.slotCount || 5);
  const d = applyMods(def, genome.mods, usable);
  let layout;
  try { layout = G.buildLayout(d, parsed, genome.seed >>> 0, Infinity); } catch (e) { return { reject: 'build: ' + e.message }; }
  layout.planLimit = d.planParks || 0;
  const check = R.solve(layout);
  if (!check.ok) return { reject: 'solve: ' + check.reason };
  layout.solution = check.moves;
  layout.planSlots = check.maxSlotsUsed;
  // v0.9.187: màn đặt bậc thang ô chờ / xe thừa dùng tới số ô chờ của chúng → trần ô chờ của đột biến cột (tryColumns › 'plan') nâng theo, không thì mọi đột biến cột bị loại
  if ((G.stuckSpecs && G.stuckSpecs(d).length) || (G.spillSpec && G.spillSpec(d))) layout.planLimit = Math.max(layout.planLimit, check.maxSlotsUsed);
  const lc = checkLayout(BR, layout, def);
  if (lc.errs.length) return { reject: 'layout: ' + lc.errs[0] };
  const mo = mechanicsOk(def, layout, G);
  if (mo) return { reject: mo };
  // v0.9.187: màn đặt hình dạng (lan màu / ô chờ tăng dần / xe thừa / số cột) — bản "Áp dụng" (chỉ lưu cột, lời giải dựng lại theo hàng) cũng phải giải được
  if (G.shapeActive && G.shapeActive(def) && BR.LevelEdit && BR.LevelEdit.appliedOk && !BR.LevelEdit.appliedOk(layout)) return { reject: 'applied: không giải được sau Áp dụng' };
  return { layout };
}

function measureOf(ev) { return { casual: ev.casual.fail, human: ev.human.fail, smart: ev.smart ? ev.smart.fail : null }; }

function* generateLevel(BR, n, optsIn, cache) {
  const o = Object.assign({}, DEFAULTS, optsIn || {});
  const G = BR.Generator;
  const def = typeof n === 'number' ? BR.getLevelDef(n) : n;
  n = def.number;
  const key = G.genKey(def);
  const parsed = G.parseArt(def.pic);
  const spec = specFor(def, o.bands);
  const report = { n, key, tier: def.tier, difficulty: def.difficulty, mode: 'search', target: { casual: spec.casual, human: spec.human }, tried: 0, games: 0, rejected: {}, history: [] };

  yield { phase: 'init', done: 0, total: o.init, best: { casual: null, human: null, score: null } };
  // ---- đường tất định có sẵn của game (hướng dẫn / kéo bừa vẫn thắng / mục tiêu 0) ----
  if (spec.zero) {
    G.clearStore();
    const layout = G.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: o.zeroCandidates || 36, sims: 40, finalSims: 40 });
    const lc = checkLayout(BR, layout, def);
    if (lc.errs.length) throw new Error(`màn ${n}: ${lc.errs[0]}`);
    report.mode = 'game-deterministic';
    yield { phase: 'final', done: 0, total: 1, best: { casual: null, human: null, score: null } };
    const ev = yield* evaluateLayout(BR, layout, { kinds: { casual: { half: 0.03 }, smart: { half: 0.03 }, human: { half: 0.03 }, spam: { half: 0.03 } } }, cache);
    report.final = { casual: ev.casual.fail, smart: ev.smart.fail, human: ev.human.fail, spam: ev.spam.fail, n: ev.casual.n };
    yield { phase: 'final', done: 1, total: 1, best: { casual: ev.casual.fail, human: ev.human.fail, score: loss(spec, measureOf(ev)) } };
    return finish(BR, layout, report, ev);
  }

  const rng = BR.util.mulberry32((hash32(key) ^ Math.imul(o.salt + 1, 0x2545f491)) >>> 0);
  const baseSeed = BR.util.hashString(key) >>> 0;
  // dải đích của bot ẩu cho cuộc đua: ±1 tol quanh đích (ngoài dải = loại)
  const bandLo = Math.max(0, spec.casual - 1.0 * spec.tolCasual);
  const bandHi = Math.min(1, spec.casual + 1.0 * spec.tolCasual);
  const pool = []; // {layout, genome, r (kết quả đua), score, why}
  const seen = new Set();
  const reject = (why) => { const k = String(why).split(':')[0]; report.rejected[k] = (report.rejected[k] || 0) + 1; return null; };
  // dải đích của bot người (chỉ đua khi bot ẩu đã vào dải): rộng hơn một chút vì tỉ lệ thua thấp, 0% luôn chấp nhận được nếu đích nhỏ
  const hLo = Math.max(0, spec.human - 1.5 * spec.tolHuman);
  const hHi = Math.min(1, spec.human + 1.5 * spec.tolHuman);
  // điểm xếp hạng (nhỏ = tốt): lệch đích theo thang tol ở mỗi trục; chưa vào dải bot ẩu thì cộng phạt lớn để luôn xếp sau
  const rank = (c) => {
    const dc = Math.abs(c.r.fail - spec.casual) / spec.tolCasual;
    if (c.r.status !== 'in') return 10 + dc;
    if (!c.h) return 5 + dc;
    return dc + Math.abs(c.h.fail - spec.human) / spec.tolHuman + (c.h.status === 'in' ? 0 : 3) - Math.min(0.5, (c.r.n + c.h.n) / 800);
  };
  const full = (c) => c.r.status === 'in' && c.r.n >= o.raceN && c.h && c.h.status === 'in' && c.h.n >= o.raceN &&
    Math.abs(c.r.fail - spec.casual) <= 0.6 * spec.tolCasual && Math.abs(c.h.fail - spec.human) <= 1.0 * spec.tolHuman;

  const admit = function* (layout, genome, why) {
    const lk = layoutKey(BR, layout);
    if (seen.has(lk)) return reject('dup');
    seen.add(lk);
    const r = yield* race(BR, layout, 'casual', bandLo, bandHi, { key: lk, batch: o.batch, maxN: o.raceN });
    report.games += r.n;
    const cand = { layout, genome, r, h: null, why, key: lk };
    if (r.status === 'in') {
      cand.h = yield* race(BR, layout, 'human', hLo, hHi, { key: lk, batch: o.batch, maxN: o.raceN });
      report.games += cand.h.n;
    }
    cand.score = rank(cand);
    pool.push(cand);
    pool.sort((a, b) => a.score - b.score);
    return cand;
  };
  const tryGenome = function* (genome, why) {
    report.tried++;
    yield;
    const r = buildCandidate(BR, def, parsed, genome);
    yield;
    return r.reject ? reject(r.reject) : yield* admit(r.layout, genome, why);
  };
  // đột biến cấu trúc: dời xe giữa các cột → cổng cứng
  const tryColumns = function* (parent) {
    report.tried++;
    yield;
    const lay = mutateColumns(parent.layout, rng, rng() < 0.6 ? 1 : rng() < 0.7 ? 2 : 3);
    if (!lay) return reject('nomove');
    const check = BR.Rules.solve(lay);
    if (!check.ok) return reject('solve');
    if (check.maxSlotsUsed > Math.max(lay.planLimit || 0, def.planParks || 0)) return reject('plan');
    lay.solution = check.moves;
    lay.planSlots = check.maxSlotsUsed;
    if (checkLayout(BR, lay, def).errs.length) return reject('layout');
    if (BR.Generator.shapeActive && BR.Generator.shapeActive(def) && BR.LevelEdit && BR.LevelEdit.appliedOk && !BR.LevelEdit.appliedOk(lay)) return reject('applied');
    return yield* admit(lay, parent.genome, 'cols');
  };
  const inBand = () => pool.filter(full).length;
  const progress = (phase, done, total) => ({ phase, done, total, best: { casual: pool.length ? pool[0].r.fail : null, human: pool.length && pool[0].h ? pool[0].h.fail : null, score: pool.length ? pool[0].score : null } });

  // A. khởi tạo
  for (let c = 0; c < o.init; c++) {
    yield* tryGenome({ seed: (baseSeed + c * 7919) >>> 0, mods: neutral() }, 'init');
    yield progress('init', c + 1, o.init);
  }
  if (!pool.length) throw new Error(`màn ${n}: không dựng được phương án nào (${JSON.stringify(report.rejected)})`);

  // B. leo đồi
  for (let it = 0; it < o.iters && inBand() < o.want; it++) {
    const top = pool.slice(0, 3);
    const parent = top[Math.floor(rng() * top.length)];
    // hướng cần đi: bot ẩu lệch rõ → theo bot ẩu; đã gần đích → theo bot người (nếu đã đo); thua ít hơn đích = cần khó hơn
    const gapC = (spec.casual - parent.r.fail) / spec.tolCasual;
    const gapH = parent.h ? (spec.human - parent.h.fail) / spec.tolHuman : 0;
    const gap = Math.abs(gapC) >= 1 ? gapC : Math.abs(gapC) >= 0.5 || Math.abs(gapH) < 1 ? gapC : gapH;
    const far = Math.abs(gapC) >= 1; // lệch xa: dịch tham số (mạnh); gần: chỉnh cấu trúc (mịn)
    if (rng() < (far ? 0.15 : 0.7)) yield* tryColumns(parent);
    else yield* tryGenome(mutate(parent.genome, Math.abs(gap) < 0.4 ? 0 : gap > 0 ? 1 : -1, rng, def), 'mut');
    report.history.push(+pool[0].score.toFixed(3));
    yield progress('climb', it + 1, o.iters);
  }

  // C. chốt: đo kỹ vài phương án đầu bảng trên bộ ván mới (bot người + giỏi), rồi kỹ hơn cho `finalists` tốt nhất
  yield progress('final', 0, o.shortlist + o.finalists);
  const mid = [];
  for (const cand of pool.slice(0, o.shortlist)) {
    const ev = yield* evaluateLayout(BR, cand.layout, { kinds: { casual: { n: o.finalN }, human: { n: o.finalN } }, seedKey: cand.key ^ 0x1b873593 }, cache);
    report.games += 2 * o.finalN;
    const m = { casual: ev.casual.fail, human: ev.human.fail, smart: null };
    mid.push({ cand, m, l: loss(spec, m) });
    yield progress('final', mid.length, o.shortlist + o.finalists);
  }
  mid.sort((a, b) => a.l - b.l);
  let best = null;
  for (const mm of mid.slice(0, o.finalists)) {
    const ev = yield* evaluateLayout(BR, mm.cand.layout, { kinds: { casual: { half: o.finalHalf, max: o.finalMax }, human: { half: o.finalHalf, max: o.finalMax }, smart: { half: 0.08, max: 100 } } }, cache);
    report.games += ev.casual.n + ev.human.n + ev.smart.n;
    const m = measureOf(ev);
    const l = loss(spec, m);
    if (!best || l < best.l) best = { cand: mm.cand, ev, m, l };
    yield progress('final', mid.length + mid.slice(0, o.finalists).indexOf(mm) + 1, mid.length + Math.min(mid.length, o.finalists));
  }
  report.final = { casual: best.m.casual, human: best.m.human, smart: best.m.smart, loss: +best.l.toFixed(3), n: best.ev.casual.n };
  report.genome = best.cand.genome;
  report.winnerWhy = best.cand.why;
  report.inBand = inBand();
  report.pool = pool.slice(0, 6).map((c) => ({ why: c.why, race: +c.r.fail.toFixed(3), n: c.r.n, st: c.r.status, h: c.h ? +c.h.fail.toFixed(3) : null, hst: c.h ? c.h.status : null }));
  report.mid = mid.map((x) => ({ why: x.cand.why, casual: +x.m.casual.toFixed(3), human: +x.m.human.toFixed(3), l: +x.l.toFixed(2) }));
  return finish(BR, best.cand.layout, report, best.ev);
}

function finish(BR, layout, report, ev) {
  // failRate trong gói giữ nghĩa cũ (trung bình bot ẩu + bot giỏi) để header / thống kê cũ còn đọc được
  layout.failRate = ev.casual && ev.smart ? (ev.casual.fail + ev.smart.fail) / 2 : layout.failRate || 0;
  layout.genMs = 0;
  const packed = BR.Generator.packLayout(layout);
  packed.genMs = 0;
  return { layout, packed, report };
}

function hash32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }


const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const cv = (a) => {
  const m = mean(a);
  if (!a.length || !m) return 0;
  return Math.sqrt(mean(a.map((x) => (x - m) * (x - m)))) / m;
};

// ---------------------------------------------------------------- cấu trúc tĩnh
function structural(BR, layout) {
  const R = BR.Rules;
  const st = R.createState(layout);
  const N = layout.W * layout.H;
  const cellsOf = new Map();
  for (let i = 0; i < N; i++) {
    const c = layout.colors[i];
    if (c >= 0) cellsOf.set(c, (cellsOf.get(c) || 0) + 1);
  }
  const K = cellsOf.size;
  const blocks = layout.blocks;
  const counts = blocks.map((b) => b.count);
  const boxMin = (BR.CONFIG.gen && BR.CONFIG.gen.boxMin) || 5;
  const perColor = new Map();
  for (const b of blocks) perColor.set(b.color, (perColor.get(b.color) || 0) + 1);
  let regionsTotal = 0, smallRegions = 0;
  const regionSizes = [];
  for (const c of cellsOf.keys()) {
    const rs = R.allRegions(st.board, c);
    regionsTotal += rs.length;
    for (const r of rs) { regionSizes.push(r.size); if (r.size < boxMin) smallRegions++; }
  }
  const cols = layout.columns.filter((c) => c.length);
  let adj = 0, adjDiff = 0;
  const colorCols = new Map();
  for (const col of cols) {
    for (let i = 0; i < col.length; i++) {
      const c = blocks[col[i]].color;
      if (!colorCols.has(c)) colorCols.set(c, new Set());
      colorCols.get(c).add(layout.columns.indexOf(col));
      if (i) { adj++; if (blocks[col[i - 1]].color !== c) adjDiff++; }
    }
  }
  const ices = layout.ices || [];
  const locks = ices.filter((x) => x.length > 2 || x.color != null).length;
  const mech = {
    mystery: blocks.filter((b) => b.mystery).length,
    links: blocks.filter((b) => b.link != null).length / 2,
    ices: ices.length, iceCells: ices.reduce((s, x) => s + (x.cells ? x.cells.length : Array.isArray(x) ? x[1].length : 0), 0),
    blasters: (layout.blasters || []).length, shelves: (layout.shelves || []).length,
  };
  // vùng đầu tiên mở: bao nhiêu màu mở lúc đầu, bao nhiêu xe đầu cột tô được ngay
  let open0 = 0;
  for (const c of cellsOf.keys()) if (R.hasOpen(st.board, c)) open0++;
  const fronts0 = R.listActions(st);
  const good0 = fronts0.filter((id) => R.canPour(st, R.groupIds(st, id))).length;
  return {
    N, K, B: blocks.length, C: cols.length, slots: layout.slotCount,
    meanGem: mean(counts), cvGem: cv(counts), minGem: Math.min(...counts), maxGem: Math.max(...counts),
    tinyFrac: counts.filter((x) => x < boxMin).length / counts.length,
    boxPerColor: blocks.length / K, regionsTotal, smallRegions, meanRegion: mean(regionSizes),
    colLenMean: mean(cols.map((c) => c.length)), colLenCv: cv(cols.map((c) => c.length)),
    colSwitch: adj ? adjDiff / adj : 0, // tỉ lệ cặp xe liền kề trong cột khác màu
    colorSpread: mean(Array.from(colorCols.values()).map((s) => s.size)), // 1 màu nằm trong bao nhiêu cột
    ...mech, mechKinds: ['mystery', 'links', 'ices', 'blasters', 'shelves'].filter((k) => mech[k] > 0).length,
    open0, fronts0: fronts0.length, good0,
  };
}

// ---------------------------------------------------------------- phát lại lời giải
const isClean = (pv) => !!pv && !pv.fail && pv.parks.length === 0;

function cleanMoves(R, st) {
  // các (id, at) tô được mà KHÔNG phát sinh xe vào ô chờ: id ở ô chờ hoặc đầu cột
  const out = [];
  const ids = [];
  for (const sid of st.slots) if (sid != null) ids.push(sid);
  for (const id of R.listActions(st)) ids.push(id);
  for (const id of ids) {
    const blk = st.blocks[id];
    if (!blk || blk.count === 0 || !R.canPour(st, R.groupIds(st, id))) continue;
    const rgs = R.regions(st.board, blk.color).sort((a, b) => b.size - a.size).slice(0, 3);
    for (const rg of rgs) {
      const pv = R.preview(st, id, { at: rg.seed });
      if (isClean(pv)) { out.push({ id, at: rg.seed, fromSlot: blk.where === 'slot', color: blk.color }); break; }
    }
  }
  return out;
}

function replay(BR, layout) {
  const R = BR.Rules;
  const sol = R.solve(layout);
  const st = R.createState(layout);
  const steps = [];
  let prevColor = -1, prevCol = -2;
  let sameColor = 0, sameCol = 0, nMoves = 0;
  const runLens = [];
  let run = 0;
  let forced = 0, parkSteps = 0, cleanSol = 0;
  const nClean = [];
  const slotsUsed = [];
  for (const mv of sol.moves) {
    if (st.status !== 'playing') break;
    const blk = st.blocks[mv.id];
    const cm = cleanMoves(R, st);
    const solClean = !mv.park && cm.some((m) => m.id === mv.id);
    nClean.push(cm.length);
    if (cm.length <= 1) forced++;
    if (mv.park) parkSteps++;
    if (solClean) cleanSol++;
    if (blk.color === prevColor) { sameColor++; run++; } else { if (run) runLens.push(run); run = 1; }
    if (blk.col === prevCol) sameCol++;
    prevColor = blk.color; prevCol = blk.col;
    slotsUsed.push(st.slots.filter((x) => x != null).length);
    steps.push({ id: mv.id, park: !!mv.park, at: mv.at, nClean: cm.length, solClean, color: blk.color });
    const ev = R.play(st, mv.id, mv.park ? { park: true } : { at: mv.at });
    if (!ev) break;
    nMoves++;
    afterAction(BR, st);
  }
  if (run) runLens.push(run);
  const n = Math.max(1, nMoves);
  return {
    ok: sol.ok, solMoves: n, parks: sol.parks || 0, maxSlots: sol.maxSlotsUsed || 0,
    colorSwitch: 1 - sameColor / n, // 0 = giải từng màu một, 1 = đổi màu mỗi nước
    colorRunMean: mean(runLens), colSwitch: 1 - sameCol / n,
    cleanMean: mean(nClean), forcedRate: forced / n, parkRate: parkSteps / n, cleanSolRate: cleanSol / n,
    slotsMean: mean(slotsUsed), slotsTimeAtMax: slotsUsed.filter((x) => x >= (sol.maxSlotsUsed || 0) && x > 0).length / n,
    steps,
  };
}


function makePacing() {
const DD = BR.DIFFICULTY_DATA;
const P = { N: 1000, b0: 30, b1: 22, tau: 350, waveAmp: 7, theta0: 0.1, theta1: -0.75, thetaTau: 400, spike0: 14, spike1: 8, spikeN: 500, super0: 84, super1: 12, superN: 600, release1: 0.665, release2: 0.85, practice: 0.6, jitter: 1.5 };
const R0 = DD.rules || {};
const hash = (n) => { let h = (n * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const wave = (n) => (Math.sin(2 * Math.PI * n / 7) + Math.sin(2 * Math.PI * n / 11 + 1) + Math.sin(2 * Math.PI * n / 30 + 2)) / 3 * 1.7; // ≈ [-1.7,1.7]/… giữ biên ~[-1,1.4]
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function build(params) {
  const p = Object.assign({}, P, params || {});
  const intro = new Set(Object.values(DD.unlock || {})); const practice = new Set();
  for (const n of intro) for (let i = 1; i <= (DD.rules && DD.rules.practice || 3); i++) practice.add(n + i);
  const d = new Array(p.N + 1).fill(0), kind = new Array(p.N + 1).fill('normal');
  const base = (n) => p.b0 + p.b1 * (1 - Math.exp(-n / p.tau));
  const theta = (n) => p.theta0 - (p.theta0 - p.theta1) * (1 - Math.exp(-n / p.thetaTau));
  for (let n = 1; n <= p.N; n++) {
    const w = wave(n);
    let v = base(n) + p.waveAmp * w; let k = 'normal';
    const simpleUpTo = DD.rules ? DD.rules.simpleUpTo : 12;
    const isSuper = n > 50 ? n % 20 === 0 || n % 50 === 0 : n % 50 === 0;
    const ends = n <= (R0.earlyUpTo || 50) ? (R0.hardEndsEarly || [5, 0]) : (R0.hardEndsLate || [3, 8, 0]);
    const peak = ends.includes(n % 10) && w > theta(n); // chỉ ở "đuôi số" game cho phép; đỉnh khi sóng vượt ngưỡng θ(n)
    if (n <= (DD.tutorialCount || 4)) { v = 3; k = 'tut'; }
    else if (intro.has(n)) { v = 3; k = 'intro'; }
    else if (isSuper && n > simpleUpTo) { v = p.super0 + p.super1 * Math.min(1, n / p.superN); k = 'super'; }
    else if (peak && n > simpleUpTo && !practice.has(n)) { v = base(n) + p.spike0 + p.spike1 * Math.min(1, n / p.spikeN); k = 'hard'; }
    else if (n <= simpleUpTo) { v = Math.min(v, DD.normalFrom - 1); }
    d[n] = v; kind[n] = k;
  }
  for (let n = 2; n <= p.N; n++) {
    if (kind[n] === 'tut' || kind[n] === 'intro') continue;
    if (practice.has(n)) { d[n] = base(n) * p.practice; kind[n] = 'practice'; continue; }
    const a = kind[n - 1], b = kind[n - 2];
    if (kind[n] === 'normal') { if (a === 'hard' || a === 'super') d[n] = Math.min(d[n], d[n - 1] * p.release1); else if (b === 'hard' || b === 'super') d[n] = Math.min(d[n], d[n - 2] * p.release1 * p.release2 / p.release1); }
  }
  const out = [];
  for (let n = 1; n <= p.N; n++) {
    let v = d[n]; if (kind[n] !== 'tut' && kind[n] !== 'intro') v += (hash(n) - 0.5) * 2 * p.jitter;
    const lo = kind[n] === 'hard' ? DD.hardFrom : kind[n] === 'super' ? DD.superFrom : 0;
    const hi = kind[n] === 'hard' ? DD.superFrom - 1 : kind[n] === 'normal' ? DD.hardFrom - 1 : 100;
    out.push(Math.round(clamp(v, kind[n] === 'tut' || kind[n] === 'intro' ? 3 : Math.max(lo, 0), hi)));
  }
  return { levels: out, kind: kind.slice(1) };
}
function metrics(levels) {
  const tail = (i) => { const n = i + 1; const e = n <= (R0.earlyUpTo || 50) ? (R0.hardEndsEarly || [5, 0]) : (R0.hardEndsLate || [3, 8, 0]); return e.includes(n % 10); };
  const effT = (v, i) => (v >= DD.hardFrom && !tail(i) ? 'normal' : (v >= DD.superFrom ? 'super' : v >= DD.hardFrom ? 'hard' : v >= DD.normalFrom ? 'normal' : 'easy'));
  const tier = (v) => v >= DD.superFrom ? 'super' : v >= DD.hardFrom ? 'hard' : v >= DD.normalFrom ? 'normal' : 'easy';
  const D = (v) => 0.6 * Math.pow(v / 100, 1.8); // d → D★ (hiệu chỉnh từ lab)
  const bands = []; for (let b = 0; b < levels.length / 100; b++) {
    const s = levels.slice(b * 100, b * 100 + 100); const m = s.reduce((a, x) => a + x, 0) / s.length;
    bands.push({ band: `${b * 100 + 1}-${b * 100 + 100}`, mean: +m.toFixed(1), sd: +Math.sqrt(s.reduce((a, x) => a + (x - m) ** 2, 0) / s.length).toFixed(1), hard: s.filter((x, j) => effT(x, b * 100 + j) === 'hard').length, super: s.filter((x, j) => effT(x, b * 100 + j) === 'super').length, meanD: +(s.reduce((a, x) => a + D(x), 0) / s.length).toFixed(3) });
  }
  const sp = [], nx = []; for (let i = 0; i < levels.length - 1; i++) if (effT(levels[i], i) !== 'normal' && effT(levels[i], i) !== 'easy' && i > 12) { sp.push(D(levels[i])); nx.push(D(levels[i + 1])); }
  const ratio = nx.reduce((a, x) => a + x, 0) / nx.length / (sp.reduce((a, x) => a + x, 0) / sp.length);
  const l1 = levels.slice(0, -1), l2 = levels.slice(1); const ma = l1.reduce((a, x) => a + x, 0) / l1.length, mb = l2.reduce((a, x) => a + x, 0) / l2.length;
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < l1.length; i++) { sab += (l1[i] - ma) * (l2[i] - mb); saa += (l1[i] - ma) ** 2; sbb += (l2[i] - mb) ** 2; }
  let run = 0, maxRun = 0, plateau = 0; for (let i = 1; i < levels.length; i++) { if (levels[i] === levels[i - 1]) { run++; plateau++; maxRun = Math.max(maxRun, run); } else run = 0; }
  return { bands, releaseRatio_Dstar: +ratio.toFixed(3), lag1: +(sab / Math.sqrt(saa * sbb)).toFixed(3), equalNeighbour: plateau, maxEqualRun: maxRun + 1, hardPct: +(levels.filter((x, i) => effT(x, i) === 'hard').length / 10).toFixed(1), superPct: +(levels.filter((x, i) => effT(x, i) === 'super').length / 10).toFixed(1) };
}

return { PARAMS: P, build, metrics };
}


// buildLayout / generateBase / solve là thao tác đồng bộ của game, không thể ngắt ở giữa.
// Chạy cùng một máy trạng thái; đồng hồ chỉ quyết định lúc nhường, không quyết định kết quả.
function drain(iterator, cancel) {
  for (;;) {
    if (cancel && cancel.cancelled) { iterator.return(); return { cancelled: true }; }
    const r = iterator.next();
    if (r.done) return r.value;
  }
}
function sliced(iterator, cancel, onProgress) {
  return new Promise((resolve, reject) => {
    function step() {
      try {
        const start = performance.now();
        do {
          if (cancel && cancel.cancelled) { iterator.return(); resolve({ cancelled: true }); return; }
          const r = iterator.next();
          if (r.done) { resolve(r.value); return; }
          if (r.value && onProgress) onProgress(r.value);
        } while (performance.now() - start < 20);
        setTimeout(step, 0);
      } catch (e) { reject(e); }
    }
    setTimeout(step, 0);
  });
}
function features(layout) {
  const f = structural(BR, layout), r = replay(BR, layout);
  f.solveMaxSlots = r.maxSlots;
  f.slack = (f.slots - 1) - f.solveMaxSlots;
  for (const k of Object.keys(r)) if (k !== 'steps') f['r_' + k] = r[k];
  f.cleanSolRate = r.cleanSolRate;
  return f;
}
const MODEL = {"feats": ["C", "slack", "mechKinds", "ices", "blasters", "shelves", "r_cleanSolRate"], "icpt": 0.13304126315121106, "coef": [0.0888604646002357, -0.05042909252760027, 0.046054450933066704, 0.02202663316516144, 0.021415828065066252, 0.02079057858962168, -0.16040200495759985]};
const design = (D) => 100 * Math.pow(Math.min(1, D / 0.6), 1 / 1.8);
function predict(layoutOrFeatures) {
  const f = layoutOrFeatures.blocks ? features(layoutOrFeatures) : layoutOrFeatures;
  let z = MODEL.icpt;
  MODEL.feats.forEach((k, i) => { z += MODEL.coef[i] * (k === 'r_cleanSolRate' && f[k] == null ? f.cleanSolRate : f[k]); });
  const D = Math.pow(Math.max(0, z), 2);
  return { D, d: design(D), features: f };
}
function* measureCurve(layout, opts) {
  const o = Object.assign({ games: 60, epsGrid: [0.1, 0.2, 0.35, 0.5, 0.75] }, opts || {});
  if (!Number.isInteger(o.games) || o.games < 1) throw new Error('games phải là số nguyên dương');
  if (!Array.isArray(o.epsGrid) || o.epsGrid.some(e => !Number.isFinite(e) || e < 0 || e > 1)) throw new Error('eps phải trong khoảng 0–1');
  const grid = Array.from(new Set([0].concat(o.epsGrid, [1]))).sort((a, b) => a - b);
  const lk = layoutKey(BR, layout), curve = [];
  for (const eps of grid) {
    const kind = eps === 0 ? 'smart' : eps === 1 ? 'casual' : 'human';
    const m = yield* botMeasure(BR, layout, lk, kind, { n: o.games, eps });
    curve.push({ eps, fail: m.fail });
    yield { phase: 'measure', done: curve.length, total: grid.length };
  }
  let Dstar = 0;
  for (let i = 1; i < curve.length; i++) Dstar += (curve[i].eps - curve[i - 1].eps) * (curve[i].fail + curve[i - 1].fail) / 2;
  return { curve, Dstar, dstar: design(Dstar), features: features(layout) };
}
// Gói chỉnh tay chỉ lưu các cột; tranh và chướng ngại vẫn lấy từ màn gốc theo hợp đồng LevelEdit.
function toEdit(layout) {
  const def = layoutDefs.get(layout) || BR.getLevelDef(layout.number);
  return { key: BR.Generator.genKey(def), columns: BR.LevelEdit.columnsOf(layout) };
}
const layoutDefs = new WeakMap();
function* generation(nOrDef, opts) {
  const result = yield* generateLevel(BR, nOrDef, opts);
  layoutDefs.set(result.layout, typeof nOrDef === 'number' ? BR.getLevelDef(nOrDef) : nOrDef);
  return result;
}
BR.LevelGen = {
  version: 1, DEFAULTS, specFor, loss,
  check: (layout, def) => checkLayout(BR, layout, def),
  // [BR playtest] tự sinh tạm tắt (BR.CONFIG.autoGen === false); đo / dự đoán / kiểm bên dưới vẫn chạy
  generateSync: (n, opts) => { if (BR.CONFIG && BR.CONFIG.autoGen === false && !(opts && opts.allowGen)) throw new Error("[BR] Tự sinh bố cục đang TẠM TẮT ở bản Block Reveal! (màn = bố cục gốc của BR; chỉ còn bot đo). Bật lại: BR.CONFIG.autoGen = true trong js/br-levels.js."); return drain(generation(n, opts), opts && opts.cancel); },
  generate: (n, opts, onProgress) => (BR.CONFIG && BR.CONFIG.autoGen === false && !(opts && opts.allowGen)) ? Promise.reject(new Error("[BR] Tự sinh bố cục đang TẠM TẮT ở bản Block Reveal! (màn = bố cục gốc của BR; chỉ còn bot đo). Bật lại: BR.CONFIG.autoGen = true trong js/br-levels.js.")) : sliced(generation(n, opts), opts && opts.cancel, onProgress),
  evaluate: (layout, kinds) => {
    if (Array.isArray(kinds)) { const ks = {}; kinds.forEach(k => { ks[k] = { half: 0.03 }; }); kinds = ks; }
    return drain(evaluateLayout(BR, layout, { kinds: kinds || { casual: {}, smart: {}, human: {}, spam: {} } }));
  },
  measure: (layout, opts) => drain(measureCurve(layout, opts), opts && opts.cancel),
  measureAsync: (layout, opts, onProgress) => sliced(measureCurve(layout, opts), opts && opts.cancel, onProgress),
  features, predict, toEdit, pacing: makePacing()
};

})();
