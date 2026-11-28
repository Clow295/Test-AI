/* PHÒNG THÍ NGHIỆM độ khó Crystal Fill — đo cấu trúc, "sequence" (thứ tự giải), mồi nước đi và 3 bot dẫn hướng cho MỘT màn.
 * Chỉ đọc: không đổi luật / generator. Mọi số ngẫu nhiên tất định theo (màn, kiểu, chỉ số).
 *
 *   structural(BR, layout)        cỡ tranh, số màu, số xe, cơ chế, phân bố gem/xe, vùng tranh
 *   replay(BR, layout)            phát lại lời giải: hướng dẫn màu (colour run), cột, số nước sạch / bị ép, số ô chờ đang dùng
 *   bait(BR, layout, opt)         thử các nước "trông sạch" khác lời giải: bao nhiêu nước là BẪY (thua sau đó), bao nhiêu là AN TOÀN (hỗ trợ)
 *   guidedPlay(BR, layout, mode)  bot dẫn hướng: focus (làm trọn từng màu), column (dọn từng cột), both
 */
const { afterAction } = require('../../playtest/lib/bots.cjs');

const hash3 = (a, b, c) => {
  let h = (a ^ Math.imul(b + 1, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (c + 0x7f4a7c15), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
};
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

// ---------------------------------------------------------------- bot dẫn hướng
function movesOf(BR, st) {
  const R = BR.Rules;
  const out = [];
  const seen = new Set();
  const ids = [];
  for (const sid of st.slots) if (sid != null) ids.push({ id: sid, fromSlot: true });
  for (const id of R.listActions(st)) ids.push({ id, fromSlot: false });
  for (const it of ids) {
    for (const x of R.groupIds(st, it.id)) {
      const blk = st.blocks[x];
      if (!blk || blk.count === 0) continue;
      const rgs = R.regions(st.board, blk.color).sort((a, b) => b.size - a.size).slice(0, 3);
      for (const rg of rgs) {
        const key = it.id + ':' + rg.seed;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ by: it.id, blk, fromSlot: it.fromSlot, rg });
      }
    }
  }
  return out;
}

// mode: 'smart' (đối chứng, cùng khung chấm điểm) | 'focus' | 'column' | 'both'
function guidedMove(BR, st, mode, rng) {
  const R = BR.Rules;
  const b = st.board;
  const cands = movesOf(BR, st);
  // màu "đang làm": màu mở có ít ô còn lại nhất (gần xong nhất → có cảm giác đóng kín)
  let focus = -1, best = Infinity;
  for (let c = 0; c < b.paletteSize; c++) {
    if (b.remain[c] > 0 && R.hasOpen(b, c) && b.remain[c] < best) { best = b.remain[c]; focus = c; }
  }
  const colLeft = st.columns.map((c) => c.length);
  let bestC = null, bestS = -Infinity;
  for (const c of cands) {
    const pv = R.preview(st, c.by, { at: c.rg.seed });
    if (!pv || pv.fail) continue;
    const clean = pv.parks.length === 0;
    let s;
    if (clean) s = 3 + (c.fromSlot ? 0.5 : 0);
    else {
      const filled = pv.fills.reduce((a, f) => a + f.cells.length, 0);
      s = (c.fromSlot ? 2 : -0.5) + filled / Math.max(1, c.blk.count);
    }
    if (mode !== 'smart') {
      if (clean && (mode === 'focus' || mode === 'both') && c.blk.color === focus) s += 0.35;
      if (clean && (mode === 'column' || mode === 'both') && !c.fromSlot) {
        // ưu tiên cột ít xe nhất (dọn trống cột → bớt xe đứng chắn) và cột mà xe kế tiếp cũng tô được
        s += 0.3 * (1 - colLeft[c.blk.col] / Math.max(...colLeft, 1));
        const nxt = st.columns[c.blk.col][1];
        if (nxt != null && R.hasOpen(b, st.blocks[nxt].color)) s += 0.15;
      }
    }
    s += rng() * 0.05;
    if (s > bestS) { bestS = s; bestC = c; }
  }
  if (bestC && R.play(st, bestC.by, { at: bestC.rg.seed })) return true;
  // không có nước tô được: cất xe đầu cột. smart: ngẫu nhiên. dẫn hướng: xe mà xe kế tiếp trong cột tô được (đào xuống), ít gem nhất
  const fronts = R.listActions(st);
  if (!fronts.length) return false;
  if (mode === 'smart') {
    const f = fronts.slice().sort(() => rng() - 0.5);
    for (const id of f) if (R.play(st, id, { park: true })) return true;
    return false;
  }
  const score = (id) => {
    const blk = st.blocks[id];
    const nxt = st.columns[blk.col][1];
    let s = 0;
    if (nxt != null && R.hasOpen(b, st.blocks[nxt].color)) s += 2;
    s += 1 - blk.count / 100;
    if (R.groupIds(st, id).length > 1) s -= 2;
    return s + rng() * 0.01;
  };
  for (const id of fronts.slice().sort((x, y) => score(y) - score(x))) if (R.play(st, id, { park: true })) return true;
  return false;
}

function guidedPlay(BR, layout, mode, seed) {
  const R = BR.Rules;
  const st = R.createState(layout);
  st.plainEnd = true;
  const rng = BR.util.mulberry32(seed >>> 0);
  let guard = 0;
  while (st.status === 'playing' && guard++ < 3000) {
    if (!guidedMove(BR, st, mode, rng)) break;
    afterAction(BR, st);
  }
  return { won: st.status === 'won', moves: st.moves, maxSlots: st.maxSlotsUsed };
}

// ---------------------------------------------------------------- mồi nước đi
function rolloutWin(BR, st0, seed, n) {
  let w = 0;
  for (let i = 0; i < n; i++) {
    const st = BR.Rules.cloneState(st0);
    st.plainEnd = true;
    const rng = BR.util.mulberry32(hash3(seed, i, 7));
    let guard = 0;
    while (st.status === 'playing' && guard++ < 3000) {
      if (!BR.Generator.botMove(st, 'smart', rng)) break;
      afterAction(BR, st);
    }
    if (st.status === 'won') w++;
  }
  return w / n;
}

/* Tại mỗi trạng thái mẫu trên đường lời giải, thử MỌI nước tô sạch khác lời giải; chơi tiếp bằng bot giỏi `rolls` ván.
 * trap  = nước sạch mà tỉ lệ thắng tiếp ≤ 50% tỉ lệ thắng sau nước lời giải  → MỒI (trông đúng, thực ra dẫn tới thua)
 * safe  = nước sạch mà tỉ lệ thắng tiếp ≥ 90% của lời giải                    → HỖ TRỢ (nhiều đường thắng, tha lỗi)
 * Trả mật độ mồi trên số nước sạch thay thế, và "độ sâu hố": tỉ lệ thắng thấp nhất của một nước sạch sai. */
function bait(BR, layout, rep, opt) {
  const R = BR.Rules;
  const samples = (opt && opt.samples) || 10, rolls = (opt && opt.rolls) || 6, seed0 = (opt && opt.seed) || 1;
  const steps = rep.steps;
  const idx = [];
  for (let i = 0; i < samples; i++) idx.push(Math.floor((i + 0.5) * steps.length / samples));
  const st = R.createState(layout);
  let cur = 0;
  let alt = 0, trap = 0, safe = 0, minW = 1, solW = [];
  let wrongN = 0, wrongFatal = 0, legalN = 0, wrongAll = 0;
  const wrongCost = [];
  const uniq = Array.from(new Set(idx));
  for (let i = 0; i < steps.length; i++) {
    if (st.status !== 'playing') break;
    const sp = steps[i];
    if (uniq.includes(i)) {
      const allCm = cleanMoves(R, st);
      const cm = allCm.filter((m) => !(m.id === sp.id && !sp.park));
      const sim = R.cloneState(st);
      R.play(sim, sp.id, sp.park ? { park: true } : { at: sp.at });
      afterAction(BR, sim);
      const wSol = rolloutWin(BR, sim, hash3(seed0, i, 1), rolls);
      solW.push(wSol);
      for (const m of cm.slice(0, 4)) {
        const s2 = R.cloneState(st);
        if (!R.play(s2, m.id, { at: m.at })) continue;
        afterAction(BR, s2);
        const w = rolloutWin(BR, s2, hash3(seed0, i, 2 + m.id), rolls);
        alt++;
        if (w <= 0.5 * wSol) trap++;
        else if (w >= 0.9 * wSol) safe++;
        minW = Math.min(minW, w);
      }
      // nước SAI (tốn ô chờ): cất một xe đầu cột không phải nước lời giải, hoặc tô mà còn dư. Chi phí = tỉ lệ thắng mất đi so với lời giải.
      const cleanIds = new Set(allCm.map((m) => m.id));
      const wrongs = [];
      for (const id of R.listActions(st)) {
        if (id === sp.id && sp.park) continue;
        if (!cleanIds.has(id) && R.canPlay(st, id, false)) wrongs.push({ id, park: true });
      }
      for (const w0 of wrongs.slice(0, 4)) {
        const s2 = R.cloneState(st);
        if (!R.play(s2, w0.id, { park: true })) continue;
        afterAction(BR, s2);
        const w = s2.status === 'failed' ? 0 : rolloutWin(BR, s2, hash3(seed0, i, 99 + w0.id), rolls);
        wrongN++;
        const cost = wSol > 0 ? Math.max(0, 1 - w / wSol) : 0;
        wrongCost.push(cost);
        if (w <= 0.5 * wSol) wrongFatal++;
      }
      legalN += allCm.length + wrongs.length;
      wrongAll += wrongs.length;
    }
    R.play(st, sp.id, sp.park ? { park: true } : { at: sp.at });
    afterAction(BR, st);
    cur++;
  }
  return {
    altMoves: alt, trap, safe, trapRate: alt ? trap / alt : 0, safeRate: alt ? safe / alt : 0, minAltWin: alt ? minW : 1,
    wrongShare: legalN ? wrongAll / legalN : 0, // trong các nước hợp lệ lúc đó, bao nhiêu % là nước "sai" (phải cất xe / tốn ô chờ)
    wrongCost: mean(wrongCost), // trung bình mất bao nhiêu % cơ hội thắng khi đi nước sai
    wrongFatal: wrongN ? wrongFatal / wrongN : 0, // % nước sai là "chết" (≤ 50% cơ hội của lời giải)
    solWin: mean(solW), // tỉ lệ thắng của bot giỏi chơi tiếp từ đường lời giải (thấp = chính lời giải cũng khó theo dõi bằng nước tham lam)
  };
}

module.exports = { structural, replay, bait, guidedPlay, guidedMove, cleanMoves, hash3, mean, cv };
