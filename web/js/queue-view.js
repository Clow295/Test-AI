/* Cảnh xem toàn bộ hàng xe khi dùng booster chọn xe — Grab, Pick & Pour (v0.9.20). Người chơi: "khi bấm dùng booster ví dụ dùng booster Grab. bạn chuyển cảnh từ màn hình chơi
 * xuống toàn phần xe xếp dưới cho user xem và pick nhé (setting bố cục ánh sáng và background vẫn như vậy)".
 * - Mở: camera lia thẳng xuống tới khi hàng xe đầu nằm ngay dưới HUD (Render.setViewY); thanh booster trượt ra khỏi màn hình, dải nền đáy thu lại (body.queue-view, css/style.css); xe từ
 *   hàng 4 trở đi (bình thường ẩn) hiện đúng bước hàng (Pieces.setShowAll). Cỡ xe, góc nhìn, đèn, bóng đổ giữ nguyên: chỉ camera dời.
 *   v0.9.114 (người chơi: "logic show các xe ở dưới của các booster (hiện tại đang show hết xe) -> đổi sang chỉ show 5-6 hàng thôi"): chỉ 6 hàng đầu mỗi cột (Pieces.viewRows).
 * - v0.9.21 (người chơi: "tưởng tượng như bạn xếp tất cả game lên bối cảnh 1 cái bàn"): mặt bàn (.bg-layer) dời đúng bằng camera nên tranh, ô chờ, xe, đồ trên bàn cùng trôi như một cảnh;
 *   mặt bàn dài theo hàng xe dài nhất (--desk-n), đồ cuối bàn nằm ngay sau hàng xe cuối.
 * - Chạm xe = chọn (o.onPick); kéo tay / lăn chuột = cuộn khi hàng xe dài hơn một màn hình (không thu nhỏ xe). Cancel (o.onCancel): không tốn lượt.
 * - Đóng: camera lia về màn chơi. PickBooster điều khiển, Drag chuyển sự kiện chạm qua PickBooster khi đang chọn. */
(function () {
  const BR = (window.BR = window.BR || {});
  const PAN = 0.6; // giây lia

  const QueueView = {
    on: false, // đang xem (kể cả lúc đang lia tới)
    pan: null, // {from, to, t, done}: camera đang lia
    press: null, // ngón đang chạm
    top: 0, // camera lúc hàng đầu nằm dưới HUD
    min: 0, // camera lúc cuộn tới hàng cuối (= top nếu cả hàng xe vừa một màn hình)
    deskY: 0, // px mặt bàn đã kéo lên (số âm)

    /* v0.9.25 (người chơi: "bạn làm lại phần trên của màn hình chơi giống ảnh build cũ như này"): khung tranh chỉ đè mép đồ trên bàn như build cũ — kéo mặt bàn lên cho hàng --desk-lip của
     * ảnh nằm đúng mép trên khung tranh, theo từng máy, từng cỡ tranh. Khung nằm thấp hơn hàng đó (máy dài, tranh ngang) thì mặt bàn neo mép trên màn hình. Render.computeLayout gọi. */
    fitDesk() {
      const app = document.getElementById('app');
      const lip = parseFloat(getComputedStyle(app).getPropertyValue('--desk-lip')) * document.getElementById('bg').clientWidth;
      this.deskY = Math.min(0, Math.round(BR.Render.layout.frame.top * app.clientHeight + BR.Screen.insets.top - lip));
      app.style.setProperty('--desk-y', this.deskY + 'px');
    },

    open(o) {
      this.o = o;
      this.on = true;
      this.press = null;
      if (!this.nightEl) {
        this.nightEl = document.createElement('div');
        this.nightEl.id = 'queue-night';
        BR.Render.canvas.after(this.nightEl); // (ngay trên canvas: dưới dải nền trên cùng, HUD, thanh nhắc)
      }
      BR.Pieces.setShowAll(true);
      document.body.classList.add('queue-pan', 'queue-view');
      this.showBar(o);
      this.refit();
      this.panTo(this.top);
    },

    close(instant) {
      const was = this.on;
      this.on = false;
      this.press = null;
      if (!was && !(instant && this.pan)) return;
      const B = document.body.classList;
      B.add('queue-pan');
      B.remove('queue-view');
      if (this.bar) this.bar.style.display = 'none';
      if (this.nightEl) this.nightEl.classList.remove('on');
      const done = () => BR.Pieces.setShowAll(false);
      if (instant) {
        this.pan = null;
        B.remove('queue-pan');
        this.setY(0);
        done();
      } else this.panTo(0, done);
    },

    // Vùng camera đi được, theo chiều dài hàng xe dài nhất; đơn vị thế giới (100cqw = worldW; v0.9.106 cảnh rộng: 100cqw = cột giao diện = worldW × uiFrac)
    refit() {
      const R = BR.Render;
      const L = R.layout;
      const st = BR.Game.state;
      if (!this.on || !L || !st) return;
      const O = R.cartOutline();
      const cq = (R.worldW * (R.uiFrac || 1)) / 100;
      const H = R.worldH;
      // (v0.9.114 chỉ VIEW_ROWS hàng đầu hiện — Pieces.viewRows: cuộn + mặt bàn tới hàng đó, không tới hết cột dài nhất)
      const rows = Math.max(1, Math.min(BR.Pieces.viewRows || 99, ...st.columns.map((c) => c.length)));
      const head = L.qY0 + O.tr.y * L.qSize; // đỉnh hàng đầu
      const tail = L.qY0 - (rows - 1) * L.qStep + (O.br.y - 0.3) * L.qSize; // đáy hàng cuối (cả bánh xe)
      this.top = head + 17 * cq - H / 2; // ngay dưới dải nền trên cùng (#bg-top)
      // v0.9.154 (người chơi: "để hàng 6 ở gần cuối màn hình"): cột có từ 6 xe — đáy hàng 6 (hàng cuối còn sáng) ở 88% chiều cao màn hình: 6 hàng vừa màn hình thì camera dời lên cho
      // vậy (thấy cả tranh phía trên, không cuộn), không vừa thì mở ở hàng đầu như cũ, cuộn xuống được tới đó; sau hàng 6 là bóng đêm (placeNight)
      const v6 = tail + 0.38 * H;
      const deep = Math.max(...st.columns.map((c) => c.length)) >= (BR.Pieces.viewRows || 99);
      if (deep && v6 > this.top) this.top = v6;
      // mặt bàn dài tới hết màn hình lúc camera ở hàng đầu, và tới dưới hàng xe cuối đủ chỗ cho đồ cuối bàn (đơn vị thế giới)
      const app = document.getElementById('app');
      const css = getComputedStyle(app);
      const px = R.pxPerUnit();
      const part = (name) => (parseFloat(css.getPropertyValue(name)) * document.getElementById('bg').clientWidth) / px;
      const ins = BR.Screen.insets;
      const deskTop = H / 2 + (ins.top - this.deskY) / px;
      const need = deskTop - Math.min(this.top - H / 2 - ins.bottom / px, tail - part('--desk-end'));
      const n = Math.max(0, Math.ceil((need - part('--desk-top') - part('--desk-end')) / part('--desk-tile')));
      app.style.setProperty('--desk-n', n);
      // (v0.9.154 cuộn xuống được tới lúc đáy hàng 6 ở 88% chiều cao màn hình — sau đó là bóng đêm; cột ngắn hơn: tới hết hàng cuối. Trước: cuộn tới hết mặt bàn —
      // deskTop − (--desk-top + --desk-end + n × --desk-tile) + H / 2 + insets dưới)
      this.min = Math.min(this.top, v6);
      if (this.pan) this.pan.to = this.top;
      else this.setY(BR.util.clamp(R.viewY, this.min, this.top));
    },

    /* v0.9.154 (người chơi: "logic booster chỉ show 6 hàng thì những hàng phía sau làm tối lại (kiểu bị màn đêm che mất, không nhìn rõ, chỉ thấy bóng đen) chứ không phải là xóa luôn, hàng thứ 6
     * thì làm sáng tối kiểu ở giữa ranh giới ánh sáng chiếu tới và bóng tối"): lớp tối #queue-night ngay trên canvas (dưới HUD, thanh nhắc) từ giữa hàng 6 xuống đáy màn hình, bám camera;
     * xe hàng 6 nửa sáng, sau đó bóng đen (Pieces.target). Chỉ khi cột dài hơn 6 xe. */
    placeNight() {
      const el = this.nightEl;
      const R = BR.Render;
      const L = R.layout;
      const st = BR.Game.state;
      if (!el || !L || !st) return;
      const deep = this.on && st.columns.some((c) => c.length > (BR.Pieces.viewRows || 99));
      el.classList.toggle('on', deep);
      if (!deep) return;
      const r6 = (BR.Pieces.viewRows || 6) - 1;
      const app = document.getElementById('app').getBoundingClientRect();
      const a = R.worldToScreen(new THREE.Vector3(0, L.qY0 - r6 * L.qStep, 0.2)).y - app.top;
      const b = R.worldToScreen(new THREE.Vector3(0, L.qY0 - (r6 + 1) * L.qStep, 0.2)).y - app.top;
      const row = Math.max(1, b - a);
      el.style.top = Math.round(a - 0.3 * row) + 'px';
      el.style.setProperty('--row', Math.round(row) + 'px');
    },

    panTo(y, done) {
      this.pan = { from: BR.Render.viewY, to: y, t: 0, done };
    },

    // Số giây camera còn lia (0 = đã dừng)
    panLeft() {
      return this.pan ? (1 - this.pan.t) * PAN : 0;
    },

    setY(y) {
      BR.Render.setViewY(y);
      const shift = y ? 'translate3d(0,' + y * BR.Render.pxPerUnit() + 'px,0)' : '';
      document.querySelectorAll('.bg-layer').forEach((el) => {
        el.style.transform = shift;
      });
      if (BR.AdSlot) BR.AdSlot.place();
      this.placeNight();
    },

    // Mỗi khung hình (main.js › step)
    update(dt) {
      const p = this.pan;
      if (!p) return;
      p.t = Math.min(1, p.t + dt / PAN);
      this.setY(p.from + (p.to - p.from) * BR.util.ease.inOutQuad(p.t));
      if (p.t >= 1) {
        this.pan = null;
        document.body.classList.remove('queue-pan');
        if (p.done) p.done();
      }
    },

    // Hướng dẫn dùng thử: đưa xe gợi ý vào giữa màn hình nếu nó nằm ngoài phần đang thấy
    reveal(id) {
      const L = BR.Render.layout;
      const st = BR.Game.state;
      const y = BR.util.clamp(L.qY0 - BR.Pieces.rowOf(st.blocks[id]) * L.qStep, this.min, this.top); // (v0.9.76: xe trên kệ 2 tầng theo tầng)
      if (this.pan) this.pan.to = y;
      else this.setY(y);
    },

    scrollTo(y) {
      if (this.on && !this.pan) this.setY(BR.util.clamp(y, this.min, this.top));
    },

    down(e) {
      if (this.pan || this.press) return;
      this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, y0: BR.Render.viewY, moved: false };
    },

    move(e) {
      const p = this.press;
      if (!p || e.pointerId !== p.id) return;
      const dy = e.clientY - p.y;
      if (!p.moved) {
        if (Math.hypot(e.clientX - p.x, dy) < BR.CONFIG.drag.startDist) return;
        p.moved = true;
      }
      this.scrollTo(p.y0 + dy / BR.Render.pxPerUnit());
    },

    up(e) {
      const p = this.press;
      if (!p || e.pointerId !== p.id) return;
      this.press = null;
      if (p.moved) return;
      const id = this.cartAt(e.clientX, e.clientY);
      if (id != null) this.o.onPick(id);
    },

    // Xe dưới điểm chạm (chỉ xe trong hàng đợi; dải HUD và thanh nhắc che phần xe nằm dưới chúng)
    cartAt(x, y) {
      const R = BR.Render;
      const st = BR.Game.state;
      const rect = R.canvas.getBoundingClientRect();
      if (y - rect.top < rect.width * (R.uiFrac || 1) * 0.17) return null;
      const list = BR.Pieces.pickables().filter((m) => st.blocks[m.userData.blockId].where === 'queue');
      const hit = R.pick(x, y, list);
      return hit ? hit.userData.blockId : null;
    },

    showBar(o) {
      if (!this.bar) {
        const el = document.createElement('div');
        el.id = 'queue-bar';
        el.innerHTML = '<span></span><button type="button">Cancel</button>';
        el.querySelector('button').addEventListener('click', () => this.o.onCancel());
        document.getElementById('app').appendChild(el);
        this.bar = el;
        BR.Render.canvas.addEventListener('wheel', (e) => {
          if (!this.on) return;
          e.preventDefault();
          this.scrollTo(BR.Render.viewY - e.deltaY / BR.Render.pxPerUnit());
        }, { passive: false });
      }
      this.bar.querySelector('span').textContent = BR.T(o.text); // (v0.9.180 qua BR.T — js/i18n.js)
      this.bar.querySelector('button').textContent = BR.T('Cancel');
      this.bar.querySelector('button').style.display = o.canCancel ? '' : 'none';
      this.bar.style.display = '';
    },
  };

  BR.QueueView = QueueView;
})();
