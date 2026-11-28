/* Ô chờ khoá (v0.9.10, v0.9.11). Người chơi: "mình muốn đóng 1 slot cuối (tức là chỉ còn 4 slot available, slot thứ 5 sẽ phải
 * xem ad để mở). thêm 1 nắp trong suốt đóng slot lại và chèn asset này lên" (asset = icon video đỏ, Asset\Ad Video Icon.png →
 * assets/ad-video.png bằng tools/build-ui-icons.ps1); v0.9.11: "có tạo lại level cho 4 ô… bỏ hẳn logic slot thứ 6 (bao gồm logic
 * chơi, tut) slot thứ 5 này được chọn giữa xem ad hoặc tốn 900 coin".
 * - CONFIG.adSlot {count, from, seconds}: từ màn `from`, thêm `count` ô sau CONFIG.slotCount ô thường (luật chỉ thấy ô thường:
 *   state.slotCap; state.adLocked = số ô khoá). Khung ô khoá vẽ ở cuối dãy (Render.computeLayout, Pieces.buildSlots), đè nắp
 *   kính + icon quảng cáo (nút HTML, place).
 * - Chạm nắp → bảng chọn: xem quảng cáo (v0.9.48 qua Horus SDK, js/horus.js; trình duyệt: màn hình giả `seconds` giây, UI.showAd) hoặc trả
 *   CONFIG.continueCost coin → mở ô đó tới hết màn (Rules.addSlot). Màn sau nắp lại đóng.
 * - Ô chờ đầy mà thêm 1 xe: xe rơi lên ô khoá (Pieces.toOverflow) → bảng thua mời mở ô đó (quảng cáo / coin) → xe vào luôn ô đó,
 *   chơi tiếp (Game.doContinue). Ô khoá đã mở rồi mà vẫn đầy: thua hẳn (không có ô thứ 6).
 * - Máy tạo màn, bot đo độ khó, lời giải chỉ tính CONFIG.slotCount ô thường (ô khoá là trợ giúp).
 * - wave 20 (D558): luật mới — vào màn có CONFIG.openSlots (5) ô mở (ô 5 mở sẵn, dữ liệu màn vẫn 4 ô), nắp "+" là ô 6 cạnh ô 5 (apply).
 * - wave 21 (D560, người chơi: "giữ 5 ô mở sẵn, 2 slot còn lại sẽ chỉ mở được khi revive (cho revive tối đa 2 lần)"): CONFIG.adSlot.count 0 — không còn nắp lúc đang chơi; ô 6, 7 chỉ mở bằng
 *   hồi sinh (apply vẫn tính st.reviveUpper khi không có nắp). Bản lưu ván dở cũ còn nắp đóng → migrate. Mã nắp (place, unlock) giữ cho count 1 (bật lại như wave 20). */
(function () {
  const BR = (window.BR = window.BR || {});

  const AdSlot = {
    lids: [],

    // Game.start: thêm ô khoá cho màn n (trước khi dựng hình). (v0.9.35: hướng dẫn màn 3 giới thiệu ô khoá, bỏ dòng nhắc lần đầu gặp)
    /* v0.9.174 (người chơi: "level 1,2 mở slot 5 ra cho user chơi, đến level 3 bắt đầu giới thiệu mới khóa slot 5 bằng ad vào (như hiện tại)"): màn trước `from` (1, 2) ô 5 mở sẵn
     * như đã mở nắp (Rules.addSlot: luật thấy 5 ô, không nắp, không quảng cáo); từ màn `from` (3 — hướng dẫn màn 3 giới thiệu nắp xem quảng cáo, js/tutorial.js › basic3) ô 5 khoá như cũ.
     * (v0.9.10 – v0.9.172: khoá từ màn 1)
     * v0.9.180 đợt 6 (làm lại màn 1–21, người chơi duyệt: ô 5 khoá từ màn 9, lần mở đầu miễn phí): from 3 → 9 — màn 1–8 ô 5 mở sẵn; màn 9 bài nắp (js/tutorial.js › lid) + lần chạm đầu miễn phí (freeLeft) */
    /* wave 20 (D558, người chơi: "Đổi sang luật mới, mở slot 5, dấu + giờ nằm cạnh slot 5 biểu thị cho việc full slot"): trước nắp, dãy ô chờ mở đủ CONFIG.openSlots (5) ô — màn 4 ô (dữ liệu màn,
     * slotCount) thêm ô 5 mở sẵn; nắp "+" là ô kế tiếp (ô 6, room theo maxSlots 6). Màn bài học có ô miễn phí (layout.freeSlot — lời giải đã tính 5 ô) đã đủ 5 ô mở: không trả ô đó lại thành nắp.
     * openSlots 0 = luật cũ (slotCount ô + nắp). */
    apply(st, n) {
      const c = BR.CONFIG.adSlot;
      st.adLocked = 0;
      st.reviveUpper = 0;
      const base = Math.max(0, BR.CONFIG.openSlots || 0);
      // v0.9.180 đợt 8 xe đỗ sẵn (CONFIG.tutorial.preParked, layout.freeSlot): lời giải / bot tính cả ô 5 mà bài nắp mở miễn phí → lần miễn phí còn: ô đó trở lại thành nắp (bài nắp
      // hiện ngay lúc vào màn — ô chờ đã có lidAt xe); đã dùng (chơi lại màn 9): ô 5 mở sẵn, không nắp
      // (wave 20 D558: chỉ khi bỏ ô đó vẫn còn ≥ openSlots ô mở — luật 5 ô mở thì không bao giờ)
      const fs = (st.layout && st.layout.freeSlot) || 0;
      if (c && c.count > 0 && fs && n >= (c.from || 0) && this.freeLeft() && st.slots.slice(-fs).every((x) => x == null) && st.slotCap - fs >= base) {
        st.slotCap -= fs;
        st.slots.length = st.slotCap;
      }
      while (st.slotCap < base) { // wave 20 (D558): ô 5 mở sẵn
        st.slotCap++;
        st.slots.push(null);
      }
      // wave 21 (D560): không nắp (count 0) thì vẫn tính lượt hồi sinh bên dưới — ô 6, 7 chỉ mở bằng hồi sinh. (Trước: không nắp = không hồi sinh)
      if (c && c.count > 0) {
        const room = Math.max(0, Math.min(c.count, (BR.CONFIG.maxSlots || Infinity) - st.slotCap));
        if (n < (c.from || 0)) {
          for (let k = 0; k < room; k++) {
            st.slotCap++;
            st.slots.push(null);
          }
        } else st.adLocked = room;
      }
      // v0.9.72 hồi sinh lần 2 ở bảng Out of space: thêm hàng trên CONFIG.revive.upper ô (Game.doContinue → Rules.reviveUpper), một lần mỗi lượt chơi màn
      // v0.9.181 đợt 18 (D535): ô hồi sinh nối cùng hàng, TỔNG số ô ≤ revive.max (7) — màn có 5 ô mở sẵn hay 4 + nắp đều tới ô 7 là hết
      const RV = BR.CONFIG.revive || {};
      st.reviveUpper = Math.max(0, Math.min(RV.upper || 0, (RV.max > 0 ? RV.max : 7) - st.slotCap - st.adLocked));
    },

    /* wave 21 (D560): bản lưu ván dở của luật có nắp (Game.start sau Resume.restore): nắp còn ĐÓNG lúc đang chơi → bỏ nắp, mở đủ CONFIG.openSlots ô, lượt hồi sinh theo trần mới
     * (5 ô → 2 lần: ô 6, 7) — như ván mới của luật mới; xe giữ nguyên chỗ. Nắp đã mở (adLocked 0) / ván đang ở bảng thua: để nguyên (bảng thua vẫn mở được nắp như lúc lưu).
     * Bật lại nắp (adSlot.count > 0): không làm gì. true = đã đổi. */
    migrate(st) {
      const c = BR.CONFIG.adSlot || {};
      if (!st || c.count > 0 || !(st.adLocked > 0) || st.status !== 'playing') return false;
      st.adLocked = 0;
      const base = Math.max(0, BR.CONFIG.openSlots || 0);
      while (st.slotCap < base) {
        st.slotCap++;
        st.slots.push(null);
      }
      const RV = BR.CONFIG.revive || {};
      st.reviveUpper = Math.max(st.upper || 0, Math.min(RV.upper || 0, (RV.max > 0 ? RV.max : 7) - st.slotCap + (st.upper || 0)));
      return true;
    },

    // Nắp kính + icon trên các ô khoá — gọi sau mỗi lần xếp lại ô chờ (Pieces.placeSlots), toạ độ theo khung #app.
    place() {
      const app = document.getElementById('app');
      const st = BR.Game && BR.Game.state;
      const L = BR.Render.layout;
      const n = st && L && BR.Pieces.state === st ? st.adLocked || 0 : 0;
      while (this.lids.length < n) {
        const b = document.createElement('button');
        b.className = 'ad-lid';
        b.setAttribute('aria-label', 'Unlock this slot: watch an ad or pay coins');
        // v0.9.180 (người chơi: "chỗ xem ad để mở slot, hãy bỏ asset icon xem ads, thêm vào chỗ đó 1 dấu cộng xanh lấy từ asset dấu cộng của booster (để user hiểu bấm vào đó để mở slot mới)"):
        // dấu "+" xanh của booster, cắt lại ở cỡ to cho nắp ô (assets/plus-lid.png, tools/build-plus-lid.py). (Trước: icon quảng cáo assets/ad-video.png)
        b.innerHTML = '<img src="assets/plus-lid.png" alt="" draggable="false">';
        b.addEventListener('click', () => this.unlock());
        app.appendChild(b);
        this.lids.push(b);
      }
      const ar = app.getBoundingClientRect();
      this.lids.forEach((b, k) => {
        const i = n ? st.slotCap + k : -1;
        if (k >= n || L.slotX[i] == null) {
          b.style.display = 'none';
          return;
        }
        const c = BR.Render.worldToScreen(new THREE.Vector3(L.slotX[i], L.slotYs[i], 0));
        const s = L.slotSizes[i] * BR.Render.pxPerUnit() * 1.04;
        Object.assign(b.style, { display: '', left: c.x - ar.left - s / 2 + 'px', top: c.y - ar.top - s / 2 + 'px', width: s + 'px', height: s + 'px' });
        b.style.setProperty('--s', s + 'px'); // v0.9.19: viền kính, bóng, icon theo đúng cỡ ô (css/style.css › .ad-lid)
      });
    },

    /* Chạm nắp lúc đang chơi: bảng chọn xem quảng cáo / trả coin → mở ô (đang có bước hướng dẫn bắt buộc / đang kéo xe: chưa cho).
     * v0.9.28 (người chơi: "ad reward ở chỗ slot thì bạn cho phép thao tác đè khi xe đang sort nhé (vì đó là cửa thoát để user k thua)"): chạm được cả lúc xe đang đổ; xe vẫn đổ tiếp dưới bảng,
     * bảng mở thì chưa thả được xe nên ván không đổi trạng thái. (Booster thì đợi xe đổ xong: Game.onBooster.) Luật đã tính thua thì bảng thua sắp hiện cũng có 2 lựa chọn này. */
    // v0.9.180 đợt 6 lần chạm nắp ĐẦU TIÊN mở ô miễn phí (CONFIG.adSlot.firstFree; bài nắp màn adSlot.from — js/tutorial.js › lid). Save.data.freeSlot = 1: đã dùng.
    // v0.9.181 đợt 15 (D519): firstFree = số lần miễn phí (bài hướng dẫn thua / "+" + 1 lần tự chạm), Save.data.freeLid = số lần đã dùng. (Trước: 0/1 — Save.data.freeSlot)
    freeLeft() {
      const c = BR.CONFIG.adSlot || {};
      const d = BR.Save.data;
      return !!d && Math.max(0, c.firstFree || 0) > (d.freeLid || 0);
    },
    // Ghi một lần miễn phí đã dùng (lần bắt buộc của bài hướng dẫn cũng tính, không vượt firstFree — chơi lại bài bằng Menu ⚙ không đẩy số lên quá)
    useFree() {
      const d = BR.Save.data;
      d.freeLid = Math.min(Math.max(0, (BR.CONFIG.adSlot || {}).firstFree || 0), (d.freeLid || 0) + 1);
      BR.Save.save();
    },
    unlock() {
      const G = BR.Game;
      const st = G.state;
      const T = BR.Tutorial;
      /* v0.9.181 đợt 15 (D519) bài thua + "+" của L1 (js/tutorial.js › beginFail): ô chờ đầy thật → ván đang 'failed' nhưng không có bảng thua — bàn tay chỉ nắp; chạm nắp = mở ô 5 MIỄN PHÍ
       * (lần bắt buộc), màn "EXTRA SLOT · Unlocked!" rồi chơi tiếp (Game.tutContinue: như hồi sinh lần 1, không tính lần thua / lần hồi sinh) */
      if (st && st.status === 'failed' && st.adLocked && T && T.failLidOn && T.failLidOn() && !BR.UI.isOpen()) {
        BR.Audio.click();
        this.useFree();
        BR.Horus.log('slot_free', { level: G.levelNo, tut: 1 });
        T.lidTapped();
        BR.UI.showIntro(BR.UI.slotIntro(), () => G.tutContinue(st));
        return;
      }
      if (!st || st.status !== 'playing' || !st.adLocked || BR.UI.isOpen() || BR.Drag.cur) return;
      if (T && !T.canBooster('ad')) {
        BR.Audio.nope();
        if (T) T.nudge();
        return;
      }
      if (BR.PickBooster) BR.PickBooster.clear();
      BR.Audio.click();
      const d = BR.Save.data;
      const cost = BR.CONFIG.continueCost;
      const canOpen = () => G.state === st && st.status === 'playing' && st.adLocked > 0;
      const open = () => {
        if (!canOpen()) return;
        BR.UI.hide();
        st.adLocked--;
        G.runAction(() => BR.Rules.addSlot(st, BR.CONFIG.maxSlots));
      };
      if (this.freeLeft() || (T && T.failLidOn && T.failLidOn())) { // (v0.9.181 đợt 15: bước "+" của bài hướng dẫn L2 luôn miễn phí)
        // v0.9.180 đợt 6 lần đầu: không bảng Watch Ad / 900 coin — màn "EXTRA SLOT · Unlocked!" (như sau quảng cáo) rồi mở ô. Ghi đã dùng ngay (tắt app giữa chừng cũng không được lần nữa).
        // (Bảng thua Out of space — Game.doContinue — không dùng lần miễn phí này)
        // v0.9.181 đợt 15: đếm số lần (freeLid) — lần trong bài hướng dẫn L2 (đang chơi) cũng qua đây
        this.useFree();
        BR.Horus.log('slot_free', { level: G.levelNo, tut: T && T.failLidOn && T.failLidOn() ? 1 : 0 });
        if (T && T.lidTapped) T.lidTapped();
        BR.UI.showIntro(BR.UI.slotIntro(), open);
        return;
      }
      BR.Horus.offer('unlock_slot');
      BR.UI.showUnlockSlot({
        coins: d.coins, cost, n: st.slotCap + 1,
        onAd: () => this.watch('unlock_slot', open, 0, true),
        onCoins: () => {
          if (!canOpen() || d.coins < cost) return;
          d.coins -= cost;
          BR.Horus.spend(cost, 'unlock_slot');
          BR.Save.save();
          G.refreshHud();
          open();
        },
        onCancel: () => BR.UI.hide(),
      });
    },

    // Quảng cáo có thưởng → onReward. pl = placement (horus-game.json), coins = số coin thưởng nếu có. CONFIG.adSlot.seconds 0 (tự kiểm tra) = thưởng ngay
    // v0.9.74 slot (người chơi: "UI khi user xem ad lấy thêm 1 slot"): xem xong quảng cáo lấy thêm 1 ô → màn "EXTRA SLOT · Unlocked!" (UI.showIntro), chạm để qua rồi mới mở ô
    watch(pl, onReward, coins, slot) {
      const sec = (BR.CONFIG.adSlot || {}).seconds || 0;
      if (sec <= 0) {
        onReward();
        return;
      }
      BR.Horus.rewarded(pl, slot ? () => BR.UI.showIntro(BR.UI.slotIntro(), onReward) : onReward, coins);
    },
  };

  BR.AdSlot = AdSlot;
})();
