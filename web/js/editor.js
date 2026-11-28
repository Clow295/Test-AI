/* Bảng độ khó: biểu đồ thanh của cả 1000 màn — mỗi thanh là một màn, chiều cao = độ khó 0–100.
 * Kéo trực tiếp trên thanh để chỉnh (Vẽ / Làm mượt / Nâng-hạ / Chọn vùng), lăn chuột để phóng to,
 * mẫu đường cong, đo độ khó thật bằng người chơi mô phỏng, chơi thử màn bất kỳ, xuất/nhập file.
 * Mọi thay đổi tự lưu trên máy (localStorage); "Xuất file" để thay js/difficulty-data.js. */
(function () {
  const BR = (window.BR = window.BR || {});
  const Dif = () => BR.Difficulty;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MEASURE_KEY = 'br_measured_v3'; // v2: màn hướng dẫn tranh nhỏ, băng, máy bắn · v3: tranh 14 màu, thua ở ô thứ 6 — bỏ số đo cũ
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  const HTML = `
  <div class="ed-shell">
    <header class="ed-head">
      <div class="ed-brand">
        <div class="ed-logo"><i></i><i></i><i></i><i></i></div>
        <div>
          <h1>Bảng độ khó</h1>
          <p><b data-k="count"></b> màn · kéo trên thanh để chỉnh · tự lưu trên máy</p>
        </div>
      </div>
      <div class="ed-head-actions">
        <span class="ed-state" data-k="state"></span>
        <button class="ed-btn icon" data-a="undo" title="Hoàn tác (Ctrl+Z)">↶</button>
        <button class="ed-btn icon" data-a="redo" title="Làm lại (Ctrl+Y)">↷</button>
        <button class="ed-btn" data-a="template" title="Áp một đường cong mẫu cho vùng chọn / vùng đang xem">✨ Mẫu đường cong</button>
        <div class="ed-menu-wrap">
          <button class="ed-btn" data-a="exportMenu">⬇ Xuất file</button>
          <div class="ed-menu" data-k="exportMenu">
            <button data-a="exportJS"><b>difficulty-data.js</b><span>Chép đè vào thư mục <code>js/</code> → thành mặc định của game</span></button>
            <button data-a="exportCSV"><b>Bảng tính CSV</b><span>Mở bằng Excel / Google Sheets</span></button>
          </div>
        </div>
        <button class="ed-btn" data-a="import" title="Nhận file difficulty-data.js, JSON hoặc CSV (cột 1 = màn, cột 2 = độ khó)">⬆ Nhập file</button>
        <button class="ed-btn ghost" data-a="reset">Về mặc định</button>
        <button class="ed-btn primary" data-a="close">Xong</button>
      </div>
    </header>
    <div class="ed-toolbar">
      <div class="ed-seg" data-k="tools">
        <button data-tool="paint" title="Vẽ (B): bấm / kéo ngang trên các thanh để đặt độ khó">✏️ Vẽ</button>
        <button data-tool="smooth" title="Làm mượt (S): kéo qua các thanh để bớt gồ ghề">〰 Làm mượt</button>
        <button data-tool="shift" title="Nâng / hạ (H): kéo lên xuống — cả vùng chọn, hoặc quanh chỗ bấm">↕ Nâng / hạ</button>
        <button data-tool="select" title="Chọn vùng (V): kéo để chọn nhiều màn (hoặc giữ Shift khi kéo)">⬚ Chọn vùng</button>
      </div>
      <div class="ed-zoom">
        <button class="ed-btn icon" data-a="zoomOut" title="Thu nhỏ (−)">−</button>
        <span data-k="zoom"></span>
        <button class="ed-btn icon" data-a="zoomIn" title="Phóng to (+)">+</button>
        <button class="ed-btn small" data-a="zoomAll">Cả 1000</button>
      </div>
      <div class="ed-legend" data-k="legend"></div>
    </div>
    <div class="ed-overview-wrap"><canvas class="ed-overview" data-k="overview"></canvas></div>
    <div class="ed-chart-wrap" data-k="chartWrap">
      <canvas class="ed-chart" data-k="chart"></canvas>
      <div class="ed-tip" data-k="tip"></div>
    </div>
    <div class="ed-bottom">
      <section class="ed-card" data-k="card"></section>
      <section class="ed-panel" data-k="panel"></section>
    </div>
    <div class="ed-modal hidden" data-k="modal"></div>
    <div class="ed-toast" data-k="toast"></div>
    <input type="file" accept=".js,.json,.csv,.txt" hidden data-k="file" />
  </div>`;

  const Editor = {
    el: null,
    isOpen: false,
    v0: 0, // chỉ số (0-based) màn đầu tiên đang xem
    vc: 100, // số màn đang xem
    sel: 1, // màn đang chọn (thẻ màn)
    range: null, // [a, b] vùng chọn (số màn, gồm hai đầu)
    tool: 'paint',
    hover: -1,
    undoStack: [],
    redoStack: [],
    measured: {},
    measuring: null,
    preview: null, // {a, b, values}
    thumbCache: new Map(),

    // ---------- Mở / đóng ----------
    open(level) {
      Dif().ensure();
      if (!this.el) this.build();
      this.isOpen = true;
      this.el.classList.remove('hidden');
      document.body.classList.add('editor-open');
      const n = clamp(level || (BR.Game && BR.Game.levelNo) || 1, 1, this.count());
      this.resize();
      this.setView(this.v0, this.vc);
      this.select(n, true);
      this.updateState();
      this.renderPanel();
      this.draw();
    },
    close() {
      if (!this.el) return;
      this.stopMeasure();
      this.closeModal();
      this.isOpen = false;
      this.el.classList.add('hidden');
      document.body.classList.remove('editor-open');
      if (this.onClose) this.onClose();
    },
    count() {
      return Dif().count();
    },
    levels() {
      return Dif().ensure().levels;
    },

    build() {
      const el = document.createElement('div');
      el.id = 'editor';
      el.className = 'hidden';
      el.innerHTML = HTML;
      document.body.appendChild(el);
      this.el = el;
      this.k = {};
      el.querySelectorAll('[data-k]').forEach((x) => { this.k[x.dataset.k] = x; });
      this.k.count.textContent = this.count();
      try {
        this.measured = JSON.parse(localStorage.getItem(MEASURE_KEY) || '{}') || {};
      } catch (e) {
        this.measured = {};
      }
      el.addEventListener('click', (e) => this.onClick(e));
      el.addEventListener('input', (e) => this.onInput(e));
      el.addEventListener('change', (e) => this.onInput(e, true));
      this.k.file.addEventListener('change', () => this.importFile());
      this.bindChart();
      this.bindOverview();
      window.addEventListener('resize', () => {
        if (this.isOpen) {
          this.resize();
          this.draw();
        }
      });
      window.addEventListener('keydown', (e) => this.onKey(e));
      this.setTool('paint');
    },

    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      for (const c of [this.k.chart, this.k.overview]) {
        const w = Math.max(10, c.clientWidth);
        const h = Math.max(10, c.clientHeight);
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    },

    // ---------- Hoàn tác ----------
    snapshot() {
      const D = Dif().ensure();
      return {
        levels: D.levels.slice(), normalFrom: D.normalFrom, hardFrom: D.hardFrom, superFrom: D.superFrom,
        tutorialCount: D.tutorialCount, unlock: Object.assign({}, D.unlock), cols: Object.assign({}, D.cols),
      };
    },
    restore(s) {
      const D = Dif().ensure();
      D.levels = s.levels.slice();
      D.normalFrom = s.normalFrom;
      D.hardFrom = s.hardFrom;
      D.superFrom = s.superFrom;
      D.tutorialCount = s.tutorialCount;
      D.unlock = Object.assign({}, s.unlock);
      if (s.cols) D.cols = Object.assign({}, s.cols);
    },
    pushUndo() {
      this.undoStack.push(this.snapshot());
      if (this.undoStack.length > 120) this.undoStack.shift();
      this.redoStack.length = 0;
    },
    undo() {
      if (!this.undoStack.length) return this.toast('Không còn gì để hoàn tác');
      this.redoStack.push(this.snapshot());
      this.restore(this.undoStack.pop());
      this.changed(true);
    },
    redo() {
      if (!this.redoStack.length) return;
      this.undoStack.push(this.snapshot());
      this.restore(this.redoStack.pop());
      this.changed(true);
    },
    // Sau mỗi thay đổi: lưu (trễ một chút để không ghi liên tục khi đang kéo), vẽ lại.
    changed(panelToo) {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => {
        Dif().save();
        this.updateState();
      }, 250);
      if (panelToo) this.renderPanel();
      this.syncCard();
      this.draw();
    },
    updateState() {
      const s = this.k.state;
      s.textContent = Dif().custom ? '● Đã chỉnh — lưu trên máy này (Xuất file để dùng ở máy khác)' : '● Đang dùng file mặc định';
      s.classList.toggle('custom', !!Dif().custom);
    },

    // ---------- Xem / chọn ----------
    setView(v0, vc) {
      const N = this.count();
      this.vc = clamp(Math.round(vc), Math.min(20, N), N);
      this.v0 = clamp(Math.round(v0), 0, N - this.vc);
      this.k.zoom.textContent = 'Màn ' + (this.v0 + 1) + '–' + (this.v0 + this.vc);
      const mb = this.k.panel.querySelector('[data-a="measureView"]');
      if (mb) mb.textContent = 'Đo màn ' + (this.v0 + 1) + '–' + (this.v0 + this.vc);
      this.draw();
    },
    // Mức nền của một đoạn (bỏ qua các đỉnh KHÓ): phân vị 30% của các màn trong đoạn.
    baseline(a, b) {
      const L = this.levels().slice(Math.max(0, a - 1), Math.min(this.count(), b)).sort((x, y) => x - y);
      return L.length ? L[Math.floor(L.length * 0.3)] : 30;
    },
    zoom(f, centerIdx) {
      const c = centerIdx == null ? this.v0 + this.vc / 2 : centerIdx;
      const vc = clamp(this.vc * f, 20, this.count());
      const rel = (c - this.v0) / this.vc;
      this.setView(c - rel * vc, vc);
    },
    select(n, ensureVisible) {
      this.sel = clamp(n, 1, this.count());
      if (ensureVisible && (this.sel - 1 < this.v0 || this.sel - 1 >= this.v0 + this.vc)) this.setView(this.sel - 1 - this.vc / 2, this.vc);
      this.renderCard();
      this.draw();
    },
    setTool(t) {
      this.tool = t;
      this.k.tools.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
      this.k.chart.style.cursor = t === 'select' ? 'cell' : t === 'shift' ? 'ns-resize' : 'crosshair';
    },

    // ---------- Biểu đồ chính ----------
    geom() {
      const c = this.k.chart;
      const w = c.clientWidth;
      const h = c.clientHeight;
      const bwRaw = (w - 54 - 50) / this.vc;
      const thumb = bwRaw >= 13 ? Math.min(30, Math.floor(bwRaw - 2)) : 0;
      const g = { w, h, L: 54, R: 50, T: 16, B: 24 + (thumb ? thumb + 8 : 0), thumb };
      g.pw = w - g.L - g.R;
      g.ph = h - g.T - g.B;
      g.bw = g.pw / this.vc;
      return g;
    },
    idxAt(x, g) {
      return clamp(Math.floor((x - g.L) / g.bw) + this.v0, this.v0, this.v0 + this.vc - 1);
    },
    valAt(y, g) {
      return clamp(((g.T + g.ph - y) / g.ph) * 100, 0, 100);
    },

    draw() {
      if (!this.isOpen) return;
      if (this.syncDraw) {
        // chụp màn hình / test tự động: trình duyệt headless không chạy requestAnimationFrame
        this.drawChart();
        this.drawOverview();
        this.drawLegend();
        return;
      }
      if (this.drawPending) return;
      this.drawPending = true;
      requestAnimationFrame(() => {
        this.drawPending = false;
        this.drawChart();
        this.drawOverview();
        this.drawLegend();
      });
    },

    drawChart() {
      const c = this.k.chart;
      const ctx = c.getContext('2d');
      const g = this.geom();
      const D = Dif().ensure();
      const L = D.levels;
      const tiers = Dif().tiers();
      const y = (v) => g.T + g.ph * (1 - v / 100);
      ctx.clearRect(0, 0, g.w, g.h);
      // dải bậc độ khó
      tiers.forEach((t, i) => {
        const top = i + 1 < tiers.length ? tiers[i + 1].from : 101;
        ctx.fillStyle = t.color + '14';
        ctx.fillRect(g.L, y(Math.min(100, top)), g.pw, y(t.from) - y(Math.min(100, top)));
        ctx.fillStyle = t.color;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(t.name.toUpperCase(), g.L + g.pw + 6, y((t.from + Math.min(100, top)) / 2) + 3);
      });
      // lưới ngang
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      ctx.fillStyle = 'rgba(233,241,255,0.55)';
      ctx.font = '11px "Segoe UI", sans-serif';
      ctx.textAlign = 'right';
      for (let v = 0; v <= 100; v += 20) {
        ctx.beginPath();
        ctx.moveTo(g.L, Math.round(y(v)) + 0.5);
        ctx.lineTo(g.L + g.pw, Math.round(y(v)) + 0.5);
        ctx.stroke();
        ctx.fillText(v, g.L - 8, y(v) + 4);
      }
      // ngưỡng Khó / Siêu khó
      for (const [v, col] of [[D.hardFrom, '#ffa62b'], [D.superFrom, '#ff4d6d']]) {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = col + 'aa';
        ctx.beginPath();
        ctx.moveTo(g.L, Math.round(y(v)) + 0.5);
        ctx.lineTo(g.L + g.pw, Math.round(y(v)) + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // vùng chọn
      const xOf = (idx) => g.L + (idx - this.v0) * g.bw;
      if (this.range) {
        const a = Math.max(this.range[0] - 1, this.v0);
        const b = Math.min(this.range[1] - 1, this.v0 + this.vc - 1);
        if (b >= a) {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(xOf(a), g.T, (b - a + 1) * g.bw, g.ph);
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.fillRect(xOf(a), g.T - 4, (b - a + 1) * g.bw, 3);
        }
      }
      // thanh (màn hướng dẫn: thanh thấp cố định màu Siêu dễ, có dấu ★ / biểu tượng cơ chế — khoá, không vẽ được)
      const gap = g.bw >= 5 ? Math.max(1, g.bw * 0.16) : g.bw >= 2.5 ? 0.5 : 0;
      for (let k = 0; k < this.vc; k++) {
        const idx = this.v0 + k;
        const n = idx + 1;
        const tut = Dif().isTutorial(n);
        const v = tut ? 9 : L[idx];
        const t = Dif().tierOf(n);
        const x = xOf(idx) + gap / 2;
        const bw = Math.max(0.6, g.bw - gap);
        const top = y(Math.max(v, 0.8));
        const grad = ctx.createLinearGradient(0, top, 0, g.T + g.ph);
        grad.addColorStop(0, t.color);
        grad.addColorStop(1, t.color + '66');
        ctx.fillStyle = grad;
        if (g.bw >= 6) this.roundTop(ctx, x, top, bw, g.T + g.ph - top, Math.min(3, bw / 3));
        else ctx.fillRect(x, top, bw, g.T + g.ph - top);
        if (tut && g.bw >= 7) {
          const intro = Dif().introOf(n);
          ctx.fillStyle = intro ? intro.color : t.color;
          ctx.font = '700 ' + Math.min(13, Math.max(9, g.bw * 0.7)) + 'px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(intro ? intro.icon : '★', x + bw / 2, top - 4);
        }
        // màn đang chọn
        if (n === this.sel) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.strokeRect(x - 1, top - 1, bw + 2, g.T + g.ph - top + 1);
          ctx.lineWidth = 1;
        }
        // độ khó đo thật (chấm trắng = bot thua, gạch = mục tiêu) — trục phải 0–100 %
        const m = this.measuredFor(n);
        if (m && !m.error) {
          const cx = x + bw / 2;
          const r = clamp(g.bw * 0.28, 2, 4.5);
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath();
          ctx.moveTo(cx - r - 2, y(m.target * 100) + 0.5);
          ctx.lineTo(cx + r + 2, y(m.target * 100) + 0.5);
          ctx.stroke();
          const off = Math.abs(m.fail - m.target);
          ctx.fillStyle = off <= 0.1 ? '#e9fff1' : off <= 0.2 ? '#ffe08a' : '#ff9aa9';
          ctx.beginPath();
          ctx.arc(cx, y(m.fail * 100), r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(20,16,40,0.9)';
          ctx.stroke();
        }
        // tranh tạm (màn chưa có tranh riêng)
        const pic = BR.Pictures.get(n);
        if (pic && pic.flag && g.bw >= 3) {
          ctx.fillStyle = '#c9c6e6';
          ctx.fillRect(x, g.T + g.ph - 3, bw, 3);
        }
        // ảnh nhỏ của tranh dưới thanh (khi phóng đủ to)
        if (g.thumb) {
          const th = this.thumb(n);
          if (th) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(th, x + (bw - g.thumb) / 2, g.T + g.ph + 6, g.thumb, g.thumb);
          }
        }
      }
      // xem trước mẫu đường cong
      if (this.preview) {
        const p = this.preview;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        let started = false;
        for (let n = p.a; n <= p.b; n++) {
          const idx = n - 1;
          if (idx < this.v0 || idx >= this.v0 + this.vc) continue;
          const px = xOf(idx) + g.bw / 2;
          const py = y(p.values[n - p.a]);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
      }
      // mốc giới thiệu cơ chế (nhãn xếp nhiều dòng để không đè nhau khi thu nhỏ)
      const marks = Dif().MECHANICS.map((m) => [D.unlock[m.key], m.icon + ' ' + m.name, m.color]);
      for (let mk = 0; mk < marks.length; mk++) {
        const [n, label, col] = marks[mk];
        const idx = n - 1;
        if (idx < this.v0 || idx >= this.v0 + this.vc) continue;
        const x = Math.round(xOf(idx)) + 0.5;
        ctx.strokeStyle = col;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, g.T);
        ctx.lineTo(x, g.T + g.ph);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = col;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(label + ' từ màn ' + n, x + 4, g.T + 11 + mk * 14);
      }
      // trục ngang: số màn
      const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500];
      const step = steps.find((s) => s * g.bw >= 34) || 500;
      ctx.fillStyle = 'rgba(233,241,255,0.6)';
      ctx.font = '11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      const by = g.h - 8;
      for (let n = Math.ceil((this.v0 + 1) / step) * step; n <= this.v0 + this.vc; n += step) {
        ctx.fillText(n, xOf(n - 1) + g.bw / 2, by);
      }
      if (this.v0 === 0 && step > 1) ctx.fillText(1, xOf(0) + g.bw / 2, by);
      // chú thích số đo (cùng thang 0–100: độ khó, hoặc % thua của người chơi mô phỏng)
      if (Object.keys(this.measured).length) {
        ctx.fillStyle = 'rgba(233,241,255,0.55)';
        ctx.textAlign = 'right';
        ctx.font = '11px "Segoe UI", sans-serif';
        ctx.fillText('● % bot thua (đo)   — % mục tiêu', g.L + g.pw - 4, g.T + 11);
      }
      // màn đang trỏ
      if (this.hover >= 0 && this.hover >= this.v0 && this.hover < this.v0 + this.vc) {
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(xOf(this.hover), g.T, g.bw, g.ph);
      }
    },

    roundTop(ctx, x, yTop, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x, yTop + h);
      ctx.lineTo(x, yTop + r);
      ctx.quadraticCurveTo(x, yTop, x + r, yTop);
      ctx.lineTo(x + w - r, yTop);
      ctx.quadraticCurveTo(x + w, yTop, x + w, yTop + r);
      ctx.lineTo(x + w, yTop + h);
      ctx.closePath();
      ctx.fill();
    },

    thumb(n) {
      let c = this.thumbCache.get(n);
      if (!c) {
        c = document.createElement('canvas');
        BR.Pictures.drawThumb(n, c);
        this.thumbCache.set(n, c);
        if (this.thumbCache.size > 400) this.thumbCache.delete(this.thumbCache.keys().next().value);
      }
      return c;
    },

    drawOverview() {
      const c = this.k.overview;
      const ctx = c.getContext('2d');
      const w = c.clientWidth;
      const h = c.clientHeight;
      const L = this.levels();
      const N = L.length;
      const tiers = Dif().tiers();
      ctx.clearRect(0, 0, w, h);
      const bw = w / N;
      for (let i = 0; i < N; i++) {
        const tut = Dif().isTutorial(i + 1);
        ctx.fillStyle = Dif().tierOf(i + 1).color;
        const bh = Math.max(1, ((tut ? 9 : L[i]) / 100) * (h - 4));
        ctx.fillRect(i * bw, h - bh, Math.max(1, bw), bh);
      }
      // cửa sổ đang xem
      const x0 = this.v0 * bw;
      const x1 = (this.v0 + this.vc) * bw;
      ctx.fillStyle = 'rgba(10,8,25,0.55)';
      ctx.fillRect(0, 0, x0, h);
      ctx.fillRect(x1, 0, w - x1, h);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0 + 0.75, 0.75, Math.max(3, x1 - x0) - 1.5, h - 1.5);
      ctx.lineWidth = 1;
      // màn đang chọn
      ctx.fillStyle = '#fff';
      ctx.fillRect((this.sel - 1) * bw - 0.5, 0, Math.max(1.5, bw), h);
    },

    drawLegend() {
      const tiers = Dif().allTiers();
      const cnt = {};
      for (let n = 1; n <= this.count(); n++) {
        const k = Dif().tierOf(n).key;
        cnt[k] = (cnt[k] || 0) + 1;
      }
      const html = tiers.map((t) => '<span><i style="background:' + t.color + '"></i>' + t.name + ' <b>' + (cnt[t.key] || 0) + '</b></span>').join('');
      if (this.k.legend.innerHTML !== html) this.k.legend.innerHTML = html;
    },

    // ---------- Chuột / chạm trên biểu đồ ----------
    bindChart() {
      const c = this.k.chart;
      const pos = (e) => {
        const r = c.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      const capture = (e) => {
        try {
          c.setPointerCapture(e.pointerId);
        } catch (err) {
          /* sự kiện giả lập (test) không có con trỏ thật để giữ */
        }
      };
      c.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        capture(e);
        const p = pos(e);
        const g = this.geom();
        const idx = this.idxAt(p.x, g);
        const val = this.valAt(p.y, g);
        const tool = e.shiftKey ? 'select' : this.tool;
        this.stroke = { tool, startIdx: idx, lastIdx: idx, lastVal: val, y0: p.y, moved: false, base: null };
        if (tool === 'select') {
          this.range = [idx + 1, idx + 1];
        } else {
          this.pushUndo();
          if (tool === 'paint') {
            Dif().set(idx + 1, val);
            this.sel = idx + 1;
            this.renderCard();
            this.changed();
          } else if (tool === 'shift') {
            this.stroke.base = this.levels().slice();
          } else if (tool === 'smooth') {
            this.smoothAt(idx, g);
            this.changed();
          }
        }
        this.draw();
      });
      c.addEventListener('pointermove', (e) => {
        const p = pos(e);
        const g = this.geom();
        const idx = this.idxAt(p.x, g);
        const s = this.stroke;
        if (!s) {
          this.setHover(idx, p);
          return;
        }
        const val = this.valAt(p.y, g);
        if (idx !== s.startIdx || Math.abs(p.y - s.y0) > 3) s.moved = true;
        if (s.tool === 'paint') {
          // nối liền từ điểm trước tới điểm này: kéo nhanh không bỏ sót thanh nào
          const a = s.lastIdx;
          const steps = Math.abs(idx - a);
          for (let k = 0; k <= steps; k++) {
            const i = steps ? a + Math.sign(idx - a) * k : idx;
            const t = steps ? k / steps : 1;
            Dif().set(i + 1, s.lastVal + (val - s.lastVal) * t);
          }
          s.lastIdx = idx;
          s.lastVal = val;
          this.changed();
        } else if (s.tool === 'smooth') {
          this.smoothAt(idx, g);
          this.changed();
        } else if (s.tool === 'shift') {
          const delta = ((s.y0 - p.y) / g.ph) * 100;
          const base = s.base;
          if (this.range && s.startIdx + 1 >= this.range[0] && s.startIdx + 1 <= this.range[1]) {
            for (let n = this.range[0]; n <= this.range[1]; n++) Dif().set(n, base[n - 1] + delta);
          } else {
            const r = Math.max(3, Math.round(this.vc / 12));
            for (let i = s.startIdx - r; i <= s.startIdx + r; i++) {
              if (i < 0 || i >= base.length) continue;
              const w = 0.5 + 0.5 * Math.cos((Math.PI * (i - s.startIdx)) / (r + 1));
              Dif().set(i + 1, base[i] + delta * w);
            }
          }
          this.changed();
        } else if (s.tool === 'select') {
          this.range = [Math.min(s.startIdx, idx) + 1, Math.max(s.startIdx, idx) + 1];
          this.renderPanel();
        }
        this.setHover(idx, p);
        this.draw();
      });
      const end = () => {
        const s = this.stroke;
        if (!s) return;
        this.stroke = null;
        if (s.tool === 'select') {
          if (!s.moved) {
            this.range = null;
            this.select(s.startIdx + 1);
          }
          this.renderPanel();
        } else {
          this.renderPanel();
        }
        this.draw();
      };
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
      c.addEventListener('pointerleave', () => {
        if (!this.stroke) {
          this.hover = -1;
          this.k.tip.classList.remove('show');
          this.draw();
        }
      });
      c.addEventListener('dblclick', (e) => {
        const g = this.geom();
        this.select(this.idxAt(pos(e).x, g) + 1);
      });
      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        const g = this.geom();
        const idx = this.idxAt(pos(e).x, g);
        if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.setView(this.v0 + Math.sign(e.deltaX || e.deltaY) * Math.max(1, this.vc / 10), this.vc);
        else this.zoom(e.deltaY > 0 ? 1.18 : 1 / 1.18, idx);
      }, { passive: false });
    },

    smoothAt(idx, g) {
      const r = Math.max(2, Math.round(this.vc / 40));
      const L = this.levels();
      const src = L.slice(Math.max(0, idx - r - 2), idx + r + 3);
      const off = Math.max(0, idx - r - 2);
      for (let i = idx - r; i <= idx + r; i++) {
        if (i < 0 || i >= L.length) continue;
        let s = 0;
        let n = 0;
        for (let j = i - 2; j <= i + 2; j++) {
          const v = src[j - off];
          if (v == null) continue;
          s += v;
          n++;
        }
        Dif().set(i + 1, L[i] + (s / n - L[i]) * 0.5);
      }
    },

    setHover(idx, p) {
      this.hover = idx;
      const n = idx + 1;
      const d = Dif().get(n);
      const t = Dif().tierOf(n);
      const intro = Dif().introOf(n);
      const pic = BR.Pictures.forLevel(n);
      const st = BR.Pictures.stats(n);
      const m = this.measuredFor(n);
      const tip = this.k.tip;
      tip.innerHTML =
        '<b>Màn ' + n + '</b> · <span style="color:' + t.color + '">' + (t.key === 'tut' ? 'Siêu dễ · màn hướng dẫn' + (intro ? ' ' + intro.icon + ' ' + intro.name : '') : d + ' · ' + t.name) + '</span><br>' +
        esc(pic.file) + (pic.flag ? ' <em>(tranh tạm)</em>' : '') + ' · ' + pic.W + '×' + pic.H + ' · ' + st.colors + ' màu · ' + st.regions + ' vùng' +
        (m && !m.error ? '<br>Đo: bot thua <b>' + Math.round(m.fail * 100) + '%</b> (mục tiêu ' + Math.round(m.target * 100) + '%) · ' + m.blocks + ' khối · ' + m.moves + ' lượt' : '');
      const wrap = this.k.chartWrap.getBoundingClientRect();
      const x = clamp(p.x + 14, 0, wrap.width - 260);
      tip.style.left = x + 'px';
      tip.style.top = Math.max(4, p.y - 64) + 'px';
      tip.classList.add('show');
      this.draw();
    },

    bindOverview() {
      const c = this.k.overview;
      const go = (e) => {
        const r = c.getBoundingClientRect();
        const idx = ((e.clientX - r.left) / r.width) * this.count();
        this.setView(idx - this.vc / 2, this.vc);
      };
      c.addEventListener('pointerdown', (e) => {
        try {
          c.setPointerCapture(e.pointerId);
        } catch (err) {
          /* sự kiện giả lập */
        }
        this.ovDrag = true;
        go(e);
      });
      c.addEventListener('pointermove', (e) => { if (this.ovDrag) go(e); });
      c.addEventListener('pointerup', () => { this.ovDrag = false; });
      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.zoom(e.deltaY > 0 ? 1.18 : 1 / 1.18);
      }, { passive: false });
    },

    // ---------- Thẻ màn đang chọn ----------
    renderCard() {
      const n = this.sel;
      const pic = BR.Pictures.forLevel(n);
      this.k.card.innerHTML = `
        <div class="ed-card-top">
          <canvas class="ed-thumb" data-k2="thumb"></canvas>
          <div class="ed-card-info">
            <div class="ed-card-title">
              <button class="ed-btn icon small" data-a="prev" title="Màn trước (←)">‹</button>
              <h2>Màn <span data-k2="n"></span></h2>
              <button class="ed-btn icon small" data-a="next" title="Màn sau (→)">›</button>
              <span class="ed-chip" data-k2="chip"></span>
            </div>
            <p class="ed-file">${esc(pic.file)}${pic.flag ? ' <em>· tranh tạm (chưa có Lv_' + n + '.png)</em>' : ''}</p>
            <div class="ed-dval">
              <input type="range" min="0" max="100" step="1" data-in="d" />
              <input type="number" min="0" max="100" step="1" data-in="dnum" />
            </div>
            <div class="ed-card-btns">
              <button class="ed-btn primary" data-a="play">▶ Chơi thử màn này</button>
              <button class="ed-btn" data-a="measureOne">⚙ Đo màn này</button>
            </div>
          </div>
        </div>
        <div class="ed-facts" data-k2="facts"></div>`;
      this.card = {};
      this.k.card.querySelectorAll('[data-k2]').forEach((x) => { this.card[x.dataset.k2] = x; });
      BR.Pictures.drawThumb(n, this.card.thumb);
      this.syncCard();
    },

    syncCard() {
      if (!this.card) return;
      const n = this.sel;
      const d = Dif().get(n);
      const t = Dif().tierOf(n);
      const tut = t.key === 'tut';
      const intro = Dif().introOf(n);
      const pic = BR.Pictures.forLevel(n);
      const st = BR.Pictures.stats(n);
      const p = Dif().params(n, d, pic);
      const u = Dif().unlock();
      this.card.n.textContent = n;
      this.card.chip.textContent = t.name + (intro ? ' · ' + intro.icon + ' ' + intro.name : '');
      this.card.chip.style.background = t.color;
      const r = this.k.card.querySelector('[data-in="d"]');
      const num = this.k.card.querySelector('[data-in="dnum"]');
      r.disabled = num.disabled = tut;
      if (document.activeElement !== r) r.value = d;
      if (document.activeElement !== num) num.value = d;
      r.style.setProperty('--c', t.color);
      const m = this.measuredFor(n);
      const pct = (x) => Math.round(x * 100) + '%';
      const mech = Dif().MECHANICS.map((x) => {
        if (n < u[x.key]) return x.icon + ' chưa mở (màn ' + u[x.key] + ')';
        if (x.key === 'link') return '🔗 ' + pct(p.linkRatio);
        if (x.key === 'mystery') return '? ' + pct(p.mysteryRatio);
        if (x.key === 'ice') return p.ices ? '❄ ' + p.ices + ' băng ~' + p.iceSize + ' ô, đếm ' + pct(p.iceFrac) : '❄ không';
        return p.blasters ? '💥 ' + p.blasters + ' máy ' + p.ammo + ' đạn' : '💥 không';
      });
      const rows = tut
        ? [
          ['Tranh', pic.W + '×' + pic.H + (pic.small ? ' (thu nhỏ từ ' + pic.srcW + '×' + pic.srcH + ')' : '') + ' · ' + st.colors + ' màu · ' + st.regions + ' vùng'],
          ['Màn hướng dẫn', 'luôn <b>Siêu dễ</b>, phải qua được 100% (người chơi mô phỏng không thua ván nào) — thanh bị khoá'],
          ['Dạy', intro ? intro.icon + ' ' + intro.name + ' (' + intro.vi + ')' : (BR.getLevelDef(n).hint || 'luật cơ bản')],
        ]
        : [
          ['Tranh', pic.W + '×' + pic.H + ' · ' + st.colors + ' màu · ' + st.regions + ' vùng liền màu'],
          ['Hàng đợi', p.cols + ' cột · khối ' + p.minBlock + '–' + p.maxBlock + ' ô (gộp tới ' + p.maxMerged + ')'],
          ['Độ căng', 'gộp ' + pct(p.mergeChance) + ' · đào ' + pct(p.advanceChance) + ' (xa ' + p.advanceMax + ') · lộn xộn ' + pct(p.disorder)],
          ['Lời giải', p.planParks ? 'dùng tới ' + p.planParks + '/' + BR.CONFIG.slotCount + ' ô chờ' : 'không cần ô chờ'],
          ['Cơ chế', mech.join(' · ')],
          ['Mục tiêu', 'người chơi mô phỏng thua ' + pct(p.targetFail)],
        ];
      if (m && m.error) rows.push(['Đo', '<span class="bad">lỗi: ' + esc(m.error) + '</span>']);
      else if (m) {
        const off = m.fail - m.target;
        const cls = Math.abs(off) <= 0.1 ? 'good' : Math.abs(off) <= 0.2 ? 'warn' : 'bad';
        rows.push(['Đo thật', '<span class="' + cls + '">bot thua ' + pct(m.fail) + '</span> (mục tiêu ' + pct(m.target) + ') · ' + m.blocks + ' khối · ' + m.moves + ' lượt · lời giải dùng ' + m.slots + ' ô chờ']);
      } else rows.push(['Đo thật', '<span class="muted">chưa đo — bấm “Đo màn này”</span>']);
      this.card.facts.innerHTML = rows.map((x) => '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>').join('');
    },

    // ---------- Bảng bên phải: vùng chọn, mốc, phân bố, đo ----------
    renderPanel() {
      if (!this.k) return;
      const D = Dif().ensure();
      const r = this.range;
      const rangeTxt = r ? 'Màn <b>' + r[0] + '–' + r[1] + '</b> (' + (r[1] - r[0] + 1) + ' màn)' : 'Chưa chọn — kéo bằng công cụ <b>Chọn vùng</b> hoặc giữ <b>Shift</b> khi kéo';
      let avg = 0;
      if (r) {
        for (let n = r[0]; n <= r[1]; n++) avg += D.levels[n - 1];
        avg /= r[1] - r[0] + 1;
      }
      const mm = this.measuring;
      const meas = Object.keys(this.measured)
        .map((k) => this.measuredFor(+k))
        .filter((m) => m && !m.error);
      const mAvg = meas.length ? meas.reduce((a, m) => a + m.fail, 0) / meas.length : 0;
      const mOff = meas.length ? meas.reduce((a, m) => a + Math.abs(m.fail - m.target), 0) / meas.length : 0;
      this.k.panel.innerHTML = `
        <div class="ed-box">
          <h3>Vùng chọn</h3>
          <p>${rangeTxt}${r ? ' · TB <b>' + avg.toFixed(1) + '</b>' : ''}</p>
          <div class="ed-row ${r ? '' : 'disabled'}">
            <button class="ed-btn small" data-a="rangeAdd" data-v="-5">−5</button>
            <button class="ed-btn small" data-a="rangeAdd" data-v="-1">−1</button>
            <button class="ed-btn small" data-a="rangeAdd" data-v="1">+1</button>
            <button class="ed-btn small" data-a="rangeAdd" data-v="5">+5</button>
            <button class="ed-btn small" data-a="rangeSmooth">Làm mượt</button>
            <span class="ed-inline">Đặt <input type="number" min="0" max="100" value="${r ? Math.round(avg) : 40}" data-in="rangeSet" /> <button class="ed-btn small" data-a="rangeSet">Áp</button></span>
            <button class="ed-btn small ghost" data-a="rangeClear">Bỏ chọn</button>
          </div>
        </div>
        <div class="ed-box">
          <h3>Phân loại <span class="muted">(chỉ màn Khó, Siêu khó có thông báo trước khi vào)</span></h3>
          <div class="ed-grid2">
            <label><span>Màn <b style="color:#4c8dff">THƯỜNG</b> từ độ khó</span><input type="number" min="1" max="98" value="${D.normalFrom}" data-in="normalFrom" /></label>
            <label><span>Màn <b style="color:#ffa62b">KHÓ</b> từ độ khó</span><input type="number" min="2" max="99" value="${D.hardFrom}" data-in="hardFrom" /></label>
            <label><span>Màn <b style="color:#ff4d6d">SIÊU KHÓ</b> từ độ khó</span><input type="number" min="3" max="100" value="${D.superFrom}" data-in="superFrom" /></label>
            <label><span><b style="color:#b8f5d0">SIÊU DỄ</b>: số màn hướng dẫn đầu game</span><input type="number" min="0" max="50" value="${D.tutorialCount}" data-in="tutorialCount" /></label>
            <label><span>Số cột xe — màn <b style="color:#5be37d">DỄ</b></span><input type="number" min="1" max="4" value="${D.cols.easy}" data-in="cols-easy" /></label>
            <label><span>Số cột xe — màn <b style="color:#4c8dff">THƯỜNG</b></span><input type="number" min="1" max="4" value="${D.cols.normal}" data-in="cols-normal" /></label>
            <label><span>Số cột xe — màn <b style="color:#ffa62b">KHÓ</b></span><input type="number" min="1" max="4" value="${D.cols.hard}" data-in="cols-hard" /></label>
            <label><span>Số cột xe — màn <b style="color:#ff4d6d">SIÊU KHÓ</b></span><input type="number" min="1" max="4" value="${D.cols.super}" data-in="cols-super" /></label>
          </div>
        </div>
        <div class="ed-box">
          <h3>Giới thiệu cơ chế <span class="muted">(màn giới thiệu = Siêu dễ, tranh 10–16 ô)</span></h3>
          <div class="ed-grid2">
            ${Dif().MECHANICS.map((m) => `<label><span>${m.icon} ${m.name} <span class="muted">${m.vi}</span> — màn</span><input type="number" min="1" max="${this.count() + 1}" value="${D.unlock[m.key]}" data-in="unlock-${m.key}" /></label>`).join('')}
          </div>
        </div>
        <div class="ed-box">
          <h3>Đo độ khó thật <span class="muted">(tạo màn + ${24} ván người chơi mô phỏng mỗi màn)</span></h3>
          ${mm ? `<div class="ed-progress"><i style="width:${Math.round((mm.k / mm.list.length) * 100)}%"></i></div>
                 <p>Đang đo màn ${mm.list[Math.min(mm.k, mm.list.length - 1)]} · ${mm.k}/${mm.list.length} <button class="ed-btn small ghost" data-a="measureStop">Dừng</button></p>`
            : `<div class="ed-row">
                 <button class="ed-btn small" data-a="measureView">Đo màn ${this.v0 + 1}–${this.v0 + this.vc}</button>
                 <button class="ed-btn small" data-a="measureRange" ${r ? '' : 'disabled'}>Đo vùng chọn</button>
                 <button class="ed-btn small ghost" data-a="measureClear" ${meas.length ? '' : 'disabled'}>Xoá số đo</button>
               </div>`}
          <p class="muted">${meas.length ? 'Đã đo ' + meas.length + ' màn · bot thua TB <b>' + Math.round(mAvg * 100) + '%</b> · lệch mục tiêu TB ' + Math.round(mOff * 100) + '%. Chấm trên thanh: trắng = khớp, vàng = lệch ≤20%, hồng = lệch nhiều; gạch ngang = mục tiêu.' : 'Mỗi màn mất ~1 giây. Màn đã đo được lưu lại → chơi thử mở ngay.'}</p>
        </div>`;
    },

    measuredFor(n) {
      const m = this.measured[n];
      if (!m) return null;
      return m.d === Dif().get(n) && m.diag === !!BR.CONFIG.diagonal ? m : null;
    },

    // ---------- Đo độ khó thật ----------
    startMeasure(list) {
      if (!list.length) return;
      this.stopMeasure();
      this.measuring = { list, k: 0 };
      this.renderPanel();
      const step = () => {
        const mm = this.measuring;
        if (!mm || mm !== this.measuringRef) return;
        if (mm.k >= mm.list.length) {
          this.measuring = null;
          this.renderPanel();
          this.toast('Đo xong ' + mm.list.length + ' màn');
          return;
        }
        const n = mm.list[mm.k];
        this.measureLevel(n);
        mm.k++;
        this.renderPanel();
        if (n === this.sel) this.syncCard();
        this.draw();
        setTimeout(step, 30);
      };
      this.measuringRef = this.measuring;
      setTimeout(step, 60);
    },
    measureLevel(n) {
      const def = BR.getLevelDef(n);
      try {
        const lay = BR.Generator.generate(def);
        const fail = BR.Generator.evaluate(lay, 24, BR.util.mulberry32((lay.seed ^ 0x5bd1e995) >>> 0));
        this.measured[n] = {
          d: def.difficulty, diag: !!BR.CONFIG.diagonal, fail, target: def.targetFail,
          blocks: lay.blocks.length, moves: lay.solution.length, slots: lay.planSlots, ms: lay.genMs,
        };
      } catch (e) {
        this.measured[n] = { d: def.difficulty, diag: !!BR.CONFIG.diagonal, error: e.message };
      }
      try {
        localStorage.setItem(MEASURE_KEY, JSON.stringify(this.measured));
      } catch (e) { /* bỏ qua */ }
    },
    stopMeasure() {
      this.measuring = null;
      this.measuringRef = null;
    },

    // ---------- Mẫu đường cong ----------
    openTemplate() {
      const T = Dif().TEMPLATES;
      const a = this.range ? this.range[0] : this.v0 + 1;
      const b = this.range ? this.range[1] : this.v0 + this.vc;
      const key = this.tplKey || 'f2p';
      // Lần đầu mở mẫu cho vùng này: độ khó đầu/cuối = mức nền hiện tại ở hai đầu vùng (áp xong không bị tụt/vọt).
      const auto = key === 'flat' ? {} : { from: this.baseline(a, Math.min(b, a + 14)), to: this.baseline(Math.max(a, b - 14), b) };
      const saved = this.tplOpts && this.tplOpts[key];
      const shape = saved ? { cycle: saved.cycle, spike: saved.spike, amp: saved.amp } : {}; // nhớ hình dạng, không nhớ mức
      const o = Object.assign({}, T[key].defaults, auto, shape);
      this.k.modal.innerHTML = `
        <div class="ed-dialog">
          <h3>✨ Mẫu đường cong</h3>
          <div class="ed-tpls">
            ${Object.keys(T).map((k) => `<button class="ed-tpl ${k === key ? 'on' : ''}" data-a="tplPick" data-v="${k}"><b>${T[k].name}</b><span>${T[k].desc}</span></button>`).join('')}
          </div>
          <div class="ed-form">
            <label>Từ màn <input type="number" min="1" max="${this.count()}" value="${a}" data-t="a" /></label>
            <label>Đến màn <input type="number" min="1" max="${this.count()}" value="${b}" data-t="b" /></label>
            <label>Độ khó đầu <input type="number" min="0" max="100" value="${o.from}" data-t="from" /></label>
            <label>Độ khó cuối <input type="number" min="0" max="100" value="${o.to}" data-t="to" /></label>
            <label>Chu kỳ (màn) <input type="number" min="2" max="200" value="${o.cycle}" data-t="cycle" /></label>
            <label>Độ cao đỉnh <input type="number" min="0" max="60" value="${o.spike}" data-t="spike" /></label>
            <label>Độ rung <input type="number" min="0" max="15" value="${o.amp}" data-t="amp" /></label>
          </div>
          <p class="muted">Đường nét đứt trên biểu đồ = xem trước. Áp dụng xong vẫn hoàn tác được (Ctrl+Z).</p>
          <div class="ed-dialog-actions">
            <button class="ed-btn ghost" data-a="tplCancel">Huỷ</button>
            <button class="ed-btn primary" data-a="tplApply">Áp dụng</button>
          </div>
        </div>`;
      this.k.modal.classList.remove('hidden', 'center');
      this.tplKey = key;
      this.updateTemplatePreview();
    },
    readTemplate() {
      const v = (k) => +this.k.modal.querySelector('[data-t="' + k + '"]').value;
      const N = this.count();
      let a = clamp(Math.round(v('a')) || 1, 1, N);
      let b = clamp(Math.round(v('b')) || N, 1, N);
      if (b < a) [a, b] = [b, a];
      return { a, b, o: { from: v('from'), to: v('to'), cycle: v('cycle'), spike: v('spike'), amp: v('amp') } };
    },
    updateTemplatePreview() {
      const t = this.readTemplate();
      this.preview = { a: t.a, b: t.b, values: Dif().previewTemplate(this.tplKey, t.a, t.b, t.o) };
      this.tplOpts = this.tplOpts || {};
      this.tplOpts[this.tplKey] = t.o;
      if (t.a - 1 < this.v0 || t.b > this.v0 + this.vc) this.setView(t.a - 1 - 2, Math.max(this.vc, t.b - t.a + 5));
      this.draw();
    },
    closeModal() {
      if (!this.k) return;
      this.k.modal.classList.add('hidden');
      this.k.modal.innerHTML = '';
      this.preview = null;
      this.draw();
    },
    confirm(text, okLabel, onOk) {
      this.k.modal.innerHTML = `<div class="ed-dialog small"><p>${text}</p><div class="ed-dialog-actions">
        <button class="ed-btn ghost" data-a="tplCancel">Huỷ</button><button class="ed-btn primary" data-a="confirmOk">${okLabel}</button></div></div>`;
      this.k.modal.classList.remove('hidden');
      this.k.modal.classList.add('center');
      this.confirmFn = onOk;
    },

    // ---------- Xuất / nhập ----------
    download(name, text, mime) {
      const blob = new Blob([text], { type: mime });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 1500);
    },
    importFile() {
      const f = this.k.file.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        this.pushUndo();
        try {
          const got = Dif().fromText(rd.result);
          this.changed(true);
          this.renderCard();
          this.toast(got ? 'Đã nhập ' + got + ' màn từ ' + f.name : 'Không đọc được số liệu nào trong ' + f.name);
        } catch (e) {
          this.undo();
          this.toast('File không đúng định dạng: ' + e.message);
        }
        this.k.file.value = '';
      };
      rd.readAsText(f, 'utf-8');
    },

    toast(text) {
      const t = this.k.toast;
      t.textContent = text;
      t.classList.add('show');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
    },

    // ---------- Sự kiện ----------
    onClick(e) {
      const b = e.target.closest('[data-a], [data-tool]');
      if (!b || b.disabled) {
        if (!e.target.closest('.ed-menu-wrap')) this.k.exportMenu.classList.remove('show');
        return;
      }
      if (b.dataset.tool) return this.setTool(b.dataset.tool);
      const a = b.dataset.a;
      if (a !== 'exportMenu') this.k.exportMenu.classList.remove('show');
      const N = this.count();
      switch (a) {
        case 'close': return this.close();
        case 'undo': return this.undo();
        case 'redo': return this.redo();
        case 'zoomIn': return this.zoom(1 / 1.5);
        case 'zoomOut': return this.zoom(1.5);
        case 'zoomAll': return this.setView(0, N);
        case 'prev': return this.select(this.sel - 1, true);
        case 'next': return this.select(this.sel + 1, true);
        case 'play': {
          const n = this.sel;
          this.close();
          if (this.onPlay) this.onPlay(n);
          return;
        }
        case 'measureOne': return this.startMeasure([this.sel]);
        case 'measureView': return this.startMeasure(Array.from({ length: this.vc }, (_, i) => this.v0 + 1 + i));
        case 'measureRange': {
          if (!this.range) return;
          const [r0, r1] = this.range;
          return this.startMeasure(Array.from({ length: r1 - r0 + 1 }, (_, i) => r0 + i));
        }
        case 'measureStop': {
          this.stopMeasure();
          return this.renderPanel();
        }
        case 'measureClear': {
          this.measured = {};
          try { localStorage.removeItem(MEASURE_KEY); } catch (err) { /* bỏ qua */ }
          this.renderPanel();
          this.syncCard();
          return this.draw();
        }
        case 'rangeAdd':
        case 'rangeSmooth':
        case 'rangeSet': {
          if (!this.range) return;
          this.pushUndo();
          const [r0, r1] = this.range;
          if (a === 'rangeAdd') for (let n = r0; n <= r1; n++) Dif().set(n, Dif().get(n) + +b.dataset.v);
          else if (a === 'rangeSet') {
            const v = +this.k.panel.querySelector('[data-in="rangeSet"]').value;
            for (let n = r0; n <= r1; n++) Dif().set(n, v);
          } else {
            const L = this.levels().slice();
            for (let n = r0; n <= r1; n++) {
              let s = 0;
              let c = 0;
              for (let j = n - 3; j <= n + 1; j++) if (j >= 0 && j < L.length) { s += L[j]; c++; }
              Dif().set(n, s / c);
            }
          }
          return this.changed(true);
        }
        case 'rangeClear': {
          this.range = null;
          this.renderPanel();
          return this.draw();
        }
        case 'template': return this.openTemplate();
        case 'tplPick': {
          this.tplKey = b.dataset.v;
          const t = this.readTemplate();
          this.range = [t.a, t.b];
          return this.openTemplate();
        }
        case 'tplCancel': return this.closeModal();
        case 'tplApply': {
          const t = this.readTemplate();
          this.pushUndo();
          Dif().applyTemplate(this.tplKey, t.a, t.b, t.o);
          this.closeModal();
          this.changed(true);
          return this.toast('Đã áp “' + Dif().TEMPLATES[this.tplKey].name + '” cho màn ' + t.a + '–' + t.b);
        }
        case 'confirmOk': {
          const f = this.confirmFn;
          this.confirmFn = null;
          this.closeModal();
          if (f) f();
          return;
        }
        case 'exportMenu': return this.k.exportMenu.classList.toggle('show');
        case 'exportJS': {
          this.download('difficulty-data.js', Dif().toJS(), 'text/javascript;charset=utf-8');
          return this.toast('Đã tải difficulty-data.js — chép đè vào block-reveal-prototype/js/ để làm mặc định');
        }
        case 'exportCSV': {
          this.download('do-kho-' + N + '-man.csv', Dif().toCSV(), 'text/csv;charset=utf-8');
          return this.toast('Đã tải bảng CSV');
        }
        case 'import': return this.k.file.click();
        case 'reset':
          return this.confirm('Bỏ mọi chỉnh sửa trên máy này và quay về file <code>js/difficulty-data.js</code>?', 'Về mặc định', () => {
            this.pushUndo();
            Dif().resetToFile();
            this.changed(true);
            this.toast('Đã quay về file mặc định (Ctrl+Z để lấy lại)');
          });
        default:
          return;
      }
    },

    onInput(e, committed) {
      const x = e.target;
      if (x.dataset.t) {
        if (committed || x.type !== 'number' || x.value !== '') this.updateTemplatePreview();
        return;
      }
      const k = x.dataset.in;
      if (!k || k === 'rangeSet') return;
      const D = Dif().ensure();
      const v = Math.round(+x.value);
      if (!Number.isFinite(v) || x.value === '') return;
      if (k === 'd' || k === 'dnum') {
        if (!this.editingD) {
          this.pushUndo();
          this.editingD = true;
        }
        if (committed) this.editingD = false;
        Dif().set(this.sel, v);
        return this.changed(committed);
      }
      if (!committed) return;
      this.pushUndo();
      if (k === 'normalFrom') D.normalFrom = clamp(v, 1, 98);
      if (k === 'hardFrom') D.hardFrom = clamp(v, 2, 99);
      if (k === 'superFrom') D.superFrom = clamp(v, 3, 100);
      if (D.hardFrom <= D.normalFrom) D.hardFrom = Math.min(99, D.normalFrom + 1);
      if (D.superFrom <= D.hardFrom) D.superFrom = Math.min(100, D.hardFrom + 1);
      if (k === 'tutorialCount') D.tutorialCount = clamp(v, 0, 50);
      if (k.startsWith('unlock-')) D.unlock[k.slice(7)] = clamp(v, 1, this.count() + 1);
      if (k.startsWith('cols-')) D.cols[k.slice(5)] = clamp(v, 1, 4); // v0.8.8: số cột xe theo bậc
      this.changed(true);
      this.renderCard();
    },

    onKey(e) {
      if (!this.isOpen) return;
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea';
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) {
        e.preventDefault();
        return this.undo();
      }
      if (mod && (e.key === 'y' || ((e.key === 'z' || e.key === 'Z') && e.shiftKey))) {
        e.preventDefault();
        return this.redo();
      }
      if (typing) return;
      if (e.key === 'Escape') return this.k.modal.classList.contains('hidden') ? this.close() : this.closeModal();
      if (e.key === 'ArrowLeft') return this.select(this.sel - 1, true);
      if (e.key === 'ArrowRight') return this.select(this.sel + 1, true);
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        this.pushUndo();
        const dv = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1);
        if (this.range) for (let n = this.range[0]; n <= this.range[1]; n++) Dif().set(n, Dif().get(n) + dv);
        else Dif().set(this.sel, Dif().get(this.sel) + dv);
        return this.changed(true);
      }
      const tools = { b: 'paint', s: 'smooth', h: 'shift', v: 'select' };
      if (tools[e.key.toLowerCase()]) return this.setTool(tools[e.key.toLowerCase()]);
      if (e.key === '+' || e.key === '=') return this.zoom(1 / 1.5);
      if (e.key === '-') return this.zoom(1.5);
    },
  };

  BR.Editor = Editor;
})();
