/* v0.9.15 Khung game theo từng máy (người chơi: "Về UI bạn hãy sửa theo những gì bạn đề xuất, mục tiêu để chơi trên điện thoại di
 * động (ios, android)"). File chạy ĐẦU TIÊN (ngay sau #app, trước màn loading / three.js) — khung đúng cỡ từ khung hình đầu tiên;
 * main.js gọi lại BR.Screen.fit() mỗi khi đổi cỡ / xoay máy. (Thay cho 2 bản tính khung trùng nhau trước đây: fitApp trong main.js
 * và đầu js/boot-loading.js.)
 * - Vùng an toàn THẬT của máy: env(safe-area-inset-*) — tai thỏ / Dynamic Island / thanh trạng thái (app thêm vào màn hình chính),
 *   thanh home, viền cong / camera khi xoay ngang. Khung game (#app) nằm trong vùng an toàn; nền game phủ cả phần ngoài
 *   (body.framed, css/style.css). iphone.html mô phỏng bằng ?safe=trên,dưới: máy mô phỏng không có thanh trạng thái nên HUD được
 *   lên dải Dynamic Island như người chơi đã chỉnh (--hud-room); máy thật có thanh trạng thái → HUD dừng ở mép vùng an toàn.
 * - Khung dọc tỉ lệ rộng : cao tối đa 9 : 16 (trước 1 : 2) → lấp kín bề ngang điện thoại, kể cả khi trình duyệt còn thanh địa chỉ
 *   (Safari / Chrome ~0,52–0,56). Máy ngắn hơn (iPhone SE trong Safari ~0,68, máy tính bảng, máy tính) thì có dải nền hai bên —
 *   rộng hơn nữa thì ô chờ / hàng xe (cỡ theo bề ngang) chiếm chỗ của tranh, tranh nhỏ đi. Bố cục bên trong tính theo khung chuẩn
 *   1 : 2 — bố cục người chơi chỉnh ở khung đó giữ y nguyên: HUD neo mép trên, ô chờ + hàng xe + booster neo mép dưới (cỡ theo bề
 *   ngang), tranh lấp phần giữa (render-core › computeLayout, css/style.css).
 * - Điện thoại xoay ngang: lời nhắc xoay dọc (#rotate). Máy cảm ứng: nền hai bên khung liền màu nền game (không viền tối như máy
 *   tính).
 * - Giả lập (công cụ xem nhiều máy tools/devices.html, kiểm tra tự động): ?inset=trên,dưới = vùng an toàn của máy thật CÓ thanh
 *   trạng thái (như env(): HUD không lên dải đó) · ?touch=1 = coi như máy cảm ứng · ?aspect=0.46 = ép tỉ lệ khung.
 * - v0.9.106 máy màn rộng (người chơi hỏi tối ưu cho iPhone, iPad, iPhone Duo trong cùng 1 bản → "Làm theo đề xuất của bạn đi"): máy cảm ứng
 *   màn rộng hơn 9:16 (iPad, iPhone Duo gập / mở, iPhone SE trong Safari) — cảnh 3D (canvas #game) rộng tới 3:4 (body.wide, --wpad = phần lan ra
 *   mỗi bên), phần rộng thêm cho tranh to hơn (render-core › computeLayout). Mọi phần HTML (HUD, booster, các bảng, Home, shop) vẫn trong cột
 *   #app như điện thoại: rộng ≤ 9:16 chiều cao; máy cao trên ~780 điểm thì cột theo khung chuẩn 1:2 (chiều cao / 2) nhưng không hẹp hơn
 *   UI_MIN = 440 điểm (iPhone lớn nhất) → điện thoại giữ y nguyên, iPad không phình to theo bề ngang. Đổi cỡ màn hình (gập / mở máy, chia đôi
 *   màn hình) thì main.js khớp lại như xoay máy. ?wide=1 bật trên máy tính, ?wide=0 tắt.
 * - v0.9.180 đợt 12 (người chơi, iPhone Safari bản online: "tỉ lệ trên điện thoại bị sao vậy. Đã test chưa"): trong trình duyệt điện thoại khung game thấp hơn trong app (Safari chiếm thanh trạng
 *   thái + thanh địa chỉ: iPhone 17 Pro 402 × 725 = 0,555; app 0,46–0,52) mà mọi thứ cỡ theo bề ngang → nút, HUD, thanh dưới chiếm quá nhiều chiều cao, tranh bị ép. Nay ĐIỆN THOẠI (máy cảm ứng,
 *   màn hẹp hơn PHONE_MAX = 600 điểm) có khung rộng hơn COL_FROM = 0,52 chiều cao thì cột giao diện #app = chiều cao × COL = 0,5 (đúng tỉ lệ khung chuẩn 1 : 2 của app), nằm giữa; cảnh 3D + mọi
 *   lớp NỀN phủ hết bề ngang màn hình (body.pcol — css/style.css cuối phần "Khung iPhone"), nút / HUD / bảng / ô chờ / xe ở trong cột. Khung ≤ 0,52 (app trên mọi iPhone: 393 × 852 vùng an toàn
 *   59 / 34 = 0,518; 430 × 932; Android 360 × 800) y nguyên; máy tính bảng, máy tính y nguyên. Tắt để so sánh: BR.CONFIG.look.uiColumn = 0 hoặc ?col=old (ép tỉ lệ khác: ?col=0.52).
 *   Dải thanh trạng thái của Safari lấy màu nền trang: Screen.tint() đặt màu nền body + <meta theme-color> theo mép trên màn đang mở. */
(function () {
  const BR = (window.BR = window.BR || {});
  const q = new URLSearchParams(location.search);
  const SIM = q.get('safe');
  const INS = SIM == null ? q.get('inset') : null;
  const nums = (s) => (s || '').split(',').map((v) => Math.max(0, Math.round(+v) || 0));
  const sim = nums(SIM != null ? SIM : INS);
  const forced = +q.get('aspect') || 0;
  const MAX_ASPECT = 9 / 16;
  const WIDE_ASPECT = 3 / 4; // v0.9.106 cảnh 3D rộng tối đa trên máy màn rộng
  const UI_MIN = 440; // v0.9.106 cột giao diện máy lớn không hẹp hơn (điểm)
  const WIDE = q.get('wide');
  // v0.9.180 đợt 12 cột giao diện trên trình duyệt điện thoại (xem đầu file)
  const COL = 0.5; // cột = chiều cao khung × COL (BR.CONFIG.look.uiColumn ghi đè; 0 = tắt, khung 9:16 như trước)
  const COL_FROM = 0.52; // chỉ khi khung rộng hơn tỉ lệ này (BR.CONFIG.look.uiColumnFrom) — khung app iPhone 0,51–0,518 giữ y nguyên
  const PHONE_MAX = 600; // màn hẹp hơn = điện thoại; rộng hơn = máy tính bảng (cột ≥ UI_MIN như v0.9.106)
  const COLQ = q.get('col');
  const coarse = q.get('touch') === '1' || !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  let probe = null;

  // env(safe-area-inset-*) đọc qua một ô ẩn (đơn vị px); trình duyệt không hỗ trợ → 0. v0.9.48: trong app Horus SDK đặt --sat, --sar, --sab, --sal (thanh hệ thống, tai thỏ), đổi thì main.js khớp lại khung
  function envInsets() {
    if (!probe) {
      probe = document.createElement('div');
      const side = (k, s) => 'max(var(--sa' + k + ',0px),env(safe-area-inset-' + s + ',0px))';
      probe.style.cssText =
        'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
        'padding:' + side('t', 'top') + ' ' + side('r', 'right') + ' ' + side('b', 'bottom') + ' ' + side('l', 'left');
      document.body.appendChild(probe);
    }
    const cs = getComputedStyle(probe);
    const px = (v) => Math.max(0, Math.round(parseFloat(v) || 0));
    return { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
  }

  const Screen = {
    maxAspect: MAX_ASPECT,
    simulated: SIM != null || INS != null,
    coarse, // máy cảm ứng (nền hai bên liền màu nền game, nhắc xoay dọc)
    force: null, // kiểm tra tự động (js/autotest.js): { w, h, top, bottom, wide } = giả lập cỡ màn hình + vùng an toàn của một máy (wide: máy cảm ứng màn rộng)
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    aspect: 0.5, // rộng : cao của khung game lúc này
    rect: { left: 0, top: 0, width: 0, height: 0 },
    turn: false, // điện thoại đang xoay ngang
    wide: false, // v0.9.106 cảnh 3D rộng hơn cột giao diện #app
    scene: { left: 0, width: 0 }, // v0.9.106 cảnh 3D (canvas) trên màn hình, px
    col: false, // v0.9.180 đợt 12 điện thoại khung thấp: cột giao diện hẹp hơn màn hình, nền phủ hết bề ngang (body.pcol)

    // v0.9.180 đợt 12 tỉ lệ cột giao diện đang dùng (0 = tắt): ?col=old / ?col=0 tắt, ?col=0.52 ép; không có thì theo BR.CONFIG.look.uiColumn (config.js nạp sau file này — lần khớp đầu dùng COL)
    colAspect() {
      if (COLQ != null) return COLQ === 'old' ? 0 : Math.max(0, Math.min(MAX_ASPECT, +COLQ || 0));
      const lk = BR.CONFIG && BR.CONFIG.look;
      const c = lk && lk.uiColumn != null ? +lk.uiColumn : COL;
      return c > 0 ? Math.min(MAX_ASPECT, c) : 0;
    },

    // reserve: bề ngang chừa bên phải (công cụ "Sửa màn & hình" đang mở — js/main.js)
    fit(reserve) {
      const app = document.getElementById('app');
      if (!app) return;
      const F = this.force;
      const ins = F ? { top: F.top || 0, right: 0, bottom: F.bottom || 0, left: 0 }
        : SIM != null || INS != null ? { top: sim[0] || 0, right: 0, bottom: sim[1] || 0, left: 0 } : envInsets();
      const vw = F ? F.w : window.innerWidth;
      const vh = F ? F.h : window.innerHeight;
      const H = Math.max(1, vh - ins.top - ins.bottom);
      const room = Math.max(1, vw - ins.left - ins.right - (reserve || 0));
      const phone = Math.max(1, Math.min(room, Math.round(H * (forced > 0 ? Math.min(forced, 1) : MAX_ASPECT))));
      // v0.9.106 máy màn rộng: cảnh 3D tới 3:4, cột giao diện ≤ 9:16 và ≤ max(chiều cao / 2, UI_MIN)
      const wideOn = !forced && !reserve && (F ? !!F.wide : WIDE === '1' || (WIDE !== '0' && this.coarse));
      const sceneW = wideOn ? Math.max(phone, Math.min(room, Math.round(H * WIDE_ASPECT))) : phone;
      let w = wideOn ? Math.min(phone, Math.max(Math.round(H / 2), UI_MIN)) : phone;
      /* v0.9.180 đợt 12 (người chơi: "tỉ lệ trên điện thoại bị sao vậy"): điện thoại khung thấp (rộng hơn COL_FROM × cao) → cột = cao × COL, giữa màn hình. Chẵn lẻ theo bề ngang màn
       * hình để hai bên bằng nhau từng điểm (cảnh 3D = cột + 2 × pad phủ đúng hết bề ngang, không dư 1 điểm gây cuộn ngang). */
      const colA = this.colAspect();
      const lk = BR.CONFIG && BR.CONFIG.look;
      const colFrom = lk && lk.uiColumnFrom != null ? +lk.uiColumnFrom : COL_FROM;
      const colOn = wideOn && colA > 0 && vw < PHONE_MAX && (F ? true : this.coarse) && phone > Math.round(H * Math.max(colA, colFrom));
      if (colOn) {
        w = Math.max(1, Math.min(phone, Math.round(H * colA)));
        if ((room - w) % 2 && w < room) w += 1;
      }
      const left = Math.round(ins.left + (room - w) / 2);
      const pad = Math.max(0, Math.floor((sceneW - w) / 2));
      app.style.width = w + 'px';
      app.style.height = H + 'px';
      app.style.left = left + 'px';
      app.style.top = ins.top + 'px';
      app.style.setProperty('--wpad', pad + 'px');
      this.wide = pad > 0;
      this.scene = { left: left - pad, width: w + 2 * pad };
      // v0.9.48 đơn vị theo khung game cho css/style.css: 1% bề ngang, chiều cao (thay cqw, cqh của container query, WebView Chrome 80 chưa có)
      const root = document.documentElement.style;
      root.setProperty('--cw', w / 100 + 'px');
      root.setProperty('--ch', H / 100 + 'px');
      // HUD được lên tới đâu phía trên khung (css/style.css: #btn-menu, #coins, #lvl): chỉ máy mô phỏng không thanh trạng thái
      app.style.setProperty('--hud-room', (SIM != null && !F ? ins.top : 0) + 'px');
      this.insets = ins;
      this.aspect = w / H;
      this.rect = { left, top: ins.top, width: w, height: H };
      const b = document.body;
      b.classList.toggle('framed', SIM != null || this.coarse || this.wide || ins.top + ins.right + ins.bottom + ins.left > 0);
      b.classList.toggle('wide', this.wide);
      this.col = colOn && this.wide;
      b.classList.toggle('pcol', this.col);
      b.style.setProperty('--safe-top', ins.top + 'px');
      b.style.setProperty('--safe-bottom', ins.bottom + 'px');
      this.turn = this.coarse && vw > vh * 1.15 && vh < 560;
      b.classList.toggle('turn', this.turn);
      if (this.tint) this.tint(); // v0.9.180 đợt 12: body.framed vừa đổi thì khớp lại màu dải thanh trạng thái
    },
  };
  BR.Screen = Screen;
  Screen.fit();

  /* v0.9.180 đợt 12 (người chơi, iPhone Safari: "tỉ lệ trên điện thoại bị sao vậy"): dải thanh trạng thái của Safari iOS (phía trên khung game) lấy màu nền trang — trước giờ luôn là màu gỗ
   * sáng #fcc290 nên lệch với mép trên Home / shop. Nay màu nền body + <meta theme-color> = màu trung bình mép trên ảnh nền của màn đang mở (đo trên ảnh: màn loading loading-bg.jpg, shop
   * bg-top.jpg, Collection bg-top.jpg, Home desk-paint.jpg hàng 210–230 = mép trên phần ảnh gốc, màn chơi desk-top.jpg). Chỉ máy cảm ứng / khung iPhone (body.framed); máy tính giữ nền tối.
   * Theo dõi class của 4 lớp màn (ẩn / hiện) — không cần gọi từ js/ui.js. */
  const TINT = { boot: '#7bc5fd', cshop: '#f495a5', coll: '#af837e', home: '#c09d87', game: '#836960' };
  const meta = document.querySelector('meta[name="theme-color"]');
  let tintNow = '';
  Screen.tint = function () {
    const b = document.body;
    const on = (id) => {
      const e = document.getElementById(id);
      return !!e && !e.classList.contains('hidden') && !e.classList.contains('done');
    };
    const key = on('boot') ? 'boot' : on('cshop') ? 'cshop' : on('coll') ? 'coll' : on('home') ? 'home' : 'game';
    const c = b.classList.contains('framed') ? TINT[key] : '';
    if (c === tintNow) return;
    tintNow = c;
    b.style.backgroundColor = c;
    if (meta) meta.setAttribute('content', c || TINT.game);
  };
  Screen.tint();
  if (window.MutationObserver) {
    const mo = new MutationObserver(() => Screen.tint());
    ['boot', 'cshop', 'coll', 'home'].forEach((id) => {
      const e = document.getElementById(id);
      if (e) mo.observe(e, { attributes: true, attributeFilter: ['class'] });
    });
    const app = document.getElementById('app');
    if (app) mo.observe(app, { childList: true }); // màn loading xong thì bị gỡ khỏi trang
  }

  /* v0.9.106 khung máy giả lập (iphone.html: gập / mở iPhone Duo, xoay máy — game không tải lại): khung gửi vùng an toàn mới { type: 'br-safe', top, bottom }
   * như máy thật đổi env(safe-area-inset-*) → khớp lại như khi đổi cỡ màn hình. Chỉ khi chạy giả lập (?safe / ?inset). */
  if (SIM != null || INS != null) {
    window.addEventListener('message', (e) => {
      const m = e.data;
      if (!m || m.type !== 'br-safe') return;
      sim[0] = Math.max(0, Math.round(+m.top) || 0);
      sim[1] = Math.max(0, Math.round(+m.bottom) || 0);
      if (BR.onResize) BR.onResize();
      else Screen.fit();
    });
  }

  // Cài lên màn hình chính như app (Android / iOS): chỉ khi chạy trên web (file:// không đọc được manifest)
  if (/^https?:$/.test(location.protocol)) {
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = 'manifest.webmanifest';
    document.head.appendChild(link);
  }
})();
