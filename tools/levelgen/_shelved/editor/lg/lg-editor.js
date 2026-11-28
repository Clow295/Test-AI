/* Crystal Fill Level Editor — bảng điều khiển cạnh màn chơi THẬT (cùng trang game, cùng luật, cùng hình).
 * Khu TRÊN: nhập tranh 2D → mảng màu + độ phức tạp → gắn vào bàn.  Khu DƯỚI: sinh thứ tự xe, sửa tay, auto-swap theo tiến trình.
 * Phụ thuộc: window.BR (game), window.LGLib (gói module Node), window.LGImage, server /api/*. */
(function () {
  'use strict';
  const BR = window.BR, L = window.LGLib, IMG = window.LGImage;
  const C = L.custom, SW = L.swap;
  const PANEL_W = 430;
  const N = C.CUSTOM_N;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (v) => (v == null ? '–' : (v * 100).toFixed(1) + '%');

  const S = {
    imgEl: null, imgName: '',
    imgOpts: { gridW: 24, maxColors: 8, minRegion: 2, despeckle: true, diag: !!(BR.CONFIG && BR.CONFIG.diagonal) },
    ana: null, // {pic, stats, complexity}
    custom: { name: 'custom', difficulty: 50, pic: null, params: {}, rev: 0 },
    genome: null,
    swap: { enabled: false, at: 0.6, count: 4, visibleRows: 3, mustSolve: true, nodes: 1500, tries: 24, playouts: 4, seed: 1 },
    sel: [], undo: [], layout: null, pairs: [], busy: false, logs: [],
  };

  /* ---------- tiện ích ---------- */
  const log = (m) => { S.logs.unshift(new Date().toLocaleTimeString() + '  ' + m); S.logs.length = Math.min(S.logs.length, 40); const el = $('#lg-log'); if (el) el.textContent = S.logs.join('\n'); };
  const status = (cls, html) => { const el = $('#lg-status'); if (el) { el.className = 'status ' + cls; el.innerHTML = html; } };
  const later = (fn) => new Promise((res) => setTimeout(() => res(fn()), 30));
  const plain = (c) => JSON.parse(JSON.stringify(c, (k, v) => (k === '_pic' || k === '_picKey' ? undefined : v)));
  function specOf(pic) { // pic game (y = 0 đáy) → {W,H,palette,rows[r][x] hàng TRÊN trước}
    const rows = [];
    for (let r = 0; r < pic.H; r++) { const row = []; for (let x = 0; x < pic.W; x++) row.push(pic.colors[(pic.H - 1 - r) * pic.W + x]); rows.push(row); }
    return { W: pic.W, H: pic.H, palette: pic.palette.slice(), rows };
  }
  const colorHex = (c) => (S.custom.pic ? S.custom.pic.palette[c] : '#888');

  /* ---------- Khu TRÊN: tranh ---------- */
  function setAnalysis(ana, name) {
    let pic = ana.pic;
    if (pic.W > pic.H) { pic = IMG.padSquare(pic); }
    pic = IMG.fit(pic, 32, 32);
    const st = IMG.stats(pic, { diag: S.imgOpts.diag });
    S.ana = { pic, stats: st, complexity: IMG.complexity(st, pic.W, pic.H) };
    S.custom.pic = specOf(pic);
    S.custom.name = name || S.custom.name;
    S.custom._pic = null;
    renderTop();
  }
  function reanalyze() {
    if (!S.imgEl) return;
    try { setAnalysis(IMG.fromImageElement(S.imgEl, S.imgOpts), S.imgName); }
    catch (e) { status('bad', 'Đọc ảnh lỗi: ' + esc(e.message)); }
  }
  function loadImageFile(file) {
    if (!file || !/^image\//.test(file.type)) return status('bad', 'Không phải file ảnh.');
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { S.imgEl = im; S.imgName = file.name.replace(/\.\w+$/, ''); reanalyze(); log('Nạp ảnh ' + file.name + ' (' + im.naturalWidth + '×' + im.naturalHeight + ')'); };
    im.onerror = () => status('bad', 'Không đọc được ảnh.');
    im.src = url;
  }
  function loadGamePic(n) {
    const p = BR.Pictures.get(n);
    if (!p) return status('bad', 'Không có tranh #' + n);
    S.imgEl = null;
    const st = IMG.stats(p, { diag: S.imgOpts.diag });
    setAnalysis({ pic: p, stats: st, complexity: IMG.complexity(st, p.W, p.H) }, 'pic' + n);
    log('Nạp tranh có sẵn #' + n + ' (' + p.W + '×' + p.H + ')');
  }

  function renderTop() {
    const a = S.ana, el = $('#lg-top');
    if (!el) return;
    const o = S.imgOpts;
    const imgCtl = S.imgEl ? `
      <div class="sl"><span>Lưới rộng <b>${o.gridW}</b></span><input type="range" data-img="gridW" min="8" max="32" step="1" value="${o.gridW}"></div>
      <div class="sl"><span>Số màu tối đa <b>${o.maxColors}</b></span><input type="range" data-img="maxColors" min="2" max="14" step="1" value="${o.maxColors}"></div>
      <div class="sl"><span>Gộp vùng vụn ≤ <b>${o.minRegion}</b> ô</span><input type="range" data-img="minRegion" min="0" max="8" step="1" value="${o.minRegion}"></div>
      <div class="row"><label><input type="checkbox" data-img="despeckle" ${o.despeckle ? 'checked' : ''}> gộp vùng vụn</label><label><input type="checkbox" data-img="diag" ${o.diag ? 'checked' : ''}> tính ô chéo</label></div>`
      : '<div class="hint">Chọn / thả / dán (Ctrl+V) một ảnh để chỉnh lưới và số màu. Tranh có sẵn của game: dùng ô số bên trên.</div>';
    let body = '';
    if (a) {
      const s = a.stats, cx = a.complexity;
      body = `<canvas class="prev" id="lg-prev"></canvas>
      <div class="stat"><div><b>${a.pic.W}×${a.pic.H}</b>cỡ</div><div><b>${s.cells}</b>ô</div><div><b>${s.colors}</b>màu</div><div><b>${s.regions}</b>vùng</div></div>
      <div class="stat"><div><b>${s.singles}</b>vùng 1 ô</div><div><b>${cx.score}</b>phức tạp</div><div><b>${esc(cx.label)}</b>mức</div><div><b>~${cx.suggestCarts}</b>xe gợi ý</div></div>
      <div class="pal" id="lg-pal"></div>
      <ul class="notes">${cx.notes.map((n) => '<li>' + esc(n) + '</li>').join('')}</ul>`;
    }
    const d = S.custom.difficulty;
    el.innerHTML = `
      <div class="drop" id="lg-drop">Thả ảnh vào đây · <button data-act="pick">Chọn file…</button> · hoặc dán Ctrl+V</div>
      <input type="file" id="lg-file" accept="image/*" hidden>
      <div class="row">Tranh có sẵn #<input type="number" id="lg-picn" min="1" max="1000" value="150"> <button data-act="gamepic">Nạp</button></div>
      ${imgCtl}${body}
      <hr>
      <div class="sl"><span>Độ khó mục tiêu <b id="lg-dv">${d}</b> <i>${esc((BR.Difficulty.tier(d) || {}).name || '')}</i></span><input type="range" id="lg-diff" min="0" max="100" step="1" value="${d}"></div>
      <div class="row"><button data-act="usesuggest" ${a ? '' : 'disabled'}>Dùng độ khó gợi ý${a ? ' (' + a.complexity.suggestDifficulty + ')' : ''}</button></div>`;
    if (a) {
      const cv = $('#lg-prev');
      IMG.drawPreview(cv, a.pic, Math.max(2, Math.min(12, Math.floor(380 / Math.max(a.pic.W, a.pic.H)))));
      const cnt = new Array(a.pic.palette.length).fill(0);
      a.pic.colors.forEach((c) => cnt[c]++);
      $('#lg-pal').innerHTML = a.pic.palette.map((h, i) => `<i style="background:${h}" title="${h}">${cnt[i]}</i>`).join('');
    }
  }

  /* ---------- Dựng / chơi ---------- */
  function paramsUI() {
    const keys = C.PARAM_KEYS, p = S.custom.params;
    let def = null;
    try { def = S.custom.pic ? C.makeDef(BR, S.custom) : null; } catch (e) { /* chưa có tranh */ }
    return keys.map((k) => `<label>${k} <input type="number" step="any" data-param="${k}" value="${p[k] == null ? '' : p[k]}" placeholder="${def && def[k] != null ? (+def[k]).toFixed(def[k] % 1 ? 2 : 0) : ''}"></label>`).join('');
  }

  function installAndPlay() {
    const def = C.install(BR, S.custom);
    applySwapRuntime();
    if (BR.Game.dropProgress) BR.Game.dropProgress(true);
    BR.Game.play(N);
    S.layout = BR.Generator.generate(def);
    S.pairs = [];
    S.sel = [];
    renderBottom();
    return def;
  }
  function applySwapRuntime() {
    SW.installHook(BR);
    BR.__lgSwapCfg = S.swap.enabled ? Object.assign({}, S.swap) : null;
    BR.__lgSwapLog = (r, st) => {
      S.lastSwap = r;
      log(`SWAP @${(SW.progress(st) * 100).toFixed(0)}%: ${r.pairs.length} cặp · áp lực ${r.pressBefore} → ${r.pressAfter}` + (r.solved === false ? ' · ⚠ không chứng minh được lời giải' : ''));
      renderSwapInfo(r, st);
    };
  }

  function validate(layout) {
    const def = BR.getLevelDef(N);
    const errs = L.invariants.checkLayout(BR, layout, def).errs;
    const sv = BR.Rules.solve(layout);
    return { errs, solve: sv };
  }
  function showValidation(extra) {
    const lay = S.layout;
    if (!lay) return;
    const v = validate(lay);
    const ok = !v.errs.length && v.solve.ok;
    const w = BR.Rules.usableSlots(lay.slotCount);
    status(ok ? 'ok' : 'bad', `${ok ? '✅ Hợp lệ' : '⚠ Có vấn đề'} · xe ${lay.blocks.length} · cột ${lay.columns.length} · ô chờ ${lay.slotCount} (dùng ${w})\n` +
      `giải được: ${v.solve.ok ? 'có (cất ' + v.solve.parks + ' lần, tối đa ' + v.solve.maxSlotsUsed + ' ô)' : 'KHÔNG theo thứ tự gốc: ' + esc(v.solve.reason || '')}` +
      (v.errs.length ? '\nlỗi bố cục: ' + esc(v.errs.slice(0, 3).join('; ')) : '') + (extra ? '\n' + extra : ''));
  }

  async function doBuild(newSeed) {
    if (!S.custom.pic) return status('bad', 'Chưa có tranh.');
    if (S.busy) return; S.busy = true;
    status('busy', 'Đang sinh thứ tự xe…');
    await later(() => {});
    try {
      S.custom.rev++; S.custom.packed = null; S.custom._pic = null;
      const seed = newSeed != null ? newSeed >>> 0 : S.genome && S.genome.seed != null && !S.reseed ? S.genome.seed : C.hash('seed' + S.custom.rev + Date.now());
      const t0 = performance.now();
      const b = C.buildFor(BR, S.custom, { seed, mods: (S.genome && S.genome.mods) || L.mutate.neutral() });
      if (b.reject) { status('bad', 'Không dựng được: ' + esc(b.reject)); return; }
      S.genome = b.genome;
      S.custom.packed = C.packOf(BR, b.layout);
      installAndPlay();
      log(`Dựng seed ${seed} trong ${Math.round(performance.now() - t0)} ms`);
      showValidation();
    } catch (e) { status('bad', 'Lỗi dựng: ' + esc(e.stack || e.message)); console.error(e); }
    finally { S.busy = false; S.reseed = false; }
  }

  async function doTune() {
    if (!S.custom.pic) return status('bad', 'Chưa có tranh.');
    if (S.busy) return; S.busy = true;
    status('busy', 'Tự dò tới độ khó ' + S.custom.difficulty + ' trên server (nhiều biến thể song song, có thể 1–5 phút)…');
    const t0 = performance.now();
    try {
      S.custom.rev++; S.custom.packed = null; S.custom._pic = null;
      const r = await fetch('/api/gen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ custom: plain(S.custom), opts: {} }) }).then((x) => x.json());
      if (r.error) throw new Error(r.error);
      S.custom.packed = r.packed; S.genome = r.report.genome || null;
      installAndPlay();
      const f = r.report.final || {};
      log(`Tự dò xong ${Math.round(r.ms / 1000)} s · thua ẩu ${pct(f.casual)} · người ${pct(f.human)} · giỏi ${pct(f.smart)} · loss ${f.loss}`);
      showValidation(`đo bot: ẩu ${pct(f.casual)} · người ${pct(f.human)} · giỏi ${pct(f.smart)} (đích ẩu ${pct(r.report.target.casual)} · người ${pct(r.report.target.human)})`);
    } catch (e) { status('bad', 'Tự dò lỗi: ' + esc(e.message)); }
    finally { S.busy = false; log('Tự dò: ' + Math.round((performance.now() - t0) / 1000) + ' s'); }
  }

  async function doEval() {
    if (!S.custom.packed) return status('bad', 'Chưa có màn để đo.');
    if (S.busy) return; S.busy = true;
    status('busy', 'Đo bot trên server (không swap rồi có swap)…');
    try {
      const kinds = { casual: { n: 60 }, human: { n: 60 }, smart: { n: 30 } };
      const post = (swap) => fetch('/api/eval', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ custom: plain(S.custom), kinds, swap }) }).then((x) => x.json());
      const a = await post(null);
      if (a.error) throw new Error(a.error);
      let b = null;
      if (S.swap.enabled) { b = await post(Object.assign({}, S.swap)); if (b.error) throw new Error(b.error); }
      const row = (n, r) => `<tr><td>${n}</td><td>${pct(r.ev.casual.fail)}</td><td>${pct(r.ev.human.fail)}</td><td>${r.ev.smart ? pct(r.ev.smart.fail) : '–'}</td></tr>`;
      status('ok', `Đo bot (tỉ lệ THUA)<table><tr><th></th><th>ẩu</th><th>người</th><th>giỏi</th></tr>${row('không swap', a)}${b ? row('có swap', b) : ''}</table>`);
      log('Đo bot xong: ẩu ' + pct(a.ev.casual.fail) + (b ? ' → ' + pct(b.ev.casual.fail) : ''));
    } catch (e) { status('bad', 'Đo lỗi: ' + esc(e.message)); }
    finally { S.busy = false; }
  }

  /* ---------- Khu DƯỚI: dải xe ---------- */
  function renderBottom() {
    const el = $('#lg-strip'); if (!el) return;
    const lay = S.layout;
    if (!lay) { el.innerHTML = '<div class="hint">Chưa có màn. Bấm "Sinh & chơi".</div>'; return; }
    const vr = S.swap.visibleRows;
    const pairSet = new Map();
    S.pairs.forEach((p, i) => { pairSet.set(p[0], i + 1); pairSet.set(p[1], i + 1); });
    el.style.gridTemplateColumns = `repeat(${lay.columns.length},1fr)`;
    el.innerHTML = lay.columns.map((col, j) => `<div class="lane"><div class="hd">cột ${j + 1} (${col.length})</div>` + col.map((id, idx) => {
      const b = lay.blocks[id];
      const hid = idx >= vr || (b.mystery && idx > 0);
      const flags = (b.mystery ? '?' : '') + (b.link != null ? '⛓' : '') + (lay.shelves && lay.shelves.some((s) => s.cols.includes(j)) ? '▤' : '');
      return `<div class="chip ${hid ? 'hid' : ''} ${idx === 0 ? 'front' : ''} ${S.sel.includes(id) ? 'sel' : ''} ${pairSet.has(id) ? 'pair' : ''}" data-id="${id}" style="background:${colorHex(b.color)}" title="xe #${id} · màu ${b.color} · ${b.count} gem · hàng ${idx + 1}${hid ? ' (ẩn)' : ''}">${b.count}${flags ? '<small>' + flags + '</small>' : ''}</div>`;
    }).join('') + '</div>').join('');
    const sb = $('#lg-swapbtn'); if (sb) sb.disabled = S.sel.length !== 2;
    const ub = $('#lg-undobtn'); if (ub) ub.disabled = !S.undo.length;
  }

  function applyPacked(mut, note) { // sửa packed → cắm lại → dựng lại màn
    const p = S.custom.packed; if (!p) return;
    S.undo.push(JSON.stringify(p)); if (S.undo.length > 50) S.undo.shift();
    mut(p);
    S.custom.rev++; S.custom._pic = null;
    installAndPlay();
    // lời giải cũ có thể không còn đúng: tính lại nếu được
    const sv = BR.Rules.solve(S.layout);
    if (sv.ok) { S.layout.solution = sv.moves; S.custom.packed.solution = C.packOf(BR, S.layout).solution; }
    showValidation(note);
  }
  function swapSelected() {
    if (S.sel.length !== 2) return;
    const [a, b] = S.sel;
    const lay = S.layout;
    if (lay.blocks[a].link != null || lay.blocks[b].link != null) return status('bad', 'Không hoán đổi xe có xích.');
    applyPacked((p) => {
      const A = p.blocks[a], B = p.blocks[b];
      [A[0], B[0]] = [B[0], A[0]]; [A[1], B[1]] = [B[1], A[1]];
    }, `đã hoán đổi xe #${a} ↔ #${b}`);
    log(`Hoán đổi tay #${a} ↔ #${b}`);
  }
  function undo() {
    const s = S.undo.pop(); if (!s) return;
    S.custom.packed = JSON.parse(s); S.custom.rev++; S.custom._pic = null;
    installAndPlay(); showValidation('đã hoàn tác');
  }

  /* ---------- Auto-swap ---------- */
  function renderSwapInfo(r, st) {
    const el = $('#lg-swapinfo'); if (!el) return;
    if (!r.pairs.length) { el.innerHTML = '<div class="hint">Không tìm được cặp nào làm khó hơn (' + r.hidden + ' xe ẩn).</div>'; return; }
    el.innerHTML = `<div class="hint">${r.hidden} xe ẩn · áp lực ${r.pressBefore} → <b>${r.pressAfter}</b> · lời giải: ${r.solved == null ? 'không kiểm' : r.solved ? 'còn' : 'KHÔNG chắc'}</div>` +
      '<table><tr><th>#</th><th>xe A</th><th>xe B</th></tr>' + r.pairs.map((p, i) => {
        const f = (id) => { const b = st.blocks[id]; return `<span style="display:inline-block;width:14px;height:14px;background:${colorHex(b.color)};vertical-align:middle;border:1px solid #000"></span> ×${b.count} (cột ${b.col + 1})`; };
        return `<tr><td>${i + 1}</td><td>${f(p[0])}</td><td>${f(p[1])}</td></tr>`;
      }).join('') + '</table>';
  }
  async function previewSwap() {
    if (!S.layout) return;
    status('busy', 'Chơi bot tới ' + Math.round(S.swap.at * 100) + '% rồi tính các cặp swap…');
    await later(() => {});
    try {
      const prevOn = BR.__lgSwapOn; BR.__lgSwapOn = false; // đừng kích hoạt hook thật khi mô phỏng
      const lay = BR.Generator.generate(BR.getLevelDef(N));
      const st = BR.Rules.createState(lay);
      st.plainEnd = true;
      const rng = BR.util.mulberry32(12345);
      let steps = 0;
      while (st.status === 'playing' && SW.progress(st) < S.swap.at && steps++ < 800) {
        const before = st.moves;
        if (!BR.Generator.botMove(st, 'smart', rng) || st.moves === before) break;
        L.bots.afterAction(BR, st);
      }
      const t0 = performance.now();
      const r = SW.chooseSwaps(BR, st, S.swap);
      BR.__lgSwapOn = prevOn;
      S.pairs = r.pairs;
      renderSwapInfo(r, st);
      status(r.pairs.length ? 'ok' : 'bad', `Mô phỏng: tới ${(SW.progress(st) * 100).toFixed(0)}% tranh · ${r.pairs.length} cặp swap · ${Math.round(performance.now() - t0)} ms\n(các cặp ở trạng thái giữa ván; chơi thử có swap để xem trên màn thật)`);
      log(`Xem trước swap: ${r.pairs.length} cặp, áp lực ${r.pressBefore} → ${r.pressAfter}`);
    } catch (e) { status('bad', 'Lỗi swap: ' + esc(e.stack || e.message)); }
  }
  function playWithSwap(on) {
    S.swap.enabled = !!on;
    const cb = $('#lg-swap-en'); if (cb) cb.checked = !!on;
    if (!S.custom.packed) return status('bad', 'Chưa có màn.');
    installAndPlay();
    log(on ? 'Chơi thử CÓ swap (kích hoạt khi tô ≥ ' + Math.round(S.swap.at * 100) + '%)' : 'Chơi thử không swap');
    status('ok', on ? `Đang chơi có auto-swap: tô tới ${Math.round(S.swap.at * 100)}% tranh thì ${S.swap.count} cặp xe ẩn sẽ hoán đổi.\nGợi ý: nút "Tự chơi tới ngưỡng" để thấy nhanh.` : 'Đang chơi không swap.');
  }
  // tự chơi nhanh bằng bot giỏi tới ngưỡng (để thấy swap xảy ra ngay trên màn thật, có hoạt ảnh)
  // tua nhanh: mỗi nhịp bơm vài khung (Tween chạy theo dt cố định); await để các Tween nối tiếp chạy tiếp (microtask)
  const pump = async (n) => { for (let k = 0; k < n; k++) { BR.step(1 / 30, true); for (let j = 0; j < 4; j++) await null; } };
  const settle = async (G) => { while (G.busy || G.queued) { await pump(S.fast || 8); await new Promise((r) => setTimeout(r, 4)); } };
  async function autoPlayToThreshold() {
    const G = BR.Game; if (!G.state) return;
    const rng = BR.util.mulberry32(7);
    const draw = BR.Render.draw;
    if (S.noDraw) BR.Render.draw = function () {}; // kiểm thử headless (GPU phần mềm ~4 fps): bỏ vẽ khi tua
    try {
      for (let i = 0; i < 600; i++) {
        await settle(G);
        const st = G.state;
        if (!st || st.status !== 'playing') break;
        if (S.swap.enabled && st.lgSwap && st.lgSwap.done) break;
        if (SW.progress(st) >= S.swap.at + 0.02) break;
        const clone = BR.Rules.cloneState(st); clone.lgSwap = null;
        const orig = BR.Rules.play; let rec = null;
        BR.Rules.play = function (s, id, o) { if (s === clone && !rec) rec = [id, o]; return orig.apply(this, arguments); };
        try { BR.Generator.botMove(clone, 'smart', rng); } finally { BR.Rules.play = orig; }
        if (!rec) break;
        G.runAction(() => BR.Rules.play(st, rec[0], rec[1]));
      }
      await settle(G);
    } finally { BR.Render.draw = draw; }
  }

  /* ---------- Lưu / mở ---------- */
  function exportJSON() { return { v: 1, custom: plain(S.custom), genome: S.genome, swap: S.swap }; }
  function download(name, data) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = name; a.click();
  }
  function importJSON(o) {
    S.custom = Object.assign({ name: 'custom', difficulty: 50, params: {}, rev: 0 }, o.custom); S.genome = o.genome || null; S.swap = Object.assign(S.swap, o.swap || {});
    S.custom._pic = null;
    const pic = C.makePic(S.custom.pic, S.custom.name);
    const st = IMG.stats(pic, { diag: S.imgOpts.diag });
    S.ana = { pic, stats: st, complexity: IMG.complexity(st, pic.W, pic.H) };
    S.imgEl = null;
    renderAll();
    if (S.custom.packed) { S.custom.rev++; installAndPlay(); showValidation('đã mở'); }
  }

  /* ---------- Dựng panel ---------- */
  function renderAll() { renderTop(); renderParams(); renderSwapCtl(); renderBottom(); }
  function renderParams() { const el = $('#lg-params'); if (el) el.innerHTML = paramsUI(); }
  function renderSwapCtl() {
    const s = S.swap, el = $('#lg-swapctl'); if (!el) return;
    el.innerHTML = `
      <div class="row"><label><input type="checkbox" id="lg-swap-en" ${s.enabled ? 'checked' : ''}> <b>Bật auto-swap khi chơi</b></label></div>
      <div class="sl"><span>Kích hoạt khi tô được <b>${Math.round(s.at * 100)}%</b> tranh</span><input type="range" data-sw="at" min="0.1" max="0.95" step="0.01" value="${s.at}"></div>
      <div class="grid2">
        <div class="sl"><span>Số cặp tối đa <b>${s.count}</b></span><input type="range" data-sw="count" min="1" max="16" step="1" value="${s.count}"></div>
        <div class="sl"><span>Xe hàng ≥ <b>${s.visibleRows + 1}</b> là "ẩn"</span><input type="range" data-sw="visibleRows" min="1" max="6" step="1" value="${s.visibleRows}"></div>
        <div class="sl"><span>Số lần thử <b>${s.tries}</b></span><input type="range" data-sw="tries" min="0" max="80" step="1" value="${s.tries}"></div>
        <div class="sl"><span>Số ván thử/lần <b>${s.playouts}</b></span><input type="range" data-sw="playouts" min="1" max="12" step="1" value="${s.playouts}"></div>
      </div>
      <div class="row"><label><input type="checkbox" data-sw="mustSolve" ${s.mustSolve ? 'checked' : ''}> bắt buộc còn lời giải (bộ giải DFS ${s.nodes} nút)</label></div>
      <div class="hint">Không tick = cho phép "bẫy": swap có thể làm ván không còn lối thoát.</div>
      <div class="hint">Xe trên KỆ không bị hoán đổi (luôn thấy được). Màn nhiều kệ / ít cột → ít xe ẩn → swap ít tác dụng.</div>
      <div class="row"><button data-act="swapfriendly">Chỉnh màn cho swap (bỏ kệ, ≥4 cột) &amp; sinh lại</button></div>`;
  }

  function build() {
    document.body.classList.add('lg-on');
    const p = document.createElement('div');
    p.id = 'lg-panel';
    p.innerHTML = `
      <h1>🛠 Level Editor <small>Crystal Fill · màn ${N} = màn tuỳ biến</small></h1>
      <section id="s-top"><h2>① TRÊN — Tranh &amp; độ phức tạp</h2><div class="body" id="lg-top"></div></section>
      <section class="closed" id="s-par"><h2>② Tham số sinh (ghi đè mặc định theo độ khó)</h2><div class="body"><div class="grid2" id="lg-params"></div><div class="hint">Để trống = mặc định theo độ khó.</div></div></section>
      <section id="s-bot"><h2>③ DƯỚI — Hộp màu (thứ tự xe)</h2><div class="body">
        <div class="row">
          <button class="alt" data-act="build">Sinh &amp; chơi</button>
          <button data-act="reseed">Seed mới</button>
          <button data-act="tune">Tự dò tới độ khó (server)</button>
        </div>
        <div class="row"><button data-act="eval">Đo bot</button><button data-act="replay">Chơi lại</button></div>
        <div id="lg-status" class="status">Chọn tranh rồi bấm "Sinh &amp; chơi".</div>
        <div class="hint">Dải xe: cột = hàng chờ, trên cùng = xe đầu. Mờ = xe đang ẩn. Bấm 2 xe rồi "Hoán đổi" để đổi màu+số gem của chúng.</div>
        <div class="strip" id="lg-strip"></div>
        <div class="row"><button id="lg-swapbtn" data-act="swapsel" disabled>Hoán đổi 2 xe chọn</button><button id="lg-undobtn" data-act="undo" disabled>Hoàn tác</button></div>
      </div></section>
      <section id="s-swap"><h2>④ Auto-swap theo tiến trình</h2><div class="body">
        <div id="lg-swapctl"></div>
        <div class="row"><button data-act="swapprev">Xem trước swap</button><button class="alt" data-act="playswap">Chơi thử CÓ swap</button><button data-act="playnoswap">Không swap</button><button data-act="autoplay">Tự chơi tới ngưỡng</button></div>
        <div id="lg-swapinfo"></div>
      </div></section>
      <section id="s-save"><h2>⑤ Lưu / mở</h2><div class="body">
        <div class="row"><input type="text" id="lg-name" value="custom" style="width:140px"><button data-act="save">Lưu vào server</button><button data-act="dl">Tải JSON</button><button data-act="open">Mở JSON…</button></div>
        <input type="file" id="lg-openf" accept=".json" hidden>
        <div class="log" id="lg-log"></div>
      </div></section>`;
    document.body.appendChild(p);
    // chừa chỗ cho panel: khung game căn giữa phần còn lại bên trái
    const orig = BR.Screen.fit;
    BR.Screen.fit = function (reserve) { return orig.call(this, window.innerWidth - PANEL_W >= 300 ? PANEL_W : reserve || 0); };
    window.dispatchEvent(new Event('resize'));

    p.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (chip) { const id = +chip.dataset.id; const i = S.sel.indexOf(id); if (i >= 0) S.sel.splice(i, 1); else { S.sel.push(id); if (S.sel.length > 2) S.sel.shift(); } return renderBottom(); }
      const h2 = e.target.closest('section>h2'); if (h2) return h2.parentNode.classList.toggle('closed');
      const act = e.target.dataset && e.target.dataset.act; if (!act) return;
      ({
        pick: () => $('#lg-file').click(),
        gamepic: () => loadGamePic(+$('#lg-picn').value),
        usesuggest: () => { S.custom.difficulty = S.ana.complexity.suggestDifficulty; renderTop(); renderParams(); },
        build: () => doBuild(), reseed: () => { S.reseed = true; doBuild(); }, tune: doTune, eval: doEval,
        replay: () => { if (S.custom.packed) installAndPlay(); },
        swapfriendly: () => { S.custom.params.shelves = 0; S.custom.params.cols = Math.max(4, S.custom.params.cols || 0); renderParams(); doBuild(); },
        swapsel: swapSelected, undo,
        swapprev: previewSwap, playswap: () => playWithSwap(true), playnoswap: () => playWithSwap(false), autoplay: autoPlayToThreshold,
        save: async () => { const r = await fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('#lg-name').value, data: exportJSON() }) }).then((x) => x.json()); log('Đã lưu: ' + r.file); },
        dl: () => download(($('#lg-name').value || 'level') + '.json', exportJSON()),
        open: () => $('#lg-openf').click(),
      })[act]();
    });
    p.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'lg-diff') { S.custom.difficulty = +t.value; $('#lg-dv').textContent = t.value; return renderParams(); }
      if (t.dataset.img) { const k = t.dataset.img; S.imgOpts[k] = t.type === 'checkbox' ? t.checked : +t.value; if (t.type === 'range') t.previousElementSibling.querySelector('b').textContent = t.value; clearTimeout(S._t); S._t = setTimeout(reanalyze, 150); return; }
      if (t.dataset.param) { const v = t.value === '' ? undefined : +t.value; if (v == null || isNaN(v)) delete S.custom.params[t.dataset.param]; else S.custom.params[t.dataset.param] = v; return; }
      if (t.dataset.sw) { const k = t.dataset.sw; S.swap[k] = t.type === 'checkbox' ? t.checked : +t.value; if (t.type === 'range') { const b = t.previousElementSibling.querySelector('b'); b.textContent = k === 'at' ? Math.round(+t.value * 100) + '%' : k === 'visibleRows' ? +t.value + 1 : t.value; } if (k === 'visibleRows') renderBottom(); applySwapRuntime(); return; }
      if (t.id === 'lg-swap-en') { S.swap.enabled = t.checked; applySwapRuntime(); }
    });
    p.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'lg-file' && t.files[0]) loadImageFile(t.files[0]);
      if (t.id === 'lg-openf' && t.files[0]) t.files[0].text().then((s) => importJSON(JSON.parse(s)));
      if (t.id === 'lg-swap-en') { S.swap.enabled = t.checked; applySwapRuntime(); }
    });
    const dz = () => $('#lg-drop');
    p.addEventListener('dragover', (e) => { e.preventDefault(); const d = dz(); if (d) d.classList.add('over'); });
    p.addEventListener('dragleave', () => { const d = dz(); if (d) d.classList.remove('over'); });
    p.addEventListener('drop', (e) => { e.preventDefault(); const d = dz(); if (d) d.classList.remove('over'); if (e.dataTransfer.files[0]) loadImageFile(e.dataTransfer.files[0]); });
    window.addEventListener('paste', (e) => { const it = [...(e.clipboardData || {}).items || []].find((i) => /^image\//.test(i.type)); if (it) loadImageFile(it.getAsFile()); });
    renderAll();
  }

  // đợi game dựng xong (renderer sẵn sàng) rồi mở panel + nạp tranh mẫu
  function boot() {
    if (!(BR.Render && BR.Render.renderer && BR.Game && BR.UI && BR.Screen)) return setTimeout(boot, 200);
    build();
    applySwapRuntime();
    const q = new URLSearchParams(location.search);
    loadGamePic(+(q.get('pic') || 150));
    if (q.get('auto') !== '0') setTimeout(() => doBuild(), 300);
  }
  window.LGEditor = { S, doBuild, doTune, doEval, previewSwap, playWithSwap, importJSON, exportJSON, autoPlayToThreshold, loadGamePic };
  boot();
})();
