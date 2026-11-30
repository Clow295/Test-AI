/* [BR playtest] Cầu nối: màn GỐC của Block Reveal! (js/br-levels-data.js, sinh từ private/blockreveal-pack) → định dạng Level JSON v1 của
 * game (js/level-json.js) → BR.getLevelDef(n) / BR.Pictures.get(n). CHỈ có trong bản sao private/blockreveal-studio và bản web dựng từ nó
 * — không có trong repo game gốc.
 * - Mỗi màn = một object Level JSON dựng từ DATA.pools[pool] (tranh, xe, hộp băng, máy hút, ô vô hiệu, lời giải đã bake) + DATA.levels[n] =
 *   [pool, bậc, độ khó] (nhãn Normal / Hard / Very Hard của BR → normal / hard / super).
 * - Đè LevelJson.override / overridePic / overrides / locked: mọi màn 1..1000 lấy từ BR (kể cả màn hướng dẫn / giới thiệu cơ chế của CF).
 * - Tắt kịch bản hướng dẫn và bảng "cơ chế mới" của CF ở các màn này (chúng gắn với bố cục xe do máy tạo màn của CF sinh ra).
 * - BR.BRLevels.bakeOne(pool): tìm lời giải bằng bộ giải của game (dùng ở bước bake, scripts/bake_br_solutions.mjs). */
(function () {
  const BR = (window.BR = window.BR || {});
  const DATA = BR.BR_LEVELS;
  const LJ = BR.LevelJson;
  if (!DATA || !LJ) return;

  /* Luật ô chờ của BR (HolderManager: baseSlotCount 5, thua khi cần cất thêm một khối mà không còn ô — ReportOverflow). CF đặt slotCount 4 +
   * fullSlotsLose (ô chờ vừa đầy là thua) nên chỉ giữ được 4 xe cùng lúc: nhiều màn BR thiết kế cho 5 xe sẽ bí. Bản BR dùng đúng luật BR.
   * Đặt TRƯỚC khi dựng bất kỳ màn nào (lời giải bake cũng tính theo số ô này). */
  BR.CONFIG.slotCount = 5;
  BR.CONFIG.fullSlotsLose = false;
  /* Xe nối (link) của BR: hai xe ở hai cột kề nhau, lệch tầng tuỳ ý — chỉ cần một xe ở đầu cột là kéo được cả cặp (rules.js › canPlay). */
  BR.CONFIG.linkAnywhere = true;
  /* BR cắt xích khi xe vào ô chờ (HolderManager.TryPlaceBlock → ClearLink): cất một xe nối chỉ đưa xe đó vào ô chờ; xe đổ xong biến mất riêng. */
  BR.CONFIG.linkBreak = true;
  /* TẠM TẮT tự sinh bố cục theo thuật toán (2026-11-30): bản này chỉ chơi bố cục GỐC của BR + bot đo màn. false → Generator.generateBase từ chối dựng màn
   * không có bố cục gốc, LevelGen.generate(Sync) từ chối, các nút Sinh / Sinh hàng loạt / Làm mượt trong Studio bị khoá (xem apply_br_engine.mjs mục 5).
   * Bật lại: đổi thành true (hoặc xoá dòng này) — các bản vá chỉ chặn khi autoGen === false. Bot đo (Generator.evaluate, LevelGen.evaluate / measure / predict) vẫn chạy. */
  BR.CONFIG.autoGen = false;

  const memo = new Map(); // n -> { json, def }
  const flipCell = (c, w, h) => (c == null || c < 0 ? c : (h - 1 - Math.floor(c / w)) * w + (c % w)); // ô: hàng đáy ⇄ hàng trên (tự nghịch đảo)

  function jsonOf(n, o) {
    const row = DATA.levels[n];
    if (!row) return null;
    const p = DATA.pools[row[0]];
    if (!p) return null;
    const C = p.carts;
    const carts = Object.assign({ columns: C.columns, list: C.list }, C.tails ? { tails: C.tails } : {}); // tails: búa cuối cột (js/br-mech.js)
    if (!(o && o.noSolution) && C.solution && C.solution.length) {
      carts.solution = C.solution;
      if (C.planSlots != null) carts.planSlots = C.planSlots;
    }
    return {
      format: 1, level: n, name: p.name, tier: row[1], difficulty: row[2],
      picture: p.picture,
      board: Object.assign({ ices: p.board.ices, blasters: p.board.blasters, shelves: [], voids: p.voids }, p.board.keys ? { keys: p.board.keys } : {}, p.board.planes ? { planes: p.board.planes } : {}, p.opens && p.opens.length ? { opens: p.opens } : {}, p.closes && p.closes.length ? { closes: p.closes } : {}),
      carts,
    };
  }

  function entry(n) {
    n = Math.round(n) || 1;
    let e = memo.get(n);
    if (e === undefined) {
      const json = jsonOf(n);
      let def = null;
      if (json) {
        def = LJ.toDef(json, n);
        def.intro = null; // bảng "cơ chế mới" và kịch bản hướng dẫn của CF: bỏ (bố cục xe là của BR)
        def.tutScript = n === 1 ? 'br1' : null; // màn 1 = 6 bước kéo của BR (js/tutorial.js › SCRIPTS.br1, bản vá apply_br_engine.mjs mục 6); màn khác không có kịch bản CF
        def.hint = null; // gợi ý chữ của CF
        def.brLevel = true;
      }
      e = def ? { json, def } : null;
      memo.set(n, e);
    }
    return e;
  }

  LJ.locked = () => false;
  LJ.override = (n) => {
    const e = entry(n);
    return e ? Object.assign({}, e.def) : null;
  };
  LJ.overridePic = (n) => {
    const e = entry(n);
    return e ? e.def.pic : null;
  };
  LJ.overrides = () => DATA.levels.length - 1;

  /* Bộ giải mạnh (beam search) cho màn mà bộ giải mặc định của game (chơi theo hàng + bot ngẫu nhiên) không ra nghiệm. Khác bộ giải mặc định:
   * mỗi lần thả khối thử nhiều ô gốc (ô mở gần mảng màu chưa mở nhất — người chơi thật chọn ô thả để "mở đường" sang màu khác), không chỉ ô gốc
   * của vùng lớn nhất. Trả về moves ({id, at} / {id, park: true}) hoặc null. Chỉ dùng ở bước bake. */
  function beamSolve(lay, o) {
    const R = BR.Rules;
    const B = (o && o.beam) || 200;
    const maxMs = (o && o.maxMs) || 15000;
    const t0 = performance.now();
    const st0 = R.createState(lay);
    const key = (st) => {
      const b = st.board;
      let f = '';
      for (let i = 0; i < b.N; i++) f += b.filled[i] ? 1 : 0;
      return f + '|' + st.columns.map((c) => c.join(',')).join(';') + '|' + st.slots.map((s) => (s == null ? '-' : s + ':' + st.blocks[s].count)).join(',') + '|' +
        Object.values(st.blocks).filter((x) => x.where === 'queue' && x.count !== x.initial).map((x) => x.id + ':' + x.count).join(',');
    };
    // ô gốc ứng viên cho màu c: ô gốc vùng + vài ô mở có nhiều ô lân cận (8 hướng) chưa mở, khác màu
    function drops(st, color) {
      const b = st.board, W = b.W, H = b.H;
      const cand = new Map();
      for (const rg of R.regions(b, color)) {
        if (!(rg.open > 0)) continue;
        cand.set(rg.seed, 1e9);
        for (const i of rg.cells) {
          if (!b.open[i] || b.filled[i] || b.lock[i]) continue;
          const x = i % W, y = (i / W) | 0;
          let s = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H) { const j = ny * W + nx; if (!b.filled[j] && !b.open[j] && b.colors[j] !== color) s++; }
          }
          if (s > 0) cand.set(i, s);
        }
      }
      const picked = [];
      for (const [i, s] of [...cand.entries()].sort((p, q) => q[1] - p[1])) {
        if (picked.every((j) => Math.abs((j % W) - (i % W)) + Math.abs(((j / W) | 0) - ((i / W) | 0)) >= 3)) picked.push(i);
        if (picked.length >= 4) break;
      }
      return picked;
    }
    function moves(st) {
      const out = [];
      const ids = R.listActions(st).slice();
      for (const s of st.slots) if (s != null && st.blocks[s].where === 'slot') ids.push(s);
      for (const id of ids) {
        const blk = st.blocks[id];
        if (blk.where === 'queue') out.push({ id, park: true });
        if (!R.canPour(st, R.groupIds(st, id))) continue;
        out.push({ id, at: null });
        for (const i of drops(st, blk.color)) out.push({ id, at: i });
      }
      return out;
    }
    const score = (st) => {
      const b = st.board;
      let openColors = 0;
      for (let c = 0; c < b.paletteSize; c++) if (b.openCount[c] > 0) openColors++;
      let used = 0;
      for (const s of st.slots) if (s != null) used++;
      return b.filledCount + 30 * openColors - 60 * used;
    };
    let frontier = [{ st: st0, path: [], sc: 0 }];
    const seen = new Set([key(st0)]);
    const maxDepth = Object.keys(st0.blocks).length * 3 + 10;
    for (let depth = 0; depth < maxDepth && frontier.length; depth++) {
      const next = [];
      for (const node of frontier) {
        for (const m of moves(node.st)) {
          const s2 = R.cloneState(node.st);
          const ev = m.park ? R.play(s2, m.id, { park: true }) : R.play(s2, m.id, m.at == null ? {} : { at: m.at });
          if (ev == null) continue;
          const path = node.path.concat([m.park ? { id: m.id, park: true } : { id: m.id, at: m.at == null ? null : m.at }]);
          if (s2.status === 'won') return path;
          if (s2.status !== 'playing') continue;
          const k = key(s2);
          if (seen.has(k)) continue;
          seen.add(k);
          next.push({ st: s2, path, sc: score(s2) });
        }
        if (performance.now() - t0 > maxMs) return null;
      }
      next.sort((a, b2) => b2.sc - a.sc);
      frontier = next.slice(0, B);
    }
    return null;
  }

  /* DFS có nhớ trạng thái (ưu tiên thả, rồi cất) — phương án dự phòng thứ ba của bước bake; vét hết trong giới hạn số nút / thời gian. */
  function dfsSolve(lay, o) {
    const R = BR.Rules;
    const maxNodes = (o && o.maxNodes) || 400000;
    const maxMs = (o && o.dfsMs) || 20000;
    const t0 = performance.now();
    const st0 = R.createState(lay);
    const seen = new Set();
    let nodes = 0;
    let found = null;
    const key = (st) => {
      const b = st.board;
      let f = '';
      for (let i = 0; i < b.N; i++) f += b.filled[i] ? 1 : 0;
      return f + '|' + st.columns.map((c) => c.join(',')).join(';') + '|' + st.slots.map((s) => (s == null ? '-' : s + ':' + st.blocks[s].count)).join(',') + '|' +
        Object.values(st.blocks).filter((x) => x.where === 'queue' && x.count !== x.initial).map((x) => x.id + ':' + x.count).join(',');
    };
    function moves(st) {
      const out = [];
      const ids = R.listActions(st).slice();
      for (const s of st.slots) if (s != null && st.blocks[s].where === 'slot') ids.push(s);
      for (const id of ids) {
        const blk = st.blocks[id];
        if (R.canPour(st, R.groupIds(st, id))) {
          out.push({ id, at: null });
          const s2 = new Set();
          for (const rg of R.regions(st.board, blk.color)) if (rg.open > 0 && !s2.has(rg.seed)) { s2.add(rg.seed); out.push({ id, at: rg.seed }); }
        }
        if (blk.where === 'queue') out.push({ id, park: true });
      }
      return out;
    }
    function dfs(st, path) {
      if (found || nodes > maxNodes || performance.now() - t0 > maxMs) return;
      nodes++;
      const k = key(st);
      if (seen.has(k)) return;
      seen.add(k);
      if (st.status === 'won') { found = path.slice(); return; }
      if (st.status !== 'playing') return;
      for (const m of moves(st)) {
        const s2 = R.cloneState(st);
        const ev = m.park ? R.play(s2, m.id, { park: true }) : R.play(s2, m.id, m.at == null ? {} : { at: m.at });
        if (ev == null) continue;
        path.push(m.park ? { id: m.id, park: true } : { id: m.id, at: m.at == null ? null : m.at });
        dfs(s2, path);
        path.pop();
        if (found) return;
      }
    }
    dfs(st0, []);
    return found;
  }

  const firstLevel = new Map();
  for (let n = 1; n < DATA.levels.length; n++) if (DATA.levels[n] && !firstLevel.has(String(DATA.levels[n][0]))) firstLevel.set(String(DATA.levels[n][0]), n);

  BR.BRLevels = {
    data: DATA,
    entry,
    jsonOf,
    firstLevel: (pool) => firstLevel.get(String(pool)) || null,
    // Tìm lời giải cho tranh `pool` (không dùng lời giải đã bake). Trả { ok, ms, solution (JSON: ô tính từ hàng TRÊN), planSlots }.
    bakeOne(pool, o) {
      const n = firstLevel.get(String(pool));
      if (!n) return { ok: false, error: 'pool không dùng trong màn nào' };
      const json = jsonOf(n, { noSolution: true });
      const t0 = performance.now();
      const def = LJ.toDef(json, n); // bộ giải mặc định của game (chơi theo hàng, rồi bot "giỏi")
      let sol = def.carts && def.carts.solution ? def.carts.solution : [];
      let method = 'game';
      if (!sol.length && !(o && o.noBeam)) {
        const mv = beamSolve(LJ.layoutOf(def), o);
        if (mv) {
          sol = mv.map((m) => (m.park ? [m.id] : [m.id, m.at == null ? -1 : m.at]));
          method = 'beam';
        }
      }
      if (!sol.length && !(o && o.noDfs)) {
        const mv = dfsSolve(LJ.layoutOf(def), o);
        if (mv) {
          sol = mv.map((m) => (m.park ? [m.id] : [m.id, m.at == null ? -1 : m.at]));
          method = 'dfs';
        }
      }
      const ms = Math.round(performance.now() - t0);
      const w = json.picture.w;
      const h = json.picture.h;
      return {
        ok: sol.length > 0, ms, level: n, method,
        solution: sol.map((m) => (m.length === 1 ? [m[0]] : [m[0], m[1] == null || m[1] < 0 ? -1 : flipCell(m[1], w, h)])),
        planSlots: method === 'game' && def.carts ? def.carts.planSlots : null,
      };
    },
    beamSolve,
  };
})();
