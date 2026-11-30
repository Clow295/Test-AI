/* v0.9.181 đợt 16 (D526, người chơi: "đổi luôn bây giờ đi, để tích hợp remote config update level online"): ĐỊNH DẠNG LEVEL JSON v1 — một màn = một object JSON tự đủ,
 * giống hệt cho màn có sẵn trong app (builtin) và file online level_<n>.json (trang admin cloud save của Horus › Level online). Hợp đồng: ../review-v0.9.181/wave16/level-format.md.
 * - fromBuiltin(n): JSON của màn n từ dữ liệu sẵn có (js/pictures.js + levels.js + difficulty + js/level-pack.js) — không chép dữ liệu màn ra file nào khác.
 * - toDef(json, n): def mà game chơi (cùng dạng BR.getLevelDef + def.carts = bố cục xe dạng gói màn); toDef(fromBuiltin(n), n) chơi y hệt BR.getLevelDef(n) + gói màn
 *   (cùng genKey / xe / ô — ?autotest=levelsonline chứng minh màn 1..100).
 * - validate(json, n): true | lý do (tiếng Anh). SDK gọi cho từng màn online: một màn bị từ chối = cả bộ bị bỏ, máy giữ bộ cũ.
 * - Màn hướng dẫn (1..CONFIG.levelsOnline.lockUpTo + màn có kịch bản hướng dẫn / giới thiệu cơ chế) bị KHOÁ: luôn chơi màn có sẵn, file online của chúng bị bỏ qua.
 * - Ô (cell) trong JSON đếm từ hàng TRÊN (như picture.rows); luật game đếm từ hàng ĐÁY — đổi qua lại bằng flip (một hàm, tự nghịch đảo).
 * - Đè màn (override): js/horus.js (cổng SDK) đọc màn online đã qua validate → setOverride(n, def); BR.getLevelDef(n) trả def đó (levels.js). Không có SDK → không đè gì. */
(function () {
  const BR = (window.BR = window.BR || {});
  const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const FORMAT = 1;
  const TIERS = ['tut', 'easy', 'normal', 'hard', 'super'];
  const TOP_KEYS = new Set(['format', 'level', 'name', 'tier', 'difficulty', 'picture', 'board', 'carts', 'gen', 'info', 'note']);
  const PIC_KEYS = new Set(['w', 'h', 'colors', 'rows', 'set']);
  const BOARD_KEYS = new Set(['ices', 'blasters', 'shelves', 'voids', 'opens', 'closes', 'keys', 'planes']); // [BR playtest] + voids, opens, closes, keys (chìa), planes (ván gỗ)
  const CARTS_KEYS = new Set(['columns', 'list', 'solution', 'seed', 'failRate', 'planSlots', 'planLimit', 'genMs', 'tails']); // [BR playtest] + tails (búa cuối cột)
  const CART_KEYS = new Set(['color', 'gems', 'col', 'row', 'mystery', 'link', 'linkOrder', 'at', 'gate']); // [BR playtest] + gate
  // các khoá def KHÔNG thuộc công thức tạo màn (gen) — phần còn lại của def = Difficulty.params
  const BASE_KEYS = new Set(['id', 'number', 'salt', 'name', 'pic', 'difficulty', 'tier', 'tierName', 'hard', 'superHard', 'intro', 'hint', 'tutScript', 'carts', 'lvSig', 'online']);
  const MAX_SIDE = 64; // [BR playtest] tranh BR tới 45×56
  const MAX_COLS = 5;
  const MAX_CARTS = 200;

  const isInt = (v) => Number.isInteger(v);
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  // ô: hàng ĐÁY = 0 (luật) ⇄ hàng TRÊN = 0 (JSON); -1 / null giữ nguyên
  const flip = (i, w, h) => (i == null || i < 0 ? i : (h - 1 - Math.floor(i / w)) * w + (i % w));
  const hash = (s) => (BR.util.hashString(s) >>> 0).toString(36);
  // JSON chuẩn (khoá xếp theo chữ) — để hai file cùng nội dung mà khác thứ tự khoá vẫn cùng chữ ký
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (isObj(v)) return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  const cfg = () => (BR.CONFIG && BR.CONFIG.levelsOnline) || {};

  // số màn có sẵn trong app (= số tranh của bản build: app 100)
  function builtinCount() {
    return (BR.Pictures && BR.Pictures.count) || 0;
  }

  // Màn hướng dẫn bị khoá: 1..lockUpTo + màn có kịch bản hướng dẫn từng bước / màn giới thiệu cơ chế (Difficulty.unlock)
  function locked(n) {
    if (n >= 1 && n <= (cfg().lockUpTo || 0)) return true;
    const D = BR.Difficulty;
    if (D && D.introOf(n)) return true;
    return !!(BR.tutScriptMap && BR.tutScriptMap()[n]);
  }

  // ---------- builtin → JSON ----------
  function inPack(def) {
    const PK = BR.LEVEL_PACK;
    return !!(PK && PK.v === BR.Generator.storeVersion && PK.items && PK.items[BR.Generator.genKey(def)]);
  }

  // bố cục dạng gói màn (Generator.packLayout) → carts + board của JSON
  function fromPacked(it, w, h) {
    const f = (i) => flip(i, w, h);
    const list = it.blocks.map((a) => {
      const c = { color: a[0], gems: a[1], col: a[3], row: a[4] };
      if (a[5]) c.mystery = 1;
      if (a[6] >= 0) {
        c.link = a[6];
        c.linkOrder = a[7] || 0;
      }
      if (a[2] != null && a[2] >= 0) c.at = f(a[2]);
      return c;
    });
    const carts = {
      columns: it.columns.length,
      list,
      solution: it.solution.map((m) => (m.length === 1 ? [m[0]] : [m[0], f(m[1])])),
      seed: it.seed, failRate: it.failRate, planSlots: it.planSlots, planLimit: it.planLimit, genMs: it.genMs,
    };
    const board = {
      ices: (it.ices || []).map((a) => Object.assign({ count: a[0], cells: a[1].map(f) }, a.length > 2 ? { color: a[2] } : {})),
      blasters: (it.blasters || []).map((a) => ({ color: a[0], ammo: a[1], cells: a[2].map(f) })),
      shelves: (it.shelves || []).map((cs) => cs.slice()),
    };
    return { carts, board };
  }

  // công thức tạo màn (Difficulty.params) của def: số / chữ / đúng-sai, bỏ undefined
  function genOf(def) {
    const g = {};
    for (const k of Object.keys(def)) {
      if (BASE_KEYS.has(k) || def[k] === undefined) continue;
      g[k] = def[k];
    }
    return g;
  }

  /* JSON của màn có sẵn n. carts = đúng bố cục game chơi (gói màn + bố cục chỉnh tay nếu khớp); màn không có trong gói (bản dev > 100) → carts null
   * (game tạo lúc chơi), trừ khi o.generate (công cụ tạo sẵn — chậm ~1 s / màn). */
  function fromBuiltin(n, o) {
    if (!(n >= 1 && n <= builtinCount())) return null;
    const def = BR.builtinLevelDef(n);
    const pic = def.pic;
    const w = pic.W;
    const h = pic.H;
    const rows = [];
    for (let r = 0; r < h; r++) rows.push(pic.rows.slice(r * w, r * w + w));
    let lay = null;
    if (inPack(def) || (o && o.generate)) lay = BR.Generator.generate(def);
    const parts = lay ? fromPacked(BR.Generator.packLayout(lay), w, h) : { carts: null, board: { ices: [], blasters: [], shelves: [] } };
    const json = {
      format: FORMAT,
      level: n,
      name: pic.file || '',
      tier: def.tier,
      difficulty: def.difficulty,
      picture: Object.assign({ w, h, colors: pic.palette.slice(), rows }, pic.set ? { set: pic.set } : {}),
      board: parts.board,
      carts: parts.carts,
      gen: genOf(def),
    };
    json.info = infoOf(json, n);
    return json;
  }

  // phần chỉ đọc (game bỏ qua): hướng dẫn, cơ chế, số đếm
  function infoOf(json, n) {
    const D = BR.Difficulty;
    const intro = D && D.introOf(n);
    const s = summary(json);
    return {
      locked: locked(n),
      tutorial: (BR.tutScriptMap && BR.tutScriptMap()[n]) || null,
      intro: intro ? intro.key : null,
      mechanics: s.mechanics,
      carts: s.carts,
      gems: s.gems,
      app: (BR.CONFIG && BR.CONFIG.version) || '',
    };
  }

  // ---------- JSON → def ----------
  const picMemo = new WeakMap();
  function picOf(json, n) {
    if (picMemo.has(json)) return picMemo.get(json);
    const P = json.picture;
    const W = P.w;
    const H = P.h;
    const palette = P.colors.slice();
    const rows = P.rows.join('');
    const colors = new Int8Array(W * H);
    for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) colors[(H - 1 - r) * W + x] = ALPHA.indexOf(rows[r * W + x]);
    const FP = (BR.Pictures && BR.Pictures.fullPalette) || [];
    const names = palette.map((hx) => {
      const g = FP.find((p) => p.hex === String(hx).toLowerCase());
      return g ? g.name : null;
    });
    const pic = { n, file: json.name || '', flag: '', set: P.set || '', W, H, palette, paletteNames: names, colors, rows, srcPalette: palette, own: names.filter((x) => !x).length, pad: null, fromJson: true };
    picMemo.set(json, pic);
    return pic;
  }

  // carts + board của JSON → bố cục dạng gói màn (Generator.packLayout; ô đếm từ hàng đáy). solution thiếu → [] (toDef giải lại)
  function toPacked(json) {
    const w = json.picture.w;
    const h = json.picture.h;
    const f = (i) => flip(i, w, h);
    const C = json.carts;
    const B = json.board || {};
    const list = C.list;
    const ncol = C.columns || 0;
    const columns = [];
    for (let j = 0; j < ncol; j++) columns.push([]);
    list.forEach((c, id) => {
      if (c.col >= 0) columns[c.col][c.row] = id;
    });
    const it = {
      seed: C.seed != null ? C.seed : BR.util.hashString(canon(list)) >>> 0,
      failRate: C.failRate != null ? C.failRate : null,
      planSlots: C.planSlots != null ? C.planSlots : null,
      planLimit: C.planLimit != null ? C.planLimit : 0,
      genMs: C.genMs != null ? C.genMs : 0,
      columns,
      ices: (B.ices || []).map((ic) => (ic.color == null ? [ic.count, ic.cells.map(f)] : [ic.count, ic.cells.map(f), ic.color])),
      blasters: (B.blasters || []).map((bl) => [bl.color, bl.ammo, bl.cells.map(f)]),
      blocks: list.map((c) => [c.color, c.gems, c.at != null && c.at >= 0 ? f(c.at) : null, c.col, c.row, c.mystery ? 1 : 0, c.link != null && c.link >= 0 ? c.link : -1, c.linkOrder || 0].concat(c.gate ? [c.gate] : [])), // [BR playtest] + gate
      solution: Array.isArray(C.solution) ? C.solution.map((m) => (m.length === 1 ? [m[0]] : [m[0], m[1] == null || m[1] < 0 ? -1 : f(m[1])])) : [],
    };
    if (B.shelves && B.shelves.length) it.shelves = B.shelves.map((s) => s.slice());
    if (B.voids && B.voids.length) it.voids = B.voids.map(f); // [BR playtest]
    if (B.opens && B.opens.length) it.opens = B.opens.map(f); // [BR playtest]
    if (B.closes && B.closes.length) it.closes = B.closes.map(f); // [BR playtest]
    if (B.keys && B.keys.length) it.keys = B.keys.map((cs) => cs.map(f)); // [BR playtest] chìa
    if (B.planes && B.planes.length) it.planes = B.planes.map((p) => ({ hits: p.hits, cells: p.cells.map(f) })); // [BR playtest] ván gỗ
    if (C.tails) it.tails = C.tails; // [BR playtest] búa cuối cột
    return it;
  }

  // chơi thử lời giải theo đúng luật → thắng?
  function replay(lay) {
    const R = BR.Rules;
    if (!lay.solution || !lay.solution.length) return false;
    const st = R.createState(lay);
    for (const m of lay.solution) {
      if (st.status !== 'playing') break;
      if (!R.play(st, m.id, m.park ? { park: true } : { at: m.at })) return false;
    }
    return st.status === 'won';
  }
  // tìm lời giải: theo thứ tự xe (Rules.solve), không được thì bot "giỏi" (như level-edit.js)
  function solve(lay) {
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

  // Màn online khác màn có sẵn cùng số? (cùng nội dung chơi → cùng khoá màn genKey — bản lưu ván dở, bộ nhớ màn còn dùng được)
  const sameMemo = new WeakMap();
  function sameAsBuiltin(json, n) {
    if (sameMemo.has(json)) return sameMemo.get(json);
    let same = false;
    try {
      const b = n >= 1 && n <= builtinCount() ? fromBuiltin(n) : null;
      same = !!b && playHash(b) === playHash(json);
    } catch (e) {
      same = false;
    }
    sameMemo.set(json, same);
    return same;
  }

  /* def mà game chơi từ JSON. Nội dung khác màn có sẵn → salt thêm '~j<hash>' (khoá màn riêng: bộ nhớ màn / bản lưu ván dở
   * / bố cục chỉnh tay của màn có sẵn không áp nhầm). */
  const defMemo = new WeakMap();
  function toDef(json, n) {
    const memo = defMemo.get(json);
    if (memo && memo.n === n) return memo.def;
    const D = BR.Difficulty;
    const pic = picOf(json, n);
    const tut = json.tier === 'tut';
    const tierObj = tut ? D.TUT : D.tiers().find((t) => t.key === json.tier) || D.tier(json.difficulty);
    const intro = D.introOf(n);
    const introKey = intro ? intro.key : null;
    const gen = isObj(json.gen) ? json.gen : D.params(n, json.difficulty, pic);
    const h = playHash(json);
    const salt = BR.LevelParts.salt(n, pic, json.difficulty, tut, introKey) + (sameAsBuiltin(json, n) ? '' : '~j' + h);
    const def = Object.assign(
      {
        id: 'P' + n, number: n, salt, name: pic.file, pic, difficulty: json.difficulty,
        tier: tierObj.key, tierName: tierObj.name, hard: tierObj.key === 'hard' || tierObj.key === 'super', superHard: tierObj.key === 'super',
        intro: introKey, hint: BR.LevelParts.hint(n), tutScript: introKey || (BR.tutScriptMap ? BR.tutScriptMap()[n] : null) || null,
      },
      gen
    );
    if (json.carts) {
      const it = toPacked(json);
      if (!it.solution.length || !replay(BR.Generator.unpackLayout(it, def, pic))) {
        const sol = solve(BR.Generator.unpackLayout(Object.assign({}, it, { solution: [] }), def, pic));
        it.solution = sol ? sol.moves.map((m) => (m.park ? [m.id] : [m.id, m.at == null ? -1 : m.at])) : [];
        if (sol) it.planSlots = sol.maxSlots;
      }
      def.carts = it;
    }
    def.lvSig = h; // (chữ ký nội dung — main.js so màn dựng sẵn sau Home với màn hiện hành)
    defMemo.set(json, { n, def });
    return def;
  }

  // bố cục (layout) của def có carts — Generator.generateBase gọi (một bố cục cho mỗi bộ xe, dùng chung như màn trong gói)
  const layMemo = new WeakMap();
  function layoutOf(def) {
    if (layMemo.has(def.carts)) return layMemo.get(def.carts);
    const lay = BR.Generator.unpackLayout(def.carts, def, BR.Generator.parseArt(def.pic));
    lay.fromJson = true;
    layMemo.set(def.carts, lay);
    return lay;
  }

  // ---------- kiểm tra ----------
  function problems(json, n) {
    const out = [];
    const bad = (s) => out.push(s);
    if (!isObj(json)) return ['not a level object'];
    for (const k of Object.keys(json)) if (!TOP_KEYS.has(k) && k[0] !== '_') bad('unknown key "' + k + '"');
    const fmt = json.format == null ? 1 : json.format;
    if (!isInt(fmt) || fmt < 1) bad('format must be an integer ≥ 1');
    else if (fmt > FORMAT) bad('format ' + fmt + ' needs a newer app (this app reads ' + FORMAT + ')');
    if (json.name != null && typeof json.name !== 'string') bad('name must be text');
    if (TIERS.indexOf(json.tier) < 0) bad('tier must be one of ' + TIERS.join(', '));
    if (typeof json.difficulty !== 'number' || !(json.difficulty >= 0 && json.difficulty <= 100)) bad('difficulty must be a number 0..100');
    // tranh
    const P = json.picture;
    let w = 0;
    let h = 0;
    let ncol = 0;
    const tiles = [];
    if (!isObj(P)) bad('picture missing');
    else {
      for (const k of Object.keys(P)) if (!PIC_KEYS.has(k)) bad('picture: unknown key "' + k + '"');
      w = P.w;
      h = P.h;
      if (!isInt(w) || !isInt(h) || w < 1 || h < 1 || w > MAX_SIDE || h > MAX_SIDE) bad('picture w / h must be integers 1..' + MAX_SIDE);
      if (!Array.isArray(P.colors) || !P.colors.length || P.colors.length > ALPHA.length) bad('picture.colors: 1..' + ALPHA.length + ' colours');
      else {
        ncol = P.colors.length;
        P.colors.forEach((c, i) => { if (typeof c !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(c)) bad('picture.colors[' + i + '] must be "#rrggbb"'); });
      }
      if (P.set != null && typeof P.set !== 'string') bad('picture.set must be text');
      if (!Array.isArray(P.rows) || P.rows.length !== h) bad('picture.rows must have h (' + h + ') rows');
      else if (isInt(w) && ncol) {
        for (let c = 0; c < ncol; c++) tiles[c] = 0;
        P.rows.forEach((r, i) => {
          if (typeof r !== 'string' || r.length !== w) return bad('picture.rows[' + i + '] must have w (' + w + ') letters');
          for (const ch of r) {
            const k = ALPHA.indexOf(ch);
            if (k < 0 || k >= ncol) return bad('picture.rows[' + i + ']: letter "' + ch + '" is not a colour');
            tiles[k]++;
          }
        });
      }
    }
    if (out.length) return out;
    const N = w * h;
    const cellsOk = (a, what) => {
      if (!Array.isArray(a) || !a.length) return bad(what + ': cells must be a non-empty list');
      const seen = new Set();
      for (const i of a) {
        if (!isInt(i) || i < 0 || i >= N) return bad(what + ': cell ' + i + ' is outside the board');
        if (seen.has(i)) return bad(what + ': cell ' + i + ' twice');
        seen.add(i);
      }
    };
    // bảng (cơ chế đặt trên tranh)
    const B = json.board == null ? {} : json.board;
    const blastColors = new Set();
    if (!isObj(B)) bad('board must be an object');
    else {
      for (const k of Object.keys(B)) if (!BOARD_KEYS.has(k)) bad('board: unknown mechanic "' + k + '"');
      for (const k of ['ices', 'blasters', 'shelves']) if (B[k] != null && !Array.isArray(B[k])) bad('board.' + k + ' must be a list');
      (Array.isArray(B.ices) ? B.ices : []).forEach((ic, i) => {
        const what = 'board.ices[' + i + ']';
        if (!isObj(ic)) return bad(what + ' must be an object');
        for (const k of Object.keys(ic)) if (k !== 'count' && k !== 'cells' && k !== 'color') bad(what + ': unknown key "' + k + '"');
        if (!isInt(ic.count) || ic.count < 1) bad(what + ': count must be ≥ 1');
        if (ic.color != null && (!isInt(ic.color) || ic.color < 0 || ic.color >= ncol)) bad(what + ': lock colour ' + ic.color + ' is not a picture colour');
        cellsOk(ic.cells, what);
      });
      (Array.isArray(B.blasters) ? B.blasters : []).forEach((bl, i) => {
        const what = 'board.blasters[' + i + ']';
        if (!isObj(bl)) return bad(what + ' must be an object');
        for (const k of Object.keys(bl)) if (k !== 'color' && k !== 'ammo' && k !== 'cells') bad(what + ': unknown key "' + k + '"');
        if (!isInt(bl.color) || bl.color < 0 || bl.color >= ncol) bad(what + ': colour ' + bl.color + ' is not a picture colour');
        else blastColors.add(bl.color);
        if (!isInt(bl.ammo) || bl.ammo < 1) bad(what + ': ammo must be ≥ 1');
        cellsOk(bl.cells, what);
      });
    }
    // xe
    const C = json.carts;
    if (C == null) bad('carts missing (online levels must carry baked carts — bake the level with the level tool)');
    else if (!isObj(C)) bad('carts must be an object');
    else {
      for (const k of Object.keys(C)) if (!CARTS_KEYS.has(k)) bad('carts: unknown key "' + k + '"');
      const cols = C.columns;
      if (!isInt(cols) || cols < 1 || cols > MAX_COLS) bad('carts.columns must be 1..' + MAX_COLS);
      const L = C.list;
      if (!Array.isArray(L) || !L.length || L.length > MAX_CARTS) bad('carts.list: 1..' + MAX_CARTS + ' carts');
      else if (isInt(cols)) {
        const spot = new Map();
        const parked = new Set();
        const gems = new Array(ncol).fill(0);
        const slots = (BR.CONFIG && BR.CONFIG.maxSlots) || 5;
        L.forEach((c, id) => {
          const what = 'cart ' + id;
          if (!isObj(c)) return bad(what + ' must be an object');
          for (const k of Object.keys(c)) if (!CART_KEYS.has(k)) bad(what + ': unknown key "' + k + '"');
          if (!isInt(c.color) || c.color < 0 || c.color >= ncol) bad(what + ': colour ' + c.color + ' is not a picture colour');
          else if (isInt(c.gems)) gems[c.color] += c.gems;
          if (!isInt(c.gems) || c.gems < 1 || c.gems > N + 999) bad(what + ': gems must be ≥ 1');
          if (!isInt(c.row) || c.row < 0) bad(what + ': row must be ≥ 0');
          if (!isInt(c.col) || c.col < -1 || c.col >= cols) bad(what + ': col must be -1..' + (cols - 1));
          else if (c.col === -1) {
            if (isInt(c.row) && (c.row >= slots || parked.has(c.row))) bad(what + ': parked slot ' + c.row + ' is taken or does not exist');
            parked.add(c.row);
          } else if (isInt(c.row)) {
            const key = c.col + ':' + c.row;
            if (spot.has(key)) bad(what + ': same spot as cart ' + spot.get(key) + ' (col ' + c.col + ', row ' + c.row + ')');
            spot.set(key, id);
          }
          if (c.mystery != null && [0, 1, true, false].indexOf(c.mystery) < 0) bad(what + ': mystery must be 0 or 1');
          if (c.mystery && c.row === 0 && c.col >= 0) bad(what + ': a mystery cart cannot be at the front (row 0)');
          if (c.linkOrder != null && c.linkOrder !== 0 && c.linkOrder !== 1) bad(what + ': linkOrder must be 0 or 1');
          if (c.at != null && (!isInt(c.at) || c.at < -1 || c.at >= N)) bad(what + ': at must be a cell of the board');
          if (c.link != null && c.link !== -1) {
            const p = isInt(c.link) ? L[c.link] : null;
            if (!p || c.link === id || p.link !== id) bad(what + ': link must name a partner cart that links back');
            else if (c.col < 0 || p.col < 0 || !(Math.abs(c.col - p.col) === 1 || (c.col === p.col && Math.abs(c.row - p.row) === 1))) bad(what + ': linked carts must be in neighbouring columns or one behind the other');
          }
        });
        for (let j = 0; j < cols; j++) {
          let k = 0;
          while (spot.has(j + ':' + k)) k++;
          if (!k) bad('column ' + j + ' is empty');
          for (const key of spot.keys()) if (+key.split(':')[0] === j && +key.split(':')[1] >= k) { bad('column ' + j + ' has a gap at row ' + k); break; }
        }
        // tổng gem mỗi màu = số ô màu đó (màu có máy hút: xe chở thêm đạn + ô dưới máy — kiểm bằng lời giải)
        for (let c = 0; c < ncol; c++) {
          if (blastColors.has(c)) continue;
          if (gems[c] !== tiles[c]) bad('colour ' + c + ' (' + P.colors[c] + '): carts carry ' + gems[c] + ' gems but the picture has ' + tiles[c] + ' cells');
        }
        if (C.solution != null && (!Array.isArray(C.solution) || C.solution.some((m) => !Array.isArray(m) || !m.length || m.length > 2 || !isInt(m[0]) || m[0] < 0 || m[0] >= L.length || (m.length === 2 && !(isInt(m[1]) && m[1] >= -1 && m[1] < N))))) bad('carts.solution must be a list of [cart] or [cart, cell]');
        for (const k of ['seed', 'failRate', 'planSlots', 'planLimit', 'genMs']) if (C[k] != null && typeof C[k] !== 'number') bad('carts.' + k + ' must be a number');
      }
      (B && Array.isArray(B.shelves) ? B.shelves : []).forEach((s, i) => {
        if (!Array.isArray(s) || !s.length || s.some((j) => !isInt(j) || j < 0 || j >= (C.columns || 0))) bad('board.shelves[' + i + '] must list cart columns');
      });
    }
    if (json.gen != null) {
      if (!isObj(json.gen)) bad('gen must be an object');
      else for (const k of Object.keys(json.gen)) {
        const v = json.gen[k];
        if (!(typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)) || v === null)) bad('gen.' + k + ' must be a number, text or true/false');
      }
    }
    if (out.length) return out;
    // chơi được: lời giải (hoặc bộ giải của game) thắng theo đúng luật
    try {
      const def = toDef(json, n);
      if (!def.carts || !def.carts.solution.length) bad('the level cannot be won (no solution found)');
      else if (!replay(layoutOf(def))) bad('the level cannot be won (solution fails)');
    } catch (e) {
      bad('the level cannot be built: ' + (e && e.message));
    }
    return out;
  }

  // SDK: false (lý do) → cả bộ bị bỏ. Màn khoá (hướng dẫn) chỉ cần là object — file của nó bị bỏ qua, luôn chơi màn có sẵn.
  function validate(json, n) {
    if (locked(n)) return isObj(json) ? true : 'not a level object';
    const p = problems(json, n);
    return p.length ? p[0] : true;
  }

  // ---------- tiện ích ----------
  function playHash(json) {
    const B = json.board || {};
    return hash(canon({
      format: json.format == null ? 1 : json.format, tier: json.tier, difficulty: json.difficulty, picture: json.picture,
      board: Object.assign({ ices: B.ices || [], blasters: B.blasters || [], shelves: B.shelves || [] }, B.voids && B.voids.length ? { voids: B.voids } : {}, B.opens && B.opens.length ? { opens: B.opens } : {}, B.closes && B.closes.length ? { closes: B.closes } : {}, B.keys && B.keys.length ? { keys: B.keys } : {}, B.planes && B.planes.length ? { planes: B.planes } : {}), carts: json.carts || null, gen: json.gen || null, // [BR playtest] voids, opens, closes, keys, planes
    }));
  }
  const same = (a, b) => playHash(a) === playHash(b);

  function summary(json) {
    const P = json.picture || {};
    const C = json.carts || null;
    const B = json.board || {};
    const L = (C && C.list) || [];
    const ices = (B.ices || []).filter((i) => i.color == null).length;
    const locks = (B.ices || []).filter((i) => i.color != null).length;
    const blasters = (B.blasters || []).length;
    const shelves = (B.shelves || []).length;
    const mystery = L.filter((c) => c.mystery).length;
    const links = L.filter((c) => c.link != null && c.link >= 0).length / 2;
    const mechanics = [];
    if (mystery) mechanics.push('mystery');
    if (links) mechanics.push('link');
    if (ices) mechanics.push('ice');
    if (locks) mechanics.push('lock');
    if (blasters) mechanics.push('blaster');
    if (shelves) mechanics.push('shelf');
    return {
      w: P.w, h: P.h, colors: (P.colors || []).length, cells: (P.w || 0) * (P.h || 0), carts: L.length, gems: L.reduce((a, c) => a + (c.gems || 0), 0),
      columns: C ? C.columns : null, mechanics, mystery, links, ices, locks, blasters, shelves, tier: json.tier, difficulty: json.difficulty,
    };
  }

  // ---------- màn đè (bộ online đang dùng) ----------
  const over = new Map(); // số màn → def
  function setOverride(n, def) {
    if (locked(n)) return false;
    over.set(n, def);
    return true;
  }
  function clearOverrides() {
    over.clear();
  }
  function override(n) {
    const d = over.get(n);
    return d ? Object.assign({}, d) : null;
  }
  function overridePic(n) {
    const d = over.get(n);
    return d ? d.pic : null;
  }

  BR.LevelJson = {
    FORMAT, ALPHA, TIERS, builtinCount, locked, fromBuiltin, toDef, layoutOf, validate, problems, playHash, same, summary, canon,
    toTop: flip, fromTop: flip, replay, setOverride, clearOverrides, override, overridePic, overrides: () => over.size,
  };
})();
