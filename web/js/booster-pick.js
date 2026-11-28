/* Booster chọn ngay trên màn chơi: Grab (hand), Pick & Pour (pick — v0.9.10, thay booster Thêm ô), Magnet (fill).
 * Pick & Pour (người chơi: "chọn 1 xe bất kỳ (bật booster sẽ show toàn bộ phần xe xếp bên dưới, user pick 1 xe) sau đó được chọn 1 khu vực bất kỳ trên tranh cùng màu với xe đó
 * để mở"). v0.9.20 (người chơi: "khi bấm dùng booster ví dụ dùng booster Grab. bạn chuyển cảnh từ màn hình chơi xuống toàn phần xe xếp dưới cho user xem và pick nhé… con booster
 * magnet thì làm sáng tất cả slot màu tranh lên (như hiệu ứng khi có kéo xe cùng màu) để cho user bấm chọn màu"). (Trước: bảng popup ảnh xe / ô màu; Grab kéo xe ngay tại hàng đợi.)
 * Grab, Pick & Pour: bấm nút → cảnh xem toàn bộ hàng xe (js/queue-view.js), chạm xe để chọn; camera lia về tranh.
 * - Grab (v0.9.21, người chơi thấy "booster grab bị giống booster pick & pour", chốt đề xuất đưa xe lên đầu hàng): xe chọn bay lên đầu cột (Rules.grab; xe nối xích lên cùng, xe "?" lộ màu),
 *   rồi người chơi kéo xe như xe đầu cột thường. Trừ lượt lúc chọn; chọn xe vốn đã kéo được thì không trừ.
 * - Pick & Pour: xe "?" chưa lộ màu không chọn được. Chọn xe → MỌI ô chưa tô cùng màu sáng — cả ô chưa mở (setGlow … all); thanh nhắc: ảnh xe + Cancel. Chạm một ô sáng → xe đổ bắt đầu đúng
 *   ô đó (Rules.play … free): vùng chưa mở cũng tô được, ô quanh vùng mở ra; phần dư theo luật thường; xe nối xích đi cùng (v0.9.33). Chỉ trừ lượt khi xe đã đổ.
 * Magnet: bấm nút → mọi ô chưa tô sáng lên đúng màu của ô (v0.9.25, trước: sáng trắng, khó nhìn), chạm một ô: nhấn giữ thì chỉ màu đó còn sáng (ô nhỏ, thấy rõ sắp chọn màu nào), rê sang màu khác được, nhấc tay = chọn → tô kín màu đó.
 * Cancel / bấm lại nút: không mất lượt. Hướng dẫn dùng thử (js/tutorial.js BOOSTER_SCRIPTS) chỉ sẵn xe + vùng / màu, không có Cancel. */
(function () {
  const BR = (window.BR = window.BR || {});
  const tmp = new THREE.Vector3();
  const isHidden = (b) => b.mystery && !b.revealed;
  const guided = () => !!(BR.Tutorial && BR.Tutorial.run && BR.Tutorial.run.booster);

  const PickBooster = {
    active: null, // {kind: 'hand' | 'pick' | 'fill', stage: 'cart' | 'area' | 'color', id, color, gen}: đang chọn
    press: null, // Magnet: ngón đang giữ {id, color}

    // Game.onBooster (đã kiểm tra còn lượt / hướng dẫn cho phép). Đang chọn rồi thì bấm lại = huỷ; bước hướng dẫn dùng thử thì không huỷ được
    start(kind) {
      const G = BR.Game;
      const st = G.state;
      if (!st || st.status !== 'playing') return;
      const T = BR.Tutorial;
      if (this.active) {
        if (guided()) {
          BR.Audio.nope();
          T.nudge();
        } else this.cancel();
        return;
      }
      if (kind === 'fill') {
        const colors = [];
        st.board.remain.forEach((n, c) => {
          if (n > 0) colors.push(c);
        });
        this.active = { kind, stage: 'color', colors, gen: G.gen };
        BR.Audio.click();
        BR.BoardView.setGlow(colors, st.board, 0, true, true);
        this.showBar({ url: 'assets/booster-fill.png' }, 'Tap a color to fill all its slots', !guided());
        if (T) T.boosterUsed(kind);
        return;
      }
      if (!st.columns.some((c) => c.some((id) => kind === 'hand' || !isHidden(st.blocks[id])))) {
        BR.Audio.nope();
        BR.UI.shake(document.querySelector('.booster[data-b="' + kind + '"]'));
        return;
      }
      this.active = { kind, stage: 'cart', gen: G.gen };
      if (kind === 'hand') BR.Audio.handOn();
      else BR.Audio.click();
      BR.QueueView.open({
        text: kind === 'hand' ? 'Tap a cart to move it to the front' : 'Tap any cart to pick it',
        canCancel: !guided(),
        onPick: (id) => this.choose(id),
        onCancel: () => this.cancel(),
      });
      if (T) T.boosterUsed(kind);
    },

    // Xe id chọn được trong cảnh xem hàng xe không
    canChoose(id) {
      const a = this.active;
      const b = BR.Game.state.blocks[id];
      if (a && a.kind === 'hand' && b.shelf >= 0) return false; // (v0.9.76: xe trên kệ 2 tầng đứng theo tầng — Grab không kéo lên được, không trừ lượt)
      return !a || a.kind !== 'pick' || !isHidden(b);
    },

    choose(id) {
      const G = BR.Game;
      const st = G.state;
      const a = this.active;
      const b = st && st.blocks[id];
      if (!a || a.stage !== 'cart' || !b || b.where !== 'queue' || st.status !== 'playing') return;
      const T = BR.Tutorial;
      if (!this.canChoose(id)) {
        BR.Pieces.nudge(id);
        BR.Audio.nope();
        return;
      }
      if (T && !T.canPick(id)) {
        BR.Pieces.nudge(id);
        BR.Audio.nope();
        T.nudge();
        return;
      }
      BR.Audio.tap();
      if (a.kind === 'hand') {
        this.clear();
        if (BR.Rules.canPlay(st, id, false)) {
          BR.Pieces.nudge(id);
          return;
        }
        G.consume('hand');
        if (T) T.boosterUsed('hand'); // bước "chọn xe" → bước kéo xe lên tranh
        G.runAction(() => BR.Rules.grab(st, id));
        return;
      }
      a.stage = 'area';
      a.id = id;
      a.color = b.color;
      BR.QueueView.close();
      BR.BoardView.setGlow([b.color], st.board, 0, true);
      if (T && T.pickStage() === 'cart') T.boosterUsed(a.kind); // bước "chọn xe" → bước "chạm vùng"
      const nm = this.colorName(b.color); // (v0.9.180 câu qua BR.T, tên màu dịch theo bảng tên màu — js/i18n-data.js)
      this.showBar(BR.Render.cartImage(st.layout.palette[b.color], String(b.count), false), nm === 'matching' ? BR.T('Tap a lit area of its color - even a closed one') : BR.T('Tap a lit {c} area - even a closed one', { c: BR.T(nm) }), !guided());
    },

    // Drag chuyển sự kiện chạm tới đây khi đang chọn
    down(e) {
      const a = this.active;
      const G = BR.Game;
      const st = G.state;
      if (!a || !st || a.gen !== G.gen || st.status !== 'playing') {
        this.clear();
        return;
      }
      if (a.stage === 'cart') {
        BR.QueueView.down(e);
        return;
      }
      if (G.busy || BR.QueueView.pan) return; // camera đang lia về tranh: chưa chạm được
      if (a.stage === 'area') {
        this.tap(e);
        return;
      }
      const c = this.colorAt(e);
      if (c < 0) {
        BR.Audio.nope();
        BR.UI.shake(this.bar);
        return;
      }
      this.press = { id: e.pointerId, color: c };
      BR.Audio.tap();
      BR.BoardView.setGlow([c], st.board, 0, true, true);
    },

    move(e) {
      const a = this.active;
      if (a && a.stage === 'cart') {
        BR.QueueView.move(e);
        return;
      }
      const p = this.press;
      if (!p || e.pointerId !== p.id) return;
      const c = this.colorAt(e);
      if (c === p.color) return;
      p.color = c;
      const st = BR.Game.state;
      BR.BoardView.setGlow(c >= 0 ? [c] : a.colors, st.board, 0, true, true);
    },

    up(e) {
      const a = this.active;
      if (a && a.stage === 'cart') {
        BR.QueueView.up(e);
        return;
      }
      const p = this.press;
      if (!p || e.pointerId !== p.id) return;
      this.press = null;
      if (p.color >= 0) this.useFill(p.color);
    },

    // Trình duyệt huỷ thao tác chạm (Drag.cancel): bỏ lượt chạm đang dở, vẫn đang chọn
    cancelPress() {
      if (BR.QueueView) BR.QueueView.press = null;
      const a = this.active;
      if (!this.press || !a) return;
      this.press = null;
      BR.BoardView.setGlow(a.colors, BR.Game.state.board, 0, true, true);
    },

    // Màu của ô chưa tô dưới điểm chạm; -1 = không có (ô đã tô, ô dưới hộp băng / máy hút, ngoài tranh)
    colorAt(e) {
      const b = BR.Game.state.board;
      const cell = BR.Render.cellAt(BR.Render.screenToWorld(e.clientX, e.clientY, 0, tmp), 0.2);
      return cell >= 0 && !b.filled[cell] && !b.lock[cell] ? b.colors[cell] : -1;
    },

    useFill(color) {
      const G = BR.Game;
      const st = G.state;
      const T = BR.Tutorial;
      this.clear();
      G.consume('fill');
      if (T) T.boosterUsed('fill');
      G.runAction(() => BR.Rules.superFill(st, color));
    },

    // Bước chạm vùng của Pick & Pour: ô chưa tô cùng màu (kể cả chưa mở) → đổ, chỗ khác → nhắc
    tap(e) {
      const a = this.active;
      const G = BR.Game;
      const st = G.state;
      if (!a || !st || a.gen !== G.gen || st.status !== 'playing') {
        this.clear();
        return;
      }
      if (G.busy) return;
      const cell = BR.Render.cellAt(BR.Render.screenToWorld(e.clientX, e.clientY, 0, tmp), 0.2);
      if (!this.canPour(cell)) {
        BR.Audio.nope();
        BR.UI.shake(this.bar);
        if (BR.Tutorial) BR.Tutorial.nudge();
        return;
      }
      this.pour(cell);
    },

    canPour(cell) {
      const a = this.active;
      const b = BR.Game.state && BR.Game.state.board;
      return !!a && a.kind === 'pick' && a.stage === 'area' && !!b && cell >= 0 && b.colors[cell] === a.color && !b.filled[cell] && !b.lock[cell];
    },

    // Đổ xe đã chọn bắt đầu từ ô cell. Trả về true nếu đổ được (autotest gọi thẳng).
    pour(cell) {
      const G = BR.Game;
      const st = G.state;
      const a = this.active;
      if (!a || G.busy || !this.canPour(cell)) return false;
      this.clear();
      G.consume('pick');
      const d = BR.Save.data;
      d.seenBoosters = d.seenBoosters || {};
      // xe đang khuất trong hàng đợi (nắp đóng): mở nắp trước khi bay lên tranh (v0.9.33: cả xe nối xích đi cùng)
      for (const id of BR.Rules.groupIds(st, a.id)) {
        const pc = BR.Pieces.map.get(id);
        if (pc && pc.cart && pc.lidT < 1) pc.lidAnim = true;
      }
      const T = BR.Tutorial;
      if (!(T && T.boosterUsed('pick'))) {
        d.seenBoosters.pick = 1; // tự dùng trước khi được hướng dẫn = đã biết dùng
        BR.Save.save();
      }
      G.runAction(() => BR.Rules.play(st, a.id, { at: cell, free: true }));
      return true;
    },

    // Người chơi thôi chọn (Cancel, bấm lại nút)
    cancel() {
      const a = this.active;
      if (a && a.kind === 'hand') BR.Audio.handOff();
      else BR.Audio.click();
      this.clear();
    },

    // Thôi chọn (cả khi đổi màn — instant: camera về ngay; mở bảng khác, dùng booster khác): tắt sáng ô + thanh nhắc, camera về tranh
    clear(instant) {
      const a = this.active;
      this.active = null;
      this.press = null;
      if (BR.QueueView) BR.QueueView.close(instant);
      if (this.bar) this.bar.style.display = 'none';
      if (a && BR.BoardView) BR.BoardView.setGlow(null);
    },

    colorName(c) {
      const hex = (BR.Game.state.layout.srcPalette[c] || '').toLowerCase();
      const all = BR.CONFIG.palette.concat(BR.CONFIG.paletteExtra || []);
      const hit = all.find((x) => x[1].toLowerCase() === hex);
      return hit ? hit[0].toLowerCase() : 'matching';
    },

    // Thanh nhắc: ảnh (xe đã chọn — Render.cartImage, icon booster) + nhắc + Cancel
    showBar(im, text, canCancel) {
      if (!this.bar) {
        const el = document.createElement('div');
        el.id = 'pick-bar';
        el.innerHTML = '<img alt="" draggable="false"><span></span><button type="button">Cancel</button>';
        el.querySelector('button').addEventListener('click', () => this.cancel());
        document.getElementById('app').appendChild(el);
        this.bar = el;
      }
      const img = this.bar.querySelector('img');
      const tall = im.h ? im.h / im.w : 1; // ảnh xe cao hơn hình xe: khung vuông lấy đúng phần quanh tâm hình xe (cy)
      img.src = im.url;
      img.style.objectPosition = tall > 1 ? '50% ' + (100 * (im.cy * tall - 0.5)) / (tall - 1) + '%' : '';
      this.bar.querySelector('span').textContent = BR.T(text);
      this.bar.querySelector('button').textContent = BR.T('Cancel');
      this.bar.querySelector('button').style.display = canCancel ? '' : 'none';
      this.bar.style.display = '';
    },
  };

  BR.PickBooster = PickBooster;
})();
