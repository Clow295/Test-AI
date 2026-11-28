/* Mạng (tim). v0.9.34 (người chơi: "Dùng mạng thật đi. 1 tim hồi mất 10 phút. Mua tim mất 900 coin hoặc 1 lần xem ad"): CONFIG.lives = { max, regenMin, cost }.
 * - Save.data.lives = số tim, Save.data.livesAt = lúc bắt đầu hồi tim kế tiếp (0 = đang đầy). Thời gian tính theo đồng hồ thật nên tắt game tim vẫn hồi.
 * - Mất 1 tim lúc hiện bảng Level Failed (UI.showLose), đúng hình "-1" trong ảnh mẫu; chơi tiếp bằng coin / quảng cáo ở bảng Out of space thì chưa mất.
 * - Vào màn cần ít nhất 1 tim (need): Play ở Home, Retry, nút Chơi lại ở Settings. Hết tim thì mở bảng mua tim; công cụ dev (chọn màn, ?level=) không tính.
 * tick / spend / gain / left là hàm thuần (d = dữ liệu lưu, now = ms), selftest gọi trực tiếp. */
(function () {
  const BR = (window.BR = window.BR || {});
  const every = () => BR.CONFIG.lives.regenMin * 60000;

  const Lives = {
    // Cộng số tim đã hồi tới lúc now. Trả về true nếu d đổi.
    tick(d, now) {
      const C = BR.CONFIG.lives;
      if (d.lives >= C.max) {
        const had = d.livesAt !== 0;
        d.livesAt = 0;
        return had;
      }
      if (!d.livesAt || now < d.livesAt) { // (đang hồi mà chưa có mốc, hoặc đồng hồ máy bị chỉnh lùi: tính từ bây giờ)
        d.livesAt = now;
        return true;
      }
      const n = Math.floor((now - d.livesAt) / every());
      if (n <= 0) return false;
      d.lives = Math.min(C.max, d.lives + n);
      d.livesAt = d.lives >= C.max ? 0 : d.livesAt + n * every();
      return true;
    },
    spend(d, now) {
      this.tick(d, now);
      d.lives = Math.max(0, d.lives - 1);
      if (!d.livesAt) d.livesAt = now;
    },
    gain(d, n, now) {
      this.tick(d, now);
      d.lives = Math.min(BR.CONFIG.lives.max, d.lives + n);
      if (d.lives >= BR.CONFIG.lives.max) d.livesAt = 0;
    },
    // Còn bao nhiêu ms tới tim kế tiếp (0 = đang đầy)
    left(d, now) {
      return d.livesAt ? Math.max(0, d.livesAt + every() - now) : 0;
    },
    /* v0.9.70 vô hạn tim (người chơi: "Chỗ phần thưởng các gói… nên thêm cả vô hạn tim vào"; quà gói khởi đầu / gói lúc thua, CONFIG infMin): Save.data.livesInf = hết hạn lúc nào (ms).
     * Còn hạn: vào màn không cần tim, thua / rời màn không mất tim, Home + shop + bảng mua tim hiện ∞ và giờ còn lại. Số tim thật giữ nguyên (vẫn hồi theo giờ). */
    infLeft(d, now) {
      return Math.max(0, ((d && d.livesInf) || 0) - now);
    },
    // cộng min phút vô hạn tim vào bản lưu s (đang còn hạn thì nối tiếp) — hàm thuần, dùng cho quà gói (js/horus.js › bundleGift)
    addInf(s, min, now) {
      if (min > 0) s.livesInf = Math.max(now, s.livesInf || 0) + min * 60000;
    },
    infinite() {
      return this.infLeft(BR.Save.data, Date.now()) > 0;
    },
    // giờ còn lại của vô hạn tim, dạng 59:12 hoặc 1:59:12
    infClock() {
      const s = Math.ceil(this.infLeft(BR.Save.data, Date.now()) / 1000);
      const h = Math.floor(s / 3600);
      const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
      return (h ? h + ':' : '') + mm + ':' + String(s % 60).padStart(2, '0');
    },

    count() {
      const d = BR.Save.data;
      if (this.tick(d, Date.now())) BR.Save.save();
      if (this.infinite()) return BR.CONFIG.lives.max; // (v0.9.70 vô hạn tim: vào màn không cần tim)
      return d.lives;
    },
    isFull() {
      return this.count() >= BR.CONFIG.lives.max;
    },
    // Đồng hồ hồi tim, dạng 09:32
    clock() {
      const s = Math.ceil(this.left(BR.Save.data, Date.now()) / 1000);
      return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    },
    lose() {
      if (this.infinite()) return; // (v0.9.70 vô hạn tim: không mất tim)
      this.tick(BR.Save.data, Date.now());
      const had = BR.Save.data.lives; // v0.9.180 đợt 8 tracking
      this.spend(BR.Save.data, Date.now());
      BR.Save.save();
      if (had > 0 && BR.Track) BR.Track.resource('use', 'lives', 1, 'entry', 'game_start'); // (game trừ tim lúc thua / thoát, không phải lúc vào màn — câu hỏi Q3 cho Data)
    },
    add(n) {
      this.gain(BR.Save.data, n, Date.now());
      BR.Save.save();
    },

    // Vào màn: còn tim thì đi tiếp (go); hết tim thì mở bảng mua, mua được thì go, đóng bảng thì back
    need(go, back) {
      if (this.count() > 0) go();
      else this.open({ got: go, back });
    },
    // Bảng mua 1 tim (UI.showLives). o = { got: sau khi có tim, back: khi đóng bảng }; không có got thì mua xong cũng gọi back
    open(o) {
      const opt = o || {};
      if (this.infinite()) {
        BR.UI.toast(BR.T('Unlimited lives: {t}', { t: this.infClock() }), 1600);
        return;
      }
      if (this.isFull()) {
        BR.UI.toast('Your lives are full', 1600);
        return;
      }
      const d = BR.Save.data;
      const cost = BR.CONFIG.lives.cost;
      const got = (src) => {
        this.add(1);
        if (BR.Track) BR.Track.resource('earn', 'lives', 1, src === 'ad' ? 'watch_ads' : 'exchange', 'other', src === 'ad' ? 'extra_life' : 'lives_panel'); // v0.9.180 đợt 8 tracking
        BR.Audio.reward(1);
        BR.UI.hide();
        BR.UI.toast('+1 life', 1400);
        BR.Game.refreshHud();
        BR.UI.refreshLives();
        (opt.got || opt.back || (() => {}))();
      };
      BR.Horus.offer('extra_life');
      BR.UI.showLives({
        coins: d.coins,
        cost,
        onCoins: () => {
          d.coins -= cost;
          BR.Horus.spend(cost, 'extra_life');
          got('coins');
        },
        onAd: () => BR.AdSlot.watch('extra_life', () => got('ad')),
        // v0.9.70 (người chơi: "hết coin thì chuyển về shop"): thiếu coin mà bấm mua tim → mở shop coin; đóng shop: đã có tim (hồi / vô hạn) thì đi tiếp việc đang chờ, chưa thì mở lại bảng này
        onPoor: () => {
          BR.UI.hide();
          BR.UI.showCoinShop(() => {
            if (this.count() > 0) (opt.got || opt.back || (() => {}))();
            else this.open(opt);
          });
        },
        onClose: () => {
          BR.UI.hide();
          // v0.9.112 vẫn hết tim → pop-up Mini Pack (∞ tim 1h; js/offers.js, 2 lần/ngày): mua xong có tim thì đi tiếp việc đang chờ
          if (BR.Offers && BR.Offers.noLives(opt.got, opt.back)) return;
          if (opt.back) opt.back();
        },
      });
    },
  };

  BR.Lives = Lives;
})();
