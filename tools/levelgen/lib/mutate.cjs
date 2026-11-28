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

module.exports = { KNOBS, neutral, applyMods, mutate, mutateColumns };
