/* v0.9.13 Màn hình loading lúc mới vào game (người chơi: "thay loading screen (màn hình loading khi mới vào game) bằng ảnh loading
 * và asset thanh loading này"): ảnh "Crystal Fill" phủ kín khung game + thanh gem. tools/build-loading.ps1 tách thanh trong ảnh
 * người chơi gửi thành 3 lớp cùng khung: khung + rãnh trống (assets/loading-bar.png), dải vàng sọc dài hết rãnh (loading-fill.png,
 * cắt theo tiến độ) và viên gem (loading-gem.png, chạy theo đầu dải vàng).
 * File này chạy ngay sau #app (và js/screen-fit.js), trước three.js và các file game: thanh chạy trong lúc tải
 * file + dựng màn, tới 100% khi màn đầu tiên đã dựng xong (BR.Game.state, không còn "Loading level…") rồi mờ dần — sau đó là màn
 * hình chính như cũ. Mở game bình thường: thanh chạy tới khi màn đầu sẵn sàng; vào thẳng bằng công cụ (?level= / ?play= /
 * ?editor=) thì xong là tắt. ?autotest / ?drive=timer (chụp màn hình headless) / ?boot=0: không hiện. ?boot=0.45: đứng yên ở 45%
 * (chụp màn hình loading). */
(function () {
  const BR = (window.BR = window.BR || {});

  /* v0.9.180 đợt 14 (W22, D516; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — W19 đo: lần chạm đầu đứng ~150–200 ms (CPU ×6) vì âm thanh mới
   * dựng lúc đó; bộ định dạng số dựng giữa lúc thanh loading chạy nốt): hàng việc chuẩn bị chạy SAU khi màn loading đã gỡ (Home / màn 1 đang hiện), lúc trình duyệt rảnh, mỗi lần một việc nhỏ
   * (requestIdleCallback; máy không có: setTimeout). Không chạy khi: trang ẩn, quảng cáo / app ở nền (Horus.paused), đang chuyển cảnh PLAY → màn chơi (UI.toPlayT), 1,5 giây đầu của màn vừa vào
   * (Game.startTime), xe / booster đang chạy hiệu ứng (Game.busy), đang kéo xe — đợi 250 ms rồi xem lại. BR.Later.add(fn): fn trả true = còn việc, gọi lại lần rảnh sau.
   * Bắt đầu: BR.Later.go() lúc gỡ màn loading (cuối hàm step bên dưới). Không có màn loading (?autotest, ?drive=timer, ?boot=0 / 0.45): không tự chạy — như cũ. */
  const Later = {
    q: [],
    on: false,
    pend: false,
    add(fn) {
      this.q.push(fn);
      if (this.on) this.next(0);
    },
    go() {
      if (this.on) return;
      this.on = true;
      this.next(0);
    },
    busy() {
      const U = BR.UI;
      const G = BR.Game;
      const H = BR.Horus;
      return document.hidden || !!(H && H.paused) || !!(U && U.toPlayT) || !!(BR.Drag && BR.Drag.cur) || !!(G && (G.busy || (G.startTime && performance.now() - G.startTime < 1500)));
    },
    next(wait) {
      if (this.pend || !this.q.length) return;
      this.pend = true;
      const run = (dl) => {
        this.pend = false;
        if (!this.q.length) return;
        if (this.busy()) return this.next(250);
        const t0 = performance.now();
        // một việc mỗi lần rảnh; việc vừa xong rất nhanh (< 4 ms) mà lần rảnh còn dư thì làm thêm việc kế
        do {
          let more = false;
          try {
            more = this.q[0]() === true;
          } catch (e) { /* việc lỗi: bỏ, không chặn hàng */ }
          if (!more) this.q.shift();
        } while (this.q.length && dl && dl.timeRemaining && dl.timeRemaining() > 8 && performance.now() - t0 < 4);
        this.next(0);
      };
      const ask = () => (window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 1000 }) : setTimeout(run, 16));
      if (wait) setTimeout(ask, wait);
      else ask();
    },
  };
  BR.Later = Later;

  /* v0.9.180 đợt 14 (W22, D516; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — W19 đo: lúc màn loading còn che kín Home, các hiệu ứng lặp mãi của
   * Home (sao lấp lánh, nút PLAY nảy + vệt sáng, icon thanh dưới) vẫn chạy, mỗi khung trang tính lại style / vẽ lại phần bị che — đo khi che đứng yên: ~40% việc của luồng chính mỗi khung, CPU ×6).
   * Nay: Home đã hiện dưới màn loading → dừng các hiệu ứng LẶP MÃI của Home + thanh dưới (#home, #nav; Web Animations API pause), nhớ lúc bắt đầu (startTime) của từng hiệu ứng; đúng lúc màn
   * loading bắt đầu mờ (.done) trả lại startTime cũ → hiệu ứng chạy tiếp đúng nhịp như chưa từng dừng (khung người chơi thấy đầu tiên y như trước). Hiệu ứng chạy một lần, bảng pop-up (#overlay),
   * màn chơi: không đụng. Máy thiếu getAnimations (WebView < 84): như cũ, không dừng gì. BR.bootHush: js/autotest.js thử (?autotest=boot22). */
  const Hush = {
    held: new Map(), // Animation → startTime gốc
    done: false,
    hush() {
      if (this.done || !BR.UI || !BR.UI.homeOn) return;
      let wait = false;
      for (const id of ['home', 'nav']) {
        const box = document.getElementById(id);
        if (!box || typeof box.getAnimations !== 'function') return;
        for (const a of box.getAnimations({ subtree: true })) {
          if (this.held.has(a) || a.playState !== 'running') continue;
          const tm = a.effect && a.effect.getTiming ? a.effect.getTiming() : null;
          if (!tm || tm.iterations !== Infinity) continue;
          if (a.startTime == null) {
            wait = true; // (chưa có lúc bắt đầu — khung sau)
            continue;
          }
          this.held.set(a, a.startTime);
          a.pause();
        }
      }
      this.done = !wait;
    },
    wake() {
      this.held.forEach((t, a) => {
        try {
          const el = a.effect && a.effect.target;
          if (a.playState === 'paused' && el && el.isConnected) a.startTime = t; // (đặt startTime khi đang dừng = chạy tiếp từ đúng nhịp cũ)
        } catch (e) { /* hiệu ứng đã bị huỷ: bỏ qua */ }
      });
      this.held.clear();
      this.done = true;
    },
  };
  BR.bootHush = Hush;

  const el = document.getElementById('boot');
  if (!el) return;
  const q = new URLSearchParams(location.search);

  // Khung game đúng cỡ ngay từ đầu: v0.9.15 js/screen-fit.js (chạy ngay trước file này) đã đặt khung theo máy + vùng an toàn
  // (?safe= của iphone.html / env(safe-area-inset-*) của máy thật) — màn loading phủ cả phần ngoài vùng an toàn như nền game
  // (style.css: body.framed #boot). (Trước: file này tự tính khung, phải giữ khớp tay với fitApp của main.js.)

  /* v0.9.120 logo "Crystal Fill · Sort Puzzle" (người chơi gửi ảnh logo: "sửa logo này ở loading screen"): lớp ảnh riêng assets/loading-logo.png trên ảnh nền
   * đã xoá logo cũ (tools/build-loading.ps1). Logo cũ vẽ liền trong ảnh nên máy màn rộng (iPad, iPhone Duo: ảnh nền phủ theo bề ngang, cắt bớt trên + dưới)
   * mất nửa trên logo. Giờ: logo cao 15,4% màn (rộng ≤ 90%), mép trên ở 7,3% màn như logo cũ trên điện thoại, luôn dưới tai thỏ / thanh trạng thái; đáy tấm gỗ
   * "SORT PUZZLE" phải nằm trên viên gem vàng của ảnh nền — không đủ chỗ thì dời ảnh nền xuống (tối đa tới mép trên ảnh), vẫn thiếu mới thu nhỏ logo. */
  const ART = { w: 1200, h: 2048, gemTop: 558 }; // ảnh nền + đỉnh viên gem vàng (điểm ảnh; dòng ART của tools/build-loading.ps1)
  // logo: rộng / cao, đáy tấm gỗ giữa logo / chiều cao (dòng LOGO). v0.9.126 logo người chơi gửi lại ("đổi logo ở loading scene về thành" — "Crystal" và "Fill" tách một khoảng): 2.6682 / 0.9201 → 2.7182 / 0.9066
  const LOGO = { aspect: 2.7182, base: 0.9066 };
  // Khung W × H px (cả phần ngoài vùng an toàn — #boot), vùng an toàn trên safe px → mép trên + chiều cao logo, object-position dọc của ảnh nền (%),
  // đỉnh viên gem vàng + đáy tấm gỗ trên màn hình (px)
  function layout(W, H, safe) {
    const s = Math.max(W / ART.w, H / ART.h); // object-fit: cover
    const over = ART.h * s - H; // phần ảnh nền thừa theo chiều dọc (> 0: máy màn rộng hơn ảnh)
    const top = Math.max(0.073 * H, safe + 0.024 * H);
    let h = Math.min(0.154 * H, (0.9 * W) / LOGO.aspect);
    const need = top + LOGO.base * h + 0.012 * H; // đỉnh gem phải thấp hơn mức này
    const gem = ART.gemTop * s - over / 2;
    const shift = Math.max(0, Math.min(need - gem, over / 2));
    if (gem + shift < need) h = Math.max(0.75 * h, (gem + shift - 0.012 * H - top) / LOGO.base);
    return { top, height: h, artY: shift > 0 ? (100 * (over / 2 - shift)) / over : 50, gemY: gem + shift, baseY: top + LOGO.base * h };
  }
  BR.bootLayout = layout; // (js/autotest.js thử các cỡ máy)

  const bootParam = q.get('boot');
  if (bootParam === '0' || q.get('autotest') || q.get('drive') === 'timer') {
    el.remove();
    return;
  }

  const logo = el.querySelector('.boot-logo');
  const art = el.querySelector('.boot-art');
  let placed = '';
  // đặt logo + ảnh nền theo cỡ khung lúc này; gọi lại khi đổi cỡ (xoay / gập mở máy) và mỗi 0,25 giây lúc thanh chạy (vùng an toàn trong app có thể tới sau)
  function place() {
    const W = el.clientWidth;
    const H = el.clientHeight;
    const safe = parseFloat(getComputedStyle(document.body).getPropertyValue('--safe-top')) || 0;
    const key = W + 'x' + H + ':' + safe;
    if (!logo || !art || !W || !H || key === placed) return;
    placed = key;
    const L = layout(W, H, safe);
    logo.style.top = L.top.toFixed(1) + 'px';
    logo.style.height = L.height.toFixed(1) + 'px';
    art.style.objectPosition = '50% ' + L.artY.toFixed(2) + '%';
  }
  place();
  window.addEventListener('resize', place);

  const RAMP_MS = 1500; // nhịp thanh tiến độ khi game còn đang chuẩn bị
  const FINISH_MS = 280; // màn đã sẵn sàng: thanh chạy nốt tới 100%
  const HOLD_MS = 160; // đứng ở 100% một chút
  const FADE_MS = 380; // rồi mờ dần (style.css #boot.done)
  // Số đo trong khung ảnh thanh (tools/build-loading.ps1 in ra dòng GEOM): mép thân thanh, tâm gem, nửa rộng gem.
  const G = { barL: 0.003, barR: 0.997, gemX: 0.5416, gemHalf: 0.1147 };
  const fill = el.querySelector('.boot-bar .fill');
  const knob = el.querySelector('.boot-bar .knob');
  const pct = el.querySelector('.boot-text span');

  // p 0..1: gem đi từ sát đầu trái tới sát đầu phải thân thanh; dải vàng hiện tới tâm gem (chỗ cắt luôn nằm dưới gem), 100% = kín rãnh
  function set(p) {
    const lo = G.barL + G.gemHalf;
    const k = lo + p * (G.barR - G.gemHalf - lo);
    const end = p >= 1 ? 1 : k;
    fill.style.clipPath = 'inset(0 ' + ((1 - end) * 100).toFixed(2) + '% 0 0)';
    knob.style.transform = 'translateX(' + ((k - G.gemX) * 100).toFixed(2) + '%)';
    if (pct) pct.textContent = Math.floor(p * 100) + '%';
  }

  const hold = bootParam != null && bootParam !== '' && isFinite(+bootParam);
  if (hold) {
    const v = +bootParam;
    set(Math.max(0, Math.min(1, v > 1 ? v / 100 : v)));
    return;
  }

  const toolEntry = !!(q.get('level') || q.get('play') || q.get('editor'));
  const minMs = toolEntry ? 0 : RAMP_MS;
  const t0 = performance.now();
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  let shown = 0;
  let last = t0;
  let phase = 'load';
  let phaseT = 0;
  let from = 0;
  let failed = false;
  let placeT = t0;
  let gone = false; // (v0.9.180 đợt 14: đã gỡ khỏi trang)

  function ready() {
    const g = BR.Game;
    const ld = document.getElementById('loading');
    return !!(g && g.state) && !(ld && ld.classList.contains('show')) && !document.querySelector('#home.art-pending');
  }

  function step(now) {
    const dt = Math.min(50, Math.max(0, now - last)); // sau một lúc trình duyệt bận: không bù cả quãng, thanh chạy tiếp từ chỗ cũ
    last = now;
    const t = now - t0;
    if (now - placeT >= 250) {
      placeT = now;
      place();
    }
    try {
      Hush.hush(); // (v0.9.180 đợt 14: hiệu ứng lặp mãi của Home dừng khi còn bị che)
    } catch (e) {
      Hush.done = true;
    }
    if (phase === 'load') {
      // Tiến độ "mềm": 0 → 90% trong RAMP_MS, rồi nhích dần tới 97% nếu màn còn đang dựng. Lúc trình duyệt bận chạy file lớn
      // (không vẽ được khung nào) thì khi chạy lại thanh đuổi theo với tốc độ giới hạn, không nhảy cóc.
      const target = minMs > 0 && t < minMs ? 0.9 * ease(t / minMs) : 0.9 + 0.07 * (1 - Math.exp(-Math.max(0, t - minMs) / 2500));
      shown = Math.min(target, shown + (dt / 1000) * 1.4);
      if (failed || ready()) {
        phase = 'finish';
        phaseT = now;
        from = shown;
      }
    }
    if (phase === 'finish') {
      const k = Math.min(1, (now - phaseT) / FINISH_MS);
      shown = from + (1 - from) * ease(k);
      if (k >= 1) {
        phase = 'hold';
        phaseT = now;
      }
    }
    if (phase === 'hold' && now - phaseT >= HOLD_MS) {
      phase = 'fade';
      Hush.wake(); // (v0.9.180 đợt 14: hiệu ứng của Home chạy lại đúng nhịp cũ, cùng khung với lúc bắt đầu mờ)
      el.classList.add('done');
      clearInterval(watchdog);
      window.removeEventListener('resize', place);
      setTimeout(() => {
        el.remove();
        // v0.9.180 đợt 14 (D516): màn loading đã gỡ — Home / màn 1 đang hiện: việc chuẩn bị lúc rảnh bắt đầu (BR.Later: js/audio.js › warm, js/offers.js)
        gone = true;
        Later.go();
      }, FADE_MS + 60);
    }
    set(shown);
  }
  function frame(now) {
    if (phase === 'fade') return;
    step(now);
    if (phase !== 'fade') requestAnimationFrame(frame);
  }
  // Trình duyệt không vẽ khung (tab ẩn, headless) thì requestAnimationFrame đứng: vẫn đi tiếp bằng timer để màn loading
  // không kẹt mãi — vào lại tab là game đã sẵn sàng.
  const watchdog = setInterval(() => {
    const now = performance.now();
    if (phase !== 'fade' && now - last > 150) step(now);
  }, 100);

  // Lỗi lúc khởi động (vd. máy không chạy được WebGL): tắt màn loading ngay để thấy thông báo lỗi phía sau.
  window.addEventListener('error', () => {
    failed = true;
  });
  set(0);
  requestAnimationFrame(frame);
  BR.BootLoading = {
    get progress() {
      return shown;
    },
    get phase() {
      return phase;
    },
    get gone() {
      return gone;
    },
  };
})();
