/* Công cụ "Sửa màn & hình" (v0.9, người chơi: "làm tool điều chỉnh được cả thứ tự xe lẫn kích cỡ, khoảng cách xe… cho mình
 * thấy cả map to (full màn hình chơi) để sửa góc cam, kéo ánh sáng, độ đổ bóng… sửa real time như tool sửa độ khó level").
 * Bảng điều khiển nằm CẠNH màn chơi (màn chơi dời sang trái, giữ nguyên cỡ); mọi chỉnh sửa áp dụng ngay và lưu trên máy:
 * - Tab "Xếp xe" (màn đang chơi): khu di chuyển / chia gem và khu cơ chế riêng. Chọn chế độ trên lưới để kéo thả xe,
 *   bật / tắt xe "?" hoặc nối / bỏ xích; sửa hộp băng bằng sơ đồ tranh hoặc số. Mỗi lần sửa: lưu (BR.LevelEdit),
 *   dựng lại màn từ đầu theo bố cục mới, đo lại (bot giỏi / bot ẩu thua bao nhiêu %, lời giải cần mấy ô chờ, tổng gem từng
 *   màu có khớp tranh không).
 * - Tab "Hình & ánh sáng": góc nhìn tranh, góc nhìn xe, xe ngả, cỡ xe, khe cột, bước hàng; bàn kéo hướng đèn (kéo chấm
 *   vàng), ánh sáng môi trường, đổ bóng, độ mềm bóng. Mặt tranh luôn nhận đúng lượng sáng (Render.setLook) → màu ô = màu xe.
 * - Tab "Bố cục" (v0.9.9, người chơi: "thêm vào tool giúp mình chỉnh được vị trí và kích cỡ tranh, slot thừa của xe, vị trí
 *   booster, icon level, ect"): dời / phóng tranh, dãy ô chờ, hàng xe, thanh booster, coin, nút Level, nút cài đặt — số lưu
 *   chung trong look (Render.LOOK_DEFAULT). (v0.9.11 bỏ mục "ô tràn": không còn ô thứ 6.)
 * - Xuất file js/edits-data.js (đi kèm game) · bỏ mọi chỉnh sửa trên máy.
 * Mở: ⚙ › More › 🛠 Sửa màn & hình, hoặc index.html?level=N&edit=1 (&tab=look | layout). */
(function () {
  const BR = (window.BR = window.BR || {});
  const PANEL_W = 400;
  // [khoá look, nhãn, min, max, bước, cách áp dụng]
  const LOOK_UI = [
    ['boardTilt', 'Góc nhìn tranh (0° = nhìn thẳng như bản đầu)', 0, 35, 1, 'view'],
    ['cartView', 'Góc nhìn xe (thấy thân + bánh)', 0, 45, 1, 'view'],
    ['cartLean', 'Xe ngả ra sau', 0, 40, 1, 'rebuild'],
    ['cartSize', 'Cỡ xe (×)', 0.7, 1.3, 0.01, 'layout'],
    ['colGap', 'Khe giữa 2 cột xe (× cỡ xe)', 0.05, 0.8, 0.01, 'layout'],
    ['rowStep', 'Bước hàng xe (× cỡ xe)', 0.9, 1.6, 0.01, 'layout'],
    ['ambient', 'Ánh sáng môi trường (thấp = tương phản cao)', 0.4, 1.6, 0.01, 'light'],
    ['shadow', 'Đổ bóng — độ đậm (0 = tắt)', 0, 0.8, 0.01, 'light'],
    ['shadowSoft', 'Đổ bóng — độ mềm', 0, 6, 0.1, 'light'],
  ];
  // v0.9.9 tab "📐 Bố cục": [nhóm, [khoá look, nhãn, min, max, bước, cách áp dụng]]. Dời theo % khung game (ngang: + = sang
  // phải, dọc: + = xuống), cỡ × quanh tâm. 'layout' = xếp lại cảnh 3D; 'ui' = phần HTML (biến CSS, áp ngay).
  // v0.9.15 (khung theo từng máy — js/screen-fit.js): dời dọc tính theo % chiều cao khung CHUẨN 1:2 (= 2% bề ngang) → một bộ số
  // dùng cho mọi máy: HUD neo mép trên, ô chờ / hàng xe / booster neo mép dưới, tranh tự lấp phần giữa (xem tools/devices.html).
  // how: 'ui' = chỉ phần HTML; nút Level (v0.9.12) dùng 'layout' — khung tranh căn giữa nút Level ↔ dãy ô chờ nên xếp lại theo
  const pos3 = (p, how) => [
    [p + 'X', 'Dời ngang (%)', -50, 50, 0.5, how || 'ui'],
    [p + 'Y', 'Dời dọc (%)', -15, 40, 0.5, how || 'ui'],
    [p + 'Scale', 'Cỡ (×)', 0.5, 1.6, 0.01, how || 'ui'],
  ];
  const LAYOUT_UI = [
    // v0.9.12 (người chơi: "khung tranh luôn phải căn đứng ngay giữa của nút Level và hàng slot xe thừa"): bỏ "Dời dọc" của tranh
    ['🖼 Tranh (dọc: tự căn giữa nút Level ↔ dãy ô chờ)', [
      ['picX', 'Dời ngang (%)', -25, 25, 0.5, 'layout'],
      ['picScale', 'Cỡ (×)', 0.5, 1.4, 0.01, 'layout'],
    ]],
    ['▭ Ô chờ', [
      ['slotsY', 'Dời dọc (%)', -20, 20, 0.5, 'layout'],
      ['slotsScale', 'Cỡ (×)', 0.6, 1.4, 0.01, 'layout'],
    ]],
    ['🚃 Hàng xe (cỡ xe / khe cột / bước hàng: tab Hình & ánh sáng)', [
      ['queueY', 'Dời dọc (%)', -20, 20, 0.5, 'layout'],
    ]],
    ['🎁 Thanh booster', [
      ['boostY', 'Dời dọc (%)', -20, 10, 0.5, 'ui'],
      ['boostScale', 'Cỡ nút (×)', 0.6, 1.4, 0.01, 'ui'],
    ]],
    ['🪙 Coin', pos3('coin')],
    ['🏷 Nút Level', pos3('level', 'layout')],
    ['⚙ Nút cài đặt', pos3('menu')],
  ];
  const LAYOUT_ROWS = [].concat(...LAYOUT_UI.map((g) => g[1]));
  const LAYOUT_KEYS = LAYOUT_ROWS.map((r) => r[0]);
  const LOOK_KEYS = LOOK_UI.map((r) => r[0]).concat(['lightAz', 'lightEl']);
  const rowOf = (k) => LOOK_UI.find((x) => x[0] === k) || LAYOUT_ROWS.find((x) => x[0] === k);
  const fmt = (v, step) => (step === 0.5 ? (+v).toFixed(1) : step < 1 ? (+v).toFixed(2) : Math.round(v));
  const slider = (k, label, min, max, step, v) =>
    '<label class="et-sl"><span>' + label + ' <b>' + fmt(v, step) + '</b></span>' +
    '<input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"></label>';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lum = (hex) => {
    const v = parseInt(hex.slice(1), 16);
    return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
  };

  const ET = {
    isOpen: false,
    width: PANEL_W,
    tab: 'queue',
    sel: null, // [cột, vị trí] xe đang chọn
    cols: null, // bố cục xe đang sửa [[{c, n, m, k}]]
    n: 0,
    metrics: null,
    drag: null,
    queueMode: 'move',
    linkStart: null,
    iceSel: 0,

    open(tab) {
      if (!this.el) this.build();
      if (tab) this.tab = tab;
      this.isOpen = true;
      this.el.classList.add('show');
      this.relayoutApp();
      this.syncLevel(true);
    },
    close() {
      this.isOpen = false;
      this.clearToast();
      this.cancelQueueAction();
      if (this.el) this.el.classList.remove('show');
      this.relayoutApp();
    },
    relayoutApp() {
      // màn chơi dời sang trái nhường chỗ cho bảng (main.js fitApp đọc ET.isOpen / ET.width)
      window.dispatchEvent(new Event('resize'));
    },

    build() {
      const el = document.createElement('div');
      el.id = 'edit-tool';
      el.innerHTML = '<div class="et-panel"></div><div class="et-toast" role="status"></div>';
      document.body.appendChild(el);
      this.el = el;
      this.panel = el.querySelector('.et-panel');
      this.toastEl = el.querySelector('.et-toast');
      el.addEventListener('click', (e) => this.onClick(e));
      el.addEventListener('input', (e) => this.onInput(e));
      el.addEventListener('pointerdown', (e) => this.onDown(e));
      el.addEventListener('submit', (e) => this.onIceSubmit(e));
      window.addEventListener('pointermove', (e) => this.onMove(e));
      window.addEventListener('pointerup', (e) => this.onUp(e));
      window.addEventListener('pointercancel', () => {
        this.padDrag = false;
        if (this.drag || this.iceDrag) this.cancelQueueAction();
      });
      window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !this.isOpen || this.tab !== 'queue' ||
          !(this.linkStart || this.drag || this.iceDrag || this.queueMode !== 'move')) return;
        e.preventDefault();
        this.cancelQueueAction();
      });
      // màn đang chơi đổi (chơi màn khác, thắng sang màn sau): đọc lại bố cục
      setInterval(() => {
        if (this.isOpen && BR.Game.levelNo !== this.n) this.syncLevel(true);
      }, 400);
    },

    // Đọc bố cục xe của màn đang chơi (bản chỉnh tay nếu có, không thì màn tự tạo)
    syncLevel(measure) {
      const G = BR.Game;
      if (!G.state) {
        this.render();
        return;
      }
      this.n = G.levelNo;
      const lay = G.state.layout;
      const ov = BR.LevelEdit.level(this.n);
      this.cols = lay.edited && ov ? JSON.parse(JSON.stringify(ov.columns)) : BR.LevelEdit.columnsOf(lay);
      const def = BR.getLevelDef(this.n);
      const base = this.base = BR.Generator.generateBase(def);
      this.iceReadOnly = !!def.carts;
      this.ices = BR.LevelEdit.icesOf(lay);
      this.iceOverride = lay.edited ? ov?.ices : undefined;
      this.iceEditError = lay.iceEditError || '';
      this.iceSel = 0;
      this.queueMode = 'move';
      this.linkStart = this.drag = this.iceDrag = null;
      this.baseTotals = BR.LevelEdit.totals(BR.LevelEdit.columnsOf(base));
      this.staleEdit = !!ov && !lay.edited; // có bố cục chỉnh tay nhưng không khớp màn gốc (đổi tranh / độ khó / luật)
      this.sel = null;
      this.metrics = null;
      this.reportNormalization(BR.LevelEdit.normalizeCarts(this.cols));
      this.render();
      if (measure) this.measure();
    },

    // Đo màn đang chơi: bot giỏi / bot ẩu thua %, lời giải cần mấy ô chờ (40 ván — ~0,1 s)
    measure() {
      const lay = BR.Game.state && BR.Game.state.layout;
      if (!lay) return;
      const token = (this.mToken = (this.mToken || 0) + 1);
      setTimeout(() => {
        if (token !== this.mToken) return;
        const d = {};
        const fail = BR.Generator.evaluate(lay, 40, BR.util.mulberry32(0xbeef), d);
        this.metrics = { fail, smart: d.smart, casual: d.casual, slots: lay.planSlots, unsolved: !!lay.unsolved };
        const stat = this.el.querySelector('.et-metrics');
        if (stat) stat.innerHTML = this.metricsHtml();
      }, 30);
    },

    // Lưu bố cục đang sửa + dựng lại màn từ đầu theo bố cục đó
    commit() {
      const def = BR.getLevelDef(this.n);
      const corrected = BR.LevelEdit.normalizeCarts(this.cols);
      BR.LevelEdit.setLevel(this.n, { key: BR.Generator.genKey(def), columns: this.cols,
        ...(this.iceOverride !== undefined ? { ices: this.iceOverride } : {}) });
      const { sel, queueMode, iceSel } = this;
      BR.Game.start(this.n, { quiet: true });
      this.syncLevel(true);
      this.sel = sel && this.cols[sel[0]] && this.cols[sel[0]][sel[1]] ? sel : null;
      this.queueMode = queueMode;
      this.iceSel = Math.max(0, Math.min(iceSel, this.ices.length - 1));
      this.render();
      this.reportNormalization(corrected);
    },
    reportNormalization({ links, mysteries }) {
      const notes = [];
      if (links) notes.push('Đã bỏ ' + links + ' cặp xích không hợp lệ');
      if (mysteries) notes.push('Đã bỏ “?” ở ' + mysteries + ' xe đầu cột');
      if (notes.length) this.toast(notes.join(' · '), 2600);
    },
    clearToast() {
      clearTimeout(this.toastTimer);
      if (this.toastEl) this.toastEl.textContent = '';
    },
    toast(text, duration) {
      this.clearToast();
      this.toastEl.textContent = text;
      this.toastTimer = setTimeout(() => this.clearToast(), duration);
    },

    // ---------- thao tác trên bố cục ----------
    cur() {
      return this.sel ? this.cols?.[this.sel[0]]?.[this.sel[1]] : null;
    },
    // xe cùng màu kế tiếp theo thứ tự đọc (hết hàng này tới hàng sau), không có thì xe cùng màu gần trước nhất
    partner() {
      const s = this.cur();
      if (!s) return null;
      const list = [];
      const maxD = this.cols.reduce((a, c) => Math.max(a, c.length), 0);
      for (let d = 0; d < maxD; d++) this.cols.forEach((col, j) => { if (col[d]) list.push([j, d]); });
      const at = list.findIndex(([j, d]) => j === this.sel[0] && d === this.sel[1]);
      for (let k = at + 1; k < list.length; k++) if (this.cols[list[k][0]][list[k][1]].c === s.c) return list[k];
      for (let k = at - 1; k >= 0; k--) if (this.cols[list[k][0]][list[k][1]].c === s.c) return list[k];
      return null;
    },
    move(j0, i0, j1, i1) {
      const [d] = this.cols[j0].splice(i0, 1);
      const col = this.cols[j1];
      const at = Math.max(0, Math.min(col.length, j0 === j1 && i1 > i0 ? i1 - 1 : i1));
      col.splice(at, 0, d);
      this.sel = [j1, at];
    },
    act(a) {
      const s = this.cur();
      const C = this.cols;
      const say = (t) => this.toast(t, 1800);
      if (a === 'clearMysteries') {
        if (!C.some((col) => col.some((cart) => cart.m))) return;
        for (const col of C) for (const cart of col) delete cart.m;
      } else if (a === 'addcol') {
        if (C.length >= 6) return say('Tối đa 6 cột');
        C.push([]);
      } else if (a === 'delcol') {
        if (C.length <= 1) return say('Cần ít nhất 1 cột');
        const last = C.pop();
        last.forEach((d, i) => C[i % C.length].push(d));
        this.sel = null;
      } else if (a === 'revert') {
        BR.LevelEdit.clearLevel(this.n);
        BR.Game.start(this.n, { quiet: true });
        this.syncLevel(true);
        return;
      } else if (!s) {
        return say('Chọn một xe trước (bấm vào xe)');
      } else if (a === 'up' || a === 'down') {
        const [j, i] = this.sel;
        const t = a === 'up' ? i - 1 : i + 1;
        if (t < 0 || t >= C[j].length) return;
        [C[j][i], C[j][t]] = [C[j][t], C[j][i]];
        this.sel = [j, t];
      } else if (a === 'left' || a === 'right') {
        const [j, i] = this.sel;
        const t = a === 'left' ? j - 1 : j + 1;
        if (t < 0 || t >= C.length) return;
        this.move(j, i, t, Math.min(i, C[t].length));
      } else if (a === 'plus' || a === 'minus') {
        const p = this.partner();
        if (!p) return say('Không có xe cùng màu khác để chuyển gem');
        const o = C[p[0]][p[1]];
        const [give, take] = a === 'plus' ? [o, s] : [s, o];
        if (give.n <= 1) return say('Xe kia chỉ còn 1 gem — gộp hẳn nếu muốn');
        give.n--;
        take.n++;
      } else if (a === 'split') {
        if (s.n < 2) return say('Xe chỉ có 1 gem');
        const b = Math.floor(s.n / 2);
        s.n -= b;
        C[this.sel[0]].splice(this.sel[1] + 1, 0, { c: s.c, n: b });
      } else if (a === 'merge') {
        const p = this.partner();
        if (!p) return say('Không có xe cùng màu khác để gộp');
        const o = C[p[0]][p[1]];
        s.n += o.n;
        C[p[0]].splice(p[1], 1);
        if (p[0] === this.sel[0] && p[1] < this.sel[1]) this.sel[1]--;
      } else if (a === 'mystery') {
        if (s.m) delete s.m;
        else if (this.sel[1] === 0) return say('Xe đầu cột luôn lộ, không thể đặt “?”.');
        else if (BR.LevelEdit.isShelfColumn(this.base, this.sel[0])) return say('Xe trên kệ luôn lộ, không thể đặt “?”.');
        else s.m = 1;
      } else if (a === 'unlink') {
        if (s.k == null) return say('Xe này không nối xích');
        this.unlinkK(s.k);
      } else return;
      this.commit();
    },
    unlinkK(k) {
      for (const col of this.cols) for (const d of col) if (d.k === k) delete d.k;
    },

    setQueueMode(mode, start = null) {
      this.queueMode = mode;
      this.linkStart = start;
      this.drag = this.iceDrag = null;
      this.render();
    },
    cancelQueueAction() {
      this.setQueueMode('move');
    },
    pickCart(at) {
      if (this.queueMode === 'mystery') {
        this.sel = at;
        this.render();
        this.act('mystery');
      } else if (this.queueMode === 'link') {
        if (!this.linkStart) {
          this.sel = at;
          if (this.cur().k != null) this.toast('Xe đã có xích. Hãy bỏ xích cũ trước.', 2200);
          else if (BR.LevelEdit.isShelfColumn(this.base, at[0])) this.toast('Xe trên kệ không nối xích.', 2200);
          else this.linkStart = at;
          this.render();
        } else this.linkCarts(this.linkStart, at);
      }
    },
    linkCarts(first, second) {
      const LE = BR.LevelEdit;
      const error = LE.linkError(this.cols, first, second, this.base);
      if (error) return this.toast(error, 2200);
      const groups = LE.linkGroups(this.cols);
      let key = 0;
      while (groups.has(key)) key++;
      this.cols[first[0]][first[1]].k = key;
      this.cols[second[0]][second[1]].k = key;
      this.sel = first;
      this.commit();
    },
    saveIces(boxes, selected = this.iceSel) {
      if (this.iceReadOnly) return;
      const check = BR.LevelEdit.checkIces(this.base, boxes);
      if (check.error) return this.toast(check.error, 2600);
      this.ices = boxes;
      this.iceOverride = boxes;
      this.iceSel = selected;
      this.commit();
    },
    editIce(index, patch) {
      if (!this.ices[index]) return;
      this.saveIces(this.ices.map((box, i) => i === index ? { ...box, ...patch } : box), index);
    },
    addIce() {
      if (this.iceReadOnly) return;
      const box = BR.LevelEdit.placeIce(this.base, this.ices, BR.getLevelDef(this.n).iceSize);
      if (!box) return this.toast('Không còn chỗ hợp lệ. Thử thu nhỏ hộp hoặc giảm số đếm trước.', 2600);
      this.saveIces(this.ices.concat(box), this.ices.length);
    },
    onIceSubmit(e) {
      if (!e.target.matches('.et-ice-form')) return;
      e.preventDefault();
      const inputs = e.target.elements;
      this.editIce(this.iceSel, {
        x: inputs.x.valueAsNumber - 1, y: inputs.y.valueAsNumber - 1,
        w: inputs.w.valueAsNumber, h: inputs.h.valueAsNumber, count: inputs.count.valueAsNumber,
      });
    },
    drawIceMap() {
      const canvas = this.el.querySelector('.et-ice-map');
      if (!canvas) return;
      const { W, H, colors, palette, ices, blasters } = this.base;
      const size = 12;
      canvas.width = W * size;
      canvas.height = H * size;
      const ctx = canvas.getContext('2d');
      const fillCell = (cell, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(cell % W * size, Math.floor(cell / W) * size, size, size);
      };
      ctx.globalAlpha = 0.55;
      colors.forEach((color, cell) => fillCell(cell, palette[color] || '#26223c'));
      ctx.globalAlpha = 1;
      for (const box of ices || []) if (box.color != null) for (const cell of box.cells) fillCell(cell, '#9257c3');
      for (const box of blasters || []) for (const cell of box.cells) fillCell(cell, '#656d80');
      ctx.fillStyle = '#0e0b2166';
      ctx.fillRect(0, 0, canvas.width, BR.LevelEdit.minIceY(this.base) * size);
      this.ices.forEach((ice, index) => {
        const active = index === this.iceSel;
        const { x, y, w, h, count } = ice;
        ctx.fillStyle = '#114565';
        ctx.fillRect(x * size, y * size, w * size, h * size);
        ctx.lineWidth = active ? 5 : 2;
        ctx.strokeStyle = active ? '#ffd64a' : '#82e5ff';
        ctx.strokeRect(x * size + 2, y * size + 2, w * size - 4, h * size - 4);
        ctx.font = 'bold ' + Math.min(43, Math.max(16, H * 1.1)) + 'px sans-serif';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(count, (x + w / 2) * size, (y + h / 2) * size, w * size - 8);
      });
      const preview = this.iceDrag?.preview;
      if (preview) {
        ctx.strokeStyle = '#ffd64a';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 5]);
        ctx.strokeRect(preview.x * size, preview.y * size, preview.w * size, preview.h * size);
      }
    },
    icePoint(e, canvas) {
      const rect = canvas.getBoundingClientRect();
      return [Math.floor((e.clientX - rect.left) / rect.width * this.base.W), Math.floor((e.clientY - rect.top) / rect.height * this.base.H)];
    },

    // ---------- giao diện ----------
    render() {
      if (!this.el) return;
      const tabs = '<div class="et-tabs"><button data-a="tab" data-v="queue" class="' + (this.tab === 'queue' ? 'on' : '') + '">🚃 Xếp xe</button>' +
        '<button data-a="tab" data-v="look" class="' + (this.tab === 'look' ? 'on' : '') + '">💡 Hình &amp; ánh sáng</button>' +
        '<button data-a="tab" data-v="layout" class="' + (this.tab === 'layout' ? 'on' : '') + '">📐 Bố cục</button>' +
        '<button data-a="tab" data-v="gen" class="' + (this.tab === 'gen' ? 'on' : '') + '">' + (BR.CONFIG && BR.CONFIG.autoGen === false ? '📈 Đo bot' : '🎲 Tự sinh') + '</button>' +
        '<button data-a="tab" data-v="patch" class="' + (this.tab === 'patch' ? 'on' : '') + '">🧩 Mảng màu</button>' +
        '<button data-a="tab" data-v="text" class="' + (this.tab === 'text' ? 'on' : '') + '">📝 Chữ hướng dẫn</button>' +
        '<button data-a="close" class="x" title="Đóng">✕</button></div>';
      const body = this.tab === 'look' ? this.lookHtml() : this.tab === 'layout' ? this.layoutHtml() : this.tab === 'gen' ? this.genHtml() : this.tab === 'patch' ? this.patchHtml() : this.tab === 'text' ? this.textHtml() : this.queueHtml();
      const foot = '<div class="et-foot"><button data-a="export" class="green">⬇ Xuất file edits-data.js</button>' +
        '<button data-a="resetall" class="ghost">' + (this.confirmReset ? 'Bấm lần nữa để bỏ hết' : 'Bỏ mọi chỉnh sửa trên máy') + '</button>' +
        '<p class="note">Chỉnh sửa lưu ngay trên máy này. Muốn bản build dùng: Xuất file rồi chép đè vào <b>js/edits-data.js</b>.</p></div>';
      const scroll = this.el.querySelector('.et-body');
      const top = scroll ? scroll.scrollTop : 0;
      this.panel.innerHTML = tabs + '<div class="et-body">' + body + foot + '</div>';
      this.el.querySelector('.et-body').scrollTop = top;
      if (this.tab === 'look') this.drawPad();
      if (this.tab === 'queue') this.drawIceMap();
    },

    /* ---------- tab "📝 Chữ hướng dẫn" (v0.9.2xx): mọi câu của hướng dẫn (js/tutorial.js) — sửa / xoá nhanh ----------
     * Khoá = chữ tiếng Anh gốc (cũng là khoá bản dịch). Sửa chỉ đổi bản tiếng Anh (ngôn ngữ khác giữ bản dịch cũ); xoá = ẩn câu ở mọi ngôn ngữ.
     * Lưu: BR.LevelEdit.setTutText → localStorage, "Xuất file" đưa vào js/edits-data.js › tutText. */
    TUT_TEXTS: [
      ['basic1', 'Màn 1 — kéo xe', ['Hold and drag gem to the board', 'This cart fills *{n}* slots']],
      ['spread', 'Lan truyền màu (màn 3 cũ — đang tắt trong CONFIG.tutorial.scripts)', ['The gems reached a new color - now its slots are open!', 'The gems reached *{c}* - now its slots are open!']],
      ['basic2', 'Cất xe vào ô chờ', ['No matching slot yet - drag this cart to the parking lot', 'No {c} slot yet - drag {c} cart to the parking lot']],
      ['warn', 'Cảnh báo ô chờ gần đầy', ['The parking lot is *filling up* - be careful!']],
      ['lid', 'Thua lần đầu / mở thêm ô chờ miễn phí', ['Parking lot full = you *LOSE*!', 'Tap *+* to open 1 more slot - *FREE* this time!']],
      ['link', 'Xe nối xích', ['Chained carts go together. They leave only when BOTH are empty', 'Drag *1 cart* - the chained cart goes with it', 'Sort this cart first to free the chained carts']],
      ['ice', 'Hộp băng', ['Ice box hides the slots under it. Each gem you sort lowers its number - at 0 it breaks', 'Sort the gems to break the ice box']],
      ['blaster', 'Máy hút', ['Vacuum takes gems of its color. When its number hits 0 it leaves and the tiles under it open up to fill', 'The vacuum sucks up gems of its color until its number hits 0']],
      ['shelf', 'Kệ nhiều hàng', ['Clear the *top row* of the shelf - the next row moves up']],
      ['lock', 'Khoá', ['Sort gems of the lock color to open it', 'Sort *{c}* gems to open the lock']],
      ['booster pick', 'Booster Pick & Pour', ['Tap *PICK & POUR* to choose any cart', 'Tap this cart to pick it', 'Tap a lit area of its color to pour the cart', 'Tap a lit area of its color to pour the cart - even a closed one', 'Tap a lit {c} area to pour the cart', 'Tap a lit {c} area to pour the cart - even a closed one']],
      ['booster shuffle', 'Booster Swap', ['Tap *SWAP* to mix all carts in the queue']],
      ['booster hand', 'Booster Grab', ['Cart stuck in the queue? Tap *GRAB* to see all carts', 'Tap this cart to move it to the front', 'Now drag it to the board', 'Drop it at open slot of *SAME* color']],
      ['booster fill', 'Booster Magnet', ['Tap *MAGNET* to light up the board', 'Tap a color to fill all its slots']],
    ],
    textHtml() {
      const LE = BR.LevelEdit;
      const cur = LE.tutText();
      const map = (BR.tutScriptMap && BR.tutScriptMap()) || {};
      let h = '<div class="et-section"><h3>📝 Chữ hướng dẫn</h3>' +
        '<p class="note">Sửa chữ ngay trong ô (lưu tự động) hoặc bấm <b>Xoá chữ</b> để ẩn câu đó. Chỉ đổi <b>bản tiếng Anh</b>; ngôn ngữ khác giữ bản dịch cũ (xoá thì ẩn ở mọi ngôn ngữ). ' +
        'Giữ nguyên <code>{n}</code> / <code>{c}</code> (chỗ chèn số / tên màu) và <code>*…*</code> (tô màu). Bước chỉ có chữ (info) mà xoá chữ thì bị bỏ qua. Vào lại màn để thấy chữ mới.</p></div>';
      this.TUT_TEXTS.forEach((g, gi) => {
        const lv = Object.keys(map).filter((n) => map[n] === g[0]).join(', ');
        h += '<div class="et-section et-txg"><h3>' + esc(g[1]) + ' <small>· bài <code>' + esc(g[0]) + '</code>' + (lv ? ' · màn ' + lv : '') + '</small></h3>';
        g[2].forEach((key, ki) => {
          const has = Object.prototype.hasOwnProperty.call(cur, key);
          const val = has ? cur[key] : key;
          const need = (key.match(/\{\w+\}/g) || []).filter((x) => val && val.indexOf(x) < 0);
          h += '<div class="et-tx' + (has ? ' mod' : '') + (has && val === '' ? ' del' : '') + '" data-gi="' + gi + '" data-ki="' + ki + '">' +
            '<textarea rows="2" data-t="' + gi + ':' + ki + '" placeholder="(đã xoá chữ)">' + esc(val) + '</textarea>' +
            '<div class="et-txa"><button data-a="txdel" class="ghost">Xoá chữ</button>' +
            (has ? '<button data-a="txrestore" class="ghost">Khôi phục gốc</button><i class="et-txb">' + (val === '' ? 'đã xoá' : 'đã sửa') + '</i>' : '') +
            (need.length ? '<i class="et-txw">⚠ thiếu ' + esc(need.join(' ')) + '</i>' : '') + '</div></div>';
        });
        h += '</div>';
      });
      return h;
    },
    tutKey(el) {
      const row = el.closest('.et-tx');
      return row ? this.TUT_TEXTS[+row.dataset.gi][2][+row.dataset.ki] : null;
    },
    tutApplied() {
      if (BR.Tutorial && BR.Tutorial.relang) BR.Tutorial.relang();
    },

    metricsHtml() {
      const M = this.metrics;
      return M ? 'Bot giỏi thua <b>' + Math.round(M.smart * 100) + '%</b> · bot ẩu thua <b>' + Math.round(M.casual * 100) + '%</b>' +
        (M.slots != null ? ' · lời giải cần tối đa <b>' + M.slots + '</b> ô chờ' : '') +
        (M.unsolved ? '<br><b class="warn">⚠ Bot giỏi chưa thắng được lần nào — có thể không giải được</b>' : '') : 'Đang đo…';
    },
    queueHtml() {
      const G = BR.Game;
      if (!G.state || !this.cols) return '<p class="note">Chưa có màn đang chơi.</p>';
      const t = BR.Difficulty.tierOf(this.n);
      const pal = G.state.layout.palette;
      const names = (G.state.layout && BR.Pictures.forLevel(this.n).paletteNames) || [];
      const totals = BR.LevelEdit.totals(this.cols);
      const bad = Object.keys(Object.assign({}, totals, this.baseTotals)).filter((c) => (totals[c] || 0) !== (this.baseTotals[c] || 0));
      const nCarts = this.cols.reduce((a, c) => a + c.length, 0);
      let h = '<div class="et-lv"><button data-a="lv" data-v="-1">◀</button><span>Màn <input class="et-num" type="number" min="1" max="' + BR.LEVEL_COUNT + '" value="' + this.n + '"></span>' +
        '<button data-a="go">Đi</button><button data-a="lv" data-v="1">▶</button><span class="tier" style="color:' + t.color + '">' + t.name + '</span></div>';
      h += '<div class="et-stat">' + (G.state.layout.edited ? '<b class="ed">● Bố cục đã chỉnh tay</b>' : 'Bố cục tự tạo') +
        (this.staleEdit ? ' · <b class="warn">bố cục chỉnh tay cũ không khớp màn này nữa (đổi tranh / độ khó / luật) — đang dùng màn tự tạo</b>' : '') +
        ' · ' + nCarts + ' xe · ' + this.cols.length + ' cột<br>' +
        '<span class="et-metrics">' + this.metricsHtml() + '</span>' +
        (bad.length ? '<br><b class="warn">⚠ Tổng gem lệch tranh: ' + bad.map((c) => (names[c] || 'màu ' + c) + ' ' + (totals[c] || 0) + '/' + (this.baseTotals[c] || 0)).join(', ') + '</b>' : '') +
        '</div>';
      const mode = this.queueMode;
      const modes = [['move', '↔ Di chuyển'], ['mystery', '? Xe ẩn'], ['link', '⛓ Nối xích'], ['ice', '❄ Hộp băng']];
      const selected = this.cur();
      const pairs = new Map([...BR.LevelEdit.linkGroups(this.cols)].map(([key, group], index) => [key, { group, tag: index < 26 ? String.fromCharCode(65 + index) : index + 1 }]));
      h += '<section class="et-section et-move"><h3>🚃 Di chuyển &amp; chia gem</h3>' +
        '<div class="et-btns et-modes" aria-label="Chế độ chỉnh sửa">' + modes.map(([key, label]) =>
          '<button data-a="mode" data-v="' + key + '" aria-pressed="' + (mode === key) + '">' + label + '</button>').join('') + '</div>' +
        '<div class="et-mode-help" aria-live="polite">' + (mode === 'link' ? (this.linkStart
          ? 'Đã chọn xe A · bấm xe B để nối · Esc để hủy.' : 'Bấm xe A rồi xe B. Bấm huy hiệu ⛓ để bỏ xích.')
          : mode === 'mystery' ? 'Bấm thẻ để bật/tắt “?” · xe đầu cột luôn lộ.'
          : mode === 'ice' ? 'Chọn hoặc kéo hộp trên sơ đồ tranh.' : 'Kéo thả để dời xe, hoặc bấm một xe để chọn.') + '</div>' +
        '<div class="et-cols et-mode-' + mode + '">';
      this.cols.forEach((col, j) => {
        h += '<div class="et-col" data-j="' + j + '"><div class="et-ch">Cột ' + (j + 1) + '</div>';
        col.forEach((d, i) => {
          const hex = pal[d.c] || '#888';
          const on = this.sel && this.sel[0] === j && this.sel[1] === i;
          const pair = pairs.get(d.k);
          const mate = pair?.group.find(([col, row]) => col !== j || row !== i);
          const lkLabel = mate ? ' · nối với cột ' + (mate[0] + 1) + ', hàng ' + (mate[1] + 1) : '';
          const label = 'Cột ' + (j + 1) + ', hàng ' + (i + 1) + ' · ' + (names[d.c] || 'màu ' + d.c) + ' · ' + d.n + ' gem' + lkLabel;
          const highlight = !on && pair && selected?.k === d.k;
          h += '<div class="et-card' + (on ? ' on' : highlight ? ' et-mate' : '') + '" data-j="' + j + '" data-i="' + i + '" style="background:' + hex + ';color:' + (lum(hex) > 0.6 ? '#1d1938' : '#fff') + '">' +
            '<button class="et-cart-pick" data-a="cart" aria-label="' + esc(label) + '" title="' + esc(label) + '">' + d.n + '</button>' +
            (d.m || (mode === 'mystery' && i === 0) ? '<i class="q' + (i === 0 ? ' et-q-front' : '') + '">?</i>' : '') +
            (pair ? (mode === 'link' ? '<button class="lk" data-a="unlinkCard" title="Bỏ xích ' + pair.tag + '">⛓' + pair.tag + '</button>' :
              '<i class="lk">⛓' + pair.tag + '</i>') : '') + '</div>';
        });
        h += '<div class="et-drop" data-j="' + j + '" data-i="' + col.length + '"></div></div>';
      });
      h += '</div>';
      const s = selected;
      h += '<div class="et-sel">' + (s
        ? 'Xe chọn: <span class="sw" style="background:' + pal[s.c] + '"></span> <b>' + esc(names[s.c] || 'màu ' + s.c) + '</b> · ' + s.n + ' gem' + (s.m ? ' · xe "?"' : '') + (pairs.has(s.k) ? ' · ⛓' + pairs.get(s.k).tag : '')
        : 'Chưa chọn xe') + '</div>';
      h += '<div class="et-btns">' +
        '<button data-a="up">↑ Lên</button><button data-a="down">↓ Xuống</button><button data-a="left">← Cột trái</button><button data-a="right">Cột phải →</button>' +
        '<button data-a="plus" title="Lấy 1 gem từ xe cùng màu kế tiếp">＋1 gem</button><button data-a="minus" title="Chuyển 1 gem sang xe cùng màu kế tiếp">－1 gem</button>' +
        '<button data-a="split">Tách đôi</button><button data-a="merge">Gộp xe cùng màu kế</button></div>';
      h += '<div class="et-btns"><button data-a="addcol">＋ Cột</button><button data-a="delcol">－ Cột</button>' +
        '<button data-a="restart">↺ Chơi lại từ đầu</button><button data-a="revert" class="ghost">Về bản tự tạo</button></div>';
      h += '<p class="note">±1 gem chuyển giữa hai xe cùng màu. Mỗi lần lưu, màn chơi lại từ đầu và đo lại bằng bot.</p></section>';
      return h + this.mechanicsHtml(pairs.size);
    },

    mechanicsHtml(pairCount) {
      const selected = this.cur();
      const mysteries = this.cols.flat().filter((cart) => cart.m).length;
      const front = selected && this.sel[1] === 0;
      const linked = selected?.k != null;
      const LE = BR.LevelEdit;
      const shelf = selected && LE.isShelfColumn(this.base, this.sel[0]);
      const ice = this.ices[this.iceSel];
      const count = this.ices.length;
      const locks = (this.base.ices || []).filter((box) => box.color != null).length;
      const check = LE.checkIces(this.base, this.ices);
      let html = '<section class="et-section et-mechanics"><h3>⚙ Cơ chế</h3>' +
        '<article class="et-mechanic"><h4>? Xe ẩn <span>' + mysteries + ' xe</span></h4>' +
        '<p class="note">Xe “?” chỉ hiện màu khi lên đầu cột.</p>' +
        '<div class="et-btns"><button data-a="mystery"' + (!selected || front || (shelf && !selected.m) ? ' disabled' : '') + '>' + (selected?.m ? 'Bỏ “?” xe chọn' : 'Đặt “?” cho xe chọn') + '</button>' +
        '<button data-a="clearMysteries"' + (!mysteries ? ' disabled' : '') + '>Bỏ hết ?</button></div>' +
        '<p class="note' + (front || shelf ? ' warn' : '') + '">' + (front ? 'Xe đang chọn ở đầu cột, luôn lộ.' : shelf ? 'Xe trên kệ luôn lộ.' : 'Chọn xe từ hàng 2 trở đi; có thể bật/tắt trực tiếp trên lưới.') + '</p></article>' +
        '<article class="et-mechanic"><h4>⛓ Xe nối xích <span>' + pairCount + ' cặp</span></h4>' +
        '<p class="note">Hai xe nhấc cùng nhau khi cả hai ở đầu cột hoặc liền nhau từ đầu cùng cột; giữ hai ô chờ tới khi cả hai hết gem.</p>' +
        '<div class="et-btns"><button data-a="startLink">Nối xích trên lưới ↑</button><button data-a="unlink"' + (!linked ? ' disabled' : '') + '>Bỏ xích xe chọn</button></div>' +
        '<p class="note' + (linked || shelf ? ' warn' : '') + '">' + (shelf ? 'Xe trên kệ không nối xích.' : 'Hai xe cùng cột phải liền nhau. Xe đã có xích phải bỏ xích cũ trước.') + '</p></article>' +
        '<article class="et-mechanic et-ice"><h4>❄ Hộp băng <span>' + count + ' hộp</span></h4>' +
        '<p class="note">Mỗi ô tô, bất kể màu, trừ 1 ở mọi hộp. Về 0 thì hộp vỡ và mở ô bên dưới.</p>' +
        '<p class="note">' + locks + ' thùng khoá màu, không sửa ở đây.</p>';
      if (this.iceEditError || check.error) html += '<p class="note warn">⚠ ' + esc(this.iceEditError || check.error) + '</p>';
      html += '<div class="et-ice-body"><canvas class="et-ice-map" role="img" aria-label="Sơ đồ hộp băng, khoá màu và máy hút"></canvas><div class="et-ice-fields">' +
        (count ? '<div class="et-btns et-ice-picks" aria-label="Chọn hộp băng">' + this.ices.map((box, index) =>
          '<button data-a="pickIce" data-v="' + index + '" aria-pressed="' + (index === this.iceSel) + '">Hộp ' + (index + 1) + '</button>').join('') + '</div>' : '<p class="note">Chưa có hộp băng.</p>');
      if (ice && !this.iceReadOnly) {
        const fields = [['x', 'Cột X', ice.x + 1], ['y', 'Hàng Y', ice.y + 1], ['w', 'Rộng', ice.w], ['h', 'Cao', ice.h], ['count', 'Số đếm', ice.count]];
        html += '<form class="et-ice-form" novalidate><div class="et-ice-nums">' + fields.map(([key, label, value]) =>
          '<label>' + label + '<input name="' + key + '" type="number" step="1" value="' + value + '"></label>').join('') +
          '</div><div class="et-btns"><button type="submit" class="green">Áp dụng hộp</button><button type="button" class="ghost" data-a="removeIce">Xoá hộp</button></div></form>';
      }
      html += (this.iceReadOnly ? '<p class="note warn">Màn từ gói JSON: hộp băng chỉ đọc.</p>' : '<button data-a="addIce">＋ Thêm hộp</button>') + '</div></div>' +
        '<p class="note">X/Y tính từ 1, gốc trên trái. Cạnh ≥ 2; Y ≥ ' + (LE.minIceY(this.base) + 1) + '; cách vật cản ≥ 1 ô.' +
        (check.maxCount != null ? ' Số đếm 1–' + check.maxCount + ' (' + check.free + ' ô ngoài vật cản).' : '') + '</p>' +
        '<p class="note">' + (this.iceReadOnly ? '' : 'Bấm để chọn, kéo để dời. ') + 'Tím: khoá màu · xám: máy hút.</p></article></section>';
      return html;
    },

    // ---------- tab 🎲 Tự sinh (v0.9.181): thuật toán BR.LevelGen — sinh bố cục xe theo độ khó mục tiêu của màn ----------
    GEN_PRESETS: {
      fast: { label: 'Nhanh (≈15 giây)', opts: { init: 12, iters: 15, raceN: 80, finalN: 32 } },
      full: { label: 'Chuẩn (≈0,5–1 phút)', opts: {} }
    },
    genState() {
      return this.gen || (this.gen = { preset: 'fast', running: false, salt: 0, result: null, forN: 0, msg: '' });
    },
    pct(x) {
      return x == null ? '–' : Math.round(x * 100) + '%';
    },
    /* v0.9.183 số cơ chế đặt tay từng màn (BR.LevelEdit.mech → BR.Generator.applyMech): sinh màn sẽ ra ĐÚNG số này và vẫn nhắm độ khó của màn */
    MECH_ROWS: [['ices', 'Hộp băng', 6], ['locks', 'Thùng khoá màu', 3], ['blasters', 'Máy hút', 3], ['shelves', 'Kệ 2 tầng', 1], ['links', 'Cặp xích', 10], ['mystery', 'Xe “?”', 20]],
    mechDraft() {
      const g = this.genState();
      if (g.mechFor !== this.n) {
        g.mechFor = this.n;
        const saved = BR.LevelEdit.mech(this.n);
        const lay = BR.Game.state && BR.Game.state.layout;
        const cur = lay ? BR.Generator.mechCounts(lay) : {};
        g.mech = {};
        for (const [k] of this.MECH_ROWS) g.mech[k] = saved && saved[k] != null ? saved[k] : cur[k] || 0;
        g.mechOn = !!saved;
      }
      return g.mech;
    },
    mechHtml(def) {
      if (def.tutorial || def.tutLayout || def.carts) return '<p class="note">Màn hướng dẫn / màn từ file JSON: không đặt số cơ chế.</p>';
      const g = this.genState();
      const m = this.mechDraft();
      let h = '<div class="et-stat"><label><input type="checkbox" data-g="mechon"' + (g.mechOn ? ' checked' : '') + '> <b>🔧 Đặt số cơ chế cho màn ' + this.n + '</b></label>' +
        (g.mechOn ? '' : ' <small>(tắt = theo luật thiết kế của màn)</small>');
      if (g.mechOn) {
        h += '<div class="et-btns">' + this.MECH_ROWS.map(([k, label, max]) =>
          '<label>' + label + ' <input class="et-num" data-g="m_' + k + '" type="number" min="0" max="' + max + '" step="1" value="' + (m[k] || 0) + '"></label>').join('') + '</div>' +
          '<small>Bấm “Sinh màn” → bố cục ra đúng số này (băng / khoá / máy hút / kệ đặt cố định theo màn, xích và “?” bù đúng số) và vẫn nhắm độ khó mục tiêu. ' +
          'Số quá nhiều so với chỗ trên tranh / số cột thì sẽ báo thiếu. Đổi số làm bố cục chỉnh tay cũ của màn không còn khớp.</small>';
      }
      return h + '</div>';
    },
    mechReport(R, def) {
      if (!def.mechTag) return '';
      const G = BR.Generator;
      const want = G.mechWant(def) || {}, got = G.mechCounts(R.layout);
      const names = { ices: 'băng', locks: 'khoá màu', blasters: 'máy hút', shelves: 'kệ', links: 'xích', mystery: '“?”' };
      const parts = Object.keys(want).map((k) => {
        const ok = got[k] === want[k];
        return '<span class="' + (ok ? '' : 'warn') + '">' + names[k] + ' <b>' + got[k] + '</b>/' + want[k] + (ok ? ' ✓' : ' ✗') + '</span>';
      });
      let h = '<br>Cơ chế (thực/yêu cầu): ' + parts.join(' · ');
      if (def.mechShort) h += '<br><b class="warn">⚠ Tranh / số cột không đủ chỗ: ' + Object.keys(def.mechShort).map((k) => names[k] + ' chỉ ' + def.mechShort[k].got + '/' + def.mechShort[k].want).join(', ') + '</b>';
      return h;
    },
    /* v0.9.187 hình dạng màn đặt tay (BR.LevelEdit.shape → BR.Generator.applyShape): giới hạn màu mở thêm mỗi nước đổ, bậc thang ô chờ, xe thừa, cỡ xe. 0 / trống = không đặt.
     * Bấm "Sinh màn" → bộ sinh dựng theo các giá trị này và vẫn nhắm độ khó mục tiêu của màn (độ khó KHÔNG tăng thêm: muốn khó hơn đổi độ khó thiết kế của màn). */
    SHAPE_ROWS: [
      ['cols', 'Số cột xe (0 = theo bậc)', 0, 4, 1, 'Số cột xe của bố cục sinh ra (1–4). Mặc định theo bậc độ khó của màn (Bảng độ khó › Cài đặt: dễ / thường nhiều cột, khó / siêu khó ít cột hơn). Ít cột = ít lựa chọn ở đầu cột nhưng cột dài hơn; kệ 2 tầng cần ≥ 3 cột.'],
      ['unlockMax', 'Màu mở thêm tối đa / nước', 0, 6, 1, 'Mỗi nước đổ chỉ được mở thêm ô cho tối đa N màu khác (chỉ bảo đảm trên lời giải mẫu — người thả vùng khác vẫn có thể mở nhiều hơn).'],
      ['openMax', 'Màu đổ được sau nước (ưu tiên)', 0, 8, 1, 'Ưu tiên nước đổ làm còn ≤ M màu đổ được; tranh nhiều màu mảng to không ép xuống được.'],
      ['reachFrom', 'Ô chờ có xe: đầu màn', 0, 4, 1, 'Bậc thang: ô chờ có xe cùng lúc tăng dần theo tiến trình, từ giá trị này…'],
      ['reachTo', '… tới cuối màn', 0, 4, 1, '… tới giá trị này (0 = tắt bậc thang). Tối đa bằng số ô chờ dùng được (ô chờ đầy là thua).'],
      ['spillFrac', 'Xe thừa (độ đậm)', 0, 3, 0.1, 'Tăng gem trên xe để thả bừa cũng dư phần nằm ô chờ: ≈ độ đậm × số xe được “thừa”. 0 = tắt. Dùng để bù độ khó khi bật giới hạn màu.'],
      ['spillMax', 'Gem thừa tối đa / xe', 6, 40, 1, 'Mỗi lần chuyển từ 5 tới giá trị này gem từ một xe cùng màu khác sang xe được thừa.'],
      ['cartMin', 'Gem tối thiểu / xe', 0, 60, 1, 'Giới hạn cỡ xe (0 = không giới hạn).'],
      ['cartMax', 'Gem tối đa / xe', 0, 120, 1, 'Xe lớn hơn bị tách / chuyển bớt gem. Nhỏ quá ra rất nhiều xe.']
    ],
    SHAPE_ADV: [['sharp', 'Ưu tiên khép màu (nhỏ = mạnh)', 0.01, 1, 0.01], ['tol', 'Dung sai vi phạm (× số xe)', 0, 1, 0.01]],
    SHAPE_REC: { unlockMax: 2, openMax: 2, reachFrom: 1, reachTo: 3, spillFrac: 1.5, spillMax: 18, cartMin: 0, cartMax: 0, sharp: 0.05, tol: 0.04 },
    shapeDraft() {
      const g = this.genState();
      if (g.shapeFor !== this.n) {
        g.shapeFor = this.n;
        const sv = BR.LevelEdit.shape(this.n) || {};
        g.shape = { cols: sv.cols || 0, unlockMax: sv.unlockMax || 0, openMax: sv.openMax || 0, reachFrom: sv.reach ? sv.reach.from : 1, reachTo: sv.reach ? sv.reach.to : 0,
          spillFrac: sv.spill ? sv.spill.frac : 0, spillMax: sv.spill && sv.spill.max ? sv.spill.max : 14, cartMin: sv.cartMin || 0, cartMax: sv.cartMax || 0,
          sharp: sv.unlockSharp != null ? sv.unlockSharp : 0.4, tol: sv.unlockTol != null ? sv.unlockTol : 0.04 };
        g.shapeOn = !!BR.LevelEdit.shape(this.n);
      }
      return g.shape;
    },
    // bản nháp → object lưu (khoá = 0 bị bỏ)
    shapeFromDraft(d) {
      const o = {};
      if (d.cols > 0) o.cols = d.cols;
      if (d.unlockMax > 0) o.unlockMax = d.unlockMax;
      if (d.openMax > 0) o.openMax = d.openMax;
      if (d.unlockMax > 0 || d.openMax > 0) { o.unlockSharp = d.sharp; o.unlockTol = d.tol; }
      if (d.reachTo > 0) o.reach = { from: Math.max(1, d.reachFrom || 1), to: d.reachTo };
      if (d.spillFrac > 0) o.spill = { frac: d.spillFrac, max: d.spillMax || 14 };
      if (d.cartMin > 0) o.cartMin = d.cartMin;
      if (d.cartMax > 0) o.cartMax = d.cartMax;
      return o;
    },
    shapeHtml(def) {
      if (def.tutorial || def.tutLayout || def.carts) return '<p class="note">Màn hướng dẫn / màn từ file JSON: không đặt lan màu &amp; xe thừa.</p>';
      const g = this.genState();
      const d = this.shapeDraft();
      const cap = BR.Rules.usableSlots(BR.CONFIG.slotCount || 5); // (số ô chờ dùng được: ô chờ đầy là thua → slotCount − 1)
      let h = '<div class="et-stat et-shape"><label><input type="checkbox" data-g="shapeon"' + (g.shapeOn ? ' checked' : '') + '> <b>🧩 Số cột xe · lan màu · xe thừa cho màn ' + this.n + '</b></label>' +
        (g.shapeOn ? '' : ' <small>(tắt = bộ sinh theo luật thiết kế của màn)</small>');
      if (g.shapeOn) {
        h += '<div class="et-btns">' + this.SHAPE_ROWS.map(([k, label, min, max, step, tip]) =>
          '<label title="' + esc(tip) + '">' + label + (k === 'reachFrom' || k === 'reachTo' ? ' (≤ ' + cap + ')' : k === 'cols' ? ' [bậc: ' + BR.Difficulty.colsFor(def.difficulty) + ']' : '') + ' <input class="et-num" data-g="s_' + k + '" type="number" min="' + min + '" max="' + (k === 'reachFrom' || k === 'reachTo' ? cap : max) + '" step="' + step + '" value="' + (d[k] || 0) + '"></label>').join('') + '</div>' +
          '<details><summary>Nâng cao</summary><div class="et-btns">' + this.SHAPE_ADV.map(([k, label, min, max, step]) =>
            '<label>' + label + ' <input class="et-num" data-g="s_' + k + '" type="number" min="' + min + '" max="' + max + '" step="' + step + '" value="' + d[k] + '"></label>').join('') + '</div></details>' +
          '<div class="et-btns"><button data-a="shapepreset">✨ Điền gợi ý (lan màu ≤ 2 · ô chờ 1→' + Math.min(3, cap) + ' · xe thừa 1,5)</button></div>' +
          '<small>Bấm “Sinh màn” → bố cục dựng theo các số này, vẫn nhắm độ khó mục tiêu (<b>không tự khó hơn</b>: độ khó do độ khó thiết kế của màn quyết định). Giới hạn lan màu làm số xe tăng (≈ ×2) và sinh chậm hơn; ' +
          '“xe thừa” bù lại độ khó cho người thả bừa. Đổi số làm bố cục chỉnh tay cũ của màn không còn khớp.</small>';
      }
      return h + '</div>' + this.shapeAllHtml(def);
    },
    /* v0.9.188 "Áp dụng cho nhiều màn" — lưu hình dạng (các ô của khối trên; tắt khối = XOÁ hình dạng) cho cả tập màn một lần: tất cả màn thường / cùng bậc / khoảng màn.
     * Chỉ lưu CẤU HÌNH (BR.LevelEdit.setShapes, localStorage; xuất vào edits-data.js › shape); bố cục xe của từng màn tạo bằng 🗂 Sinh hàng loạt (nút bên dưới mở sẵn đúng tập màn). Hoàn tác được. */
    shapeAllState() {
      const g = this.genState();
      return g.shapeAll || (g.shapeAll = { scope: 'all', from: this.n, to: Math.min(BR.LEVEL_COUNT, this.n + 9), confirm: false, undo: null, last: null, msg: '' });
    },
    shapeAllPick() {
      const a = this.shapeAllState();
      const D = BR.Difficulty;
      const max = BR.LEVEL_COUNT;
      let lo = 1, hi = max;
      if (a.scope === 'range') {
        const f = Math.max(1, Math.min(max, Math.floor(a.from) || 1));
        const t = Math.max(1, Math.min(max, Math.floor(a.to) || f));
        lo = Math.min(f, t); hi = Math.max(f, t);
      }
      const tierKey = D.tierOf(this.n).key;
      // màn hướng dẫn / màn file JSON / không tranh: tính một lần (render gọi nhiều lần; 1000 màn × getLevelDef ≈ 0,1–0,25 giây)
      if (!this.saSkipMap || this.saSkipMap.count !== max) {
        const m = { count: max, tier: {}, skip: {} };
        for (let n = 1; n <= max; n++) { const d = BR.getLevelDef(n); m.tier[n] = D.tierOf(n).key; m.skip[n] = !!(d.tutorial || d.tutLayout || d.carts || !d.pic); }
        this.saSkipMap = m;
      }
      const sm = this.saSkipMap;
      const list = [], skip = { tut: 0 };
      for (let n = lo; n <= hi; n++) {
        if (a.scope === 'tier' && sm.tier[n] !== tierKey) continue;
        if (sm.skip[n]) { skip.tut++; continue; }
        list.push(n);
      }
      const LE = BR.LevelEdit;
      const val = this.shapeAllValue();
      const want = JSON.stringify(val ? BR.Generator.sanitizeShape(val) : null);
      let overwrite = 0;
      for (const n of list) { const cur = LE.shape(n); if (cur && JSON.stringify(cur) !== want) overwrite++; }
      return { list, skip, lo, hi, overwrite, tierKey, val };
    },
    // giá trị sẽ lưu cho mỗi màn: null = xoá hình dạng (khối đang tắt hoặc mọi ô = 0)
    shapeAllValue() {
      const g = this.genState();
      if (!g.shapeOn) return null;
      const o = this.shapeFromDraft(this.shapeDraft());
      return Object.keys(o).length ? o : null;
    },
    shapeAllInfoHtml() {
      const a = this.shapeAllState();
      const p = this.shapeAllPick();
      const clear = !p.val;
      const tier = BR.Difficulty.tierOf(this.n);
      let h = '<div class="et-bpickinfo">' + (a.scope === 'all' ? 'Tất cả màn' : a.scope === 'tier' ? 'Mọi màn bậc <b style="color:' + tier.color + '">' + esc(tier.name) + '</b>' : 'Khoảng <b>' + p.lo + '–' + p.hi + '</b>') +
        ' → ' + (clear ? 'sẽ <b>xoá hình dạng</b> ở' : 'sẽ <b>lưu hình dạng</b> cho') + ' <b>' + p.list.length + '</b> màn' +
        (p.skip.tut ? ' · bỏ qua ' + p.skip.tut + ' màn hướng dẫn / màn file JSON' : '') + (p.overwrite ? ' · <span class="warn">' + (clear ? 'đang có hình dạng ở ' + p.overwrite + ' màn (sẽ bị xoá)' : 'ghi đè ' + p.overwrite + ' màn đã có hình dạng khác') + '</span>' : '') + '</div>';
      if (!a.confirm) {
        h += '<div class="et-btns"><button data-a="saapply" class="green"' + (p.list.length ? '' : ' disabled') + '>📌 ' + (clear ? 'Xoá hình dạng ở ' : 'Áp dụng cho ') + p.list.length + ' màn</button></div>';
      } else {
        h += '<div class="et-btns"><button data-a="saapply" class="green">✔ Bấm lại để xác nhận: ' + (clear ? 'xoá' : 'lưu') + ' ở ' + p.list.length + ' màn' + (p.overwrite ? (clear ? '' : ' (ghi đè ' + p.overwrite + ')') : '') + '</button><button data-a="sacancel">Huỷ</button></div>';
      }
      return h;
    },
    shapeAllHtml(def) {
      if (def.tutorial || def.tutLayout || def.carts) return '';
      const a = this.shapeAllState();
      let h = '<div class="et-stat et-shapeall"><b>📌 Áp dụng cho nhiều màn (lưu data)</b>' +
        '<div class="et-btns"><label>Phạm vi <select data-g="sa_scope">' + [['all', 'Tất cả màn thường (bỏ hướng dẫn)'], ['tier', 'Cùng bậc độ khó với màn ' + this.n], ['range', 'Khoảng màn…']]
          .map(([k, l]) => '<option value="' + k + '"' + (a.scope === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
        (a.scope === 'range' ? '<label>từ <input class="et-num" data-g="sa_from" type="number" min="1" max="' + BR.LEVEL_COUNT + '" step="1" value="' + a.from + '"></label><label>đến <input class="et-num" data-g="sa_to" type="number" min="1" max="' + BR.LEVEL_COUNT + '" step="1" value="' + a.to + '"></label>' : '') + '</div>' +
        '<div class="et-sapick">' + this.shapeAllInfoHtml() + '</div>';
      const undoN = a.undo ? Object.keys(a.undo).length : 0;
      if (undoN || a.last) {
        h += '<div class="et-btns">' + (undoN ? '<button data-a="saundo">↩ Hoàn tác lần áp dụng vừa rồi (' + undoN + ' màn)</button>' : '') +
          (a.last ? '<button data-a="sabatch" title="Mở khối Sinh hàng loạt đã chọn đúng tập màn này">🗂 Sinh bố cục cho các màn này</button>' : '') +
          '<button data-a="saexport" title="Tải js/edits-data.js — chép đè vào thư mục js/ của bản build">⬇ Xuất edits-data.js</button></div>';
      }
      if (a.msg) h += '<div class="et-stat">' + esc(a.msg) + '</div>';
      return h + '<small>Lưu trên máy ngay (localStorage) và vào <b>edits-data.js</b> khi xuất. Màn đổi hình dạng thì khoá màn đổi: bố cục chỉnh tay / pack cũ của màn đó không còn khớp → tạo lại bằng 🗂 Sinh hàng loạt, rồi Xuất edits-data.js ' +
        'và bake lại pack (tools/levelgen/gen.cjs); chưa bake thì game phải sinh ngay trên máy người chơi (vài giây tới hàng chục giây mỗi màn).</small></div>';
    },
    // tải js/edits-data.js (dữ liệu file + chỉnh trên máy) — nút "Xuất" ở đầu công cụ và nút trong khối Áp dụng cho nhiều màn
    exportFile() {
      const blob = new Blob([BR.LevelEdit.toJS()], { type: 'text/javascript' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'edits-data.js';
      document.body.appendChild(link);
      link.click();
      link.remove();
      this.toast('Đã xuất edits-data.js — chép đè vào thư mục js/ của bản build', 2600);
    },
    shapeAllInput(key, el) {
      const a = this.shapeAllState();
      if (key === 'sa_scope') { a.scope = el.value; a.confirm = false; this.render(); return; }
      if (key === 'sa_from') a.from = Math.floor(+el.value) || 1;
      else if (key === 'sa_to') a.to = Math.floor(+el.value) || 1;
      a.confirm = false;
      const box = this.el.querySelector('.et-sapick');
      if (box) box.innerHTML = this.shapeAllInfoHtml();
    },
    shapeAllApply() {
      const a = this.shapeAllState();
      const p = this.shapeAllPick();
      if (!p.list.length) return;
      if (!a.confirm && p.list.length > 1) { a.confirm = true; this.render(); return; }
      const LE = BR.LevelEdit;
      const undo = {}, map = {};
      for (const n of p.list) { undo[n] = LE.shape(n) ? JSON.parse(JSON.stringify(LE.shape(n))) : null; map[n] = p.val; }
      const changed = LE.setShapes(map);
      a.undo = undo; a.confirm = false; a.last = { lo: p.lo, hi: p.hi, scope: a.scope, tierKey: p.tierKey };
      a.msg = (p.val ? 'Đã lưu hình dạng cho ' : 'Đã xoá hình dạng ở ') + p.list.length + ' màn (' + changed + ' màn thực sự đổi). Lưu trên máy; bấm “Xuất edits-data.js” để đưa vào bản build.';
      this.render();
    },
    shapeAllUndo() {
      const a = this.shapeAllState();
      if (!a.undo) return;
      const n = Object.keys(a.undo).length;
      BR.LevelEdit.setShapes(a.undo);
      a.undo = null; a.last = null; a.confirm = false;
      a.msg = 'Đã hoàn tác hình dạng của ' + n + ' màn về trước lần áp dụng.';
      this.render();
    },
    // mở khối Sinh hàng loạt đúng tập màn vừa áp dụng (khoảng + bậc)
    shapeAllToBatch() {
      const a = this.shapeAllState();
      if (!a.last) return;
      const b = this.batchState();
      b.open = true; b.from = a.last.lo; b.to = a.last.hi; b.tiers = a.last.scope === 'tier' ? { [a.last.tierKey]: true } : {}; b.mechs = {};
      this.render();
    },
    shapeReport(R, def) {
      const G = BR.Generator;
      const lay = R.layout;
      if (!lay || !(def.colsForced || G.unlockSpec(def) || G.stuckSpecs(def).length || G.spillSpec(def) || G.hasCartLimits(def))) return '';
      let h = '';
      if (def.colsForced) h += '<br>Số cột xe: <b>' + lay.columns.length + '</b> (yêu cầu ' + def.colsForced + ')';
      try {
        const sol = lay.solution || BR.Rules.solve(lay).moves;
        const ur = G.unlockSpec(def) ? G.unlockReport(lay, def, sol) : null;
        if (ur) {
          const mx = ur.spec.max < Infinity ? ur.spec.max : null;
          h += '<br>Lan màu (lời giải mẫu): ' + (mx != null ? '<span class="' + (ur.vAct ? 'warn' : '') + '">' + (ur.pours - ur.vAct) + '/' + ur.pours + ' nước mở ≤ ' + mx + ' màu' + (ur.vAct ? ' ✗' : ' ✓') + '</span> · ' : '') +
            'mở thêm TB <b>' + ur.meanAct.toFixed(2) + '</b> màu/nước (tối đa ' + ur.maxAct + ') · sau nước đổ được TB <b>' + ur.meanOthers.toFixed(1) + '</b> màu khác';
        }
        const sr = G.stuckSpecs(def).length ? G.stuckReport(lay, def, sol) : null;
        if (sr) h += '<br>Ô chờ theo tiến trình: ' + sr.items.map((i) => '<span class="' + (i.ok ? '' : 'warn') + '">' + Math.round(i.at * 100) + '% → ' + i.got + '/' + i.slots + (i.ok ? ' ✓' : ' ✗') + '</span>').join(' · ') + ' · đỉnh ' + sr.peak;
        if (G.spillSpec(def)) { const sp = G.spillProfile(lay, sol); h += '<br>Xe thừa trên lời giải: <b>' + sp.carts + '</b> xe, cùng lúc tối đa <b>' + sp.together + '</b>, ô chờ đỉnh ' + sp.peak; }
        const lr = G.hasCartLimits(def) ? G.limitReport(lay, def) : null;
        if (lr) h += '<br>Cỡ xe: ' + (lr.ok ? '<span>đạt ✓</span>' : '<span class="warn">' + lr.bad.length + ' xe vi phạm ✗</span>') + (lr.unavoidable ? ' (' + lr.unavoidable + ' xe nhỏ không tránh được)' : '');
      } catch (e) { h += '<br><span class="warn">Không đo được lan màu: ' + esc(e.message) + '</span>'; }
      return h;
    },
    /* [BR playtest] Tự sinh đang TẠM TẮT (BR.CONFIG.autoGen === false): tab chỉ còn dự đoán D̂ + bot đo màn đang chơi (LevelGen.measureAsync) — không sửa gì. */
    botOnlyHtml(def, t, P, g) {
      let h = '<p class="note"><b>Tự sinh bố cục đang tạm tắt</b> ở bản này: mọi màn dùng đúng bố cục <b>gốc của Block Reveal!</b>. Tab này chỉ còn <b>bot đo màn</b> — bot chơi thử màn đang mở, không đổi gì.</p>';
      h += '<div class="et-stat">Màn <b>' + this.n + '</b> · <span style="color:' + t.color + '">' + t.name + '</span> · độ khó thiết kế <b>' + def.difficulty + '</b>' +
        '<br>Dự đoán D̂ (không chạy bot): ' + (P ? '<b>' + P.d.toFixed(0) + '</b> / 100 (D̂ ' + P.D.toFixed(3) + ', ô chờ dư ' + P.features.slack + ', ' + P.features.C + ' cột)' : '–') + '</div>';
      h += '<div class="et-btns">' + (g.running ? '<button data-a="gstop" class="ghost">■ Dừng</button>' : '<button data-a="gmeasure" class="green">📈 Đo D★ màn ' + this.n + ' (bot)</button>') + '</div>';
      h += '<div class="et-stat et-gprog">' + esc(g.msg || '') + '</div>';
      if (g.curve) {
        h += '<div class="et-stat"><b>Đường thua theo mức ẩu ε</b> (màn ' + g.curve.n + ')<br>' +
          g.curve.m.curve.map((p) => 'ε ' + p.eps + ': <b>' + this.pct(p.fail) + '</b>').join(' · ') +
          '<br>D★ <b>' + g.curve.m.Dstar.toFixed(3) + '</b> → d★ <b>' + g.curve.m.dstar.toFixed(0) + '</b>/100 (nhãn BR ' + g.curve.design + ')</div>';
      }
      return h + '<p class="note">Thang bot, chưa phải thang người chơi: luật ô chờ / xe nối của bản này theo BR nhưng bot không biết các cơ chế CF không có (ống, khoá, búa…). D★ = diện tích dưới đường thua theo ε.</p>';
    },
    genHtml() {
      const G = BR.Game;
      if (!BR.LevelGen) return '<p class="note">Chưa nạp js/levelgen.js.</p>';
      if (!G.state || !this.cols) return '<p class="note">Chưa có màn đang chơi.</p>';
      const g = this.genState();
      const def = BR.getLevelDef(this.n);
      const t = BR.Difficulty.tierOf(this.n);
      const lay = G.state.layout;
      if (g.predFor !== lay) {
        g.predFor = lay;
        try { g.pred = BR.LevelGen.predict(lay); } catch (e) { g.pred = null; }
      }
      const P = g.pred;
      if (BR.CONFIG && BR.CONFIG.autoGen === false) return this.botOnlyHtml(def, t, P, g);
      let h = '<p class="note">Tự sinh lại bố cục xe của <b>màn ' + this.n + '</b> bằng thuật toán dựng ngược + leo đồi (tất định: cùng màn + cùng “hạt” → cùng kết quả). ' +
        'Mục tiêu lấy từ độ khó thiết kế của màn. Kết quả chỉ được lưu khi bấm <b>Áp dụng</b>, và có thể về bản tự tạo ở tab Xếp xe.</p>';
      h += '<div class="et-stat">Màn <b>' + this.n + '</b> · <span style="color:' + t.color + '">' + t.name + '</span> · độ khó thiết kế <b>' + def.difficulty + '</b>' +
        '<br>Dự đoán D̂ (không chạy bot): ' + (P ? '<b>' + P.d.toFixed(0) + '</b> / 100 (D̂ ' + P.D.toFixed(3) + ', ô chờ dư ' + P.features.slack + ', ' + P.features.C + ' cột)' : '–') + '</div>';
      h += this.mechHtml(def);
      h += this.shapeHtml(def);
      h += '<div class="et-btns"><label>Cấu hình <select data-g="preset">' +
        Object.keys(this.GEN_PRESETS).map((k) => '<option value="' + k + '"' + (g.preset === k ? ' selected' : '') + '>' + this.GEN_PRESETS[k].label + '</option>').join('') +
        '</select></label><label>Hạt <input class="et-num" data-g="salt" type="number" min="0" step="1" value="' + g.salt + '"></label></div>';
      h += '<div class="et-btns">' + (g.running
        ? '<button data-a="gstop" class="ghost">■ Dừng</button>'
        : '<button data-a="gstart" class="green">🎲 Sinh màn ' + this.n + '</button><button data-a="gmeasure">📈 Đo D★ màn hiện tại</button>') + '</div>';
      h += '<div class="et-stat et-gprog">' + esc(g.msg || '') + '</div>';
      h += this.batchHtml();
      const R = g.result;
      if (R && !R.cancelled) {
        const f = R.report.final || {};
        const tg = R.report.target || {};
        const Q = R.pred;
        const stale = g.forN !== this.n;
        h += '<div class="et-stat"><b>Ứng viên cho màn ' + g.forN + '</b>' + (stale ? ' <b class="warn">(không phải màn đang chơi)</b>' : '') + '<br>' +
          'Bot ẩu thua <b>' + this.pct(f.casual) + '</b>' + (tg.casual != null ? ' (mục tiêu ≈' + this.pct(tg.casual) + ')' : '') +
          ' · bot người <b>' + this.pct(f.human) + '</b>' + (tg.human != null ? ' (mục tiêu ≈' + this.pct(tg.human) + ')' : '') +
          ' · bot giỏi <b>' + this.pct(f.smart) + '</b>' +
          '<br>D̂ <b>' + (Q ? Q.d.toFixed(0) : '–') + '</b>/100 · ' + (R.report.mode === 'game-deterministic' ? 'màn giới thiệu / an toàn: dùng đường sinh có sẵn của game' : 'đã thử ' + R.report.tried + ' phương án, ' + R.report.games + ' ván bot') +
          this.mechReport(R, g.forDef || def) + this.shapeReport(R, g.forDef || def) +
          (R.report.inBand === false ? '<br><b class="warn">⚠ Chưa nằm trong dải mục tiêu — thử hạt khác hoặc cấu hình Chuẩn</b>' : '') + '</div>';
        h += '<div class="et-btns"><button data-a="gapply" class="green"' + (stale ? ' disabled' : '') + '>✔ Áp dụng bố cục này</button></div>';
      }
      if (g.curve) {
        h += '<div class="et-stat"><b>Đường thua theo mức ẩu ε</b> (màn ' + g.curve.n + ')<br>' +
          g.curve.m.curve.map((p) => 'ε ' + p.eps + ': <b>' + this.pct(p.fail) + '</b>').join(' · ') +
          '<br>D★ <b>' + g.curve.m.Dstar.toFixed(3) + '</b> → d★ <b>' + g.curve.m.dstar.toFixed(0) + '</b>/100 (thiết kế ' + g.curve.design + ')</div>';
      }
      h += '<p class="note">Thang bot, chưa phải thang người chơi. D★ = diện tích dưới đường thua theo ε; D̂ là hồi quy từ cấu trúc màn (độ tương quan 0,79). Xem docs/DIFFICULTY_FORMULA.md.</p>';
      return h;
    },
    /* v0.9.182 tab "🧩 Mảng màu": tranh chia thành mấy mảng liền màu, mỗi màu bao nhiêu hạt, bao nhiêu xe (gợi ý min–max), lượt đổ bị ngắt quãng bao nhiêu
     * (xe tô xong mảng còn dư → ô chờ). Nút "Làm mượt" chạy bước dọn xe (Generator.tidyCarts) với mức ngắt quãng cho phép chọn, xem trước rồi mới áp dụng. */
    patchState() {
      return this.pt || (this.pt = { cut: '0.05', cand: null, forN: 0, msg: '' });
    },
    patchHtml() {
      const G = BR.Game;
      if (!G.state || !this.cols) return '<p class="note">Chưa có màn đang chơi.</p>';
      const lay = G.state.layout;
      const s = this.patchState();
      let rep;
      try { rep = BR.Generator.patchReport(lay); } catch (e) { return '<p class="note">Không đo được: ' + esc(e.message) + '</p>'; }
      const pal = lay.palette || [];
      const names = (BR.Pictures && BR.Pictures.forLevel(this.n) || {}).paletteNames || [];
      const pct = (x) => Math.round(x * 100) + '%';
      const tbl = (r, withCand) => '<table class="et-pt"><tr><th>Màu</th><th>Mảng (hạt)</th><th>Hạt</th><th>Xe</th><th>Gợi ý</th><th>Ngắt</th></tr>' +
        r.rows.map((o) => {
          const shown = o.patches.slice(0, 8).join(' · ') + (o.patches.length > 8 ? ' …+' + (o.patches.length - 8) : '');
          const ok = o.carts >= o.cartsMin;
          return '<tr><td><i class="et-sw" style="background:' + (pal[o.color] || '#888') + '"></i>' + esc(names[o.color] || String(o.color + 1)) + '</td>' +
            '<td><b>' + o.patches.length + '</b> mảng' + (o.small ? ' (' + o.small + ' nhỏ)' : '') + '<br><small>' + shown + '</small></td>' +
            '<td>' + o.gems + '</td><td class="' + (ok ? '' : 'warn') + '"><b>' + o.carts + '</b></td>' +
            '<td>' + o.cartsMin + '–' + o.cartsMax + '</td><td class="' + (o.cuts ? 'warn' : '') + '">' + o.cuts + '/' + o.pours + '</td></tr>';
        }).join('') + '</table>';
      let h = '<p class="note">Mảng = vùng liền cùng màu (kể cả góc chéo). Xe đổ xong một mảng mà còn dư thì phần dư <b>không</b> nhảy sang mảng khác — về ô chờ (“ngắt quãng”). ' +
        'Muốn mượt: số xe mỗi màu nên nằm trong cột <b>Gợi ý</b> (min = mỗi mảng to ít xe nhất + 1 xe gom chi tiết nhỏ; max = chia đến cỡ boxMin) và xe cắt vừa khít mảng.</p>';
      h += '<div class="et-stat">Màn <b>' + this.n + '</b>: <b>' + rep.patches + '</b> mảng · <b>' + rep.carts + '</b> xe (gợi ý ' + rep.cartsMin + '–' + rep.cartsMax + ') · ' +
        'lượt đổ ngắt quãng <b class="' + (rep.cutPct > 0.15 ? 'warn' : '') + '">' + rep.cuts + '/' + rep.pours + ' (' + pct(rep.cutPct) + ')</b> · ' +
        'hiệu suất lượt đổ đầu <b>' + pct(rep.eff) + '</b> · hạt dư vào ô chờ <b>' + rep.cutGems + '</b></div>';
      h += tbl(rep);
      h += '<div class="et-btns"><label>Cho phép ngắt <select data-p="cut">' + [['0', '0% (mọi xe tô trọn mảng)'], ['0.05', '5%'], ['0.08', '8% (mặc định)'], ['0.15', '15%'], ['0.3', '30%']]
        .map(([v, l]) => '<option value="' + v + '"' + (s.cut === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
        (BR.CONFIG && BR.CONFIG.autoGen === false ? '<button disabled title="Tạm tắt ở bản BR: không tự dọn xe, bố cục là bản gốc của BR">🧩 Làm mượt (tạm tắt)</button></div>' : '<button data-a="psmooth" class="green">🧩 Làm mượt màn ' + this.n + '</button></div>');
      h += '<div class="et-stat">' + esc(s.msg || '') + '</div>';
      if (s.cand && s.forN === this.n) {
        const c = s.rep;
        h += '<div class="et-stat"><b>Bản làm mượt (xem trước)</b>: ' + c.carts + ' xe · ngắt quãng <b>' + c.cuts + '/' + c.pours + ' (' + pct(c.cutPct) + ')</b> · hiệu suất <b>' + pct(c.eff) + '</b></div>' + tbl(c) +
          '<div class="et-btns"><button data-a="papply" class="green">✔ Áp dụng bản này</button></div>' +
          '<p class="note">Độ khó đổi theo (ít phần dư → dễ hơn một chút): sau khi áp dụng bấm “Đo” ở tab Xếp xe hoặc “Đo D★” ở tab Tự sinh.</p>';
      }
      return h;
    },
    patchSmooth() {
      const s = this.patchState();
      const lay = BR.Game.state && BR.Game.state.layout;
      if (!lay) return;
      const def = BR.getLevelDef(this.n);
      const CFG = BR.CONFIG.gen;
      const old = CFG.smooth;
      let out = null;
      try {
        CFG.smooth = Object.assign({}, old, { on: true, cutFrac: +s.cut });
        out = BR.Generator.tidyCarts(lay, Object.assign({}, def, { number: Math.max(this.n, (CFG.tidy && CFG.tidy.from) || 0) }), 0);
      } finally { CFG.smooth = old; }
      s.forN = this.n;
      if (!out || out === lay) { s.cand = null; s.msg = 'Không có cách sửa nào làm tốt hơn (hoặc màn hướng dẫn / tidy tắt).'; } else {
        s.cand = out; s.rep = BR.Generator.patchReport(out); s.msg = 'Đã dọn ' + (out.tidied || 0) + ' bước.';
      }
      this.render();
    },
    patchApply() {
      const s = this.patchState();
      if (!s.cand || s.forN !== this.n) return;
      const def = BR.getLevelDef(this.n);
      const data = { key: BR.Generator.genKey(def), columns: BR.LevelEdit.columnsOf(s.cand) };
      if (this.iceOverride !== undefined) data.ices = this.iceOverride;
      BR.LevelEdit.setLevel(this.n, data);
      BR.Game.start(this.n, { quiet: true });
      if (!BR.Game.state.layout.edited) {
        BR.LevelEdit.clearLevel(this.n);
        BR.Game.start(this.n, { quiet: true });
        s.msg = '⚠ Bố cục không khớp màn gốc nên không áp dụng.';
      } else s.msg = 'Đã áp dụng cho màn ' + this.n + ' (lưu trên máy; Xuất edits-data.js để đưa vào bản build).';
      s.cand = null;
      this.syncLevel(true);
    },
    genOff() { // [BR playtest] bấm nút tự sinh khi đang tắt
      this.genState().msg = "Tự sinh bố cục đang TẠM TẮT ở bản Block Reveal! (màn = bố cục gốc của BR; chỉ còn bot đo). Bật lại: BR.CONFIG.autoGen = true trong js/br-levels.js.";
      this.render();
    },
    genProgress(text) {
      const g = this.genState();
      g.msg = text;
      const el = this.el && this.el.querySelector('.et-gprog');
      if (el) el.textContent = text;
    },
    genStart() {
      const g = this.genState();
      if (g.running) return;
      const n = this.n;
      const cancel = { cancelled: false };
      // v0.9.183: lưu / bỏ số cơ chế đặt tay trước khi sinh (getLevelDef áp qua Generator.applyMech)
      const d0 = BR.getLevelDef(n);
      if (!(d0.tutorial || d0.tutLayout || d0.carts)) {
        const draft = this.mechDraft();
        const had = BR.LevelEdit.mech(n);
        if (g.mechOn) BR.LevelEdit.setMech(n, draft);
        else if (had) BR.LevelEdit.setMech(n, null);
        // v0.9.187: lưu / bỏ hình dạng màn (lan màu · bậc thang ô chờ · xe thừa · cỡ xe) trước khi sinh
        const sdraft = this.shapeDraft();
        const shHad = BR.LevelEdit.shape(n);
        if (g.shapeOn) BR.LevelEdit.setShape(n, this.shapeFromDraft(sdraft));
        else if (shHad) BR.LevelEdit.setShape(n, null);
      }
      g.forDef = BR.getLevelDef(n);
      g.running = true; g.cancel = cancel; g.forN = n; g.result = null;
      const opts = Object.assign({}, this.GEN_PRESETS[g.preset].opts, { salt: g.salt, cancel });
      const names = { init: 'Khởi tạo', climb: 'Leo đồi', final: 'Chốt' };
      this.genProgress('Đang sinh…');
      this.render();
      BR.LevelGen.generate(n, opts, (p) => {
        const b = p.best || {};
        this.genProgress((names[p.phase] || p.phase) + ' ' + p.done + '/' + p.total + (b.casual != null ? ' · ẩu thua ' + this.pct(b.casual) : '') + (b.human != null ? ' · người ' + this.pct(b.human) : ''));
      }).then((R) => {
        g.running = false;
        if (R.cancelled) { g.msg = 'Đã dừng.'; g.result = null; } else {
          try { R.pred = BR.LevelGen.predict(R.layout); } catch (e) { R.pred = null; }
          g.result = R; g.msg = 'Xong.';
        }
        if (this.isOpen && this.tab === 'gen') this.render();
      }).catch((e) => {
        g.running = false; g.msg = 'Lỗi: ' + (e && e.message || e);
        if (this.isOpen && this.tab === 'gen') this.render();
      });
    },
    genApply() {
      const g = this.genState();
      const R = g.result;
      if (!R || g.forN !== this.n) return;
      const data = BR.LevelGen.toEdit(R.layout);
      // (v0.9.183: màn đặt số cơ chế — hộp băng lấy theo số đã đặt, không mang hộp băng chỉnh tay cũ sang)
      if (this.iceOverride !== undefined && !(g.forDef && g.forDef.mechTag)) data.ices = this.iceOverride;
      BR.LevelEdit.setLevel(this.n, data);
      BR.Game.start(this.n, { quiet: true });
      if (!BR.Game.state.layout.edited) { // bố cục không khớp màn gốc (tổng gem lệch tranh) → không giữ
        BR.LevelEdit.clearLevel(this.n);
        BR.Game.start(this.n, { quiet: true });
        g.msg = '⚠ Bố cục không khớp màn gốc nên không áp dụng.';
      } else g.msg = 'Đã áp dụng cho màn ' + this.n + ' (lưu trên máy; Xuất edits-data.js để đưa vào bản build).';
      g.result = null;
      this.syncLevel(true);
    },
    genMeasure() {
      const g = this.genState();
      if (g.running) return;
      const n = this.n;
      const lay = BR.Game.state && BR.Game.state.layout;
      if (!lay) return;
      const cancel = { cancelled: false };
      g.running = true; g.cancel = cancel;
      this.genProgress('Đang đo ε…');
      this.render();
      BR.LevelGen.measureAsync(lay, { games: 40, cancel }, (p) => this.genProgress('Đo ε ' + p.done + '/' + p.total)).then((m) => {
        g.running = false;
        if (m.cancelled) g.msg = 'Đã dừng.'; else { g.curve = { n, m, design: BR.getLevelDef(n).difficulty }; g.msg = 'Xong.'; }
        if (this.isOpen && this.tab === 'gen') this.render();
      }).catch((e) => {
        g.running = false; g.msg = 'Lỗi: ' + (e && e.message || e);
        if (this.isOpen && this.tab === 'gen') this.render();
      });
    },

    /* ---------- sinh hàng loạt: một khoảng màn, theo bậc độ khó, theo cơ chế có trong màn ----------
     * Chạy lần lượt BR.LevelGen.generate cho từng màn được chọn (dùng cấu hình + hạt ở trên, số cơ chế / hình dạng đã lưu của từng màn),
     * tự áp dụng kết quả vào BR.LevelEdit (lưu trên máy). Có "Hoàn tác đợt vừa rồi" trả lại bố cục cũ của các màn đã đổi. */
    batchState() {
      const g = this.genState();
      return g.batch || (g.batch = { open: false, from: this.n, to: Math.min(BR.LEVEL_COUNT, this.n + 9), tiers: {}, mechs: {}, skipTut: true, skipEdited: true, inBandOnly: true, useProfile: true, tries: 1, log: null, undo: null, undoMS: null });
    },
    // cơ chế có trong màn n (cùng cách tính với bảng xuất của Difficulty)
    levelMechs(n) {
      return BR.Difficulty.mechsOf(n);
    },
    // có hồ sơ theo bậc nào đang đặt không (tab "🏷 Tag độ khó")? → [{ key, name, color, text }]
    profileSummary() {
      const D = BR.Difficulty;
      const MN = Object.fromEntries(D.MECHANICS.map((m) => [m.key, m.icon]));
      return D.tiers().map((t) => {
        const p = D.tierGenOf(t.key);
        if (!p) return null;
        const parts = [];
        if (p.mech) for (const k of Object.keys(p.mech)) parts.push(MN[k] + (p.mech[k][0] === p.mech[k][1] ? p.mech[k][0] : p.mech[k][0] + '–' + p.mech[k][1]));
        if (p.shape && (p.shape.cartMin || p.shape.cartMax)) parts.push('xe ' + (p.shape.cartMin || '…') + '–' + (p.shape.cartMax || '…'));
        if (p.shape && (p.shape.unlockMax || p.shape.openMax)) parts.push('lan màu ' + (p.shape.unlockMax || '…') + '/' + (p.shape.openMax || '…'));
        return parts.length ? { key: t.key, name: t.name, color: t.color, text: parts.join(' ') } : null;
      }).filter(Boolean);
    },
    batchPick() {
      const b = this.batchState();
      const D = BR.Difficulty;
      const max = BR.LEVEL_COUNT;
      const a = Math.max(1, Math.min(max, Math.floor(b.from) || 1));
      const c = Math.max(1, Math.min(max, Math.floor(b.to) || a));
      const lo = Math.min(a, c), hi = Math.max(a, c);
      const tierKeys = Object.keys(b.tiers).filter((k) => b.tiers[k]);
      const mechKeys = Object.keys(b.mechs).filter((k) => b.mechs[k]);
      const list = [], skip = { tut: 0, edited: 0 };
      for (let n = lo; n <= hi; n++) {
        if (tierKeys.length && !tierKeys.includes(D.tierOf(n).key)) continue;
        if (mechKeys.length) { const have = this.levelMechs(n); if (!mechKeys.some((k) => have.includes(k))) continue; }
        if (b.skipTut && D.isTutorial(n)) { skip.tut++; continue; }
        if (b.skipEdited && BR.LevelEdit.level(n)) { skip.edited++; continue; }
        list.push(n);
      }
      return { list, skip, lo, hi };
    },
    batchPickHtml() {
      const g = this.genState();
      const b = this.batchState();
      const p = this.batchPick();
      const per = g.preset === 'fast' ? 15 : 60; // giây / màn, ước lượng thô
      const sec = p.list.length * per * Math.max(1, b.tries);
      let h = '<div class="et-bpickinfo">Khoảng <b>' + p.lo + '–' + p.hi + '</b> → sẽ sinh <b>' + p.list.length + '</b> màn' +
        (p.skip.tut ? ' · bỏ qua ' + p.skip.tut + ' màn hướng dẫn' : '') + (p.skip.edited ? ' · bỏ qua ' + p.skip.edited + ' màn đã có bố cục' : '') +
        (p.list.length ? ' · ước tính ≈ ' + (sec < 90 ? Math.round(sec) + ' giây' : Math.round(sec / 60) + ' phút') + ' tối đa' : '') + '</div>';
      if (!g.running) {
        h += '<div class="et-btns"><button data-a="bstart" class="green"' + (p.list.length ? '' : ' disabled') + '>🎲 Sinh ' + p.list.length + ' màn</button>' +
          (b.undo && Object.keys(b.undo).length ? '<button data-a="bundo">↩ Hoàn tác đợt vừa rồi (' + Object.keys(b.undo).length + ' màn)</button>' : '') + '</div>';
      }
      return h;
    },
    batchHtml() {
      const b = this.batchState();
      const D = BR.Difficulty;
      let h = '<div class="et-stat et-batch"><label><input type="checkbox" data-g="b_open"' + (b.open ? ' checked' : '') + '> <b>🗂 Sinh hàng loạt (khoảng màn / theo bậc / theo cơ chế)</b></label>';
      if (b.open) {
        const chk = (key, label, on, tip) => '<label' + (tip ? ' title="' + esc(tip) + '"' : '') + '><input type="checkbox" data-g="' + key + '"' + (on ? ' checked' : '') + '> ' + label + '</label>';
        h += '<div class="et-btns"><label>Từ màn <input class="et-num" data-g="b_from" type="number" min="1" max="' + BR.LEVEL_COUNT + '" step="1" value="' + b.from + '"></label>' +
          '<label>đến màn <input class="et-num" data-g="b_to" type="number" min="1" max="' + BR.LEVEL_COUNT + '" step="1" value="' + b.to + '"></label></div>' +
          '<div class="et-btns"><span>Bậc (không chọn = mọi bậc):</span>' + D.allTiers().map((t) => chk('b_tier_' + t.key, '<span style="color:' + t.color + '">' + esc(t.name) + '</span>', b.tiers[t.key])).join('') + '</div>' +
          '<div class="et-btns"><span>Màn có cơ chế (không chọn = mọi màn; chọn nhiều = có ít nhất một):</span>' + D.MECHANICS.map((m) => chk('b_mech_' + m.key, m.icon + ' ' + esc(m.vi), b.mechs[m.key])).join('') + '</div>' +
          '<div class="et-btns">' + chk('b_skipTut', 'Bỏ qua màn hướng dẫn', b.skipTut) +
          chk('b_skipEdited', 'Bỏ qua màn đã có bố cục chỉnh tay / đã sinh', b.skipEdited, 'Bỏ chọn = ghi đè bố cục đang có (vẫn hoàn tác được bằng nút “Hoàn tác đợt vừa rồi”)') +
          chk('b_inBand', 'Chỉ áp dụng khi nằm trong dải mục tiêu', b.inBandOnly) +
          chk('b_profile', 'Theo hồ sơ từng bậc (tab 🏷 Tag độ khó)', b.useProfile, 'Mỗi màn được đặt số cơ chế / cỡ xe / lan màu theo bậc độ khó của nó (Dễ · Thường · Khó · Siêu khó) trước khi sinh. Ghi đè số cơ chế / hình dạng đã đặt tay cho màn đó. Bậc nào chưa có hồ sơ thì giữ như cũ.') +
          '<label title="Ngoài dải thì thử lại với hạt kế tiếp, tối đa số lần này">Thử tối đa <input class="et-num" data-g="b_tries" type="number" min="1" max="5" step="1" value="' + b.tries + '"> lần / màn</label></div>' +
          (b.useProfile ? '<div class="et-bprof"><small>' + (this.profileSummary().length ? 'Hồ sơ đang đặt: ' + this.profileSummary().map((s) => '<b style="color:' + s.color + '">' + esc(s.name) + '</b> ' + esc(s.text)).join(' · ') : 'Chưa có hồ sơ bậc nào (đặt ở tab 🏷 Tag độ khó của Level Studio) — màn sinh theo luật thiết kế như thường.') + '</small></div>' : '') +
          '<div class="et-bpick">' + this.batchPickHtml() + '</div>' +
          '<small>Dùng “Cấu hình” và “Hạt” ở trên; số cơ chế / hình dạng đã đặt cho từng màn được giữ. Kết quả lưu trên máy (Xuất edits-data.js để đưa vào bản build).</small>';
      }
      if (b.log) {
        const cnt = {};
        for (const r of b.log) cnt[r.st] = (cnt[r.st] || 0) + 1;
        const ICON = { ok: '✔', out: '⚠', mismatch: '✗', err: '✗' };
        h += '<div class="et-bsum">Kết quả: ' + [['ok', 'đã áp dụng'], ['out', 'ngoài dải'], ['mismatch', 'không khớp màn gốc'], ['err', 'lỗi']].filter(([k]) => cnt[k]).map(([k, l]) => '<b>' + cnt[k] + '</b> ' + l).join(' · ') + (b.stopped ? ' · <b class="warn">đã dừng</b>' : '') + '</div>' +
          '<div class="et-blog" style="max-height:180px;overflow:auto;font-size:11px">' + b.log.map((r) => '<div class="' + (r.st === 'ok' ? '' : 'warn') + '">' + ICON[r.st] + ' màn ' + r.n + ': ' + esc(r.msg) + '</div>').join('') + '</div>';
      }
      return h + '</div>';
    },
    batchInput(key, el) {
      const b = this.batchState();
      if (key === 'b_open') { b.open = !!el.checked; this.render(); return; }
      if (key === 'b_from') b.from = Math.floor(+el.value) || 1;
      else if (key === 'b_to') b.to = Math.floor(+el.value) || 1;
      else if (key === 'b_tries') b.tries = Math.max(1, Math.min(5, Math.floor(+el.value) || 1));
      else if (key === 'b_skipTut') b.skipTut = !!el.checked;
      else if (key === 'b_skipEdited') b.skipEdited = !!el.checked;
      else if (key === 'b_inBand') b.inBandOnly = !!el.checked;
      else if (key === 'b_profile') { b.useProfile = !!el.checked; this.render(); return; }
      else if (key.indexOf('b_tier_') === 0) b.tiers[key.slice(7)] = !!el.checked;
      else if (key.indexOf('b_mech_') === 0) b.mechs[key.slice(7)] = !!el.checked;
      const box = this.el.querySelector('.et-bpick');
      if (box) box.innerHTML = this.batchPickHtml();
    },
    async batchStart() {
      const g = this.genState();
      if (g.running) return;
      const b = this.batchState();
      const list = this.batchPick().list;
      if (!list.length) return;
      const G = BR.Generator, LE = BR.LevelEdit;
      const cancel = { cancelled: false };
      const clone = (x) => (x ? JSON.parse(JSON.stringify(x)) : null);
      const opts0 = this.GEN_PRESETS[g.preset].opts;
      const log = b.log = [];
      const undo = b.undo = {};
      const undoMS = b.undoMS = {}; // số cơ chế / hình dạng trước đợt (chỉ màn được áp hồ sơ bậc)
      b.stopped = false;
      g.running = true; g.cancel = cancel; g.result = null;
      this.render();
      const restore = (n) => { if (undo[n]) LE.setLevel(n, undo[n]); else LE.clearLevel(n); };
      try {
        for (let i = 0; i < list.length; i++) {
          const n = list[i];
          if (cancel.cancelled) break;
          const head = '[' + (i + 1) + '/' + list.length + '] màn ' + n + ' — ';
          this.genProgress(head + 'đang sinh…');
          undo[n] = LE.isLocal(n) ? clone(LE.level(n)) : null;
          // hồ sơ theo bậc (tab "🏷 Tag độ khó" của Level Studio): đặt số cơ chế / hình dạng của màn TRƯỚC khi sinh; hỏng / không áp dụng thì trả lại
          const prof = b.useProfile ? BR.Difficulty.profileFor(n) : null;
          if (prof && (Object.keys(prof.mech).length || Object.keys(prof.shape).length)) {
            undoMS[n] = { mech: clone(LE.mech(n)), shape: clone(LE.shape(n)) };
            if (Object.keys(prof.mech).length) LE.setMech(n, Object.assign({}, LE.mech(n) || {}, prof.mech));
            if (Object.keys(prof.shape).length) LE.setShape(n, Object.assign({}, LE.shape(n) || {}, prof.shape));
          }
          const rollMS = () => { if (undoMS[n]) { LE.setMech(n, undoMS[n].mech); LE.setShape(n, undoMS[n].shape); delete undoMS[n]; } };
          let R = null, tried = 0;
          try {
            for (let t = 0; t < b.tries; t++) {
              tried++;
              R = await BR.LevelGen.generate(n, Object.assign({}, opts0, { salt: g.salt + t, cancel }), (p) => {
                const bb = p.best || {};
                this.genProgress(head + (p.phase === 'init' ? 'khởi tạo' : p.phase === 'climb' ? 'leo đồi' : 'chốt') + ' ' + p.done + '/' + p.total + (tried > 1 ? ' (lần ' + tried + ')' : '') + (bb.casual != null ? ' · ẩu thua ' + this.pct(bb.casual) : ''));
              });
              if (R.cancelled || R.report.inBand !== false) break;
            }
          } catch (e) { log.push({ n, st: 'err', msg: String(e && e.message || e) }); delete undo[n]; rollMS(); continue; }
          if (R.cancelled) { delete undo[n]; rollMS(); break; }
          const f = R.report.final || {};
          const stat = 'ẩu thua ' + this.pct(f.casual) + ' · người ' + this.pct(f.human) + (tried > 1 ? ' · hạt +' + (tried - 1) : '') + (undoMS[n] ? ' · hồ sơ bậc ' + BR.Difficulty.tierOf(n).name : '');
          if (R.report.inBand === false && b.inBandOnly) { log.push({ n, st: 'out', msg: 'chưa vào dải mục tiêu — không áp dụng (' + stat + ')' }); delete undo[n]; rollMS(); continue; }
          const data = BR.LevelGen.toEdit(R.layout);
          const ov = LE.level(n);
          const def = BR.getLevelDef(n);
          if (!def.mechTag && ov && ov.ices && ov.key === data.key) data.ices = ov.ices;
          LE.setLevel(n, data);
          let edited = false;
          try { edited = !!G.generate(BR.getLevelDef(n)).edited; } catch (e) { edited = false; }
          if (!edited) { restore(n); delete undo[n]; rollMS(); log.push({ n, st: 'mismatch', msg: 'bố cục không khớp màn gốc (tổng gem lệch tranh) — giữ nguyên' }); continue; }
          log.push({ n, st: R.report.inBand === false ? 'out' : 'ok', msg: (R.report.inBand === false ? 'áp dụng dù ngoài dải (' : 'đã áp dụng (') + stat + ')' });
          if (i % 5 === 4 && this.isOpen && this.tab === 'gen') this.render();
        }
        b.stopped = cancel.cancelled;
        g.msg = (cancel.cancelled ? 'Đã dừng. ' : 'Xong. ') + log.length + '/' + list.length + ' màn đã xử lý.';
      } finally {
        g.running = false;
        BR.Game.start(this.n, { quiet: true });
        if (this.isOpen) this.syncLevel(true);
      }
    },
    batchUndo() {
      const b = this.batchState();
      const g = this.genState();
      if (g.running || !b.undo) return;
      const ns = Object.keys(b.undo);
      for (const k of ns) { if (b.undo[k]) BR.LevelEdit.setLevel(+k, b.undo[k]); else BR.LevelEdit.clearLevel(+k); }
      for (const k of Object.keys(b.undoMS || {})) { BR.LevelEdit.setMech(+k, b.undoMS[k].mech); BR.LevelEdit.setShape(+k, b.undoMS[k].shape); }
      b.undo = null; b.undoMS = null; b.log = null;
      g.msg = 'Đã hoàn tác ' + ns.length + ' màn về bố cục trước đợt sinh.';
      BR.Game.start(this.n, { quiet: true });
      this.syncLevel(true);
    },

    lookHtml() {
      const L = BR.Render.look;
      let h = '<p class="note">Kéo chấm vàng để đổi hướng đèn: tâm = đèn chiếu thẳng từ trên, mép = đèn thấp (15°). Mặt tranh luôn nhận đúng lượng sáng → màu ô trên tranh vẫn bằng màu xe.</p>';
      h += '<div class="et-pad"><canvas width="170" height="170"></canvas><div class="et-padv">Hướng đèn <b>' + Math.round(L.lightAz) + '°</b><br>(180° = từ trái)<br>Độ cao <b>' + Math.round(L.lightEl) + '°</b></div></div>';
      for (const [k, label, min, max, step] of LOOK_UI) h += slider(k, label, min, max, step, L[k]);
      h += '<div class="et-btns"><button data-a="lookreset">Về mặc định</button></div>';
      return h;
    },

    layoutHtml() {
      const L = BR.Render.look;
      let h = '<p class="note">Dời theo % khung game (ngang: + sang phải · dọc: + xuống), cỡ phóng quanh tâm. Khung iPhone (iphone.html) ' +
        'đã bỏ thanh trạng thái: kéo "Dời dọc" âm để đưa coin / nút Level / nút cài đặt lên vùng hai bên Dynamic Island. ' +
        'Mẹo: trong iphone.html bấm <b>🛠 Chỉnh bố cục</b> — công cụ mở ở cửa sổ riêng, kéo thanh trượt bên này thì khung iPhone đổi theo ngay.</p>';
      for (const [title, rows] of LAYOUT_UI) {
        h += '<div class="et-grp">' + title + '</div>';
        for (const [k, label, min, max, step] of rows) h += slider(k, label, min, max, step, L[k]);
      }
      h += '<div class="et-btns"><button data-a="layoutreset">Về mặc định (bố cục)</button></div>';
      return h;
    },

    drawPad() {
      const cv = this.el.querySelector('.et-pad canvas');
      if (!cv) return;
      const g = cv.getContext('2d');
      const R = 75;
      const cx = 85;
      const cy = 85;
      g.clearRect(0, 0, 170, 170);
      g.fillStyle = '#2a2450';
      g.beginPath();
      g.arc(cx, cy, R, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      for (const r of [R / 3, (2 * R) / 3, R]) {
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.font = '10px Segoe UI';
      g.fillText('trái', 6, cy - 4);
      g.fillText('phải', 146, cy - 4);
      g.fillText('trên', cx - 10, 12);
      g.fillText('dưới', cx - 12, 166);
      const p = this.padPos();
      g.strokeStyle = 'rgba(255,214,74,0.6)';
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(p.x, p.y);
      g.stroke();
      g.fillStyle = '#ffd64a';
      g.beginPath();
      g.arc(p.x, p.y, 8, 0, Math.PI * 2);
      g.fill();
    },
    // hướng đèn → vị trí chấm trên bàn kéo (y màn hình hướng xuống)
    padPos() {
      const L = BR.Render.look;
      const r = (75 * (90 - L.lightEl)) / 75;
      const a = (L.lightAz * Math.PI) / 180;
      return { x: 85 + r * Math.cos(a), y: 85 - r * Math.sin(a) };
    },
    padSet(e) {
      const cv = this.el.querySelector('.et-pad canvas');
      const rc = cv.getBoundingClientRect();
      const x = ((e.clientX - rc.left) * 170) / rc.width - 85;
      const y = 85 - ((e.clientY - rc.top) * 170) / rc.height;
      const r = Math.min(75, Math.hypot(x, y));
      const az = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
      this.applyLook({ lightAz: Math.round(az), lightEl: Math.round(90 - r) }, 'light');
      const v = this.el.querySelector('.et-padv');
      if (v) v.innerHTML = 'Hướng đèn <b>' + Math.round(BR.Render.look.lightAz) + '°</b><br>(180° = từ trái)<br>Độ cao <b>' + Math.round(BR.Render.look.lightEl) + '°</b>';
      this.drawPad();
    },

    applyLook(patch, how) {
      BR.LevelEdit.setLook(patch);
      if (how === 'view') {
        BR.BoardView.alignFrame();
        for (const p of BR.Pieces.map.values()) if (p.cart && p.cart.view) BR.Render.applyCartView(p.cart.view);
      } else if (how === 'rebuild') {
        if (!BR.Game.rebuildView()) setTimeout(() => BR.Game.rebuildView(), 400);
      } else if (how === 'layout') {
        BR.Game.relayout();
      }
    },

    // ---------- sự kiện ----------
    onClick(e) {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      const a = b.dataset.a;
      if (a !== 'resetall') this.confirmReset = false;
      if (a === 'tab') {
        this.clearToast();
        this.tab = b.dataset.v;
        this.cancelQueueAction();
      } else if (a === 'txdel' || a === 'txrestore') {
        const key = this.tutKey(b);
        if (key != null) {
          BR.LevelEdit.setTutText(key, a === 'txdel' ? '' : null);
          this.tutApplied();
          this.render();
        }
      } else if (a === 'mode') {
        this.setQueueMode(b.dataset.v);
        if (b.dataset.v === 'ice') this.el.querySelector('.et-ice').scrollIntoView({ block: 'nearest' });
      } else if (a === 'cart' || a === 'unlinkCard') {
        const card = b.closest('.et-card');
        const at = [+card.dataset.j, +card.dataset.i];
        if (a === 'unlinkCard') {
          this.sel = at;
          this.act('unlink');
        } else if (this.queueMode === 'move') this.selectCart(at);
        else this.pickCart(at);
      } else if (a === 'startLink') {
        const selected = this.cur();
        const error = selected?.k != null ? 'Xe đã có xích. Hãy bỏ xích cũ trước.' :
          selected && BR.LevelEdit.isShelfColumn(this.base, this.sel[0]) ? 'Xe trên kệ không nối xích.' : '';
        if (error) this.toast(error, 2200);
        this.setQueueMode('link', selected && !error ? this.sel : null);
        this.el.querySelector('.et-modes').scrollIntoView({ block: 'nearest' });
      } else if (a === 'pickIce') {
        this.iceSel = +b.dataset.v;
        this.render();
      } else if (a === 'addIce') this.addIce();
      else if (a === 'removeIce') this.saveIces(this.ices.filter((box, index) => index !== this.iceSel));
      else if (a === 'close') this.close();
      else if (a === 'lv' || a === 'go') {
        const inp = this.el.querySelector('.et-num');
        const n = Math.max(1, Math.min(BR.LEVEL_COUNT, a === 'go' ? +inp.value || this.n : this.n + +b.dataset.v));
        BR.UI.hide();
        BR.Game.start(n, { quiet: true });
        this.syncLevel(true);
      } else if (a === 'restart') {
        BR.Game.start(this.n, { quiet: true });
        this.syncLevel(true);
      } else if (a === 'export') {
        this.exportFile();
      } else if (a === 'resetall') {
        if (!this.confirmReset) {
          this.confirmReset = true;
          this.render();
          return;
        }
        this.confirmReset = false;
        BR.LevelEdit.resetLocal();
        BR.Game.start(this.n || 1, { quiet: true });
        BR.Game.rebuildView();
        this.syncLevel(true);
      } else if (a === 'lookreset') {
        BR.LevelEdit.resetLook(LOOK_KEYS); // v0.9.9: chỉ phần hình & ánh sáng (bố cục về mặc định riêng ở tab Bố cục)
        BR.Game.rebuildView();
        BR.BoardView.alignFrame();
        this.render();
      } else if (a === 'layoutreset') {
        BR.LevelEdit.resetLook(LAYOUT_KEYS);
        BR.Game.relayout();
        this.render();
      } else if (BR.CONFIG && BR.CONFIG.autoGen === false && /^(psmooth|papply|gstart|bstart|bundo|gapply|saapply|sabatch|shapepreset)$/.test(a)) {
        this.genOff(); // [BR playtest] tự sinh tạm tắt
      } else if (a === 'psmooth') this.patchSmooth();
      else if (a === 'papply') this.patchApply();
      else if (a === 'gstart') this.genStart();
      else if (a === 'gstop') { if (this.gen && this.gen.cancel) this.gen.cancel.cancelled = true; }
      else if (a === 'bstart') this.batchStart();
      else if (a === 'bundo') this.batchUndo();
      else if (a === 'saapply') this.shapeAllApply();
      else if (a === 'sacancel') { this.shapeAllState().confirm = false; this.render(); }
      else if (a === 'saundo') this.shapeAllUndo();
      else if (a === 'sabatch') this.shapeAllToBatch();
      else if (a === 'saexport') this.exportFile();
      else if (a === 'gapply') this.genApply();
      else if (a === 'gmeasure') this.genMeasure();
      else if (a === 'shapepreset') { const g = this.genState(); this.shapeDraft(); Object.assign(g.shape, this.SHAPE_REC, { reachTo: Math.min(this.SHAPE_REC.reachTo, BR.Rules.usableSlots(BR.CONFIG.slotCount || 5)) }); g.shapeOn = true; this.render(); }
      else this.act(a);
    },
    onInput(e) {
      if (e.target.dataset && e.target.dataset.t != null) {
        const key = this.tutKey(e.target);
        if (key != null) {
          BR.LevelEdit.setTutText(key, e.target.value);
          this.tutApplied();
          const row = e.target.closest('.et-tx');
          const has = Object.prototype.hasOwnProperty.call(BR.LevelEdit.tutText(), key);
          row.classList.toggle('mod', has);
          row.classList.toggle('del', has && e.target.value === '');
        }
        return;
      }
      if (e.target.dataset && e.target.dataset.p === 'cut') {
        this.patchState().cut = e.target.value;
        return;
      }
      const gk = e.target.dataset && e.target.dataset.g;
      if (gk) {
        const g = this.genState();
        if (gk.indexOf('b_') === 0) { this.batchInput(gk, e.target); return; }
        if (gk === 'mechon') { this.mechDraft(); g.mechOn = !!e.target.checked; this.render(); }
        else if (gk.indexOf('m_') === 0) { this.mechDraft(); g.mech[gk.slice(2)] = Math.max(0, Math.floor(+e.target.value) || 0); }
        else if (gk.indexOf('sa_') === 0) this.shapeAllInput(gk, e.target);
        else if (gk === 'shapeon') { this.shapeDraft(); g.shapeOn = !!e.target.checked; this.render(); }
        else if (gk.indexOf('s_') === 0) { this.shapeDraft(); const v = +e.target.value; g.shape[gk.slice(2)] = Number.isFinite(v) ? Math.max(0, v) : 0; }
        else if (gk === 'preset') g.preset = e.target.value;
        else if (gk === 'salt') g.salt = Math.max(0, Math.floor(+e.target.value) || 0);
        return;
      }
      const k = e.target.dataset && e.target.dataset.k;
      if (!k) return;
      const row = rowOf(k);
      this.applyLook({ [k]: +e.target.value }, row ? row[5] : 'light');
      const span = e.target.parentElement.querySelector('b');
      if (span) span.textContent = fmt(+e.target.value, row ? row[4] : 1);
    },
    onDown(e) {
      if (e.button !== 0) return;
      const canvas = e.target.closest('.et-ice-map');
      if (canvas) {
        const [x, y] = this.icePoint(e, canvas);
        const index = this.ices.findIndex((box) => x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h);
        if (index < 0) return;
        this.iceSel = index;
        this.render();
        if (!this.iceReadOnly) this.iceDrag = { index, x, y, canvas: this.el.querySelector('.et-ice-map') };
        e.preventDefault();
        return;
      }
      if (e.target.closest('.et-pad canvas')) {
        this.padDrag = true;
        this.padSet(e);
        e.preventDefault();
        return;
      }
      const card = e.target.closest('.et-card');
      if (!card || this.queueMode !== 'move') return;
      this.drag = { j: +card.dataset.j, i: +card.dataset.i, x: e.clientX, y: e.clientY, moving: false, el: card };
      e.preventDefault();
    },
    onMove(e) {
      const iceDrag = this.iceDrag;
      if (iceDrag) {
        const [x, y] = this.icePoint(e, iceDrag.canvas);
        const box = this.ices[iceDrag.index];
        iceDrag.preview = x !== iceDrag.x || y !== iceDrag.y ? { ...box, x: box.x + x - iceDrag.x, y: box.y + y - iceDrag.y } : null;
        this.drawIceMap();
        return;
      }
      if (this.padDrag) {
        this.padSet(e);
        return;
      }
      const d = this.drag;
      if (!d) return;
      if (!d.moving && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) {
        d.moving = true;
        d.el.classList.add('dragging');
      }
      if (!d.moving) return;
      d.el.style.transform = 'translate(' + (e.clientX - d.x) + 'px,' + (e.clientY - d.y) + 'px)';
      const t = this.dropTarget(e);
      for (const m of this.el.querySelectorAll('.et-card.mark, .et-drop.mark')) m.classList.remove('mark');
      if (t && t.el) t.el.classList.add('mark');
      d.target = t;
    },
    selectCart([j, i]) {
      this.sel = this.sel && this.sel[0] === j && this.sel[1] === i ? null : [j, i];
      this.render();
    },
    onUp() {
      if (this.iceDrag) {
        const { index, preview } = this.iceDrag;
        this.iceDrag = null;
        this.drawIceMap();
        if (preview) this.editIce(index, preview);
        return;
      }
      if (this.padDrag) {
        this.padDrag = false;
        return;
      }
      const d = this.drag;
      this.drag = null;
      if (!d) return;
      if (!d.moving) {
        this.selectCart([d.j, d.i]);
        return;
      }
      const t = d.target;
      if (!t || (t.j === d.j && (t.i === d.i || t.i === d.i + 1))) {
        this.render();
        return;
      }
      this.move(d.j, d.i, t.j, t.i);
      this.commit();
    },
    // chỗ thả: cột dưới con trỏ + vị trí chen vào (trước xe có tâm thấp hơn con trỏ)
    dropTarget(e) {
      let best = null;
      for (const col of this.el.querySelectorAll('.et-col')) {
        const r = col.getBoundingClientRect();
        if (e.clientX < r.left - 6 || e.clientX > r.right + 6) continue;
        const j = +col.dataset.j;
        const cards = [...col.querySelectorAll('.et-card')].filter((c) => !c.classList.contains('dragging'));
        let i = this.cols[j].length;
        let el = col.querySelector('.et-drop');
        for (const c of cards) {
          const rc = c.getBoundingClientRect();
          if (e.clientY < rc.top + rc.height / 2) {
            i = +c.dataset.i;
            el = c;
            break;
          }
        }
        best = { j, i, el };
      }
      return best;
    },
  };

  BR.EditTool = ET;
})();
