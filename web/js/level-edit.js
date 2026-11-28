/* Chỉnh tay (v0.9, công cụ "Sửa màn & hình" — js/edit-tool.js): bố cục xe từng màn + góc nhìn / ánh sáng.
 * - Dữ liệu đi kèm game: js/edits-data.js (BR.EDITS_DATA, công cụ xuất ra). Chỉnh trên máy lưu localStorage và đè lên file;
 *   "Xuất file" gộp cả hai thành js/edits-data.js mới (giống Bảng độ khó với js/difficulty-data.js).
 * - Bố cục xe của màn n = các cột xe, mỗi xe {c: màu, n: số gem, m: 1 = xe "?", k: nhóm nối xích (2 xe cùng k)} + key =
 *   khoá tạo màn gốc (Generator.genKey). Đổi tranh / độ khó / luật → màn gốc đổi khoá → bố cục chỉnh tay cũ không còn khớp
 *   (tổng gem từng màu có thể khác) → bỏ qua, công cụ báo.
 * - tutText (v0.9.2xx): chữ hướng dẫn sửa / xoá tay (khoá = chữ tiếng Anh gốc) — tab "📝 Chữ hướng dẫn" của công cụ.
 * - Có thể lưu thêm ices: [{x, y, w, h, count}] theo ô tính từ 0. Chỉ thay hộp băng thường; thiếu ices thì giữ băng gốc.
 * - Generator.generate tạo màn gốc rồi gọi layoutFor: dựng màn theo bố cục chỉnh tay (giữ tranh, khoá màu, máy hút) và tìm
 *   lời giải — chơi lần lượt theo hàng, không được thì bot "giỏi" (ghi lại nước đi); không tìm được thì solution rỗng +
 *   unsolved (công cụ báo "có thể không giải được"). */
(function () {
  const BR = (window.BR = window.BR || {});
  const KEY = 'br_edits';
  const file = () => BR.EDITS_DATA || {};
  let local = null;
  let tutCache = null; // chữ hướng dẫn đã gộp (file + máy), null = chưa tính
  const memo = new Map();

  function load() {
    if (local) return local;
    try {
      local = JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch (e) {
      local = null;
    }
    if (!local || typeof local !== 'object') local = { look: null, levels: {} };
    local.levels = local.levels || {};
    local.tutText = local.tutText || {};
    local.mech = local.mech || {};
    local.shape = local.shape || {};
    /* v0.9.12: file js/edits-data.js mới (rev khác lần trước máy này thấy) → bố cục xe của các màn CÓ TRONG FILE lấy theo file:
     * bỏ bản chỉnh trên máy cũ của đúng các màn đó (vd. màn 8 cũ chỉnh trong công cụ đè lên màn 8 mới trong file). Góc nhìn /
     * ánh sáng / bố cục chỉnh trên máy giữ nguyên. */
    const rev = file().rev;
    if (rev && local.rev !== rev) {
      for (const n of Object.keys(file().levels || {})) delete local.levels[n];
      for (const n of Object.keys(file().mech || {})) delete local.mech[n];
      for (const n of Object.keys(file().shape || {})) delete local.shape[n];
      local.rev = rev;
      save();
    }
    return local;
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(load()));
    } catch (e) { /* bỏ qua */ }
  }

  // Lời giải cho màn chỉnh tay: chơi lần lượt theo hàng (Rules.solve), không được thì bot "giỏi" (ghi lại từng nước đi).
  function findSolution(lay) {
    const R = BR.Rules;
    const s = R.solve(lay);
    if (s.ok) return { moves: s.moves, maxSlots: s.maxSlotsUsed };
    const rng = BR.util.mulberry32(0x5eed);
    for (let t = 0; t < 16; t++) {
      const st = R.createState(lay);
      const moves = [];
      const play = R.play;
      R.play = (s2, id, o) => {
        const ev = play(s2, id, o);
        if (ev && s2 === st) moves.push(o && o.park ? { id, park: true } : { id, at: o && o.at != null ? o.at : null });
        return ev;
      };
      try {
        for (let g = 0; g < 3000 && st.status === 'playing'; g++) if (!BR.Generator.botMove(st, 'smart', rng)) break;
      } finally {
        R.play = play;
      }
      if (st.status === 'won') return { moves, maxSlots: st.maxSlotsUsed };
    }
    return null;
  }

  function linkGroups(cols) {
    const groups = new Map();
    cols.forEach((col, j) => col.forEach((cart, i) => {
      if (cart.k == null) return;
      if (!groups.has(cart.k)) groups.set(cart.k, []);
      groups.get(cart.k).push([j, i]);
    }));
    return groups;
  }

  function linkFits(first, second) {
    return first[0] !== second[0] || Math.abs(first[1] - second[1]) === 1;
  }

  function isShelfColumn(layout, col) {
    return (layout.shelves || []).some((shelf) => shelf.cols.includes(col));
  }

  function linkError(cols, first, second, layout) {
    const from = first && cols[first[0]]?.[first[1]];
    const to = second && cols[second[0]]?.[second[1]];
    if (!from || !to) return 'Chọn hai xe để nối xích.';
    if (from === to) return 'Không thể nối một xe với chính nó.';
    if (!linkFits(first, second)) return 'Hai xe cùng cột phải ở ngay cạnh nhau.';
    if (from.k != null || to.k != null) return 'Xe đã có xích. Hãy bỏ xích cũ trước.';
    if (layout && (isShelfColumn(layout, first[0]) || isShelfColumn(layout, second[0]))) return 'Xe trên kệ không nối xích.';
    return '';
  }

  function normalizeCarts(cols) {
    let links = 0;
    let mysteries = 0;
    for (const group of linkGroups(cols).values()) {
      if (group.length === 2 && linkFits(...group)) continue;
      for (const [j, i] of group) delete cols[j][i].k;
      links++;
    }
    for (const col of cols) {
      if (!col[0]?.m) continue;
      delete col[0].m;
      mysteries++;
    }
    return { links, mysteries };
  }

  function icesOf(layout) {
    return (layout.ices || []).filter((ice) => ice.color == null).map(({ cells, count }) => {
      const xs = cells.map((cell) => cell % layout.W);
      const ys = cells.map((cell) => Math.floor(cell / layout.W));
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1, count };
    });
  }

  function fixedObstacles(base) {
    return (base.blasters || []).concat((base.ices || []).filter((ice) => ice.color != null));
  }

  function minIceY(base) {
    return Math.min(base.H - 2, BR.CONFIG.openRows + 1);
  }

  function iceCells(width, { x, y, w, h }) {
    return Array.from({ length: w * h }, (_, index) => (y + Math.floor(index / w)) * width + x + index % w);
  }

  function checkIces(base, boxes) {
    const { W, H } = base;
    const minY = minIceY(base);
    const occupied = new Set(fixedObstacles(base).flatMap((obstacle) => obstacle.cells));
    if (!Array.isArray(boxes)) return { error: 'Danh sách hộp băng không hợp lệ.' };
    for (const [index, box] of boxes.entries()) {
      const label = 'Hộp ' + (index + 1) + ': ';
      if (!box || ![box.x, box.y, box.w, box.h].every(Number.isInteger) || box.w < 2 || box.h < 2) {
        return { error: label + 'tọa độ và kích thước phải là số nguyên; mỗi cạnh ít nhất 2 ô.' };
      }
      const { x, y, w, h } = box;
      if (x < 0 || y < minY || x + w > W || y + h > H) {
        return { error: label + 'phải nằm trong tranh, ở hàng Y từ ' + (minY + 1) + ' trở đi.' };
      }
      for (let row = Math.max(0, y - 1); row <= Math.min(H - 1, y + h); row++) {
        for (let col = Math.max(0, x - 1); col <= Math.min(W - 1, x + w); col++) {
          if (occupied.has(row * W + col)) return { error: label + 'phải cách chướng ngại khác ít nhất 1 ô trống.' };
        }
      }
      for (const cell of iceCells(W, box)) occupied.add(cell);
    }
    const free = W * H - occupied.size;
    const maxCount = Math.floor(free * 0.8);
    for (const [index, box] of boxes.entries()) {
      if (!Number.isInteger(box.count) || box.count < 1 || box.count > maxCount) {
        return { free, maxCount, error: 'Hộp ' + (index + 1) + ': số đếm phải từ 1 đến ' + maxCount + ' (' + free + ' ô trống).' };
      }
    }
    return { free, maxCount, error: '' };
  }

  function placeIce(base, boxes, area) {
    const minY = minIceY(base);
    const desired = Math.max(4, Number.isFinite(area) ? area : 4);
    const width = Math.min(base.W, Math.max(2, Math.round(Math.sqrt(desired))));
    const height = Math.min(base.H - minY, Math.max(2, Math.round(desired / width)));
    for (const [w, h] of [[width, height], ...(width > 2 || height > 2 ? [[2, 2]] : [])]) {
      if (w < 2 || h < 2) continue;
      for (let y = minY; y + h <= base.H; y++) {
        for (let x = 0; x + w <= base.W; x++) {
          const box = { x, y, w, h, count: 1 };
          const check = checkIces(base, boxes.concat(box));
          if (!check.error) return { ...box, count: Math.max(1, Math.min(check.maxCount, Math.round(check.free * 0.25))) };
        }
      }
    }
    return null;
  }

  // Dựng màn từ màn gốc + bố cục xe chỉnh tay. Id / thứ tự lời giải (sIndex) theo hàng: hết hàng đầu mới tới hàng sau.
  function build(base, cols, ices) {
    const blocks = [];
    const columns = cols.map(() => []);
    const maxDepth = cols.reduce((a, c) => Math.max(a, c.length), 0);
    let id = 0;
    for (let depth = 0; depth < maxDepth; depth++) {
      cols.forEach((col, j) => {
        const d = col[depth];
        if (!d) return;
        const b = { id, sIndex: id, color: d.c, count: d.n, planAt: null, col: j, depth, mystery: !!d.m && depth > 0, link: null, linkOrder: 0 };
        blocks.push(b);
        columns[j][depth] = id;
        id++;
      });
    }
    for (const group of linkGroups(cols).values()) {
      if (group.length !== 2 || !linkFits(...group)) continue;
      const ids = group.map(([j, i]) => columns[j][i]).sort((left, right) => left - right);
      blocks[ids[0]].link = ids[1];
      blocks[ids[1]].link = ids[0];
      blocks[ids[1]].linkOrder = 1;
    }
    const lay = Object.assign({}, base, { blocks, columns, edited: true, failRate: null, smartFail: null });
    if (ices !== undefined) {
      const check = checkIces(base, ices);
      if (check.error) lay.iceEditError = check.error;
      else lay.ices = ices.map((box) => ({ cells: iceCells(base.W, box), count: box.count }))
        .concat((base.ices || []).filter((ice) => ice.color != null));
    }
    const sol = findSolution(lay);
    lay.solution = sol ? sol.moves : [];
    lay.planSlots = sol ? sol.maxSlots : null;
    lay.unsolved = !sol;
    return lay;
  }

  const LevelEdit = {
    /* --- chữ hướng dẫn sửa tay (tab "📝 Chữ hướng dẫn"): { 'chữ tiếng Anh gốc': 'chữ mới' } ---
     * '' = xoá chữ (BR.T trả rỗng ở mọi ngôn ngữ; bước 'info' của hướng dẫn bị bỏ qua); chuỗi khác = thay bản tiếng Anh.
     * Gộp file (edits-data.js › tutText) + chỉnh trên máy (máy: null = quay về chữ gốc, kể cả khi file có sửa). */
    tutText() {
      if (tutCache) return tutCache;
      const m = Object.assign({}, file().tutText || {});
      const l = load().tutText;
      for (const k of Object.keys(l)) {
        if (l[k] === null) delete m[k];
        else if (typeof l[k] === 'string') m[k] = l[k];
      }
      return (tutCache = m);
    },
    // v: chuỗi ('' = xoá chữ) | null = khôi phục chữ gốc của game (bỏ cả bản sửa trong file)
    setTutText(key, v) {
      const d = load();
      const fv = (file().tutText || {})[key];
      if (v === null) {
        if (fv !== undefined) d.tutText[key] = null;
        else delete d.tutText[key];
      } else if (v === fv) delete d.tutText[key];
      else d.tutText[key] = String(v);
      tutCache = null;
      save();
    },
    // --- góc nhìn / ánh sáng (Render.look) ---
    look() {
      const f = file().look || null;
      const l = load().look || null;
      return f || l ? Object.assign({}, f || {}, l || {}) : null;
    },
    setLook(patch) {
      const d = load();
      d.look = Object.assign({}, d.look || {}, patch);
      save();
      BR.Render.setLook(patch);
    },
    // keys (v0.9.9): chỉ bỏ chỉnh trên máy của các khoá này (tab Hình & ánh sáng / tab Bố cục mỗi tab về mặc định riêng);
    // không có = bỏ hết. Mặc định = số trong file js/edits-data.js, file không có thì số gốc trong code.
    resetLook(keys) {
      const d = load();
      const def = Object.assign({}, BR.Render.lookDefault, file().look || {});
      if (keys) {
        if (d.look) for (const k of keys) delete d.look[k];
        if (d.look && !Object.keys(d.look).length) d.look = null;
        const patch = {};
        for (const k of keys) patch[k] = def[k];
        save();
        BR.Render.setLook(patch);
        return;
      }
      d.look = null;
      save();
      BR.Render.setLook(def);
    },

    // --- bố cục xe và hộp băng từng màn ---
    linkGroups, linkError, isShelfColumn, normalizeCarts, icesOf, minIceY, checkIces, placeIce,
    level(n) {
      return load().levels[n] || (file().levels || {})[n] || null;
    },
    isLocal(n) {
      return !!load().levels[n];
    },
    setLevel(n, data) {
      load().levels[n] = data;
      save();
      memo.clear();
    },
    clearLevel(n) {
      delete load().levels[n];
      save();
      memo.clear();
    },
    /* --- số cơ chế đặt tay từng màn (v0.9.183; tab "🎲 Tự sinh"): { ices, blasters, locks, shelves, links, mystery } (khoá thiếu = giữ theo luật thiết kế) ---
     * BR.getLevelDef áp qua BR.Generator.applyMech. Máy: null = bỏ số trong file. */
    mech(n) {
      const l = load().mech[n];
      if (l === null) return null;
      return l || (file().mech || {})[n] || null;
    },
    isLocalMech(n) {
      return load().mech[n] !== undefined;
    },
    setMech(n, m) {
      const d = load();
      const keys = m ? Object.keys(m).filter((k) => m[k] != null) : [];
      const fv = (file().mech || {})[n];
      if (!keys.length) {
        if (fv) d.mech[n] = null;
        else delete d.mech[n];
      } else {
        const v = {};
        for (const k of keys) v[k] = Math.max(0, Math.round(+m[k] || 0));
        if (fv && JSON.stringify(fv) === JSON.stringify(v)) delete d.mech[n];
        else d.mech[n] = v;
      }
      save();
      memo.clear();
    },
    /* --- hình dạng màn đặt tay (v0.9.187; tab "🎲 Tự sinh" › 🧩 Lan màu & xe thừa): { unlockMax, openMax, unlockSharp, unlockTol, reach: {from, to}, spill: {frac, max}, cartMin, cartMax } ---
     * BR.getLevelDef áp qua BR.Generator.applyShape. Máy: null = bỏ cấu hình trong file. */
    shape(n) {
      const l = load().shape[n];
      if (l === null) return null;
      return l || (file().shape || {})[n] || null;
    },
    isLocalShape(n) {
      return load().shape[n] !== undefined;
    },
    setShape(n, sh) {
      this.setShapes({ [n]: sh });
    },
    /* Đặt hình dạng cho NHIỀU màn một lần (v0.9.188 "Áp dụng cho nhiều màn"): { [số màn]: shape | null }, chỉ ghi localStorage một lần.
     * Trả về số màn thật sự đổi (so với giá trị hiệu lực trước đó). */
    setShapes(map) {
      const d = load();
      let changed = 0;
      for (const k of Object.keys(map)) {
        const n = +k;
        const before = JSON.stringify(this.shape(n));
        const sh = map[k];
        const v = BR.Generator && BR.Generator.sanitizeShape ? BR.Generator.sanitizeShape(sh) : sh && Object.keys(sh).length ? sh : null;
        const fv = (file().shape || {})[n];
        if (!v) {
          if (fv) d.shape[n] = null;
          else delete d.shape[n];
        } else if (fv && JSON.stringify(fv) === JSON.stringify(v)) delete d.shape[n];
        else d.shape[n] = v;
        if (JSON.stringify(this.shape(n)) !== before) changed++;
      }
      save();
      memo.clear();
      return changed;
    },
    hasLocal() {
      const d = load();
      return !!d.look || Object.keys(d.levels).length > 0 || Object.keys(d.tutText).length > 0 || Object.keys(d.mech).length > 0 || Object.keys(d.shape).length > 0;
    },
    resetLocal() {
      local = { look: null, levels: {}, tutText: {}, mech: {}, shape: {} };
      tutCache = null;
      save();
      memo.clear();
      BR.Render.setLook(Object.assign({}, BR.Render.lookDefault, file().look || {}));
    },

    // Màn theo bố cục chỉnh tay cho def (null = màn không có bố cục chỉnh tay, hoặc bố cục cũ không khớp màn gốc)
    layoutFor(def, base, key) {
      const ov = this.level(def.number);
      if (!ov || ov.key !== key || !Array.isArray(ov.columns)) return null;
      const mk = key + '|' + JSON.stringify([ov.columns, ov.ices]);
      if (!memo.has(mk)) memo.set(mk, build(base, ov.columns, ov.ices));
      return memo.get(mk);
    },
    // Bố cục xe của một màn ở dạng sửa được: [[{c, n, m, k}]]
    columnsOf(layout) {
      const byId = new Map(layout.blocks.map((b) => [b.id, b]));
      return layout.columns.map((col) => col.map((id) => {
        const b = byId.get(id);
        const d = { c: b.color, n: b.count };
        if (b.mystery) d.m = 1;
        if (b.link != null) d.k = Math.min(b.id, b.link);
        return d;
      }));
    },
    /* v0.9.187: bố cục sau "Áp dụng" chỉ lưu CỘT xe — build() dựng lại thứ tự lời giải THEO HÀNG rồi tự tìm lời giải (solve theo hàng, không được thì 16 ván bot giỏi). Màn đặt bậc thang ô chờ / xe thừa
     * có lời giải dựa vào thứ tự kéo của bộ sinh nên đôi khi không còn giải được theo hàng (unsolved) — LevelGen dùng hàm này làm cổng: chỉ nhận phương án mà bản ÁP DỤNG vẫn giải được. */
    appliedOk(layout) {
      try { return !build(layout, this.columnsOf(layout)).unsolved; } catch (e) { return false; }
    },
    // Tổng gem từng màu của một bố cục (so với màn gốc: phải bằng nhau mới tô kín tranh)
    totals(cols) {
      const t = {};
      for (const col of cols) for (const d of col) t[d.c] = (t[d.c] || 0) + d.n;
      return t;
    },

    // File js/edits-data.js (đi kèm game): dữ liệu file + chỉnh trên máy
    toJS() {
      const f = file();
      const levels = Object.assign({}, f.levels || {}, load().levels);
      // v0.9.12: rev = lúc xuất — file mới đè bố cục chỉnh trên máy của các màn có trong file (load)
      const data = { rev: new Date().toISOString().slice(0, 16).replace('T', ' '), look: this.look(), levels };
      if (Object.keys(this.tutText()).length) data.tutText = this.tutText();
      const mech = Object.assign({}, f.mech || {});
      for (const n of Object.keys(load().mech)) { if (load().mech[n] === null) delete mech[n]; else mech[n] = load().mech[n]; }
      if (Object.keys(mech).length) data.mech = mech;
      const shape = Object.assign({}, f.shape || {});
      for (const n of Object.keys(load().shape)) { if (load().shape[n] === null) delete shape[n]; else shape[n] = load().shape[n]; }
      if (Object.keys(shape).length) data.shape = shape;
      return '/* TỰ TẠO bởi công cụ "Sửa màn & hình" (js/edit-tool.js) — bố cục xe, hộp băng + góc nhìn / ánh sáng.\n' +
        ' * Chép đè file này vào js/edits-data.js của bản build. Ngày xuất: ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' */\n' +
        '(function () {\n  const BR = (window.BR = window.BR || {});\n  BR.EDITS_DATA = ' + JSON.stringify(data) + ';\n})();\n';
    },
  };

  BR.LevelEdit = LevelEdit;

  /* v0.9.9: chỉnh ở cửa sổ khác (công cụ mở ở index.html, khung iPhone mở ở iphone.html — cùng localStorage file://) → cửa sổ
   * này đọc lại và áp ngay góc nhìn / ánh sáng / bố cục (gộp các lần kéo thanh trượt, tối đa ~8 lần / giây). Bố cục xe đổi thì
   * áp từ lần vào màn sau. */
  let syncTimer = 0;
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = 0;
      local = null;
      tutCache = null;
      memo.clear();
      if (BR.Tutorial && BR.Tutorial.relang) BR.Tutorial.relang();
      const R = BR.Render;
      if (!R || !R.renderer) return;
      R.setLook(Object.assign({}, R.lookDefault, LevelEdit.look() || {}));
      const G = BR.Game;
      if (!G || !G.state) return;
      if (!G.rebuildView()) G.relayout();
      if (BR.BoardView && BR.BoardView.alignFrame) BR.BoardView.alignFrame();
    }, 120);
  });
})();
