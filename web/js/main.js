/* Khởi động: dựng renderer, gắn input, vòng lặp khung hình, màn hình chính và menu. */
(function () {
  const BR = (window.BR = window.BR || {});
  let last = 0;
  let frameCredit = 0;
  // v0.9.180 đợt 14 (D512): ?redraw=always = vòng vẽ cũ (vẽ mọi khung trừ lúc Home — so sánh A/B; js/render-core.js cũng tắt bóng dùng lại / vẽ gọn / giữ shader)
  const REDRAW_ALWAYS = /[?&]redraw=always\b/.test(location.search);

  // Cập nhật một khung (hoạt ảnh, bảng, xe, hiệu ứng, hàng xe, hướng dẫn, camera) — chưa vẽ
  function tick(dt) {
    const sdt = dt * BR.Tween.timeScale;
    BR.Tween.tick(dt);
    BR.BoardView.update(sdt);
    BR.Pieces.update(sdt);
    BR.FX.update(sdt);
    if (BR.QueueView) BR.QueueView.update(dt);
    if (BR.Tutorial) BR.Tutorial.update(dt);
    BR.Render.update(dt);
  }
  // (BR.step: kiểm tra tự động, ?drive=timer — skipDraw = không vẽ, còn lại luôn vẽ như trước)
  function step(dt, skipDraw) {
    tick(dt);
    if (!skipDraw) BR.Render.draw();
  }
  BR.step = step;

  /* v0.9.180 đợt 14 (D512 — W18; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song"; đo máy yếu TCL T442M: Shop 40–47 khung/giây, bảng thắng / thua 13–17,
   * chơi 16–20 vì tranh 3D vẽ lại mỗi khung kể cả lúc bị che / không gì đổi). Lớp ĐỤC phủ kín canvas ở mọi cỡ màn hình (cả tai thỏ, thanh home, 2 dải bên, cảnh rộng body.wide — các lớp
   * này lan 100vmax ra ngoài khung bằng box-shadow, css/style.css › body.framed #home / #cshop / #coll; mở / đóng tức thì, không mờ dần): Home, Shop, Sổ (Collection), Bảng độ khó, nhắc xoay
   * dọc (#rotate, body.turn). Lúc đó không vẽ tranh (vẫn chạy hoạt ảnh như cũ). Bảng thắng / thua / Settings / hướng dẫn chỉ phủ tối một phần → tranh vẫn thấy → vẫn vẽ khi có gì đổi. */
  const covered = () => {
    const U = BR.UI;
    return !!(U.homeOn || U.shopOn || U.collOn || (BR.Editor && BR.Editor.isOpen) || (BR.Screen && BR.Screen.turn));
  };
  let shut = false; // canvas bị che kín ở khung trước
  let away = false; // quảng cáo / app ở nền (Horus.paused) ở khung trước

  /* Một khung của vòng vẽ (sau phần giới hạn 60 khung/giây). Cảnh không đổi so với lần vẽ trước → không vẽ (Render.frame — canvas giữ nguyên ảnh đang hiện, y hệt). Bị che kín → không vẽ;
   * khung đầu sau khi lớp che đóng luôn vẽ (ảnh mới nhất, không lộ tranh cũ). BR.frame: kiểm tra tự động chạy từng khung như vòng lặp thật (?autotest=redraw). */
  function frame(dt) {
    // Đang mở Bảng độ khó (phủ kín màn hình): không chạy game phía sau cho đỡ tốn máy (như trước)
    if (BR.Editor && BR.Editor.isOpen) {
      shut = true;
      return;
    }
    tick(dt);
    if (REDRAW_ALWAYS) {
      if (!BR.UI.homeOn) BR.Render.draw(); // (vòng cũ: v0.9.33 màn hình chính phủ kín — không vẽ)
      return;
    }
    const cov = covered(); // (xét sau tick: lớp đóng / mở ngay trong khung này cũng tính)
    if (!cov) {
      if (shut) BR.Render.draw();
      else BR.Render.frame();
    }
    shut = cov;
  }
  BR.frame = frame;
  /* v0.9.180 đợt 11 (clip nghiệm thu l1-auto-next.mp4 12,77 s — một khung chữ "LEVEL 2" mà tranh vẫn là tranh màn 1; người chơi: "sửa đi"): vẽ ngay cảnh vừa dựng lại (Game.start), không đợi khung kế.
   * Màn kế thường được dựng trong .then của Tween (claimWin, tự nhận ở màn 1–2, xem quảng cáo ×3 xong) = microtask chạy SAU khi vòng khung (loop) đã vẽ xong khung đó → khung đó hiện
   * HUD / chữ màn mới (DOM) trên canvas còn tranh màn cũ. Vẽ tại chỗ: khung đầu tiên có HUD mới cũng có bảng mới. Không tick Tween (đang ở trong .then của nó). Home / Bảng độ khó che kín: không vẽ (như loop) */
  // (v0.9.180 đợt 14: Shop / Sổ / nhắc xoay dọc che kín cũng không vẽ — khung đầu sau khi lớp che đóng vòng khung vẽ chắc chắn, js/main.js › frame)
  BR.drawNow = function () {
    if (BR.UI.homeOn || (BR.Editor && BR.Editor.isOpen) || (!REDRAW_ALWAYS && covered())) return;
    BR.BoardView.update(0);
    BR.Pieces.update(0);
    if (BR.QueueView) BR.QueueView.update(0);
    BR.Render.update(0);
    BR.Render.draw();
  };

  function loop(now) {
    requestAnimationFrame(loop);
    const H = BR.Horus;
    // v0.9.180 đợt 14: vừa quay lại từ quảng cáo / nền → vẽ lại chắc chắn (máy có thể đã thu bộ nhớ hình)
    if (H.paused) away = true;
    else if (away) {
      away = false;
      BR.Render.redraw = true;
    }
    const elapsed = now - last;
    const interval = H.minFrame;
    const budget = elapsed + frameCredit;
    if (H.skipFrame(elapsed, budget)) return;
    // Giữ phần lẻ giữa các nhịp màn hình (90 Hz → 60 FPS). Bỏ nợ sau khung dài hoặc pause.
    frameCredit = budget >= 2 * interval ? 0 : budget - interval;
    const dt = Math.min(0.05, Math.max(0, elapsed / 1000));
    last = now;
    frame(dt);
  }

  // Khung game: v0.9.15 js/screen-fit.js (BR.Screen) — vùng an toàn của máy (env(safe-area-inset-*); iphone.html mô phỏng bằng
  // ?safe=trên,dưới), khung dọc tối đa 9:16, căn giữa. (v0.9.4 – v0.9.14: khung 1:2, vùng an toàn chỉ từ ?safe.)
  // v0.9: công cụ "Sửa màn & hình" đang mở (cửa sổ đủ rộng) → khung game căn giữa phần còn lại bên trái bảng công cụ.
  function fitApp() {
    const ET = BR.EditTool;
    const W0 = window.innerWidth;
    BR.Screen.fit(ET && ET.isOpen && W0 - ET.width >= 300 ? ET.width : 0);
  }

  /* v0.9.15 mức đồ hoạ (người chơi chọn ở ⚙ Dev Settings › Graphics; mặc định Auto). v0.9.48 (người chơi: "fps <=60, giữ nguyên chất lượng đồ họa, không được giảm xuống"): Auto luôn là High, game không tự hạ mức nữa, mức thấp hơn chỉ khi người chơi tự chọn.
   * (v0.9.15 – v0.9.47: Auto đo nhịp khung hình, chậm thì tự hạ High → Medium → Low, mức đã hạ lưu trên máy.) ?autotest, ?drive=timer: luôn High. */
  const QUALITY_KEY = 'br_quality';
  const Quality = {
    ORDER: ['auto', 'high', 'medium', 'low'],
    pick: 'auto', // 1 trong ORDER
    auto: 'high',
    load(params) {
      try {
        const s = JSON.parse(localStorage.getItem(QUALITY_KEY) || 'null');
        if (s && BR.Render.QUALITY[s.pick]) this.pick = s.pick;
      } catch (e) { /* bỏ qua */ }
      const forced = params.get('quality');
      const test = !!params.get('autotest') || params.get('drive') === 'timer'; // tự kiểm tra / chụp màn hình: luôn High
      BR.Render.setQuality(BR.Render.QUALITY[forced] ? forced : test ? 'high' : this.current());
    },
    current() {
      return this.pick === 'auto' ? this.auto : this.pick;
    },
    save() {
      try { localStorage.setItem(QUALITY_KEY, JSON.stringify({ pick: this.pick })); } catch (e) { /* bỏ qua */ }
    },
    label() {
      const n = (k) => k.charAt(0).toUpperCase() + k.slice(1);
      return this.pick === 'auto' ? 'Auto (' + n(this.auto) + ')' : n(this.pick);
    },
    set(pick) {
      this.pick = pick;
      this.save();
      BR.Render.setQuality(this.current());
    },
    cycle() {
      this.set(this.ORDER[(this.ORDER.indexOf(this.pick) + 1) % this.ORDER.length]);
    },
  };
  BR.Quality = Quality;

  // v0.8.6 (người chơi: "dùng tool quay về chơi các level có tutorial thì bị mất phần hướng dẫn"): vào màn bằng công cụ
  // (Chọn màn, Bảng độ khó › Chơi thử, ?level= / ?play=) → từ đó tới khi tải lại trang, màn mở booster luôn hiện bảng booster mới (v0.9.41: hướng dẫn của màn thì lúc nào cũng hiện, Tutorial.begin).
  const toolPlay = () => {
    BR.Tutorial.forceAll = true;
  };

  /* v0.9.68 (người chơi: "khi user vào game lần đầu -> đến thẳng màn hình chơi level 1 cho user chơi 1 mạch, đến khi done level x mới cho user về màn hình home"):
   * chưa thắng màn CONFIG.ftue.homeAfter thì mở game là vào thẳng màn đang chơi (hết tim thì vẫn về Home, nơi có đồng hồ hồi tim); thắng đúng màn đó lần đầu,
   * bấm Next Level ở bảng thắng → về Home một lần (UI.showWin), bấm Play mới vào màn kế. Tự rời màn giữa chừng (Quit, X ở Level Failed) vẫn về Home như cũ. */
  const Ftue = {
    last: () => (BR.CONFIG.ftue && BR.CONFIG.ftue.homeAfter) || 0,
    // mở game: true = vào thẳng màn chơi
    // v0.9.168 (người chơi: "chưa sửa cái logic user mới vào sau level 6 thì sau loading -> về home à (hiện tại vẫn đang vào thẳng màn hình chơi"): xét cả màn đang chơi — trước chỉ xét
    // maxLevel (chỉ tăng khi thắng), nên ai tới màn 7+ bằng công cụ chọn màn / Dev Settings (maxLevel còn ≤ 6) mở game vẫn vào thẳng màn chơi thay vì về Home
    active() {
      const d = BR.Save.data;
      return Math.max(d.maxLevel || 1, d.level || 1) <= this.last();
    },
    // v0.9.180 như takeHome nhưng không ghi nhớ — bảng thắng hỏi trước để bỏ màn nhận thưởng sổ khi sắp về Home giới thiệu sổ (UI.claimWin)
    willTakeHome(won) {
      const d = BR.Save.data;
      const x = this.last();
      return !!x && won === x && (d.maxLevel || 1) === x + 1 && !d.ftueHome;
    },
    // bấm Next Level: true = vừa thắng lần đầu màn cuối của đoạn đầu → về Home thay vì vào màn kế (ghi nhớ: chỉ một lần)
    takeHome(won) {
      const d = BR.Save.data;
      const x = this.last();
      if (!x || won !== x || (d.maxLevel || 1) !== x + 1 || d.ftueHome) return false;
      d.ftueHome = true;
      BR.Save.save();
      return true;
    },
  };
  BR.Ftue = Ftue;

  function showLevels(back) {
    const d = BR.Save.data;
    BR.UI.showLevels(BR.Game.levelNo || d.level || 1, d.stats, (n) => {
      BR.Audio.unlock();
      toolPlay();
      BR.Game.play(n);
    }, back);
  }

  function openEditor(n) {
    BR.Editor.open(n || BR.Game.levelNo || BR.Save.data.level || 1);
  }

  function showStats(back) {
    BR.UI.showStats(BR.Save.data.stats, () => {
      BR.Save.reset();
      applySound(soundLevel());
      BR.Audio.setMusicVolume(BR.Save.data.musicVol);
      BR.Game.refreshHud();
      back();
    }, back);
  }

  // Vào màn đang chơi: nút PLAY ở Home (màn đã dựng ngầm thì chỉ chạy phần mở màn). v0.9.70 cũng dùng sau khi có tim ở bảng mua tim lúc mở game
  /* v0.9.181 đợt 16 (D526 Level online): màn dựng sẵn (sau Home) còn đúng màn hiện hành? — bộ level online đổi (apply ở Home, bộ bị bỏ) thì def mới có chữ ký nội dung khác (lvSig; màn có sẵn:
   * không có) → dựng lại. Màn của bộ online chưa đọc xong → vào qua Game.play (chờ đọc). */
  const builtFresh = (g, lv) => !!g.def && (g.def.lvSig || '') === (BR.getLevelDef(lv).lvSig || '');
  const lvPending = (lv) => !!(BR.Horus.levelPending && BR.Horus.levelPending(lv));
  const enterLevel = () => {
    const g = BR.Game;
    if (!g.state || (g.state.status !== 'playing' && !g.resumeIntro) || g.levelNo !== BR.Save.data.level || !builtFresh(g, g.levelNo)) g.play(BR.Save.data.level || 1); // (v0.9.180 đợt 10 resumeIntro: như playFromHome; v0.9.181 đợt 16: + builtFresh)
    else {
      BR.UI.hideHome();
      g.intro();
    }
  };

  /* v0.9.172 nút PLAY ở Home: Home pop out → màn chơi pop in (js/ui.js › toPlay) rồi mới vào màn (hướng dẫn, gợi ý). Màn đang dựng sẵn sau Home thì chỉ đóng Home; chưa có thì dựng lúc
   * Home vừa biến mất (như Game.play: số màn quay vòng theo số màn có). Màn chưa có trong gói (công cụ — tạo mất ~1 giây) thì vào như cũ (chữ "Loading level…"). */
  const playFromHome = () => {
    const g = BR.Game;
    const lv = BR.Save.data.level || 1;
    const num = ((Math.max(1, Math.round(lv)) - 1) % BR.LEVEL_COUNT) + 1;
    if (lvPending(num)) return enterLevel(); // v0.9.181 đợt 16 (D526): màn online chưa đọc xong → Game.play chờ
    const ready = g.state && (g.state.status === 'playing' || g.resumeIntro) && g.levelNo === lv && builtFresh(g, num); // (v0.9.180 đợt 10: ván đã lưu dựng sẵn — cả ván đang ở bảng thua / vừa thắng — chỉ cần intro; v0.9.181 đợt 16: + màn dựng sẵn vẫn là màn của bộ đang dùng)
    if (!ready && !BR.Generator.isGenerated(BR.getLevelDef(num))) return enterLevel();
    BR.UI.toPlay(() => {
      BR.UI.hideHome();
      if (!ready) g.start(num, { quiet: true });
    }, () => g.intro());
  };

  // v0.9.33 màn hình chính (js/ui.js › showHome): chọn màn, cách chơi, bảng độ khó, số liệu playtest của thẻ bắt đầu cũ nằm ở Dev Settings
  function showStart() {
    BR.UI.hide();
    BR.UI.showHome(BR.Save.data.level || 1, {
      settings: openMenu,
      hearts: () => BR.Lives.open(),
      play: () => {
        BR.Audio.unlock();
        BR.Lives.need(playFromHome);
      },
    });
    if (BR.Offers) BR.Offers.home(); // v0.9.112 pop-up gói khởi đầu / Venti (js/offers.js)
    BR.Horus.levelsApply(); // v0.9.181 đợt 16 (D526): Home không có màn dở → bộ level online mới đã tải dùng luôn (Horus.levelsApply tự từ chối khi có ván dở)
  }

  /* v0.9.150 (người chơi: "user đang chơi dở, out ra, hôm sau vào lại thì đẩy user vào màn hình home trước khi vào màn hình chơi (hiện tại đang đẩy vào màn hình chơi luôn)"):
   * ngày cuối cùng người chơi ở trong game = Save.data.seenDay (ghi lúc mở game, lúc ra khỏi game / ẩn trang, lúc quay lại; cách tính ngày như các giới hạn theo ngày — Horus.dayKey).
   * Quay lại khác ngày → Home trước: mở game — người chơi mới (BR.Ftue, màn 1–6) không vào thẳng màn chơi nữa (cùng ngày: vào thẳng như cũ); app còn chạy nền / tab còn mở mà đang
   * ở màn chơi — về Home như vừa mở game: màn đang chơi dựng lại ngầm, bấm PLAY vào màn từ đầu (như đóng game giữa màn: không mất tim). Đang xem quảng cáo, bảng mua thành công,
   * shop / sổ đang mở, công cụ (?level, ?play, ?editor, Sửa màn): để nguyên. */
  const Away = {
    tool: false,
    // true = lần cuối ở trong game là ngày khác hôm nay (chưa ghi lần nào: không tính); ghi lại hôm nay
    newDay() {
      const d = BR.Save.data;
      const t = BR.Horus.dayKey(Date.now());
      const later = !!d.seenDay && d.seenDay !== t;
      if (d.seenDay !== t) {
        d.seenDay = t;
        BR.Save.save();
      }
      return later;
    },
    // màn hình lúc mở game. v0.9.70 hết tim → bảng mua tim ngay (thiếu coin: nút mua mở shop, js/lives.js › open): người chơi mới vào thẳng màn — bảng nằm trên màn chơi dựng sẵn,
    // có tim là vào màn, đóng bảng thì về Home (có đồng hồ hồi tim); còn lại — bảng nằm trên Home
    open(tool, later) {
      const noLives = !tool && BR.Lives.count() <= 0;
      if (!tool && !later && Ftue.active()) {
        if (!noLives) BR.Game.play(BR.Save.data.level || 1);
        else {
          BR.Game.start(BR.Save.data.level || 1, { quiet: true });
          BR.Lives.open({ got: enterLevel, back: showStart });
        }
      } else {
        showStart();
        if (noLives) BR.Lives.open();
        else if (!tool && BR.Offers) BR.Offers.launch(); // v0.9.174 đã qua màn 6: Home + pop-up No Ads Pack / Mini Pack, người chơi tự bấm PLAY (js/offers.js › launch)
      }
    },
    // quay lại game (tab hiện lại, app ra khỏi nền — js/horus.js): khác ngày mà đang ở màn chơi → Home như vừa mở game
    back() {
      const U = BR.UI;
      if (!this.newDay() || this.tool || U.homeOn || U.shopOn || U.collOn || U.buyEl || BR.Horus.asking || document.getElementById('ad-sim') || (BR.Editor && BR.Editor.isOpen)) return;
      BR.Game.start(BR.Save.data.level || 1, { quiet: true });
      this.open(false, true);
    },
  };
  BR.Away = Away;

  // v0.9.16 âm lượng (bảng Settings): d.sound = bật / tắt như trước, d.soundVol = mức 0–1 lúc bật
  const soundLevel = () => {
    const d = BR.Save.data;
    return d.sound ? d.soundVol : 0;
  };
  const applySound = (v) => {
    BR.Audio.setVolume(v);
    BR.Audio.setEnabled(v > 0);
  };

  // Nút ⚙: bảng Settings cho người chơi (js/ui.js › showSettings); bấm 5 lần chữ Settings → bảng Dev Settings (openDev, v0.9.17). v0.9.35: không còn nút Save / Cancel: rời bảng là lưu
  function openMenu() {
    if (BR.Game.busy || BR.Drag.cur) return;
    const d = BR.Save.data;
    const keep = (v) => {
      d.sound = v.sound > 0;
      if (d.sound) d.soundVol = v.sound;
      d.musicVol = v.music;
      d.saveProgress = v.progress; // v0.9.56 hàng Save progress (thay Notifications): chỉ lưu lựa chọn, game luôn lưu tiến độ
      BR.Save.save();
      applySound(soundLevel());
    };
    BR.UI.showSettings({
      sound: soundLevel(),
      music: d.musicVol,
      progress: d.saveProgress !== false,
      inGame: !BR.UI.homeOn,
      noQuit: !BR.UI.homeOn && !!(BR.CONFIG.ftue && BR.CONFIG.ftue.lockQuit) && Ftue.last() > 0 && Ftue.active(), // v0.9.181: chưa về Home lần nào (đoạn chơi liền) → tắt Quit
      onSound: applySound,
      onMusic: (v) => BR.Audio.setMusicVolume(v),
      close: (v) => {
        keep(v);
        BR.UI.hide();
      },
      quit: (v) => {
        keep(v);
        BR.Game.leaveLevel('quit', openMenu);
      },
      replay: (v) => {
        keep(v);
        BR.Game.leaveLevel('replay', openMenu);
      },
      dev: (v) => {
        keep(v);
        askDevPass(); // v0.9.180: phải gõ đúng mật khẩu mới vào Dev Settings
      },
    });
  }

  /* v0.9.180 (người chơi: "thêm vào phần setting dev (hiện tại đang là bấm 5 lần chữ setting) là bấm 5 lần xong phải gõ mật khẩu"): 5 lần chữ Settings → ô mật khẩu
   * (js/ui.js › showDevPass). Đúng → Dev Settings (openDev); Back → bảng Settings. So bằng 2 mã băm trong CONFIG.devPassHash, code không giữ chữ của mật khẩu.
   * Các đường quay lại Dev Settings từ công cụ con (Chọn màn, How to Play, số liệu, thử mua gói) vẫn gọi openDev, không hỏi lại. */
  /* Nhập đúng 1 lần là nhớ trên máy này (localStorage 'br_dev_ok' = 2 mã băm, không phải chữ mật khẩu): lần sau 5 lần chạm vào thẳng Dev Settings. Đổi devPassHash → tự hỏi lại. */
  const DEV_OK_KEY = 'br_dev_ok';
  const devOkValue = () => (BR.CONFIG.devPassHash || []).join(':');
  function askDevPass() {
    try {
      if (localStorage.getItem(DEV_OK_KEY) === devOkValue()) return openDev();
    } catch (e) { /* bỏ qua */ }
    BR.UI.showDevPass({
      test: (pw) => {
        const H = BR.CONFIG.devPassHash || []; // (đọc lúc bấm OK, không giữ từ lúc mở ô)
        return !!pw && BR.util.hashString('cf-dev:' + pw) === H[0] && BR.util.hashString(pw + ':cf-dev') === H[1];
      },
      ok: () => {
        try { localStorage.setItem(DEV_OK_KEY, devOkValue()); } catch (e) { /* bỏ qua */ }
        openDev();
      },
      back: openMenu,
    });
  }

  /* v0.9.180 đợt 13 (người chơi: "bản build online thêm vào dev setting 1 nút xoá tiến trình nữa, để ở đầu nút này bấm vào auto reset tất cả từ đầu"): Dev Settings › nút đầu tiên — bấm là
   * xoá ngay, không hỏi lại: mọi dữ liệu chơi trên máy (bản lưu: màn, coin, tim, booster, sổ, đơn mua, ván lưu dở, quảng cáo / offer, tracking; dữ liệu SDK trên web) — GIỮ dữ liệu công cụ
   * (bảng độ khó br_difficulty_v1*, số đo br_measured_*, sửa màn br_edits, màn đã tạo br_gen_cache). Ghi ngay bản lưu mới (đè luôn bản dự phòng trong app — Horus.mirror / flush, để app không
   * lấy lại bản cũ), chặn mọi lần lưu sau đó rồi tải lại trang: vào như người chơi mới (màn 1, hướng dẫn từ đầu). */
  function devResetAll() {
    const keep = /^br_(difficulty_v1|measured_|edits|gen_cache)/;
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && !keep.test(k)) localStorage.removeItem(k);
      }
    } catch (e) { /* file:// chặn localStorage */ }
    try { sessionStorage.clear(); } catch (e) { /* bỏ qua */ }
    BR.Save.data = BR.Save.defaults();
    BR.Save.save();
    if (BR.Horus.flush) BR.Horus.flush();
    BR.Save.save = () => {}; // (tới lúc tải lại: không gì ghi đè bản lưu mới bằng trạng thái ván cũ còn trong bộ nhớ)
    BR.UI.toast('Đã xoá tiến trình — chơi lại từ đầu', 1200);
    setTimeout(() => location.reload(), 500);
  }

  function openDev() {
    const d = BR.Save.data;
    const speeds = BR.CONFIG.fillSpeeds;
    BR.UI.showMenu({
      speedName: (speeds[d.speed] || speeds[BR.CONFIG.defaultSpeed]).name,
      graphics: Quality.label(),
      preview: !!d.preview,
      diagonal: !!BR.CONFIG.diagonal,
      actions: {
        back: openMenu,
        reset: () => devResetAll(), // v0.9.180 đợt 13
        speed: () => {
          d.speed = ((d.speed == null ? BR.CONFIG.defaultSpeed : d.speed) + 1) % speeds.length;
          BR.Save.save();
          openDev();
        },
        // v0.9.15 mức đồ hoạ: Auto → High → Medium → Low
        graphics: () => {
          Quality.cycle();
          openDev();
        },
        preview: () => {
          d.preview = !d.preview;
          BR.Save.save();
          openDev();
        },
        editor: () => openEditor(),
        // v0.9: công cụ sửa bố cục xe + góc nhìn / ánh sáng, chỉnh trực tiếp trên màn đang chơi
        edittool: () => {
          BR.UI.hide();
          BR.EditTool.open();
        },
        // Đổi luật liền vùng: màn được tạo lại theo luật mới (khoá tạo màn có cờ chéo).
        diagonal: () => {
          d.diagonal = !BR.CONFIG.diagonal;
          BR.CONFIG.diagonal = d.diagonal;
          BR.Save.save();
          BR.Game.play(BR.Game.levelNo);
          BR.UI.toast(d.diagonal ? 'Ô chạm góc chéo cũng tính là liền vùng' : 'Chỉ ô chạm cạnh mới liền vùng (như bản gốc) — tranh sẽ nhiều vùng nhỏ hơn', 2600);
        },
        levels: () => showLevels(openDev),
        help: () => BR.UI.showHelp(openDev),
        stats: () => showStats(openDev),
        // v0.8.5: hướng dẫn từng bước hiện lại (màn đang chơi có hướng dẫn thì chơi lại màn ngay)
        tutorials: () => {
          BR.Tutorial.resetSeen();
          BR.UI.hide();
          const g = BR.Game;
          if (g.def && g.def.tutScript) g.play(g.levelNo);
          BR.UI.toast('Hướng dẫn sẽ hiện lại ở màn ' + BR.Tutorial.levels().join(', '), 2600);
        },
        refill: () => {
          for (const k of Object.keys(d.boosters)) d.boosters[k] += 2;
          BR.Save.save();
          BR.Game.refreshHud();
          BR.UI.hide();
          BR.UI.toast('+2 mỗi booster', 1200);
        },
        // v0.9.34: hết tim thì không vào được màn: nút cho lúc thử game
        lives: () => {
          BR.Lives.add(BR.CONFIG.lives.max);
          BR.UI.hide();
          BR.UI.refreshLives();
          BR.UI.toast('Đầy tim', 1200);
        },
        devshop: () => showDevShop(),
      },
    });
  }

  // v0.9.68 (người chơi: "Thêm setting mua gói, thu hồi gói mua vào tool dev để tôi thử nghiệm"): mua thử / thu hồi từng gói (js/horus.js › devBuy / devRevoke), bảng vẽ lại sau mỗi lần bấm
  function showDevShop() {
    BR.UI.showDevShop({
      buy: (sku) => {
        BR.Horus.devBuy(sku);
        showDevShop();
      },
      revoke: (sku) => {
        if (BR.Horus.devRevoke(sku)) BR.UI.toast('Đã thu hồi 1 đơn ' + sku, 1400);
        showDevShop();
      },
      revokeAll: () => {
        let k = 0;
        for (const b of BR.Save.data.buys.slice().reverse()) if (BR.Horus.devRevoke(b.sku)) k++;
        BR.UI.toast('Đã thu hồi ' + k + ' đơn', 1400);
        showDevShop();
      },
      // v0.9.180 đợt 12: mở lại khung 48 giờ của gói khởi đầu (js/horus.js › devStarterOpen) — vào Shop là thấy thẻ STARTER PACK
      // (sau đó người chơi: "Chỉ cho starter pack vào shop. K đếm ngược nữa" — hours: 0: nút "Đủ 15 lần thắng" chỉ đặt đủ số lần thắng; hours > 0: mở lại khung giờ như trước)
      starterOpen: () => {
        const sb = BR.CONFIG.bundles.find((x) => x.once);
        const done = sb && sb.hours > 0 ? 'Starter Pack mở lại ' + sb.hours + ' giờ — vào Shop để xem' : 'Đã đủ ' + (sb ? sb.fromWins : 0) + ' lần thắng — Starter Pack hiện trong Shop tới khi mua';
        BR.UI.toast(BR.Horus.devStarterOpen() ? done : 'Starter Pack đã mua: bấm Thu hồi ở dòng Starter Pack', 1800);
        showDevShop();
      },
      back: openDev,
    });
  }

  function boot() {
    const tLoad = BR.Track && BR.Track.loadBegin('local_io', 2); // v0.9.180 đợt 8 tracking: loading_start / loading_end đơn vị 2 (đọc bản lưu)
    BR.Save.load();
    if (BR.Track) {
      BR.Track.loadEnd(tLoad);
      BR.Track.boot(); // uid, userId, day_play, device_ram, highest_stage_start, các *_balance, grant khởi đầu cho bản lưu mới
    }
    if (BR.I18n) BR.I18n.init(); // v0.9.180 ngôn ngữ đã chọn (Save.data.lang)
    BR.Horus.afterLoad();
    if (BR.Notify) BR.Notify.start(); // v0.9.181 đợt 15 (D524): mở game → xoá nhắc cũ + noteReturn, nhớ nhắc được bấm (mở màn đúng sau khi Home dựng)
    BR.Difficulty.load();
    if (typeof BR.Save.data.diagonal === 'boolean') BR.CONFIG.diagonal = BR.Save.data.diagonal;
    applySound(soundLevel());
    BR.Audio.setMusicVolume(BR.Save.data.musicVol);
    fitApp();
    const params = new URLSearchParams(location.search);
    const canvas = document.getElementById('game');
    try {
      BR.Render.init(canvas, { preserve: params.get('drive') === 'timer' });
    } catch (e) {
      document.getElementById('loading').textContent = BR.T('This browser could not start WebGL: {e}', { e: e.message });
      document.getElementById('loading').classList.add('show');
      throw e;
    }
    Quality.load(params);
    BR.Render.resize();
    BR.FX.init();
    BR.UI.init({ onMenu: openMenu, onBooster: (t) => BR.Game.onBooster(t), onEditor: (n) => openEditor(n) });
    // Hướng dẫn từng bước (v0.8.5): tắt khi chạy tự kiểm tra (trừ &tut=1) hoặc &tut=0 (chụp màn hình không có hướng dẫn)
    BR.Tutorial.init();
    BR.Tutorial.enabled = params.get('tut') === '1' || (!params.get('autotest') && params.get('tut') !== '0');
    // v0.9.181 đợt 18: &fillText=0 / 1 thử nhanh câu "This cart fills N slots" của màn 1 (CONFIG.tutorial.fillText) không cần đổi file
    if (params.get('fillText') === '0' || params.get('fillText') === '1') BR.CONFIG.tutorial.fillText = +params.get('fillText');
    // v0.9.181 đợt 19: &spot=0 / 1 thử nhanh lớp tối của bước kéo màn 1 (CONFIG.tutorial.spot.on) không cần đổi file
    if (params.get('spot') === '0' || params.get('spot') === '1') (BR.CONFIG.tutorial.spot = BR.CONFIG.tutorial.spot || {}).on = +params.get('spot');
    BR.Editor.onPlay = (n) => {
      BR.Audio.unlock();
      toolPlay();
      BR.Game.play(n);
    };
    BR.Game.onHome = () => showStart(); // "Để sau" ở thông báo trước màn Khó / Siêu khó
    BR.Editor.syncDraw = params.get('drive') === 'timer' || !!params.get('autotest');
    // v0.9.38: mở âm thanh ngay lần chạm đầu ở bất kỳ đâu (nút Home, bảng): tiếng từ video giải mã xong kịp lúc Play phát tiếng vào màn. (iOS: chỉ click mới mở được)
    for (const t of ['pointerdown', 'click']) window.addEventListener(t, () => BR.Audio.unlock(), true);
    canvas.addEventListener('pointerdown', (e) => {
      BR.Audio.unlock();
      BR.Drag.down(e);
    });
    window.addEventListener('pointermove', (e) => BR.Drag.move(e));
    window.addEventListener('pointerup', (e) => BR.Drag.up(e));
    window.addEventListener('pointercancel', () => BR.Drag.cancel());
    const onResize = () => {
      fitApp();
      BR.Render.resize();
      BR.Game.relayout();
      if (BR.QueueView) BR.QueueView.refit();
      BR.Tutorial.update(0); // lớp hướng dẫn xếp lại ngay theo cỡ mới (xoay máy; chụp màn hình headless)
      BR.FX.placeGlass(); // v0.9.62 khung kính hết màn bám theo tranh
    };
    BR.onResize = onResize; // (v0.9.48: app báo vùng an toàn đổi, js/horus.js)
    window.addEventListener('resize', onResize);
    // v0.9.15 điện thoại: thanh địa chỉ co giãn (visualViewport, bỏ qua lúc người chơi phóng to), xoay máy — iOS báo cỡ mới trễ
    // một chút sau sự kiện → khớp lại thêm 2 lần
    let vvScale = window.visualViewport ? window.visualViewport.scale : 1;
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        const s = window.visualViewport.scale;
        const zoom = Math.abs(s - vvScale) > 0.01;
        vvScale = s;
        if (!zoom && s < 1.01) onResize();
      });
    }
    window.addEventListener('orientationchange', () => {
      setTimeout(onResize, 120);
      setTimeout(onResize, 500);
    });

    if (params.get('autotest') && BR.AutoTest) {
      BR.AutoTest.run(params);
      return;
    }
    last = performance.now();
    if (params.get('drive') === 'timer') {
      // Trình duyệt headless không chạy requestAnimationFrame: dùng timer (chỉ để chụp màn hình).
      // Không vẽ từng khung (render CPU rất chậm); autoplay vẽ một lần ở cuối rồi chép ra ảnh.
      setInterval(() => step(1 / 30, true), 33);
    } else requestAnimationFrame(loop);
    if (params.get('level')) {
      toolPlay();
      BR.Game.start(+params.get('level'));
      if (params.get('editor')) openEditor(+params.get('level'));
      if (params.get('edit')) BR.EditTool.open(params.get('tab') || null);
      if (params.get('autoplay') && BR.AutoTest) BR.AutoTest.autoplay(+params.get('autoplay'));
      return;
    }
    // Màn hình chính hiện ngay; màn đang chơi dở được tạo ngầm phía sau (tranh lớn tạo mất ~1 giây).
    // v0.9.68 người chơi mới (BR.Ftue): vào thẳng màn đang chơi, không qua Home (công cụ ?screen / ?play / ?editor vẫn mở Home như cũ)
    // v0.9.70 (người chơi: "Mở game lúc hết tym thì hiện UI mua tym, hết coin thì chuyển về shop"): hết tim lúc mở game → bảng mua tim ngay (Away.open)
    // v0.9.150 khác ngày với lần cuối ở trong game → Home trước, kể cả người chơi mới; quay lại từ nền / tab ẩn khác ngày khi đang ở màn chơi → Home (Away)
    const tScene = BR.Track && BR.Track.loadBegin('scene', 3); // v0.9.180 đợt 8 tracking: đơn vị 3 — dựng xong màn đầu (kết thúc ở setTimeout cuối hàm, sau khung vẽ đầu)
    const tool = params.get('screen') || params.get('play') || params.get('editor');
    Away.tool = !!tool;
    Away.open(tool, Away.newDay());
    if (BR.Notify) BR.Notify.routePending(); // v0.9.181 đợt 15 (D524): mở app từ nhắc 'daily' → bảng Daily khi Home đã rảnh
    document.addEventListener('visibilitychange', () => (document.hidden ? Away.newDay() : Away.back()));
    BR.onAway = () => Away.newDay(); // (app ra nền / quay lại — js/horus.js)
    BR.onBack = () => Away.back();
    if (params.get('screen') === 'levels') showLevels(showStart); // chụp màn hình trang chọn màn
    if (params.get('play')) {
      toolPlay();
      BR.Game.play(+params.get('play')); // vào màn như bấm Chơi (màn Khó: có thông báo trước)
    }
    if (params.get('editor')) {
      openEditor(+params.get('editor') > 1 ? +params.get('editor') : 0);
      // chụp màn hình: &view=1-40 (khung đang xem), &measure=1 (đo độ khó thật cả khung)
      const v = (params.get('view') || '').split('-').map(Number);
      if (v.length === 2 && v[1] > v[0]) BR.Editor.setView(v[0] - 1, v[1] - v[0] + 1);
      if (params.get('measure')) BR.Editor.startMeasure(Array.from({ length: BR.Editor.vc }, (_, i) => BR.Editor.v0 + 1 + i));
      if (params.get('tpl')) BR.Editor.openTemplate();
    }
    setTimeout(() => {
      if (!BR.Game.state && !BR.Game.lvWaiting) BR.Game.start(BR.Save.data.level || 1, { quiet: true }); // (v0.9.181 đợt 16 D526: Game.play đang chờ đọc màn online thì để nó vào)
      // v0.9.54 (người chơi: "chơi game không giật lag"; đo trên Black Shark 4: lần Play đầu khựng 0,4 giây vì dịch shader + nạp hình lên GPU): vẽ sẵn 1 khung sau màn loading. Hình không đổi
      BR.Render.draw();
      if (BR.Track) BR.Track.loadEnd(tScene);
    }, 80);
  }

  window.addEventListener('error', (e) => {
    if (BR.UI && BR.UI.toast) BR.UI.toast('Error: ' + (e.message || e.error), 5000);
  });

  // v0.9.32: số trên xe vẽ bằng canvas (Render.labelTexture): đợi font chung nạp xong, không thì số vẽ bằng font dự phòng. Font nằm sẵn trong css nên rất nhanh; lỗi / quá lâu thì vẫn vào game.
  // v0.9.48: Horus SDK khởi động trước khi đọc bản lưu (bản dự phòng của app, cloud save). Màn loading đang hiện rồi thì báo app tắt màn hình chờ, dù vào game có lỗi cũng không kẹt ở đó
  function bootWhenFontReady() {
    const font = document.fonts && document.fonts.load ? document.fonts.load('900 64px "Crystal UI"') : Promise.resolve();
    const go = () => {
      if (BR.Track) BR.Track.appOpen(); // v0.9.180 đợt 8 tracking: mở app nguội (SDK đã khởi động; trước boot để đứng trước game_start của người chơi mới vào thẳng màn)
      try {
        boot();
      } finally {
        BR.Horus.ready();
      }
    };
    const tSdk = BR.Track && BR.Track.loadBegin('sdk_init', 1); // v0.9.180 đợt 8 tracking: đơn vị 1 — Horus.start
    const tCall = performance.now();
    const sdk = BR.Horus.start();
    /* v0.9.180 đợt 14 (W22, D516; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — W19: chờ SDK trên đường găng lúc mở game): SDK đã khởi động sớm ngay
     * sau js/config.js (js/sdk-start.js, BR.sdkBoot) → sdk_init vẫn đo đúng thứ cũ = thời gian SDK tự khởi động (+ restoreBackup / settleAtBoot): tính từ lúc gọi SDK thật (t0), bỏ quãng SDK đã xong
     * mà trang còn nạp file (t1 → lúc này). Sự kiện loading_start / loading_end vẫn gửi đúng chỗ, đúng thứ tự cũ. */
    const early = BR.sdkBoot;
    const sdkT0 = () => {
      if (tSdk && early && early.t0) tSdk.t0 = early.t0 + Math.max(0, tCall - (early.t1 || tCall));
    };
    if (BR.Track) Promise.resolve(sdk).then(() => { sdkT0(); BR.Track.loadEnd(tSdk); }, (e) => { sdkT0(); BR.Track.loadEnd(tSdk, e || 'error'); }); // (không đổi kết quả của sdk: Promise.all vẫn nhận lỗi như cũ)
    Promise.all([Promise.race([font, new Promise((r) => setTimeout(r, 800))]), sdk]).then(go, go);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootWhenFontReady);
  else bootWhenFontReady();
})();
