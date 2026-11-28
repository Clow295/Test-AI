/* v0.9.181 đợt 17 (D530; người chơi: "thêm các chữ exellent, great khi sort được combo (phần này bạn đề xuất)") — chữ khen combo. Mọi con số ở CONFIG.combo (js/config.js).
 * LUẬT (phần đầu file — hàm thuần, không đụng DOM, tests.html thử):
 *   - Một lần "sort" = người chơi thả xe (từ hàng xe HOẶC từ parking lot) lên board và CẢ xe đổ hết (không viên gem nào về parking lot). Cặp xe xích thả cùng = một lần sort khi cả 2 hết gem.
 *   - Combo = các lần sort liên tiếp, mỗi lần thả cách lần thả của lần sort trước không quá `window` giây (tính lúc THẢ — luật tính xong ngay lúc thả, xe trước chưa đổ xong vẫn tính).
 *   - Đứt combo: cất xe vào parking lot, xe đổ còn dư gem về parking lot, quá `window` giây, vào màn / thắng / thua / hồi sinh / rời màn (Game gọi reset). Thả trượt (xe bay về) và dùng booster
 *     không tính cũng không đứt (đồng hồ vẫn chạy). Đợt tự sort cuối màn không tính (người chơi không thả) và cắt combo.
 *   - Chữ theo số combo: bảng `tiers` (2 Good! · 3 Great! · 4 Excellent! · 5–6 Amazing! · 7+ Incredible!). Nước thả thắng màn: vẫn đếm, không hiện chữ (màn ăn mừng thắng thay).
 * HÌNH (phần sau): một lớp DOM #combo trên board, chỉ đổi transform / opacity (Web Animations) — bật lên (phóng quá tay + nghiêng nhẹ), giữ ~0,5 giây, trôi lên + mờ dần; chữ mới THAY chữ cũ (không
 *   chồng). Vị trí: gần các ô vừa đổ, kẹp trong khung board trên màn hình (không đè HUD, hàng xe, parking lot). Không hiện khi khung chữ hướng dẫn đang có chữ, khi có bảng mở. Chữ dịch qua BR.T
 *   (tools/i18n/11-combo.txt), chữ dài tự thu nhỏ cho vừa bề ngang board. Không có âm thanh ở đợt này (hàng đợi âm thanh của người chơi).
 *
 * v0.9.181 đợt 18 (D537; người chơi: "các chữ good, exellent, ect thì cho cao lên, bé lại đảm bảo không bị che tranh (phần chữ này hiện ra khi hoàn thành 1 màu…)"):
 *   - CONFIG.combo.trigger 'color': chữ hiện khi XONG MỘT MÀU (BoardView.landed gọi onColorDone lúc viên gem cuối của màu chạm tranh, cùng tiếng chuông xong màu). Combo vẫn đếm lúc thả như trên;
 *     chữ lấy theo chuỗi combo đang giữ lúc đó (chưa có combo → bậc đầu "Good!"). Ván đã thắng / thua theo luật (nước thắng màn, đợt tự sort cuối màn) → không hiện.
 *   - CONFIG.combo.place 'top': chữ nhỏ, nằm TRÊN tranh — trong khe trống lớn nhất phía trên hàng ô đầu tiên: dải giữa đáy HUD và tranh, hoặc khoảng trống giữa các nút của hàng HUD
 *     (khi tranh cao sát HUD). Không che ô nào của tranh, không đè nút HUD; khe hẹp thì chữ tự thu nhỏ. Câu gợi ý đầu màn (#toast) đang hiện: chữ dùng phần khe phía trên câu đó; không đủ chỗ mới tắt câu gợi ý.
 *   ('drop' + 'pour' = cách đợt 17, còn nguyên.) */
(function () {
  const BR = (window.BR = window.BR || {});
  const cfg = () => (BR.CONFIG && BR.CONFIG.combo) || {};

  // ---------- Luật (thuần) ----------
  /* Một lượt thả (dãy sự kiện của Rules.play) là gì với combo: 'sort' = cả xe (cả cặp xích) đổ hết; 'break' = cất xe / còn dư về parking lot / thua; 'none' = không phải lượt thả xe
   * (thả trượt = null, sự kiện booster: reshuffle, grab, superfill, slotAdded…). */
  function classify(events) {
    if (!events || !events.length) return 'none';
    let launch = null;
    let park = false;
    const done = {};
    for (const e of events) {
      if (e.type === 'fail') return 'break';
      if (e.type === 'launch' && !launch) launch = e;
      else if (e.type === 'park') park = true;
      else if (e.type === 'done') done[e.blockId] = 1;
    }
    if (!launch) return park ? 'break' : 'none'; // không xe nào lên board: có 'park' = người chơi cất xe
    if (park) return 'break'; // xe đổ còn dư gem về parking lot
    return (launch.blockIds || []).every((x) => done[x]) ? 'sort' : 'break';
  }

  // Bậc chữ của số combo n: dòng cuối cùng trong `tiers` có at ≤ n (null = chưa tới bậc nào). Trả về {level: thứ tự bậc từ 1, at, word, …các số của bậc}.
  function tierOf(n) {
    const list = (cfg().tiers || []).slice().sort((a, b) => a.at - b.at);
    let hit = null;
    list.forEach((t, k) => {
      if (n >= t.at) hit = Object.assign({ level: k + 1 }, t);
    });
    return hit;
  }

  const Combo = {
    count: 0, // số lần sort liên tiếp đang giữ
    last: 0, // giờ (ms) của lần thả sort gần nhất
    best: 0, // combo dài nhất của màn (chưa gửi đi đâu — để dành cho analytics sau)
    clock: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()), // autotest thay bằng đồng hồ giả
    lastWord: -1, // wave 20 (D557): thứ tự (từ 0, theo bảng tiers) của chữ khen vừa hiện — chữ kế không trùng
    rand: () => Math.random(), // (autotest thay bằng dãy số định sẵn)
    classify,
    tierOf,

    /* Ghi nhận một lượt: events = sự kiện của Rules.play, now = giờ thả (ms), opts: {level: màn đang chơi, auto: đợt tự sort, booster: lượt của booster}.
     * Trả về {kind, count, tier, win, show}: show = có hiện chữ (đã tới bậc, không phải nước thắng). */
    note(events, now, opts) {
      const C = cfg();
      const o = opts || {};
      const out = { kind: 'none', count: this.count, tier: null, win: false, show: false };
      if (!C.on || o.auto || o.booster || (o.level || 1) < (C.from || 1)) return out;
      const kind = classify(events);
      out.kind = kind;
      if (kind === 'none') return out;
      if (kind === 'break') {
        this.count = 0;
        out.count = 0;
        return out;
      }
      const within = this.count > 0 && now - this.last <= (C.window || 0) * 1000;
      this.count = within ? this.count + 1 : 1;
      this.last = now;
      this.best = Math.max(this.best, this.count);
      out.count = this.count;
      out.tier = tierOf(this.count);
      out.win = events.some((e) => e.type === 'win');
      out.show = !!out.tier && !out.win;
      return out;
    },
    // Số combo còn sống ở giờ now (quá `window` giây = 0) — không đổi trạng thái
    alive(now) {
      return this.count > 0 && now - this.last <= (cfg().window || 0) * 1000 ? this.count : 0;
    },
    /* v0.9.181 đợt 18 (D537) — chữ lúc XONG MỘT MÀU (trigger 'color'): theo chuỗi combo đang giữ ở giờ now (còn tính tới window + colorGrace giây sau lần thả cuối — xe còn đang đổ);
     * chưa có combo / combo dưới bậc đầu → bậc đầu ("Good!"). o.status = trạng thái ván theo luật: khác 'playing' (nước thắng màn, đợt tự sort thắng, thua) → không hiện.
     * Trả về {count, tier, win, show} — không đổi trạng thái. */
    colorWord(now, o) {
      const C = cfg();
      const out = { count: 0, tier: null, win: false, show: false };
      if (!C.on || C.trigger !== 'color' || ((o && o.level) || 1) < (C.from || 1)) return out;
      const life = ((C.window || 0) + (C.colorGrace || 0)) * 1000;
      out.count = this.count > 0 && now - this.last <= life ? this.count : 0;
      const first = (C.tiers || []).reduce((m, t) => Math.min(m, t.at), Infinity);
      out.tier = tierOf(Math.max(out.count, isFinite(first) ? first : 0));
      out.win = !!o && !!o.status && o.status !== 'playing';
      out.show = !!out.tier && !out.win;
      return out;
    },
    /* wave 20 (D557 — FX20; người chơi: "chữ compliment bạn cho hiện random không theo logic cũ") — CONFIG.combo.pick 'random': mỗi lần hiện chữ lúc xong một màu, bốc NGẪU NHIÊN một trong các
     * chữ của bảng `tiers` (đều nhau), không bao giờ trùng chữ vừa hiện ngay trước đó (kể cả qua màn sau — lastWord không xoá khi vào màn). Chữ nào giữ kiểu của chữ đó (màu, cỡ, lấp lánh của bậc).
     * rnd: nguồn số ngẫu nhiên 0…1 (mặc định this.rand = Math.random — kiểm tra tự động thay). Trả về {level, at, word, …} như tierOf; đổi this.lastWord. Bảng chỉ có 1 chữ thì đành lặp lại. */
    pickWord(rnd) {
      const list = (cfg().tiers || []).slice().sort((a, b) => a.at - b.at);
      if (!list.length) return null;
      const r = Math.min(0.999999, Math.max(0, (rnd || this.rand)()));
      let k;
      if (list.length === 1) k = 0;
      else if (this.lastWord >= 0 && this.lastWord < list.length) {
        k = Math.floor(r * (list.length - 1));
        if (k >= this.lastWord) k++; // (bỏ qua chữ vừa hiện)
      } else k = Math.floor(r * list.length);
      this.lastWord = k;
      return Object.assign({ level: k + 1 }, list[k]);
    },
    // Cắt combo, chữ đang hiện cứ chạy nốt (đợt tự sort)
    cut() {
      this.count = 0;
    },
    // Vào màn / thắng / thua / hồi sinh / rời màn: combo về 0, chữ đang hiện tắt ngay
    reset() {
      this.count = 0;
      this.last = 0;
      this.best = 0;
      this.hide();
      this.warm();
    },

    // ---------- Nối với ván chơi (Game.execDrop gọi ngay sau Rules.play) ----------
    onDrop(events) {
      const G = BR.Game;
      const res = this.note(events, this.clock(), { level: G ? G.levelNo : 1 });
      // (v0.9.181 đợt 18 D537: trigger 'color' → lúc thả chỉ đếm combo, chữ hiện ở onColorDone)
      if (cfg().trigger !== 'color' && res.show && !this.blocked()) this.show(res.tier, res.count, this.anchorOf(events));
      return res;
    },
    // v0.9.181 đợt 18 (D537): BoardView.landed gọi khi viên gem cuối của màu `color` chạm tranh (cùng lúc tiếng chuông xong màu)
    onColorDone(color) {
      const G = BR.Game;
      if (!G || !G.state) return null;
      const res = this.colorWord(this.clock(), { level: G.levelNo, status: G.state.status });
      res.color = color;
      this.lastColor = res; // (autotest xem)
      if (res.show && !this.blocked()) {
        // wave 20 (D557): chữ nào — bốc ngẫu nhiên, không theo chuỗi combo nữa (pick 'streak' = cách đợt 18). Chỉ bốc khi chữ thật sự hiện → "không trùng chữ trước" tính trên các chữ người chơi thấy.
        if (cfg().pick === 'random') res.tier = this.pickWord() || res.tier;
        this.show(res.tier, res.count, null);
      }
      return res;
    },
    /* Không hiện chữ: khung chữ hướng dẫn đang có chữ (bước đang chạy có câu — kể cả lúc lớp hướng dẫn tạm ẩn vì xe đang đổ: đổ xong câu hiện lại), có bảng mở.
     * (Bước chỉ có bàn tay — tut-notext, bước 'free' — không chặn.) */
    blocked() {
      if (BR.UI && BR.UI.isOpen && BR.UI.isOpen()) return true;
      const T = BR.Tutorial;
      if (!T || !T.run || !T.run.cur) return false;
      const c = T.run.cur;
      const s = c.s || {};
      if (s.kind === 'free' || !(c.txt || c.dragTxt)) return false;
      if (s.textOnce && T.run.touched) return false; // (màn 1: câu chỉ hiện tới lần chạm đầu)
      return !(T.el && T.el.classList.contains('tut-notext'));
    },
    // Các ô vừa đổ của lượt thả (lần tô đầu tiên có ô — chỗ người chơi thả)
    anchorOf(events) {
      const f = events.find((e) => e.type === 'fill' && e.cells && e.cells.length);
      return f ? f.cells : null;
    },

    // ---------- Hình ----------
    el: null, // lớp #combo
    cur: null, // chữ đang hiện: {box, anim, timer}
    ratio: {}, // bề ngang chữ / cỡ chữ đã đo (theo ngôn ngữ + chữ): lần sau không phải đo lại
    // Lúc vào màn: nạp sẵn font tiêu đề (font nhúng trong css/font.css chỉ giải mã khi có chữ dùng tới) — chữ khen đầu tiên không nháy font, số đo bề ngang đúng ngay
    warm() {
      if (this.warmed || typeof document === 'undefined' || !document.fonts || !document.fonts.load) return;
      this.warmed = true;
      try { document.fonts.load('1em "Crystal Head"', 'GOOD!'); } catch (e) { /* trình duyệt cũ: bỏ qua */ }
    },
    fontReady() {
      try { return !document.fonts || !document.fonts.check || document.fonts.check('1em "Crystal Head"', 'GOOD!'); } catch (e) { return true; }
    },
    layer() {
      if (this.el) return this.el;
      const app = document.getElementById('app');
      if (!app) return null;
      const el = document.createElement('div');
      el.id = 'combo';
      app.appendChild(el);
      this.el = el;
      return el;
    },
    // Khung board trên màn hình, toạ độ theo #app: {x, y, w, h, cell (px một ô), aw (bề ngang #app)}; null = chưa có màn
    boardRect() {
      const R = BR.Render;
      const L = R && R.layout;
      const b = R && R.boardDims;
      const app = document.getElementById('app');
      if (!L || !b || !app || typeof THREE === 'undefined') return null;
      const a = app.getBoundingClientRect();
      const hx = (b.W / 2) * L.cell;
      const hy = (b.H / 2) * L.cell;
      const v = new THREE.Vector3();
      const pts = [[-hx, -hy], [hx, -hy], [-hx, hy], [hx, hy]].map(([dx, dy]) => R.worldToScreen(v.set(L.boardX + dx, L.boardY + dy, 0)));
      const xs = pts.map((p) => p.x - a.left);
      const ys = pts.map((p) => p.y - a.top);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      const w = Math.max(...xs) - x;
      return { x, y, w, h: Math.max(...ys) - y, cell: w / b.W, aw: a.width, ax: a.left, ay: a.top };
    },
    // Tâm các ô (toạ độ theo #app); không có ô = giữa board
    cellsCenter(cells, rect) {
      const R = BR.Render;
      if (!cells || !cells.length) return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
      const v = new THREE.Vector3();
      let sx = 0;
      let sy = 0;
      for (const c of cells) {
        const p = R.worldToScreen(R.cellWorld(c, v));
        sx += p.x;
        sy += p.y;
      }
      return { x: sx / cells.length - rect.ax, y: sy / cells.length - rect.ay };
    },

    // Khung các phần của HUD đang hiện (nút cài đặt, LEVEL, coin), toạ độ theo #app
    hudRects(rect) {
      const out = [];
      for (const id of ['btn-menu', 'lvl', 'coins']) {
        const e = document.getElementById(id);
        if (!e) continue;
        const q = e.getBoundingClientRect();
        if (q.width > 0 && q.height > 0) out.push({ x: q.left - rect.ax, y: q.top - rect.ay, w: q.width, h: q.height });
      }
      return out;
    },
    /* v0.9.181 đợt 18 (D537) — chỗ đặt chữ kiểu 'top': khe trống phía TRÊN hàng ô đầu tiên của tranh. Hai ứng viên: (a) dải ngang giữa đáy HUD và tranh (rộng bằng tranh); (b) khoảng trống rộng
     * nhất giữa các nút của hàng HUD (kéo từ đỉnh hàng HUD xuống sát tranh) — dùng khi tranh cao sát HUD. Trả về khe cho chữ to hơn: {x, y, w, h, kind}. need(w, h) = cỡ chữ lớn nhất vừa khe. */
    topZones(rect, gap) {
      const hud = this.hudRects(rect);
      const picTop = rect.y - gap;
      const hudB = hud.reduce((m, q) => Math.max(m, q.y + q.h), 0);
      const hudT = hud.reduce((m, q) => Math.min(m, q.y), hud.length ? Infinity : 0);
      const zones = [{ kind: 'band', x: rect.x, w: rect.w, y: hudB + gap, h: picTop - hudB - gap }];
      // khoảng trống ngang trong hàng HUD: giữa các nút kề nhau (không tính 2 mép ngoài — sát viền màn hình)
      const xs = hud.slice().sort((a, b) => a.x - b.x);
      for (let k = 0; k + 1 < xs.length; k++) {
        const x0 = xs[k].x + xs[k].w + gap * 4; // (cách nút hai bên rộng hơn: chữ không dính vào nút LEVEL / coin)
        const x1 = xs[k + 1].x - gap * 4;
        if (x1 > x0) zones.push({ kind: 'hud', x: x0, w: x1 - x0, y: hudT, h: picTop - hudT, rowY: (hudT + hudB) / 2 });
      }
      return zones;
    },

    /* Hiện chữ của bậc `tier` cho combo n. Kiểu 'pour' (đợt 17): gần các ô `cells`, kẹp trong khung board. Kiểu 'top' (đợt 18): nhỏ, trong khe trống phía trên tranh (topZones).
     * Đọc layout trước (khung board, HUD, tâm ô), ghi sau (chèn chữ) — một lần cho mỗi chữ, không đọc layout theo khung hình.
     * o (xem thử / chụp ảnh — Combo.preview): {freeze: giây — dừng hoạt ảnh ở mốc đó, x, y: tâm chữ theo tỉ lệ khung board 0..1 (chỉ kiểu 'pour'), place: ép kiểu đặt}. */
    show(tier, n, cells, o) {
      const C = cfg();
      const L = this.layer();
      const rect = L && this.boardRect();
      if (!rect || !tier) return null;
      const opt = o || {};
      const top = (opt.place || C.place) === 'top';
      const T = (top && C.top) || {};
      const cw = rect.aw / 100;
      const at = top ? null : opt.x != null ? { x: rect.x + rect.w * opt.x, y: rect.y + rect.h * opt.y } : this.cellsCenter(cells, rect);
      const zones = top ? this.topZones(rect, (T.gap || 0) * cw) : null;
      const toast = document.getElementById('toast');
      // kiểu 'pour': câu gợi ý đầu màn / câu báo (#toast) đang hiện đè lên mấy hàng trên của board → chữ khen nằm dưới nó (đọc trước khi chèn chữ)
      let topY = rect.y;
      if (!top && toast && toast.classList.contains('show')) topY = Math.min(rect.y + rect.h * 0.5, Math.max(topY, toast.offsetTop + toast.offsetHeight + cw));
      // kiểu 'top': câu gợi ý đầu màn / câu báo (#toast, nằm ngay dưới HUD, trên mọi lớp) đang hiện → các khe chỉ tính phần PHÍA TRÊN câu đó (thường còn khoảng trống giữa các nút HUD);
      // phần đó không đủ cho cỡ chữ nhỏ nhất thì mới tắt câu gợi ý (UI.dropTip — chỉ câu gợi ý của màn, câu báo thường giữ) và dùng cả khe
      const toastTop = top && toast && toast.classList.contains('show') ? toast.offsetTop - (T.gap || 0) * cw : null;
      this.hide(); // chữ mới thay chữ cũ
      const lang = (BR.I18n && BR.I18n.lang) || 'en';
      let text = BR.T ? BR.T(tier.word) : tier.word;
      if (C.upper) { // VIẾT HOA như các tiêu đề của game (theo luật viết hoa của ngôn ngữ đang chọn)
        try { text = text.toLocaleUpperCase(lang); } catch (e) { text = text.toUpperCase(); }
      }
      const base = (top ? T.size || 7 : C.size || 11) * (tier.scale || 1) * cw; // cỡ chữ chưa thu (px)
      const box = document.createElement('div');
      box.className = 'cb-box cb-t' + tier.level + (top ? ' cb-top' : '');
      const showN = !!C.countFrom && n >= C.countFrom;
      let sparks = '';
      const ns = top ? (T.sparks ? Math.min(4, Math.ceil((tier.sparks || 0) / 2)) : 0) : Math.min(12, tier.sparks || 0);
      for (let k = 0; k < ns; k++) {
        let sx;
        let sy;
        if (top) {
          // kiểu 'top': lấp lánh chỉ ở phía trên chữ (không rơi xuống tranh, không lấn sang nút HUD hai bên)
          sx = [12, 90, 52, 70][k];
          sy = [-14, -22, -30, -12][k];
        } else {
          // lấp lánh rải quanh chữ: xen kẽ trên / dưới, đều theo bề ngang (vị trí cố định theo số thứ tự — không ngẫu nhiên, ảnh chụp lặp lại được)
          const fx = ns === 1 ? 0.5 : k / (ns - 1);
          sx = -4 + fx * 108;
          sy = k % 2 === 0 ? -22 - ((k * 7) % 16) : 96 + ((k * 5) % 18);
        }
        const sz = (0.4 + ((k * 3) % 4) * 0.08).toFixed(2);
        sparks += '<i class="cb-sp" style="left:' + sx.toFixed(1) + '%;top:' + sy.toFixed(1) + '%;font-size:' + sz + 'em;--cb-d:' + (0.06 + k * 0.05).toFixed(2) + 's"></i>';
      }
      const glow = tier.glow && (!top || T.glow);
      box.innerHTML = '<div class="cb-pop">' + (glow ? '<i class="cb-glow"></i>' : '') + '<b class="cb-word"></b>' + (showN ? '<i class="cb-n"></i>' : '') + sparks + '</div>';
      const word = box.querySelector('.cb-word');
      word.textContent = text;
      word.setAttribute('data-t', text);
      if (showN) {
        const nEl = box.querySelector('.cb-n');
        nEl.textContent = 'x' + n;
        nEl.setAttribute('data-t', 'x' + n);
      }
      box.style.fontSize = base.toFixed(2) + 'px';
      box.style.left = '0px';
      box.style.top = '0px';
      L.appendChild(box);
      // bề ngang chữ / cỡ chữ: đo một lần cho mỗi chữ của mỗi ngôn ngữ, sau đó tính
      const key = lang + '|' + text;
      let r = this.ratio[key];
      if (!r) {
        r = word.offsetWidth / base;
        if (r > 0 && this.fontReady()) this.ratio[key] = r; // (font tiêu đề chưa nạp xong thì chưa nhớ số đo — lần sau đo lại)
      }
      const rr = r || 5;
      const tilt = top ? T.tilt || 0 : C.tilt || 0;
      const lean = Math.abs(Math.sin((tilt * Math.PI) / 180)); // chữ nghiêng: khung bao rộng / cao thêm
      const rise = (top ? T.rise || 0 : C.rise || 0) * cw;
      const lowK = showN ? 0.5 : 0; // chỗ cho "x N" dưới chữ (theo cỡ chữ)
      const PAD = 0.16; // viền + bóng chữ (theo cỡ chữ)
      const boxOf = (sz) => ({ w: rr * sz + sz * 1.15 * lean, h: sz * 1.15 + rr * sz * lean });
      const clamp = (v, lo, hi) => (hi < lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
      let size;
      let cx;
      let cy;
      let zone = null;
      if (top) {
        // cỡ chữ lớn nhất vừa khe (rộng: cả khung nghiêng + viền; cao: khung + viền + đoạn trôi lên + "x N"), không quá cỡ gốc; chọn khe cho chữ to nhất (bằng nhau thì dải dưới HUD)
        const fitIn = (z) => Math.max(0, Math.min(base, z.w / (rr + 1.15 * lean + 2 * PAD), ((z.h * (z.kind === 'band' ? T.fill || 1 : 1)) - rise) / (1.15 + rr * lean + 2 * PAD + lowK)));
        let best = -1;
        const pick = (list) => {
          best = -1;
          for (const z of list) {
            const f = fitIn(z);
            if (f > best + 0.01) {
              best = f;
              zone = z;
            }
          }
        };
        const minPx = Math.min(base, (T.min || 0) * cw);
        if (toastTop != null) {
          pick(zones.map((z) => Object.assign({}, z, { h: Math.min(z.h, toastTop - z.y) })));
          if (best < minPx) {
            if (BR.UI && BR.UI.tipOn && BR.UI.dropTip) BR.UI.dropTip();
            pick(zones);
          }
        } else pick(zones);
        // chữ dài trong khe hẹp (vd. tiếng Đức giữa nút LEVEL và coin): thu dưới cỡ `min` tới `floor` để KHÔNG đè nút HUD; khe hẹp hơn cả `floor` mới giữ `floor` (đọc được), sát mép trên tranh
        size = Math.max(best, Math.min(base, (T.floor || 0) * cw));
        const b = boxOf(size);
        const pad = size * PAD;
        cx = clamp(zone.x + zone.w / 2, b.w / 2 + pad, rect.aw - b.w / 2 - pad);
        // dọc: giữa khe (khe trong hàng HUD: ngang tâm hàng nút nếu vừa); đáy chữ không bao giờ xuống quá mép trên hàng ô đầu tiên
        const lo = zone.y + b.h / 2 + pad + rise;
        const hi = zone.y + zone.h - b.h / 2 - pad - size * lowK;
        cy = zone.kind === 'hud' ? clamp(zone.rowY + rise / 2, lo, hi) : clamp((lo + hi) / 2, lo, hi);
        if (hi < lo) cy = hi; // khe quá thấp: giữ đáy chữ trên tranh
      } else {
        // chữ dài tự thu nhỏ: bề ngang chữ ≤ maxWidth × bề ngang board
        const maxW = rect.w * (C.maxWidth || 0.86);
        size = base * (r > 0 ? Math.min(1, maxW / (r * base)) : 1);
        const b = boxOf(size);
        const pad = size * PAD;
        // tâm chữ: trên tâm các ô vừa đổ `lift` ô (mắt người chơi đang ở đó), kẹp cả khung chữ (và đoạn trôi lên) trong khung board
        cx = clamp(at.x, rect.x + b.w / 2 + pad, rect.x + rect.w - b.w / 2 - pad);
        cy = clamp(at.y - (C.lift || 0) * rect.cell, topY + b.h / 2 + rise + pad, rect.y + rect.h - b.h / 2 - pad - size * lowK);
      }
      const fit = size / base;
      const { w, h } = boxOf(size);
      box.style.fontSize = size.toFixed(2) + 'px';
      box.style.left = cx.toFixed(1) + 'px';
      box.style.top = cy.toFixed(1) + 'px';
      const cur = { box, anim: null, timer: 0, tier: tier.level, n, text, fit, size, place: top ? 'top' : 'pour', zone, rect: { x: cx - w / 2, y: cy - h / 2, w, h }, board: rect, topY };
      this.cur = cur;
      // hoạt ảnh: bật lên (phóng quá tay + nghiêng) → giữ → trôi lên + mờ. Chỉ transform / opacity.
      const pop = box.firstChild;
      const tIn = Math.max(0.01, C.popIn || 0.2);
      const tHold = Math.max(0, C.hold || 0.5);
      const tOut = Math.max(0.01, C.out || 0.3);
      const total = tIn + tHold + tOut;
      const over = tier.over || C.overshoot || 1.18;
      const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const tf = (y, s, deg) => 'translate3d(0,' + y.toFixed(1) + 'px,0) scale(' + s + ') rotate(' + deg.toFixed(2) + 'deg)';
      const from = top ? size * 0.12 : size * 0.25; // (kiểu 'top': bật lên tại chỗ, không trồi từ dưới tranh lên)
      const frames = still
        ? [{ opacity: 0, transform: tf(0, 1, 0) }, { opacity: 1, transform: tf(0, 1, 0), offset: tIn / total }, { opacity: 1, transform: tf(0, 1, 0), offset: (tIn + tHold) / total }, { opacity: 0, transform: tf(0, 1, 0) }]
        : [
          { opacity: 0, transform: tf(from, 0.3, tilt * 2.4), easing: 'cubic-bezier(0.2,0.7,0.3,1)' },
          { opacity: 1, transform: tf(0, over, tilt * 0.5), offset: (tIn * 0.6) / total, easing: 'ease-in-out' },
          { opacity: 1, transform: tf(0, 1, tilt), offset: tIn / total, easing: 'linear' },
          { opacity: 1, transform: tf(-rise * 0.22, 1, tilt), offset: (tIn + tHold) / total, easing: 'ease-in' },
          { opacity: 0, transform: tf(-rise, 0.94, tilt) },
        ];
      if (pop.animate) {
        cur.anim = pop.animate(frames, { duration: total * 1000, fill: 'both' });
        if (opt.freeze != null) {
          cur.anim.pause();
          cur.anim.currentTime = Math.max(0, Math.min(total, opt.freeze)) * 1000;
          box.classList.add('cb-frozen');
          box.style.setProperty('--cb-at', '-' + Math.max(0, opt.freeze).toFixed(2) + 's');
        }
      }
      if (opt.freeze == null) cur.timer = setTimeout(() => { if (this.cur === cur) this.hide(); }, total * 1000 + 40);
      return cur;
    },
    hide() {
      const c = this.cur;
      this.cur = null;
      if (!c) return;
      clearTimeout(c.timer);
      if (c.anim) c.anim.cancel();
      if (c.box.parentNode) c.box.parentNode.removeChild(c.box);
    },
    /* Xem thử / chụp ảnh: hiện chữ của combo n (không đổi số combo đang đếm). o: {freeze: giây (dừng ở mốc đó; bỏ = chạy thật), x, y: tâm chữ theo tỉ lệ khung board (kiểu 'pour'),
     * place: 'top' | 'pour' (bỏ = theo CONFIG.combo.place)}. Trả về chữ đang hiện. */
    preview(n, o) {
      const opt = Object.assign({ x: 0.5, y: 0.5 }, o);
      return this.show(tierOf(n), n, null, opt);
    },
  };
  BR.Combo = Combo;
})();
