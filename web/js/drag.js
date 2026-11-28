/* Kéo thả khối: nhấn giữ khối ở đầu cột (hoặc trong ô chờ) → kéo lên tranh → thả.
 * Như bản gốc: vừa nhấc khối lên thì mọi ô ĐANG MỞ cùng màu trên tranh sáng viền trắng nhấp nháy
 * (ô chưa mở không sáng). Thả Ở ĐÂU TRÊN TRANH cũng được: khối tô từ ô mở cùng màu gần chỗ thả nhất
 * (ô đó sáng to hơn khi đang kéo). Xe kéo từ hàng đợi lên tranh khi cả nhóm không có màu mở sẽ vào ô chờ. Thả vào ô chờ = cất khối. Thả ra ngoài tranh = khối bay về.
 * Chỗ thả = ngay dưới TÂM khối đang cầm (thấy khối ở đâu là thả ở đó).
 * Bật "Xem trước" trong menu thì hiện thêm bóng các ô sẽ tô, phần dư và cảnh báo thua (dễ hơn bản gốc).
 * Chạm nhẹ (không kéo) = chỉ nháy các ô thả được. */
(function () {
  const BR = (window.BR = window.BR || {});
  const DRAG_Z = 2.4; // độ cao khối khi cầm trên tay (trên mọi thứ trong tranh)
  const hot = new THREE.Vector3(); // chỗ thả trên mặt tranh
  const lift = new THREE.Vector3(); // chỗ vẽ khối đang cầm (ngay trên chỗ thả)

  const Drag = {
    cur: null,

    // v0.9.76: màn 1 → CONFIG.previewLevels luôn bật (người chơi mới thấy số trên xe tô được bao nhiêu ô)
    previewOn() {
      const lv = BR.Game.levelNo || 0;
      return !!(BR.Save.data && BR.Save.data.preview) || (lv >= 1 && lv <= (BR.CONFIG.previewLevels || 0));
    },

    down(e) {
      const G = BR.Game;
      const st = G.state;
      if (this.cur || G.queued || !st || st.status !== 'playing' || BR.UI.isOpen() || BR.Pieces.grabbing) return;
      if (e.button != null && e.button > 0) return;
      // v0.9.10 booster đang chờ chọn (Chọn xe; v0.9.20 Grab, Magnet): chạm là chọn xe / vùng / màu (không nhấc xe)
      if (BR.PickBooster && BR.PickBooster.active) {
        BR.PickBooster.down(e);
        return;
      }
      const obj = BR.Render.pick(e.clientX, e.clientY, BR.Pieces.pickables());
      if (!obj) return;
      const id = obj.userData.blockId;
      if (!G.explainIfBlocked(id)) return;
      // hướng dẫn từng bước (v0.8.5): bước bắt buộc chỉ cho nhấc đúng xe đang được chỉ
      if (BR.Tutorial && !BR.Tutorial.canPick(id)) {
        BR.Pieces.nudge(id);
        BR.Audio.nope();
        BR.Tutorial.nudge();
        return;
      }
      const ids = G.dragIds(id);
      this.cur = {
        id, ids, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false,
        fromSlot: st.blocks[id].where === 'slot',
        lift: e.pointerType === 'mouse' ? 0 : BR.CONFIG.drag.touchLift,
        zone: null, at: null, valid: false, key: '', fail: false,
      };
      BR.Pieces.beginDrag(ids);
      this.glow();
      BR.Audio.tap(); // (v0.9.180 rung nhẹ đi cùng tiếng này — js/haptic.js; trước: navigator.vibrate(6) ở đây, không chạy trong app)
      try {
        e.target.setPointerCapture(e.pointerId);
      } catch (err) {
        /* sự kiện giả lập trong test không có con trỏ thật */
      }
    },

    // Sáng các ô đang mở cùng màu với khối đang cầm (khối "?" chưa lộ màu thì không gợi ý).
    glow() {
      const d = this.cur;
      const st = BR.Game.state;
      const colors = [];
      for (const x of d.ids) {
        const b = st.blocks[x];
        if (b.count > 0 && !(b.mystery && !b.revealed) && colors.indexOf(b.color) < 0) colors.push(b.color);
      }
      BR.BoardView.setGlow(colors, st.board, 0, false, false, true);
    },

    move(e) {
      if (BR.PickBooster && BR.PickBooster.active) {
        BR.PickBooster.move(e);
        return;
      }
      const d = this.cur;
      if (!d || e.pointerId !== d.pointerId) return;
      if (!d.moved) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < BR.CONFIG.drag.startDist) return;
        d.moved = true;
      }
      this.track(e.clientX, e.clientY);
    },

    /* Điểm thả ("hot") = ngay dưới TÂM khối đang cầm: chuột thì tâm khối ở con trỏ; tay thì khối nổi cao hơn đầu
     * ngón touchLift px (ngón tay không che khối). Bản v0.4 vẽ khối cao hơn điểm thả → trên tranh 32×32 (ô ~11 px)
     * đặt khối lên 2 hàng ô sáng ở đáy thì điểm thả thật rơi ra ngoài tranh: tưởng như chỉ thả được một chỗ. */
    track(cx, cy) {
      const d = this.cur;
      const R = BR.Render;
      const hy = cy - d.lift;
      R.screenToWorld(cx, hy, 0, hot);
      R.rayAtHeight(DRAG_Z, lift);
      BR.Pieces.dragTo(d.ids, lift);
      const cell = R.cellAt(hot);
      const onBoard = cell >= 0;
      const canPour = onBoard && this.canDropAt();
      // Ô chờ là đích thật của xe hàng đợi khi cả nhóm không có màu mở.
      // Dùng cùng đích cho xem trước, hướng dẫn và lượt thả.
      const park = !d.fromSlot && (onBoard ? !canPour : R.inSlotZone(hot));
      const zone = park ? 'slot' : onBoard ? 'board' : null;
      const at = onBoard ? cell : null;
      const key = zone + ':' + at + ':' + canPour;
      if (key === d.key) return;
      d.key = key;
      d.zone = zone;
      d.at = at;
      d.valid = canPour || park;
      // ô sẽ bắt đầu tô (ô mở cùng màu gần chỗ thả nhất) sáng to hơn; khối "?" chưa lộ thì không (lộ màu)
      BR.BoardView.setGlowTarget(zone === 'board' && d.valid ? this.startOf(at) : -1);
      BR.Pieces.setSeeThrough(d.ids, onBoard);
      this.preview();
    },

    // Thả lên tranh được không: chỉ cần màu của khối (hoặc khối nối dây đi kèm) đang có ô mở ở đâu đó.
    canDropAt() {
      return BR.Rules.canPour(BR.Game.state, this.cur.ids);
    },

    // Ô khối sẽ bắt đầu tô nếu thả ở ô at (-1: khối "?" chưa lộ màu / màu chưa có ô mở).
    startOf(at) {
      const st = BR.Game.state;
      for (const x of this.cur.ids) {
        const blk = st.blocks[x];
        if (blk.mystery && !blk.revealed) return -1;
        const s = blk.count > 0 ? BR.Rules.nearestSeed(st.board, blk.color, at) : -1;
        if (s >= 0) return s;
      }
      return -1;
    },

    preview() {
      const d = this.cur;
      const G = BR.Game;
      const st = G.state;
      this.clearPreview();
      if (!this.previewOn() || !d.valid) {
        d.fail = false;
        return;
      }
      const blk = st.blocks[d.id];
      if (blk.mystery && !blk.revealed) return; // khối "?" (bốc bằng booster): không lộ màu trước khi thả
      const opts = d.zone === 'slot' ? { park: true } : { at: d.at };
      const pv = BR.Rules.preview(st, d.id, opts);
      if (!pv) return;
      /* v0.9.181 đợt 18 (D537; người chơi: "bỏ 2 logic phát sáng thêm vào sau đi, chỉ giữ lại phần logic phát sáng slot đang mở cùng màu thôi"): bỏ gem mờ ở các ô sẽ tô + làn sáng chạy qua các ô
       * sẽ mở (v0.9.76, BoardView.setPreview / updateWave) — CONFIG.boardFx.dragPreview 1 = bật lại. Còn lại: viền sáng các ô đang mở cùng màu (setGlow ở begin) + cảnh báo ô chờ bên dưới. */
      if ((BR.CONFIG.boardFx || {}).dragPreview) BR.BoardView.setPreview(pv.fills);
      BR.Pieces.showSlotGhosts(pv.parks);
      BR.Pieces.setDanger(pv.fail);
      if (pv.fail && !d.fail) BR.Audio.warn(); // (v0.9.35 bỏ dòng chữ cảnh báo: ô chờ nhấp nháy đỏ, setDanger)
      d.fail = pv.fail;
    },

    up(e) {
      if (BR.PickBooster && BR.PickBooster.active) {
        BR.PickBooster.up(e);
        return;
      }
      const d = this.cur;
      if (!d || e.pointerId !== d.pointerId) return;
      if (d.moved) this.track(e.clientX, e.clientY);
      this.cur = null;
      this.clearPreview();
      BR.BoardView.setGlow(null);
      const G = BR.Game;
      // hướng dẫn từng bước (v0.8.5): bước bắt buộc chỉ nhận thả đúng chỗ (lên tranh / vào ô chờ) — sai thì xe bay về
      const tutNo = (zone) => BR.Tutorial && !BR.Tutorial.canDrop(d.id, zone, d.at);
      if (!d.moved) {
        BR.Pieces.endDrag(d.ids);
        G.tapHint(d.id);
      } else if ((d.zone === 'board' && d.valid) || (d.zone === 'slot' && !d.fromSlot)) {
        if (tutNo(d.zone)) {
          BR.Pieces.endDrag(d.ids);
          BR.Audio.nope();
          BR.Tutorial.nudge();
        } else G.commitDrop(d.id, d.zone === 'board' ? { at: d.at } : { park: true }, d.ids);
      } else {
        BR.Pieces.endDrag(d.ids);
        if (d.zone === 'board') G.explainMiss(d.id);
      }
      G.closeSlotGaps(); // v0.9.20: lượt trước xong lúc đang kéo xe
    },

    // Huỷ lượt kéo đang dở (ván kết thúc, trình duyệt huỷ thao tác chạm…): khối về chỗ cũ.
    cancel() {
      if (BR.PickBooster) BR.PickBooster.cancelPress();
      const d = this.cur;
      if (!d) return;
      this.cur = null;
      this.clearPreview();
      BR.BoardView.setGlow(null);
      BR.Pieces.endDrag(d.ids);
      BR.Game.closeSlotGaps();
    },

    // Vào màn mới: bỏ lượt kéo cũ (khối của màn cũ sắp bị xoá, không cần bay về).
    reset() {
      this.cur = null;
    },

    clearPreview() {
      BR.BoardView.clearPreview();
      BR.Pieces.showSlotGhosts([]);
      BR.Pieces.setDanger(false);
    },
  };

  BR.Drag = Drag;
})();
