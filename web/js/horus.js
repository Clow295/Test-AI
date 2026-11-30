/* v0.9.48 Cầu nối tới Horus SDK (người chơi: "tập trung cài apk. bạn đọc trong web này để gắn SDK và build apk cho mình"). File game chỉ gọi BR.Horus, không gọi thẳng HorusSDK. Luật của SDK: horus-sdk/AGENTS.md.
 * - Trên trình duyệt SDK giả lập: quảng cáo = màn giả UI.showAd, mua hàng luôn thành công (đơn test; v0.9.84: bấm Buy ở bảng xác nhận mua thử UI.showPaySheet trước). Trong app: quảng cáo + store thật, cùng một code. APK thử chưa có id quảng cáo (không có module applovin) vẫn dùng màn giả để thử đủ luồng; bản có id chỉ có quảng cáo thật.
 * - Quảng cáo thưởng (rewarded): chỉ thưởng khi xem hết. Ghi adPend vào bản lưu trước khi mở: trang hay cả app bị tắt dưới quảng cáo thì lần mở sau trả thưởng đúng một lần (recoverAds). Mở ô chờ / chơi tiếp không trả lại được vì ván đã mất: ghi adCredit, lần sau ở đúng chỗ đó miễn xem.
 * - Mua coin (buy, grant): cộng coin, lưu xong mới finish; mỗi token giao một lần (Save.data.buys). Đơn chưa giao thì giao lúc mở game (afterLoad) hoặc lúc store báo (sự kiện purchase).
 *   v0.9.56 gói No Ads (CONFIG.noAds, mua một lần): ghi Save.data.noAds, finish consumable: false; nút Restore + cloud save trả lại được. v0.9.96 thêm gói Remove Ads (CONFIG.removeAds: chỉ tắt quảng cáo, cùng luật).
 * - Lưu: Save.save đưa JSON cho mirror (bản dự phòng trong app + cloud save). Máy trống thì lấy lại (restoreBackup); server khác máy thì giữ bản đi xa hơn, cộng phần mua của bản kia (cloudRules).
 * - Quảng cáo / app ra nền: paused dừng vòng lặp (main.js) và âm thanh. Trước quảng cáo nhả bộ đệm vẽ + nhạc đã giải mã (lightOn), xong trả đúng độ nét cũ (lightOff).
 * - Trong app tối đa 60 khung/giây (người chơi: "fps <=60"), máy nóng 30, độ nét không bao giờ đổi.
 * - v0.9.60 quảng cáo xen giữa (người chơi duyệt đề xuất: "ok bạn thêm vào đi"): placement level_end, luật CONFIG.ads qua monetize.interDue của SDK.
 *   v0.9.181 đợt monet (D550): không còn lúc bấm CLAIM — tự hiện trên bảng thắng ngay khi hết hiệu ứng (winInter / winFx / winLeave), luật interDue + interRule (ad đầu màn 16, cooldown 150 / 60, luật thua).
 *   Ngay sau quảng cáo có thể tự mở bảng No Ads (CONFIG.noAdsOffer, monetize.due / shown của SDK). Trình duyệt: quảng cáo giả UI.showInterAd.
 * - v0.9.181 đợt monet (D553): quảng cáo thưởng không có / lỗi ở bảng thắng ×2 và Refill tim → quảng cáo xen giữa dự phòng (rvBackup, placement rv_backup), xem xong vẫn trao thưởng.
 * Trang không nạp horus-sdk.js thì mọi hàm bỏ qua, quảng cáo thưởng ngay. */
(function () {
  const BR = (window.BR = window.BR || {});
  const SDK = window.HorusSDK;
  const P = SDK ? SDK.platform : null;
  const AD_WAIT_MS = 3000; // bấm lúc quảng cáo đang tải: chờ tối đa
  const AD_LIGHT_MS = 120000; // quảng cáo quá lâu chưa về: vẫn trả bộ đệm vẽ
  const WARM = ['light', 'moderate', 'severe', 'critical', 'emergency', 'shutdown'];
  const SUPPORT = 'support@horusvn.com';

  const packOf = (sku) => BR.CONFIG.coinPacks.find((p) => p.sku === sku);
  // v0.9.62 gói bundle + gói lúc thua (CONFIG.bundles, CONFIG.failOffer): coin + booster
  const bundleOf = (sku) => BR.CONFIG.bundles.find((b) => b.sku === sku) || (BR.CONFIG.failOffer.sku === sku ? BR.CONFIG.failOffer : null);
  // v0.9.96 2 gói tắt quảng cáo (mua một lần): CONFIG.noAds = No Ads Pack (kèm quà), CONFIG.removeAds = Remove Ads (chỉ tắt quảng cáo)
  const noAdsOf = (sku) => (sku === BR.CONFIG.noAds.sku ? BR.CONFIG.noAds : sku === BR.CONFIG.removeAds.sku ? BR.CONFIG.removeAds : null);
  // v0.9.84 tên gói trên bảng xác nhận mua thử (trình duyệt): No Ads Pack · Remove Ads · tên bundle / gói lúc thua (v0.9.102 "Special Revive Offer" = CONFIG.failOffer.title) · "4,500 Coins"
  const nameOf = (pack) => (pack.sku === BR.CONFIG.noAds.sku ? 'No Ads Pack' : pack.sku === BR.CONFIG.removeAds.sku ? 'Remove Ads' : pack.title || (pack.coins || 0).toLocaleString('en-US') + ' Coins');
  /* v0.9.60 bảng No Ads tự mở (người chơi: "trong 3 ngày đầu user chơi thì follow theo luật đó, đến ngày thứ 4-5 bắt đầu tăng lên 2l/ ngày"), theo kiểu offer của SDK (monetize.due gọi when):
   * trong ngày chưa hiện lần nào → hiện ở quảng cáo xen giữa thứ firstAt; đã hiện 1 lần → lần 2 ở quảng cáo thứ secondAt, chỉ từ ngày rampDay (ngày đầu chơi = ngày 1). Mua rồi thì thôi (once). */
  const NOADS_OFFER = {
    id: 'no_ads',
    once: true,
    when(ctx, o, cfg) {
      const today = o.day === ctx.day ? o.dayN : 0;
      const cap = ctx.dayNo >= cfg.rampDay ? 2 : 1;
      const at = today === 0 ? cfg.firstAt : cfg.secondAt;
      return !ctx.noAds && today < cap && ctx.interToday >= at ? 'inter' + ctx.interToday : '';
    },
  };
  const storageRead = () => {
    try {
      return localStorage.getItem(BR.CONFIG.saveKey);
    } catch (e) {
      return null; // (file:// bị chặn localStorage)
    }
  };
  const storageWrite = (json) => {
    try {
      localStorage.setItem(BR.CONFIG.saveKey, json);
    } catch (e) { /* như Save.save */ }
  };

  const Horus = {
    paused: false, // quảng cáo đang chạy / app ở nền: main.js không chạy game, không vẽ
    asking: false, // đang xin hoặc đang xem quảng cáo: chạm thêm không làm gì
    buying: false,
    light: null, // pixel ratio trước quảng cáo
    minFrame: 1000 / 60, // chu kỳ khung game trên cả web, WebView và app
    hot: false,
    coolSince: 0,
    win: null, // v0.9.181 đợt monet (D550): lần thắng đang mở bảng thắng { lv, state: 'wait' | 'rv' | 'done', shown, why, reshow } — một lần kiểm quảng cáo xen giữa mỗi lần thắng (winInter)
    rvForce: '', // v0.9.181 đợt monet (D553): thử trên trình duyệt (?rvforce=unavailable | fail): ép quảng cáo thưởng không có / lỗi để thấy quảng cáo xen giữa dự phòng

    // Chạy trước khi đọc bản lưu. Lỗi cũng vẫn vào game (main.js)
    // v0.9.180 đợt 14 (W22, D516; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — W19: chờ SDK 89–552 ms trên đường găng lúc mở game trên máy TCL):
    // SDK đã được gọi sớm ngay sau js/config.js (js/sdk-start.js, BR.sdkBoot) → ở đây chỉ chờ nốt lời hứa đó, không gọi SDK lần hai. Không có (trang khác) thì gọi như cũ.
    async start() {
      if (!P) return;
      window.addEventListener('error', (e) => P.crash(String(e.message), e.error && e.error.stack));
      window.addEventListener('unhandledrejection', (e) => P.crash(String((e.reason && e.reason.message) || e.reason), e.reason && e.reason.stack));
      P.ads.simulate((kind, pl) => (kind === 'inter' ? this.fakeInter(pl) : this.fakeAd(pl)));
      const early = BR.sdkBoot;
      await (early && early.p ? early.p : SDK.start({ skus: this.skus() }));
      const lv = this.levelsBoot(); // v0.9.181 đợt 16 (D526 Level online): đọc bộ level đang dùng (IndexedDB, không chờ mạng) song song với phần dưới; chờ tối đa levelsOnline.bootWaitMs
      this.restoreBackup();
      // v0.9.181 đợt 16 (D531): nhớ kết quả quyết xung đột lúc mở (event save_conflict ở afterLoad, khi bản lưu đã nạp). Lỗi vẫn báo ra như cũ (sdk_init lỗi), nhưng chờ xong bộ level
      // trước; xung đột chưa quyết được thì afterLoad › cloudWatch hỏi lại trạng thái cloud và tự quyết
      let err = null;
      try {
        this.cloudBoot = await SDK.cloud.settleAtBoot(P, this.cloudRules());
      } catch (e) {
        err = e;
      }
      await lv;
      if (err) throw err;
    },
    // mọi gói game bán (SDK lấy giá store lúc khởi động) — v0.9.180 đợt 14: tách khỏi start (cùng danh sách với js/sdk-start.js)
    skus() {
      return BR.CONFIG.coinPacks.map((p) => p.sku).concat(BR.CONFIG.noAds.sku, BR.CONFIG.removeAds.sku, BR.CONFIG.bundles.map((b) => b.sku), BR.CONFIG.failOffer.sku);
    },

    // Máy chưa có bản lưu (cài lại, xoá dữ liệu): lấy lại bản của app
    // v0.9.181 đợt 16 (D531): chỉ chép khi bản của app đọc được (Save.parse) — bản hỏng không đè chỗ trống (Save.load còn thử .bak / bản app sau)
    restoreBackup() {
      const backup = P.save.backup;
      if (backup && !storageRead() && BR.Save.parse(backup)) storageWrite(backup);
    },
    // v0.9.181 đợt 16 (D531): bản dự phòng trong app (chuỗi JSON) cho Save.load khi bản trên máy hỏng
    backupJson() {
      try {
        return P ? P.save.backup || null : null;
      } catch (e) {
        return null;
      }
    },

    /* Luật xung đột cloud save (SDK cloud.settleAtBoot / takeCloud): bản đi xa hơn (maxLevel rồi level) thắng, cộng sang nó đơn mua chỉ có ở bản kia.
     * v0.9.181 đợt 16 (D531): parse = Save.parse (chuỗi migrate + bù mặc định, như lúc nạp) — trước chỉ nhận v === saveVersion và coins là số: bản cloud của bản game khác version bị coi
     * như không có. merge thêm flags noAds: cờ No Ads của bản kia luôn giữ (kể cả khi không còn trong 30 đơn gần nhất). */
    cloudRules() {
      return {
        read: storageRead,
        parse: (json) => BR.Save.parse(json),
        further: SDK.save.further('maxLevel', 'level'),
        merge: (into, from) => SDK.save.mergePurchases(into, from, {
          flags: ['noAds'],
          credit(s, b) {
            const na = noAdsOf(b.sku);
            if (na) {
              s.noAds = true;
              Horus.bundleGift(s, na); // v0.9.62 quà kèm gói, như lúc mua trên máy kia (v0.9.96 Remove Ads: không quà)
              return na.coins || 1;
            }
            const bundle = bundleOf(b.sku); // v0.9.62 bundle / gói lúc thua
            if (bundle) {
              Horus.bundleGift(s, bundle);
              return bundle.coins;
            }
            const pack = packOf(b.sku);
            if (!pack) return false;
            s.coins += pack.coins;
            return pack.coins;
          },
        }),
        adopt(s) {
          const json = JSON.stringify(s);
          storageWrite(json);
          P.save.mirror(json);
          P.save.flush();
        },
      };
    },

    /* v0.9.181 đợt 16 (D531, người chơi: "check lại cả phần migrate data"): xung đột cloud save GIỮA LÚC CHƠI (máy khác vừa lưu, admin sửa save) — app gửi sự kiện 'cloud' state 'conflict'
     * rồi KHÔNG gửi save lên nữa cho tới khi game quyết (horus-sdk/README mục 8). Trước đây không ai nghe → mất bản sao trên cloud mà không ai biết. Nay tự quyết, không hỏi người chơi,
     * cùng luật lúc mở game (cloudRules):
     * - bản trên máy đi xa hơn hoặc bằng → giữ bản máy, cộng đơn mua / No Ads chỉ có trên cloud (merge), lưu, platform.cloud.keepLocal() — ngay, kể cả giữa màn (chỉ thêm coin / cờ);
     * - bản cloud đi xa hơn, hoặc admin sửa (force) → lấy bản cloud (+ đơn mua chỉ có trên máy) bằng cloud.takeCloud rồi tải lại game — chỉ lúc giữa hai lượt (cloudSafe: ở Home, hoặc
     *   đầu màn chưa đi nước nào, không đang xem quảng cáo / mua); chưa tới lúc thì 1 giây xem lại (trong lúc chờ người chơi đi xa hơn bản cloud thì giữ bản máy).
     * - xung đột lúc mở mà settleAtBoot chưa quyết (lỗi) → afterLoad hỏi cloud.status() và quyết như trên.
     * Event save_conflict { pick: local | cloud, at: boot | play, forced: 0/1, added: số coin cộng thêm từ đơn mua của bản kia }. */
    cloudWatch() {
      if (!P || !P.cloud) return;
      const b = this.cloudBoot;
      if (b) this.log('save_conflict', { pick: b.took, at: 'boot', forced: b.forced ? 1 : 0, added: b.added || 0 });
      this.cloudBoot = null;
      P.on('cloud', (s) => this.cloudConflict(s, 'play'));
      if (P.cloud.enabled && typeof P.cloud.status === 'function') {
        P.cloud.status().then((s) => this.cloudConflict(s, 'boot'), () => {});
      }
    },
    cloudConflict(s, at) {
      if (!P || !s || s.state !== 'conflict' || this.cloudWait) return;
      const cloud = BR.Save.parse(s.data);
      this.cloudWait = { cloud, force: !!(s.force && cloud), at: at || 'play', busy: false };
      return this.cloudDecide();
    },
    // Giữa hai lượt chơi: tải lại game không mất gì (Home, hoặc màn vừa dựng chưa đi nước nào)
    cloudSafe() {
      if (this.asking || this.buying || this.paused) return false;
      if (BR.UI && BR.UI.homeOn) return true;
      const G = BR.Game;
      const st = G && G.state;
      return !!st && st.status === 'playing' && !st.moves && !G.busy && !(G.live && G.live.length);
    },
    async cloudDecide() {
      const w = this.cloudWait;
      if (!w || w.busy) return;
      clearTimeout(this.cloudTimer);
      const rules = this.cloudRules();
      const local = BR.Save.data;
      const useCloud = !!w.cloud && (w.force || !local || rules.further(w.cloud, local));
      if (useCloud && !this.cloudSafe()) {
        this.cloudTimer = setTimeout(() => this.cloudDecide(), 1000);
        return;
      }
      w.busy = true;
      if (!useCloud) {
        const added = local && w.cloud ? rules.merge(local, w.cloud) : 0;
        BR.Save.save();
        this.flush();
        try {
          await P.cloud.keepLocal();
        } catch (e) { /* app cũ / lỗi: lần sau mở game settleAtBoot quyết lại */ }
        this.cloudWait = null;
        this.log('save_conflict', { pick: 'local', at: w.at, forced: 0, added });
        if (added) this.cloudRefresh();
        return 'local';
      }
      let ok = false;
      try {
        ok = await SDK.cloud.takeCloud(P, rules, local, null); // (null: hết xung đột rồi thì không lấy gì)
      } catch (e) {
        ok = false;
      }
      this.cloudWait = null;
      if (!ok) return '';
      this.log('save_conflict', { pick: 'cloud', at: w.at, forced: w.force ? 1 : 0, added: 0 });
      BR.Save.locked = true; // (tới lúc tải lại: không gì ghi đè bản vừa lấy từ cloud bằng trạng thái cũ trong bộ nhớ)
      this.cloudReload();
      return 'cloud';
    },
    cloudReload() {
      location.reload();
    },
    // Đơn mua / No Ads vừa cộng từ bản cloud: cập nhật số coin, booster, nút No Ads
    cloudRefresh() {
      try {
        BR.UI.setCoins(BR.Save.data.coins);
        if (BR.Game && BR.Game.state) BR.Game.refreshHud();
        BR.UI.refreshPrices();
      } catch (e) { /* màn chưa dựng */ }
    },

    // Sau BR.Save.load: nghe sự kiện app, giao đơn + trả quảng cáo còn nợ
    afterLoad() {
      if (!P) return;
      // v0.9.60 ngày đầu chơi + phiên chơi (liveops của SDK: ra nền quá 30 phút là phiên mới), luật quảng cáo xen giữa + bảng No Ads tự mở theo Remote Config
      const d = BR.Save.data;
      SDK.liveops.bootMeta(d.meta);
      SDK.liveops.resumeSession(d.meta);
      const cfg = { ads: BR.CONFIG.ads, offer: BR.CONFIG.noAdsOffer, daily: BR.CONFIG.daily, notify: BR.CONFIG.notify, rate: BR.CONFIG.rateUs, remote: BR.CONFIG.remote }; // remote = khoá thử remote_test → CONFIG.remote.test
      // v0.9.181 đợt monet (D551 của RW): khoá winad_from, ?winad=from:N — màn có nút COINS (×2) trên bảng thắng. MO khoá `mult`: chỉ đưa `from` cho Remote Config — số nhân phải khớp nhãn "x2"
      // vẽ sẵn trong assets/win/btn-ad.png, đổi từ xa thì ảnh nói sai (đổi mult = sửa CONFIG.winAd + dựng lại ảnh)
      const winad = BR.CONFIG.winAd ? { from: BR.CONFIG.winAd.from } : null;
      if (winad) cfg.winad = winad;
      const q = new URLSearchParams(location.search);
      SDK.monetize.applyConfig(cfg, P.rc.values, q);
      if (BR.GameLog) BR.GameLog.remote(BR.CONFIG.remote.test, P.rc.values.remote_test, Object.keys(P.rc.values || {}).length); // Game Log: remote_test nhận được chưa
      if (winad) BR.CONFIG.winAd.from = winad.from; // (v0.9.181 Daily Reward D517: khoá daily_*, ?daily= — js/daily.js › cfg kẹp lại; đợt 15 D524: khoá notify_*, ?notify= — js/notify.js › cfg kẹp lại; D520: khoá rate_*, ?rate= — trước nằm trong js/offers.js › rateCfg, gọi thẳng HorusSDK)
      // (v0.9.181 đợt monet D550: bỏ A/B quảng cáo xen giữa D525 — abAssign; chủ dự án 2026-11-26: "xoá code nhóm B đi, làm theo nhóm A là ad từ level 16". Save.data.ab còn trong bản lưu cũ, không dùng nữa)
      this.rvForce = /^(unavailable|fail)$/.test(q.get('rvforce') || '') ? q.get('rvforce') : ''; // v0.9.181 đợt monet (D553): thử quảng cáo xen giữa dự phòng trên trình duyệt
      this.cloudWatch(); // v0.9.181 đợt 16 (D531): event xung đột lúc mở + nghe xung đột cloud giữa lúc chơi (tự quyết, app gửi save lên lại)
      // (v0.9.150: ra nền / quay lại báo main.js › Away — hôm sau mới quay lại mà đang ở màn chơi thì về Home)
      P.on('pause', (ev) => {
        this.pause();
        SDK.liveops.pauseSession(BR.Save.data.meta);
        if (BR.Track) BR.Track.onPause(ev && ev.reason); // v0.9.180 đợt 8 tracking: nhớ lý do ra nền ('bg' | 'ad')
        if (BR.onAway) BR.onAway();
        if (BR.Notify) BR.Notify.onPause(ev && ev.reason); // v0.9.181 đợt 15 (D524): ra nền ('bg') → đặt lịch nhắc chơi (lives / daily / comeback — js/notify.js)
      });
      P.on('resume', () => {
        SDK.liveops.resumeSession(BR.Save.data.meta);
        if (!this.asking) this.resume(); // (đang xem quảng cáo: rewarded trả lời xong mới chạy lại)
        if (BR.Track) BR.Track.onResume(); // v0.9.180 đợt 8 tracking: app_open khi quay lại từ nền (không tính sau quảng cáo) + day_play
        if (BR.onBack) BR.onBack();
        if (BR.Notify) BR.Notify.onResume(); // v0.9.181 đợt 15 (D524): quay lại → xoá mọi nhắc đã đặt + số trên icon, noteReturn
      });
      P.on('notif', (o) => BR.Notify && BR.Notify.onOpen(o)); // v0.9.181 đợt 15 (D524): bấm vào nhắc lúc game đang chạy → mở đúng màn (Daily → bảng Daily ở Home)
      P.on('adpaid', (a) => {
        if (a.kind === 'inter' && a.placement === 'level_end' && this.confirmLevelInter) this.confirmLevelInter();
        if (BR.Track) BR.Track.onPaid(a); // v0.9.180 đợt 8 tracking: doanh thu quảng cáo gắn vào ad_display / ad_complete
      });
      P.on('insets', () => BR.onResize && BR.onResize());
      P.on('purchase', (p) => {
        if (p.state !== 'pending') this.grant(p);
      });
      P.on('prices', () => BR.UI.refreshPrices());
      P.on('thermal', () => this.thermal());
      P.onBack(() => BR.UI.back());
      if (P.kind !== 'web') {
        P.device.setFrameRate(60);
        setInterval(() => this.thermal(), 5000); // (đếm 60 giây mát khi không có sự kiện mới)
        this.thermal();
      }
      this.recoverAds();
      P.iap.pending().then((list) => {
        for (const p of list) if (p.state !== 'pending') this.grant(p);
      });
    },

    buildLabel() {
      const info = P && P.kind !== 'web' && P.info;
      if (info && info.version && info.build > 0) return info.version + '(v' + info.build + ')';
      return document.querySelector('meta[name="game-build"]').content;
    },

    // Màn đầu đã hiện: app tắt màn hình chờ
    ready() {
      if (P) P.ready();
    },

    /* Máy nóng: lúc chơi 30 khung/giây, giữ nguyên độ nét; mát liền 60 giây thì về 60 (GAME-GUIDE mục 5) */
    thermal() {
      const t = P.device.thermal;
      const now = performance.now();
      const cool = t.status === 'none' && t.headroom < 0.5;
      if (WARM.indexOf(t.status) >= 0 || t.headroom >= 0.6) {
        this.hot = true;
        this.coolSince = 0;
      } else if (this.hot && cool) {
        if (!this.coolSince) this.coolSince = now;
        if (now - this.coolSince > 60000) this.hot = false;
      }
      this.minFrame = 1000 / (this.hot ? 30 : 60);
    },

    // main.js mỗi khung: true = bỏ khung này. ms = từ khung vẽ trước
    skipFrame(ms, budget = ms) {
      return this.paused || budget + 0.15 < this.minFrame;
    },

    pause() {
      if (this.paused) return;
      this.paused = true;
      if (BR.Track) BR.Track.pause(); // v0.9.180 đợt 8 tracking: đồng hồ duration của game_end dừng lúc quảng cáo / ra nền
      if (BR.Audio.ctx) BR.Audio.ctx.suspend();
      this.flush();
    },
    resume() {
      if (!this.paused) return;
      this.paused = false;
      if (BR.Track) BR.Track.resume();
      if (BR.Audio.ctx && !document.hidden) BR.Audio.ctx.resume();
    },

    // Quảng cáo che game: nhả bộ đệm vẽ, shadow map, nhạc đã giải mã (máy yếu hay bị tắt app dưới quảng cáo)
    lightOn() {
      const R = BR.Render;
      if (this.light || !R.renderer) return;
      const sh = R.sun.shadow;
      if (sh.map) {
        sh.map.dispose();
        sh.map = null;
      }
      R.renderer.renderLists.dispose();
      this.light = { pr: R.renderer.getPixelRatio() };
      R.renderer.setPixelRatio(1);
      R.renderer.setSize(1, 1, false);
      BR.Audio.releaseMusic();
    },
    // Trả đúng độ nét cũ theo cỡ khung lúc này (quảng cáo xoay ngang thì main.js đã khớp lại khung), vẽ ngay một khung
    lightOff() {
      if (!this.light) return;
      const R = BR.Render;
      R.renderer.setPixelRatio(this.light.pr);
      this.light = null;
      R.renderer.setSize(Math.max(1, R.canvas.clientWidth), Math.max(1, R.canvas.clientHeight), false);
      BR.Audio.restoreMusic();
      R.draw();
    },

    fakeAds() {
      return !P || P.kind === 'web' || P.info.modules.indexOf('applovin') < 0;
    },
    fakeAd() {
      return new Promise((done) => BR.UI.showAd((BR.CONFIG.adSlot || {}).seconds || 5, done));
    },
    // v0.9.60 quảng cáo xen giữa giả (trình duyệt, APK thử chưa có id quảng cáo): đóng được sau `seconds` giây
    fakeInter(pl) {
      return new Promise((done) => {
        BR.UI.showInterAd(Math.min(3, (BR.CONFIG.adSlot || {}).seconds || 3), () => done(true));
        if (pl === 'level_end' && this.confirmLevelInter) this.confirmLevelInter();
      });
    },

    /* Mỗi chỗ mời xem quảng cáo gọi khi nút hiện ra: số liệu + tải sẵn */
    offer(pl) {
      if (!P) return;
      this.log('rv_offer', { pl });
      P.ads.load('rv');
    },

    /* Nút xem quảng cáo. pl = placement (horus-game.json), give = trao thưởng, coins = số coin thưởng (ghi lại phòng trang bị tắt). */
    async rewarded(pl, give, coins) {
      if (!P) {
        give();
        return;
      }
      const ads = P.ads;
      if (this.asking || ads.busy()) return; // chạm lần hai khi quảng cáo đang mở: không làm gì cả
      const d = BR.Save.data;
      // v0.9.181 đợt monet (D550): bấm xem quảng cáo thưởng trên bảng thắng trước lúc kiểm quảng cáo xen giữa → lần thắng này không có quảng cáo xen giữa (ad đầu tiên chờ lần thắng sau)
      if (this.win && this.win.state === 'wait') this.win.state = 'rv';
      if (d.adCredit[pl]) { // quảng cáo trước đã xem hết mà ván đã mất: lần này miễn xem
        delete d.adCredit[pl];
        give();
        BR.Save.save();
        return;
      }
      this.asking = true;
      const fake = P.kind !== 'web' && this.fakeAds();
      if (this.rvForce === 'unavailable' || (!fake && !ads.ready().rv && (await SDK.monetize.waitRewarded(ads, { waitMs: AD_WAIT_MS })) !== 'ready')) {
        this.asking = false;
        this.log('rv_unavailable', { pl });
        if (await this.rvBackup(pl, give, coins, 'unavailable')) return; // v0.9.181 đợt monet (D553): quảng cáo xen giữa dự phòng
        BR.UI.toast('No video right now, try again later', 2000);
        return;
      }
      d.adPend = { pl, t: Date.now(), coins: coins || 0 };
      BR.Save.save();
      P.save.flush();
      this.log('rv_start', { pl });
      const trkAd = BR.Track && BR.Track.adBegin(); // v0.9.180 đợt 8 tracking: ad_request_id + mốc giờ trước khi gọi quảng cáo
      this.pause();
      this.lightOn();
      const guard = setTimeout(() => this.lightOff(), AD_LIGHT_MS);
      let r;
      try {
        r = this.rvForce === 'fail' ? { ok: false, reason: 'error' } : fake ? { ok: await this.fakeAd(), reason: 'closed' } : await ads.rewarded(pl); // (đợt monet D553: ?rvforce=fail — thử quảng cáo lỗi)
      } catch (e) {
        r = { ok: false, reason: 'error' };
      }
      if (r.reason === 'busy') return; // (quảng cáo khác đang chạy: để nó tự trả lời)
      clearTimeout(guard);
      this.asking = false;
      try {
        this.lightOff(); // vẽ lại lỗi (GPU yếu, mất context) không được làm mất thưởng
      } catch (e) {
        P.crash(String(e.message), e.stack);
      }
      this.resume();
      delete d.adPend;
      if (BR.Track) BR.Track.adShown('rewarded', pl, r, trkAd); // v0.9.180 đợt 8 tracking: ad_display + ad_complete
      if (r.ok) {
        SDK.monetize.noteRewarded(d.ads, Date.now()); // v0.9.60: rewardedGrace giây sau quảng cáo thưởng không có quảng cáo xen giữa (CONFIG.ads.rewardedGrace; đợt monet D550: 45 → 200)
        give();
        this.log('rv_done', { pl });
      } else this.log(r.reason === 'closed' ? 'rv_cancel' : 'rv_fail', { pl, why: r.reason });
      BR.Save.save();
      // v0.9.181 đợt monet (D553): quảng cáo thưởng không hiện được (lỗi — không phải người chơi tự đóng) → quảng cáo xen giữa dự phòng, xem xong vẫn trao thưởng
      if (!r.ok && r.reason !== 'closed') await this.rvBackup(pl, give, coins, r.reason || 'error');
    },
    /* v0.9.181 đợt monet (D553; sheet "[Crystal] Kịch bản Monet" › Reward › Win Screen + Refill tim: "Back up show inter khi reward fail"): quảng cáo thưởng không có sau khi chờ (rv_unavailable)
     * hoặc không hiện được (rv_fail — không tính người chơi tự đóng) ở chỗ đặt nằm trong CONFIG.ads.rvBackup ('win_coins_x3,extra_life' — không bao giờ continue_slot / unlock_slot / daily_reward):
     * có quảng cáo xen giữa sẵn (trình duyệt / APK thử: quảng cáo giả) → hiện nó, placement rv_backup; đóng xong trao thưởng như quảng cáo thưởng. Không có → false (người gọi báo như cũ).
     * Nhịp: tính như một quảng cáo thưởng (noteRewarded → chặn quảng cáo xen giữa rewardedGrace giây), KHÔNG noteInter, không vào bộ đếm quảng cáo xen giữa trong ngày của bảng No Ads.
     * adPend như quảng cáo thưởng (via: 'rv_backup'): app bị hệ thống tắt dưới quảng cáo → lần mở sau trả thưởng đúng một lần (recoverAds). Event rv_backup { pl, why } + ad_display / ad_complete
     * (interstitial, rv_backup). */
    rvBackupOn(pl) {
      return String((BR.CONFIG.ads || {}).rvBackup || '').split(',').map((x) => x.trim()).indexOf(pl) >= 0;
    },
    async rvBackup(pl, give, coins, why) {
      if (!P || !this.rvBackupOn(pl) || this.asking || P.ads.busy()) return false;
      const fake = P.kind !== 'web' && this.fakeAds();
      if (!fake && !P.ads.ready().inter) {
        P.ads.load('inter');
        this.log('inter_unavailable', { pl: 'rv_backup' });
        return false;
      }
      const d = BR.Save.data;
      d.adPend = { pl, t: Date.now(), coins: coins || 0, via: 'rv_backup' };
      BR.Save.save();
      P.save.flush();
      this.log('rv_backup', { pl, why: why || '' });
      const res = await this.interPlay('rv_backup', fake);
      delete d.adPend;
      if (res.ok) {
        SDK.monetize.noteRewarded(d.ads, Date.now());
        give();
        this.log('rv_done', { pl, via: 'rv_backup' });
      }
      BR.Save.save();
      return res.ok;
    },
    /* Chạy một quảng cáo xen giữa (level_end / rv_backup): khoá chạm, dừng game, nhả bộ đệm vẽ, đóng xong trả lại; ad_display + ad_complete. { ok: đã hiện (giả: luôn), shown } */
    async interPlay(pl, fake) {
      this.asking = true;
      const trkAd = BR.Track && BR.Track.adBegin(); // v0.9.180 đợt 8 tracking
      let res = { ok: true };
      this.pause();
      this.lightOn();
      const guard = setTimeout(() => this.lightOff(), AD_LIGHT_MS);
      try {
        if (fake) await this.fakeInter(pl);
        else {
          const o = await P.ads.inter(pl);
          if (!o || o.shown !== true) res = { ok: false, reason: o && o.busy ? 'busy' : 'not_shown' };
        }
      } catch (e) { /* quảng cáo lỗi: như không có quảng cáo */
        res = { ok: false, reason: 'error' };
      }
      clearTimeout(guard);
      this.asking = false;
      try {
        this.lightOff();
      } catch (e) {
        P.crash(String(e.message), e.stack);
      }
      this.resume();
      if (BR.Track) BR.Track.adShown('interstitial', pl, res, trkAd); // v0.9.180 đợt 8 tracking: ad_display + ad_complete (end_type na)
      return res;
    },

    /* v0.9.60 quảng cáo xen giữa (người chơi duyệt đề xuất: "ok bạn thêm vào đi"). Bảng thắng › CLAIM (coin bay xong, sau Rate Us nếu có) gọi afterWin(x3, next): next = vào màn kế.
     * v0.9.181 đợt monet (D550; chủ dự án chọn "Hết hiệu ứng là hiện"): quảng cáo xen giữa KHÔNG còn ở đây — nó tự hiện trên bảng thắng khi hết hiệu ứng (winInter). afterWin chỉ còn
     * xin quyền thông báo (một lần, sau màn 3 — js/notify.js) rồi vào màn kế. (x3 giữ chỗ cho người gọi cũ, không dùng.) */
    afterWin(x3, next) {
      if (this.asking || (P && P.ads.busy())) return; // quảng cáo đang mở: chạm thêm không làm gì
      // v0.9.181 đợt 15 (D524): xin quyền thông báo đúng 1 lần, ngay sau khi thắng màn 3 và đóng bảng thắng (trước màn kế); trả lời xong mới chạy tiếp
      if (BR.Notify && BR.Notify.afterWin(BR.Game.levelNo || 0, () => this.afterWin(x3, next))) return;
      next();
    },

    /* ---------- v0.9.181 đợt monet (D550): QUẢNG CÁO XEN GIỮA Ở BẢNG THẮNG ----------
     * Sheet "[Crystal] Kịch bản Monet" › Inter › Show khi win level: "Ngay khi Win Screen ở Level 16 chạy xong animation/hiệu ứng, hệ thống hiển thị Interstitial Ads đầu tiên. Sau lần đầu tiên,
     * Interstitial Ads chỉ được kiểm tra tại thời điểm người chơi Win Level. Ads được hiển thị khi cooldown đã được kích hoạt, cooldown đã kết thúc và các điều kiện khác đều hợp lệ…"
     * + 4 câu trả lời của chủ dự án 2026-11-26 (../review-v0.9.181/wave-monet/monet-common.md; luật bằng lời: ../review-v0.9.181/wave-monet/IN/inter-rules.md).
     * - UI.showWin gọi winInter(r, reshow) mỗi lần vẽ bảng thắng; chỉ lần vẽ đầu của một lần thắng được tính (vẽ lại sau ×2 — r.adDone — hay sau bảng No Ads — r.back — thì không).
     * - Đúng MỘT lần kiểm mỗi lần thắng:
     *   · bình thường: CONFIG.ads.interAfterFx giây (2,0: đếm coin xong ~1,1 s, chữ GOOD JOB giật cùng quả pháo đầu nổ ~1 s, các quả nổ sau) theo đồng hồ game (Tween — tự kiểm tra tua nhanh được) → winFx;
     *   · bấm CLAIM trước mốc đó: không kiểm giữa lúc coin bay; kiểm một lần lúc rời bảng (UI.showWin › go → winLeave), trước Rate Us / màn kế;
     *   · bấm xem quảng cáo thưởng (COINS ×2) trước mốc: lần thắng này không có quảng cáo xen giữa (rewarded › win.state 'rv').
     * - Quảng cáo xong: tới lượt bảng No Ads (noAdsOfferDue) thì mở ngay như trước; đóng bảng → vẽ lại bảng thắng (reshow), người chơi chọn CLAIM / COINS ×2. Ở đường CLAIM sớm: đóng bảng → đi tiếp.
     * - Lần thắng đã có quảng cáo xen giữa: không mời Rate Us (js/offers.js › rateCan → winHadInter).
     * - Bản tự kiểm tra (CONFIG.adSlot.seconds 0, như quảng cáo thưởng): không kiểm, không quảng cáo. */
    winInter(r, reshow) {
      if (r && (r.adDone || r.back)) {
        if (this.win && this.win.state === 'wait') this.win.state = 'rv'; // (×2 đã nhận mà không qua rewarded — bản tự kiểm tra: cũng không quảng cáo xen giữa)
        return;
      }
      const w = (this.win = { lv: BR.Game.levelNo || 0, state: 'wait', shown: false, why: '', reshow: reshow || null });
      BR.Tween.wait(Math.max(0, +BR.CONFIG.ads.interAfterFx || 0)).then(() => this.winFx(w));
    },
    // hết hiệu ứng bảng thắng: kiểm một lần (đang bấm CLAIM — coin bay — / bảng thắng không còn / quảng cáo khác đang mở: để lúc rời bảng)
    winFx(w) {
      const U = BR.UI;
      if (w !== this.win || w.state !== 'wait' || (BR.Game.levelNo || 0) !== w.lv) return;
      if (U.winClaim || !U.overlay || !U.overlay.querySelector('.win-panel') || this.asking || this.buying || (P && P.ads.busy())) return;
      this.winShow(w, (shown, offered) => {
        if (offered && w === this.win && w.reshow) w.reshow(); // (đóng bảng No Ads → về lại bảng thắng)
      });
    },
    // rời bảng thắng (UI.showWin › go: coin đã bay xong): chưa kiểm thì kiểm ngay, xong mới cont(shown); đã kiểm rồi → cont ngay (không bao giờ kiểm hai lần)
    winLeave(cont) {
      const w = this.win;
      if (!w || w.state !== 'wait') return cont(!!(w && w.shown));
      this.winShow(w, (shown) => cont(shown));
    },
    // lần thắng đang mở / vừa rời đã có quảng cáo xen giữa (Rate Us không mời cùng lần thắng)
    winHadInter() {
      const w = this.win;
      return !!(w && w.shown && w.lv === (BR.Game.levelNo || 0));
    },
    winShow(w, done) {
      w.state = 'done';
      const now = Date.now();
      const c = P && (BR.CONFIG.adSlot || {}).seconds > 0 ? this.interDue(false, now) : { due: false, why: 'off', rule: '' };
      w.why = c.why;
      if (!c.due) return done(false, false);
      this.interLevelEnd(now, c).then((shown) => {
        w.shown = shown;
        // wave 21 (D562; người chơi: "đảm bảo các UI pop up gói chỉ hiện ngoài màn hình chơi"): tới lượt bảng No Ads sau quảng cáo (đã ghi lượt ở noAdsOfferDue) thì KHÔNG mở trên bảng thắng — ghi chờ,
        // hiện lúc về Home (Offers.home → showPend; tracking iap_show: placement 'home'). Trước: UI.showNoAds ngay → đóng → vẽ lại bảng thắng (reshow)
        if (shown && this.noAdsOfferDue(Date.now()) && BR.Offers) BR.Offers.defer('noads');
        done(shown, false);
      });
    },
    // quảng cáo xen giữa level_end (luật đã cho phép): cần quảng cáo sẵn sàng (trình duyệt / APK thử: quảng cáo giả). true = đã hiện
    async interLevelEnd(now, c) {
      const d = BR.Save.data;
      if (this.confirmLevelInter || this.asking || P.ads.busy()) return false;
      const fake = P.kind !== 'web' && this.fakeAds();
      if (!fake && !P.ads.ready().inter) {
        P.ads.load('inter');
        this.log('inter_unavailable', { pl: 'level_end' });
        if (this.win) this.win.why = 'not_ready'; // (ad đầu tiên: vẫn là "đầu tiên" ở lần thắng sau — d.ads.inter chưa tăng)
        return false;
      }
      const lv = BR.Game.levelNo || 0;
      // Lưu ngay khi native báo impression để giữ nhịp nếu WebView bị đóng dưới quảng cáo.
      // SDK cũng xác nhận bằng shown khi inter() trả về. Mỗi lượt chỉ ghi một lần.
      let shown = false;
      this.confirmLevelInter = () => {
        if (shown) return;
        shown = true;
        SDK.monetize.noteInter(d.ads, lv, now); // (v0.9.74: nhịp quảng cáo tính theo số màn — interRule)
        d.ads.failArm = 0; // (luật thua D550: quảng cáo đã hiện → bỏ mốc thua)
        const day = SDK.liveops.dayKey(now);
        if (!d.interDay || d.interDay.day !== day) d.interDay = { day, n: 0 };
        d.interDay.n++;
        BR.Save.save();
        P.save.flush();
        this.log('inter_show', { pl: 'level_end', n: d.interDay.n, level: lv, rule: (c && c.rule) || '' }); // (đợt monet D550: + rule = first | cooldown | late | fail — luật nào cho phép; bỏ ab_inter)
      };
      try {
        const result = await this.interPlay('level_end', fake);
        if (result.ok) this.confirmLevelInter();
        return shown;
      } finally {
        this.confirmLevelInter = null;
      }
    },
    /* Luật quảng cáo xen giữa lúc này (màn vừa thắng = Game.levelNo): { due, why, rule }. why: no_ads, x2_taken, blocked, early, every, warmup, cooldown, rewarded ('' = được).
     * x3 = lần thắng này đã xem quảng cáo thưởng ×2 (→ không). v0.9.74: "runs" = số màn vừa thắng; chọn lại màn thấp hơn màn của quảng cáo trước (thử) → nhịp tính lại từ đầu. */
    interDue(x3, now) {
      const d = BR.Save.data;
      const t = now || Date.now();
      const lv = BR.Game.levelNo || 0;
      const nextLv = (lv % BR.LEVEL_COUNT) + 1;
      if ((d.ads.interRun || 0) > lv) d.ads.interRun = 0;
      return this.interRule(d.ads, BR.CONFIG.ads, {
        now: t, lv, noAds: !!d.noAds, x3: !!x3,
        sinceStart: (t - (d.meta.sessionStart || t)) / 1000,
        block: !!(BR.Tutorial && BR.Tutorial.levels().indexOf(nextLv) >= 0), // màn kế có hướng dẫn / bảng booster mới
      });
    },
    /* v0.9.181 đợt monet (D550) luật thuần (interDue + interSim dùng chung). st = trạng thái nhịp (Save.data.ads: inter, interRun, lastInter, lastRewarded + failArm), A = CONFIG.ads.
     * 1. Đã mua No Ads → không. Lần thắng đã xem ×2 → không.
     * 2. Ad đầu tiên của bản lưu (st.inter 0; chủ dự án: "Luôn hiện ở màn 16"), A.firstForce 1: màn ≥ interFromRun (16) là được — bỏ qua đầu phiên (90 s), chặn sau quảng cáo thưởng (200 s), chặn màn kế
     *    có hướng dẫn; còn cần "quảng cáo sẵn sàng" (người gọi). Chưa hiện được → lần thắng sau vẫn là "đầu tiên".
     * 3. Các lần sau = monetize.interDue của SDK, đủ mọi luật: màn kế có hướng dẫn, màn ≥ interFromRun, cách interEvery (2) màn (ad ở 16 → sớm nhất 18), đầu phiên sessionWarmup (90 s),
     *    cooldown, rewardedGrace (200 s) sau quảng cáo thưởng. Cooldown = interCooldown (150 s), màn > lateFrom (80) thì interCooldownLate (60 s) — "Sau level 80 thì Cooldown 60s";
     *    hoặc đạt luôn nếu mốc thua failArm (failNote) có sau quảng cáo gần nhất và đã qua failCooldown (60 s). */
    interRule(st, A, c) {
      if (c.noAds) return { due: false, why: 'no_ads', rule: '' };
      if (c.x3) return { due: false, why: 'x2_taken', rule: '' };
      const first = !(st.inter > 0);
      if (first && A.firstForce) return c.lv >= A.interFromRun ? { due: true, why: '', rule: 'first' } : { due: false, why: 'early', rule: 'first' };
      const late = A.lateFrom > 0 && c.lv > A.lateFrom;
      const cdN = late ? A.interCooldownLate : A.interCooldown;
      // (luật thua chỉ làm quảng cáo SẴN SÀNG sớm hơn, không bao giờ muộn hơn; rule 'fail' chỉ khi chính nó mở khoá — cooldown thường chưa đủ)
      const fail = !(c.now - (st.lastInter || 0) > cdN * 1000) && (st.failArm || 0) > (st.lastInter || 0) && c.now - st.failArm > A.failCooldown * 1000;
      const cd = fail ? 0 : cdN;
      // (x2Skipped luôn true: lần thắng đã xem ×2 đã trả về ở trên — interOnX2Skip 0 / 1 đều đúng)
      const r = SDK.monetize.interDue(st, A, { now: c.now, runs: c.lv, noAds: false, x2Skipped: true, sinceStart: c.sinceStart, block: !!c.block, cooldown: cd });
      return { due: r.due, why: r.why, rule: first ? 'first' : fail ? 'fail' : late ? 'late' : 'cooldown' };
    },
    /* v0.9.181 đợt monet (D550; sheet › Inter › Show khi fail level: "Sau level 16. Khi người chơi thua lần đầu tại một level, hệ thống chưa bắt đầu tính cooldown. Khi người chơi thua lần thứ 2 liên tiếp
     * tại cùng level, hệ thống bắt đầu tính Interval, trong đó Interval chính là thời gian cooldown. Nếu cooldown đã kết thúc nhưng người chơi vẫn tiếp tục thua, Ads vẫn không được hiển thị. Hệ thống sẽ chờ
     * đến lần Win Level tiếp theo để kiểm tra và hiển thị Ads. Cooldown: 60s"; chủ dự án: "thua thì đến lần thua thứ 2 mới bắt đầu đếm cooldown để lần win tiếp theo show ad (thua tiếp lần 3,4,ect thì không show)"):
     * - đếm lần THUA THẬT liên tiếp ở cùng một màn (bảng Level Failed, mất tim — Horus.levelEnd 'fail'). Thoát màn (Quit, Replay ở Settings, về Home giữa màn) KHÔNG tính là thua, cũng không xoá chuỗi;
     * - chuỗi về 0 khi thắng bất kỳ màn nào ('win'), hoặc khi vào chơi một màn khác ('start' — Horus.levelStart);
     * - lần thua thứ failStreak (2) liên tiếp ở màn > failFrom (16): ghi mốc failArm = giờ lúc đó, trừ khi đã có mốc sau quảng cáo xen giữa gần nhất (mốc cũ, sớm hơn, giữ nguyên); thua lần 3, 4… không đặt lại;
     * - thua không bao giờ hiện quảng cáo; lần thắng sau: interRule. Quảng cáo xen giữa hiện → failArm = 0 (interLevelEnd).
     * Lưu trong Save.data.ads (failLv, failN, failArm), cạnh trạng thái nhịp của SDK. true = vừa ghi mốc. */
    failNote(st, A, n, result, now) {
      if (!st) return false;
      if (result === 'win' || (result === 'start' && st.failLv !== n)) {
        st.failN = 0;
        st.failLv = 0;
        return false;
      }
      if (result !== 'fail') return false; // ('quit', 'start' cùng màn: giữ chuỗi)
      if (st.failLv !== n) {
        st.failLv = n;
        st.failN = 0;
      }
      st.failN = (st.failN || 0) + 1;
      if (st.failN === A.failStreak && n > A.failFrom && !((st.failArm || 0) > (st.lastInter || 0))) {
        st.failArm = now;
        return true;
      }
      return false;
    },
    /* v0.9.181 đợt monet (D550) mô phỏng bằng luật thật (interRule + failNote + Tutorial.levels()): một phiên liền từ màn 1, mỗi lần chơi (thắng hay thua) mất o.sec giây, không xem ×2, không mua No Ads,
     * quảng cáo luôn sẵn sàng, thời gian xem quảng cáo o.adSec (mặc định 0). o.fails = { màn: số lần thua thật trước khi thắng }, mỗi lần thua mất o.failSec giây (mặc định o.sec).
     * Trả về { first, levels: các màn thắng có quảng cáo, rows: [{ lv, t, due, why, rule, since: giây từ quảng cáo trước }] } */
    interSim(o) {
      const A = BR.CONFIG.ads;
      const opt = o || {};
      const sec = opt.sec || 60;
      const fails = opt.fails || {};
      const st = {};
      const tut = BR.Tutorial ? BR.Tutorial.levels() : [];
      const T0 = 1e12;
      const out = { first: 0, levels: [], rows: [] };
      let t = 0;
      for (let lv = 1; lv <= (opt.upTo || 40); lv++) {
        this.failNote(st, A, lv, 'start', T0 + t * 1000);
        for (let k = 0; k < (fails[lv] || 0); k++) {
          t += opt.failSec || sec;
          this.failNote(st, A, lv, 'fail', T0 + t * 1000);
        }
        t += sec;
        const now = T0 + t * 1000;
        this.failNote(st, A, lv, 'win', now);
        const nextLv = (lv % BR.LEVEL_COUNT) + 1;
        const r = this.interRule(st, A, { now, lv, noAds: false, x3: false, sinceStart: t, block: tut.indexOf(nextLv) >= 0 });
        out.rows.push({ lv, t, due: r.due, why: r.why, rule: r.rule, since: st.lastInter ? Math.round((now - st.lastInter) / 1000) : null });
        if (r.due) {
          SDK.monetize.noteInter(st, lv, now);
          st.failArm = 0;
          out.levels.push(lv);
          if (!out.first) out.first = lv;
          t += opt.adSec || 0;
        }
      }
      return out;
    },
    // Tới lượt tự mở bảng No Ads (gọi ngay sau một quảng cáo xen giữa): true = đã ghi là hiện, người gọi mở bảng
    noAdsOfferDue(now) {
      if (!(BR.CONFIG.noAdsOffer && BR.CONFIG.noAdsOffer.on)) return false; // [BR playtest] bảng No Ads tự mở: tắt (CONFIG.noAdsOffer.on = 0)
      const d = BR.Save.data;
      const st = SDK.monetize.offerState(d);
      const ctx = { now, runs: d.wins, day: SDK.liveops.dayKey(now), dayNo: SDK.liveops.dayIndex(d.meta, now) + 1, interToday: d.interDay ? d.interDay.n : 0, noAds: !!d.noAds };
      const hit = SDK.monetize.due(st, [NOADS_OFFER], BR.CONFIG.noAdsOffer, ctx);
      if (!hit) return false;
      SDK.monetize.shown(st, NOADS_OFFER, BR.CONFIG.noAdsOffer, ctx);
      BR.Save.save();
      this.log('offer_show', { id: 'no_ads', why: hit.trigger, day: ctx.dayNo });
      if (BR.Offers) BR.Offers.session++; // (v0.9.112 tính vào giới hạn pop-up tự bật mỗi lần mở game — js/offers.js)
      return true;
    },

    /* Trang bị tắt dưới quảng cáo (ads.lost), hoặc cả app bị hệ thống tắt 5 giây – 10 phút sau lúc quảng cáo bắt đầu: trả thưởng đúng một lần */
    recoverAds() {
      const d = BR.Save.data;
      const pend = d.adPend;
      const lost = (P.ads.lost || []).map((x) => x.pl).filter((pl) => pl !== 'rv_backup'); // (đợt monet D553: quảng cáo dự phòng trả theo adPend.pl, không theo tên placement của nó)
      const sdkLost = lost.length > 0;
      delete d.adPend;
      const killed = pend && (P.device.exits || []).some((e) => ['low_memory', 'signaled', 'excessive_resource'].indexOf(e.reason) >= 0 && e.at - pend.t >= 5000 && e.at - pend.t <= 600000);
      if (killed && lost.indexOf(pend.pl) < 0) lost.push(pend.pl);
      for (const pl of lost) {
        if (pl === 'win_coins_x3') {
          const c = pend && pend.pl === pl ? pend.coins : BR.CONFIG.coinsPerWin * 2;
          d.coins += c;
          this.earn(c, 'ad');
        } else if (pl === 'extra_life') BR.Lives.gain(d, 1, Date.now());
        else d.adCredit[pl] = 1;
        this.log('ad_reward_recovered', { pl });
      }
      BR.Save.save();
      if (sdkLost) P.ads.lostDone();
    },

    price(pack) {
      return (P && P.iap.price(pack.sku)) || pack.label;
    },

    /* v0.9.180 đợt 14 (W21, D515; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — máy thật TCL T442M, lỗi 2: bấm BUY $1.99 / $29.99 ở Shop,
     * BUY $9.99 ở bảng No Ads không hiện hộp Google Play, không một câu báo nào, bấm nhiều lần trong vài phút vẫn im lặng). Đường im lặng (đọc horus-sdk.js 0.38.20):
     * - P.iap.buy chờ app trả lời tới 10 phút (cầu nối m("iap.buy", …, 6e5): hết giờ mới ra 'error') — suốt lúc đó buying = true nên mọi lần bấm sau return im lặng. SDK không chặn hai lệnh mua
     *   chồng nhau (quảng cáo thì có 'busy'), app làm gì với lệnh thứ hai thì không đọc được (code app không có ở đây) → game tự giữ một lệnh một lúc;
     * - 'cancel' về ngay khi hộp mua chưa kịp mở (store lỗi trước khi mở hộp): im lặng; 'owned' mà collect không giao được đơn nào: im lặng.
     * Hộp mua của Play là activity trong suốt: không chắc app báo 'pause' khi nó mở → không dựa vào 'pause'. Mọi dấu hiệu máy rời / về game (pause, resume, sheet, blur, focus, visibilitychange —
     * buyWatch) chỉ dùng để IM LẶNG hơn, không bao giờ để báo lỗi. Chạm tới được nút trong game = không có hộp mua nào đang che game.
     * - buyMs.note: chưa có hồi âm, máy chưa rời game → "Loading" (câu trung tính: hộp mua có mở thì câu này cũng không sai); store trả lời thì tắt ngay.
     * - 'cancel' về sớm hơn buyMs.fast mà máy chưa rời game: hộp mua chưa thể hiện kịp để người chơi huỷ → "Purchase failed, please try again". Huỷ thật (hộp đã hiện) vẫn im lặng như chuẩn store.
     * - bấm mua lúc lệnh trước còn chờ: không gọi store lần hai. Store im chưa tới buyMs.stuck (tính từ lúc bấm / lần cuối máy rời - về game) → "Loading"; quá → "Purchase failed, please try again"
     *   và nhả khoá (bấm tiếp = lệnh mới). Lệnh bị bỏ trả lời muộn vẫn được xử lý: 'ok' giao một lần (grant theo token), lỗi không báo lần hai. Tối đa 1 lệnh bị bỏ còn chờ: lệnh mới cũng kẹt
     *   thì chỉ báo lỗi, giữ khoá tới khi một trong hai trả lời (không dồn nhiều lệnh mua cho app).
     * Trình duyệt (P.kind 'web': đơn giả của SDK, bảng mua thử CONFIG.webPaySheet): như cũ. Số liệu như cũ: iap_action lúc gọi store, iap_purchase Failed + reason = trạng thái store trả về. */
    buyMs: { note: 900, fast: 700, stuck: 15000 },
    buyCall: null, // lệnh đang giữ khoá, chờ store: { sku, t0, seen (lần cuối máy rời / về game), told (đã báo lỗi), hint (đang hiện "Loading"), stale, end, app }
    buyStale: null, // lệnh đã thôi chờ (bấm lại khi quá buyMs.stuck) mà store chưa trả lời

    async buy(pack) {
      if (this.buying) return this.buyBusy(); // (v0.9.180 đợt 14: trước return im lặng)
      if (P && P.kind !== 'web' && P.info.modules.indexOf('billing') < 0) { // (APK thử chưa có billing)
        BR.UI.toast('Purchases are coming soon', 1800);
        return;
      }
      this.buying = true;
      if (BR.Track) BR.Track.iapAction(pack.sku); // v0.9.180 đợt 8 tracking: người chơi bấm nút mua
      // v0.9.84 trình duyệt: SDK mua giả thành công ngay → bảng xác nhận mua thử trước (CONFIG.webPaySheet). Cancel = như huỷ ở store: không mua, gói lúc thua không mở ô
      if (P && P.kind === 'web' && BR.CONFIG.webPaySheet) {
        const go = await BR.UI.showPaySheet({ name: nameOf(pack), price: this.price(pack) });
        if (!go) {
          this.buying = false;
          if (this.failCont && this.failCont.sku === pack.sku) this.failCont = null;
          return;
        }
      }
      const call = this.buyOpen(pack.sku); // v0.9.180 đợt 14
      let r;
      try {
        r = await P.iap.buy(pack.sku);
      } catch (e) {
        r = { status: 'error' };
      }
      this.buyEnd(call); // (v0.9.180 đợt 14: nhả khoá nếu lệnh này còn giữ — trước: buying = false)
      // (v0.9.180 không mua được: bỏ lời hẹn hồi sinh của gói này — mua gói khác sau đó không hồi sinh nhầm)
      // (v0.9.180 đợt 14: lệnh đã bị bỏ thì lời hẹn của nó đã bỏ lúc đó — lời hẹn đang có là của lệnh mới, giữ)
      if (r.status !== 'ok' && !call.stale && this.failCont && this.failCont.sku === pack.sku) this.failCont = null;
      // (v0.9.180 đợt 14: lệnh bị bỏ trả lời muộn lúc lệnh mới đang chờ — hộp mua của lệnh mới có thể đang mở: không câu báo nào)
      const quiet = call.stale && this.buying;
      if (r.status === 'ok') this.grant(r);
      else if (r.status === 'pending') {
        if (!quiet) BR.UI.toast('Your purchase is pending', 2000);
      } else if (r.status === 'owned') this.buyOwned(call);
      else if (!call.told && !quiet && (r.status !== 'cancel' || this.buyNoSheet(call))) BR.UI.toast('Purchase failed, please try again', 2000);
      // v0.9.180 đợt 8 tracking: mua không thành (huỷ / lỗi / đơn không hợp lệ) → iap_purchase Failed (đơn pending / owned: không log)
      if (r.status === 'cancel' || r.status === 'error' || r.status === 'invalid') BR.Track && BR.Track.iapPurchase(pack, { status: 'Failed', reason: r.status });
    },
    // v0.9.180 đợt 14: ghi lệnh mua vừa gửi store; trong app hẹn câu "Loading" (buyNote)
    buyOpen(sku) {
      this.buyWatch();
      const call = { sku, t0: Date.now(), seen: 0, told: false, hint: false, stale: false, end: false, app: !!P && P.kind !== 'web' };
      this.buyCall = call;
      if (call.app) call.timer = setTimeout(() => this.buyNote(call), this.buyMs.note);
      return call;
    },
    // v0.9.180 đợt 14: store đã trả lời lệnh call — tắt "Loading"; nhả khoá nếu lệnh này còn giữ (lệnh đã bị bỏ: khoá nhả từ trước, có thể đang là khoá của lệnh mới)
    buyEnd(call) {
      call.end = true;
      call.ms = Date.now() - call.t0;
      clearTimeout(call.timer);
      if (call.hint && BR.UI.tipOn) BR.UI.dropTip();
      if (call === this.buyStale) this.buyStale = null;
      if (call === this.buyCall) {
        this.buyCall = null;
        this.buying = false;
      }
    },
    // v0.9.180 đợt 14: buyMs.note sau khi bấm chưa có hồi âm, máy chưa rời game (không dấu hiệu hộp mua) → "Loading"
    buyNote(call) {
      if (call.end || call !== this.buyCall || call.seen || this.paused || document.hidden) return;
      call.hint = true;
      BR.UI.toast('Loading', 1600, true); // (tip = true: store trả lời thì tắt ngay — buyEnd › UI.dropTip)
    },
    // v0.9.180 đợt 14: 'cancel' về sớm hơn buyMs.fast, máy chưa rời game lần nào — hộp mua chưa thể hiện kịp để người chơi huỷ (store lỗi trước khi mở hộp). Chỉ trong app
    buyNoSheet(call) {
      return call.app && !call.seen && call.ms < this.buyMs.fast;
    },
    // v0.9.180 đợt 14: bấm mua lúc lệnh trước còn chờ store — chạm tới được nút = không hộp mua nào đang che game; không gọi store lần hai
    buyBusy() {
      const c = this.buyCall;
      if (!c || !c.app) return; // (trình duyệt: bảng mua thử đang mở / đơn giả 0,7 giây — như cũ)
      if (Date.now() - Math.max(c.t0, c.seen) < this.buyMs.stuck) {
        c.hint = true;
        BR.UI.toast('Loading', 1600, true);
        return;
      }
      // store im quá buyMs.stuck: thôi chờ lệnh này, nhả khoá (store trả lời muộn vẫn xử lý ở buy); đã có một lệnh bị bỏ còn chờ thì chỉ báo, giữ khoá
      c.told = true;
      if (!this.buyStale) {
        clearTimeout(c.timer);
        c.hint = false; // (câu lỗi đã thay "Loading"; lệnh này trả lời muộn không được tắt "Loading" của lệnh mới)
        c.stale = true;
        this.buyStale = c;
        this.buyCall = null;
        this.buying = false;
        if (this.failCont && this.failCont.sku === c.sku) this.failCont = null; // (như không mua được — dòng v0.9.180 trong buy)
      }
      BR.UI.toast('Purchase failed, please try again', 2000);
    },
    // v0.9.180 đợt 14: store báo đã sở hữu gói → giao đơn còn nợ (collect); không giao được đơn nào thì báo (trước: im lặng). Đơn của gói đang chờ thanh toán: "Your purchase is pending"
    async buyOwned(call) {
      const had = BR.Save.data.buys.length;
      const list = await this.collect();
      // (pending() của app chờ tới 15 giây: người chơi đã bấm mua lệnh mới — buying — thì hộp mua của lệnh đó có thể đang mở: không câu báo nào)
      if (!call.app || call.told || this.buying || BR.Save.data.buys.length > had) return;
      BR.UI.toast(list.some((p) => p.sku === call.sku && p.state === 'pending') ? 'Your purchase is pending' : 'Purchase failed, please try again', 2000);
    },
    // v0.9.180 đợt 14: dấu hiệu máy rời / về game trong lúc chờ store (hộp mua mở / đóng thường gây ra ít nhất một cái — không chắc cái nào) → buyCall.seen; chỉ dùng để im lặng hơn
    buyWatch() {
      if (this.buyWatched) return;
      this.buyWatched = true;
      const mark = () => {
        if (this.buyCall) this.buyCall.seen = Date.now();
      };
      window.addEventListener('blur', mark);
      window.addEventListener('focus', mark);
      document.addEventListener('visibilitychange', mark);
      if (P) for (const ev of ['pause', 'resume', 'sheet']) P.on(ev, mark);
    },

    // Đơn đã trả tiền: cộng coin, lưu ngay, rồi mới báo store. Mỗi token giao một lần ('invalid' là đơn giả: buy không gọi tới đây)
    grant(p) {
      const d = BR.Save.data;
      const no = noAdsOf(p.sku); // (v0.9.96: No Ads Pack hoặc Remove Ads)
      // v0.9.68 đơn thử của Dev Settings (devBuy, mã 'dev-…'): giao hàng y như đơn thật, nhưng không báo store, không analytics, không đẩy cloud
      const dev = typeof p.token === 'string' && p.token.indexOf('dev-') === 0;
      const finish = (o) => {
        if (!dev) P.iap.finish(o);
      };
      const sync = () => {
        if (!dev && P.cloud && P.cloud.enabled) P.cloud.sync();
      };
      const earn = (n) => {
        if (!dev) this.earn(n, 'iap', p.sku); // (v0.9.180 đợt 8 tracking: sku làm placement_detail)
      };
      const track = (item) => {
        if (!dev && BR.Track) BR.Track.purchased(item, p.orderId); // v0.9.180 đợt 8 tracking: iap_purchase Confirmed + booster_earn của gói (đơn dev không log)
      };
      if (no) { // v0.9.56 gói No Ads: mua một lần. v0.9.96 cả gói Remove Ads (không quà)
        if (!d.buys.some((b) => b.token === p.token)) {
          const from = d.coins;
          d.noAds = true;
          this.bundleGift(d, no); // v0.9.62 quà kèm gói
          d.buys.push({ sku: p.sku, token: p.token, t: Date.now() });
          SDK.monetize.bought(SDK.monetize.offerState(d), NOADS_OFFER, { now: Date.now() }); // (bảng No Ads tự mở thôi hiện)
          BR.Save.save();
          P.save.flush();
          sync();
          earn(no.coins || 0);
          track(no);
          BR.UI.setCoins(d.coins);
          if (BR.Game.state) BR.Game.refreshHud();
          BR.Audio.reward(1);
          // v0.9.82 bảng mua thành công (UI.showPurchase) thay câu báo nhỏ: quà coin + mỗi booster, huy hiệu No Ads; đóng bảng thì coin bay vào thanh coin
          // (v0.9.96 Remove Ads: kh\u00f4ng coin \u2192 b\u1ea3ng ch\u1ec9 c\u00f3 huy hi\u1ec7u No Ads)
          BR.UI.showPurchase({ name: no === BR.CONFIG.noAds ? 'the No\u00a0Ads Pack' : 'Remove\u00a0Ads', coins: no.coins || 0, from, boosters: no.boosters || 0, noAds: true });
          BR.UI.refreshPrices();
        }
        finish({ sku: p.sku, token: p.token, orderId: p.orderId, consumable: false, usd: no.usd });
        return;
      }
      const bundle = bundleOf(p.sku);
      if (bundle) { // v0.9.62 bundle / gói khởi đầu / gói lúc thua: coin + booster; gói khởi đầu mua một lần; gói lúc thua mở luôn ô 5 nếu ván còn đang chờ (failCont)
        if (!d.buys.some((b) => b.token === p.token)) {
          const from = d.coins;
          this.bundleGift(d, bundle);
          if (bundle.once) d.starter = Object.assign(d.starter || {}, { bought: Date.now() });
          // (v0.9.102 Special Revive Offer mua xong: thôi mời tới hôm sau — failOfferLeft)
          if (bundle === BR.CONFIG.failOffer) d.failOffer = Object.assign(d.failOffer || {}, { bought: Date.now() });
          d.buys.push({ sku: p.sku, token: p.token, t: Date.now() });
          BR.Save.save();
          P.save.flush();
          sync();
          earn(bundle.coins);
          track(bundle);
          BR.UI.setCoins(d.coins);
          if (BR.Game.state) BR.Game.refreshHud();
          BR.Audio.reward(1);
          BR.UI.refreshLives();
          // v0.9.180 gói mua ở băng chuyền bảng thua (Special Revive Offer, Mini Pack — buyRevive): hồi sinh luôn ("Free Play On"), đúng gói đã hẹn
          const cont = this.failCont && this.failCont.sku === p.sku ? this.failCont.cont : null;
          if (cont) this.failCont = null;
          // v0.9.82 bảng mua thành công: gói lúc thua mở ô (ván còn chờ) → thêm ô "+1" trong hàng quà (v0.9.102 tên = CONFIG.failOffer.title: "the Special Revive Offer")
          BR.UI.showPurchase({ name: 'the ' + bundle.title.replace(/ /g, '\u00a0'), coins: bundle.coins, from, boosters: bundle.boosters || 0, infMin: bundle.infMin || 0, slot: !!cont });
          if (cont) cont();
          if (BR.UI.shopOn) BR.UI.showCoinShop();
        }
        finish({ sku: p.sku, token: p.token, orderId: p.orderId, consumable: true, usd: bundle.usd });
        return;
      }
      const pack = packOf(p.sku);
      if (!pack) return;
      if (!d.buys.some((b) => b.token === p.token)) {
        const from = d.coins;
        d.coins += pack.coins;
        d.buys.push({ sku: p.sku, token: p.token, t: Date.now() });
        BR.Save.save();
        P.save.flush();
        sync();
        earn(pack.coins);
        track(pack);
        BR.UI.setCoins(d.coins);
        BR.Audio.reward(1);
        BR.UI.showPurchase({ name: pack.coins.toLocaleString('en-US') + '\u00a0Coins', coins: pack.coins, from }); // (v0.9.82: trước câu báo nhỏ "+N coins")
      }
      finish({ sku: p.sku, token: p.token, orderId: p.orderId, consumable: true, usd: pack.usd });
    },

    /* v0.9.68 (người chơi: "Thêm setting mua gói, thu hồi gói mua vào tool dev để tôi thử nghiệm"): Dev Settings › Thử mua / thu hồi gói (main.js › showDevShop).
     * devBuy: đơn thử mã 'dev-…' giao qua grant — đúng luật giao hàng của game (coin, booster, No Ads, gói khởi đầu…) — không qua store (an toàn cả trong APK có billing thật). */
    devBuy(sku) {
      this.grant({ sku, token: 'dev-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), orderId: 'dev', test: true });
    },
    /* v0.9.180 đợt 12 (người chơi: "Tôi check trên bản online cả trong shop lẫn bảng fail offer cũng có gói starter đâu?"): Dev Settings › Thử mua / thu hồi gói › "Mở lại 48 giờ" — mở lại khung
     * 48 giờ của gói khởi đầu. Bản lưu đã qua khung cũ (khung mở ở lần thắng thứ fromWins / lần vào shop đầu sau đó, 48 giờ là hết) hoặc chưa đủ fromWins lần thắng thật (nhảy màn bằng công cụ)
     * thì shop không còn thẻ — trước chỉ "Thu hồi" được khi đã mua. Chưa đủ lần thắng → đặt bằng fromWins (chỉ công cụ Dev). Đã mua → false (dùng Thu hồi: devRevoke cũng mở lại 48 giờ). */
    /* v0.9.180 đợt 12 (người chơi: "Chỉ cho starter pack vào shop. K đếm ngược nữa" — CONFIG.bundles starter hours: 0): gói không còn khung giờ → nút Dev thành "Đủ 15 lần thắng": chỉ đặt
     * số lần thắng = fromWins khi chưa đủ (đủ rồi thì thẻ đã ở Shop — nút mờ). hours > 0: thêm mở lại khung giờ như trước. */
    devStarterOpen() {
      const d = BR.Save.data;
      const b = BR.CONFIG.bundles.find((x) => x.once);
      if (!b || (d.starter && d.starter.bought)) return false;
      if ((d.wins || 0) < b.fromWins) d.wins = b.fromWins;
      if (b.hours > 0) d.starter = { at: Date.now() };
      BR.Save.save();
      return true;
    },
    /* devRevoke: thu hồi đơn mới nhất của sku như store hoàn tiền — gỡ đúng phần đã giao: coin, booster (không xuống dưới 0), No Ads (cả trạng thái offer của SDK: bảng No Ads lại tự mở được),
     * gói khởi đầu (mở lại, đồng hồ 48 giờ tính từ lúc thu hồi), xoá đơn khỏi buys. false = không có đơn của sku. (Gói lúc thua: ô 5 đã mở trong ván thì giữ.) */
    devRevoke(sku) {
      const d = BR.Save.data;
      let k = -1;
      for (let i = d.buys.length - 1; i >= 0 && k < 0; i--) if (d.buys[i].sku === sku) k = i;
      if (k < 0) return false;
      d.buys.splice(k, 1);
      const take = (item) => {
        d.coins = Math.max(0, (d.coins || 0) - (item.coins || 0));
        for (const key of Object.keys(BR.CONFIG.startBoosters)) d.boosters[key] = Math.max(0, (d.boosters[key] || 0) - (item.boosters || 0));
      };
      const no = noAdsOf(sku);
      const bundle = bundleOf(sku);
      if (no) {
        take(no);
        // (v0.9.96: còn đơn của gói tắt quảng cáo kia thì giữ tắt quảng cáo)
        if (!d.buys.some((b) => noAdsOf(b.sku))) {
          d.noAds = false;
          const o = d.offers && d.offers.o && d.offers.o[NOADS_OFFER.id];
          if (o) {
            o.bought = 0;
            o.boughtAt = 0;
          }
        }
      } else if (bundle) {
        take(bundle);
        if (bundle.infMin && d.livesInf) d.livesInf = Math.max(0, d.livesInf - bundle.infMin * 60000); // (v0.9.70 trừ đúng phần vô hạn tim của gói)
        if (bundle.once) d.starter = { at: Date.now() };
      } else {
        const pack = packOf(sku);
        if (pack) take({ coins: pack.coins });
      }
      BR.Save.save();
      if (P) P.save.flush();
      BR.UI.setCoins(d.coins);
      if (BR.Game.state) BR.Game.refreshHud();
      BR.UI.refreshPrices();
      return true;
    },

    // (v0.9.62 quà kèm gói No Ads = bundleGift(s, CONFIG.noAds); v0.9.96 gọi thẳng bundleGift với gói tắt quảng cáo vừa mua — Remove Ads không quà — bỏ hàm noAdsGift)
    // v0.9.70 chữ thời lượng vô hạn tim (thẻ gói, câu báo): 30 → 30m, 60 → 1h, 90 → 1h30m
    infText(min) {
      const h = Math.floor(min / 60);
      const m = min % 60;
      return (h ? h + 'h' : '') + (m ? m + 'm' : '');
    },
    // v0.9.62 cộng một gói vào bản lưu s: item.coins coin + mỗi booster item.boosters lượt. v0.9.70 + item.infMin phút vô hạn tim (js/lives.js › addInf)
    bundleGift(s, item) {
      s.coins = (s.coins || 0) + (item.coins || 0);
      s.boosters = s.boosters || {};
      for (const k of Object.keys(BR.CONFIG.startBoosters)) s.boosters[k] = (s.boosters[k] || 0) + (item.boosters || 0);
      if (item.infMin) BR.Lives.addInf(s, item.infMin, Date.now());
    },
    // v0.9.62 gói khởi đầu (CONFIG.bundles, once; người chơi duyệt đề xuất "mở 48 giờ sau khi thắng màn 15"): còn mở bao lâu (ms, 0 = không hiện): thắng đủ fromWins lần, chưa mua, trong hours giờ
    // tính từ lần thắng thứ fromWins (levelEnd gọi ngay lúc thắng; bản lưu đã quá fromWins lần thắng từ trước: tính từ lần gọi đầu)
    /* v0.9.180 đợt 12 (người chơi: "Chỉ cho starter pack vào shop. K đếm ngược nữa"): gói có hours: 0 (không > 0) = không giới hạn giờ — hiện = thắng đủ fromWins lần && chưa mua → trả Infinity
     * (mọi chỗ gọi chỉ so > 0 / <= 0; đồng hồ không dựng — js/ui.js › showCoinShop, Packs.starter), không ghi starter.at; bản lưu cũ có starter.at đã hết 48 giờ: thẻ hiện lại.
     * hours > 0: luật cũ y nguyên bên dưới (khung giờ tính từ lần gọi đầu sau khi đủ lần thắng). */
    starterLeft(now) {
      const d = BR.Save.data;
      const b = BR.CONFIG.bundles.find((x) => x.once);
      if (!b || (d.wins || 0) < b.fromWins || (d.starter && d.starter.bought)) return 0;
      if (!(b.hours > 0)) return Infinity;
      d.starter = d.starter || {};
      if (!d.starter.at) {
        d.starter.at = now;
        BR.Save.save();
      }
      return Math.max(0, d.starter.at + b.hours * 3600000 - now);
    },
    /* v0.9.102 gói Special Revive Offer (CONFIG.failOffer; trước: failOfferDue — mời tối đa perDay lần mỗi ngày): còn mở bao lâu (ms, 0 = không hiện). Khung `mins` phút mở ở lần đầu gặp bảng
     * Out of space trong ngày (show), tối đa perDay khung mỗi ngày; đang mở thì bảng Out of space nào cũng hiện thẻ + đồng hồ; mua xong (grant ghi bought) thôi tới hôm sau.
     * show = bảng vừa mở: mở khung nếu cần, ghi một lần mời (offer_show) */
    failOfferLeft(now, show) {
      const d = BR.Save.data;
      const F = BR.CONFIG.failOffer;
      const day = SDK ? SDK.liveops.dayKey(now) : new Date(now).toDateString();
      if (!d.failOffer || d.failOffer.day !== day) d.failOffer = { day, n: 0 };
      const o = d.failOffer;
      if (o.bought && !BR.CONFIG.brParity) return 0; // [BR playtest] End Game Offer: không giới hạn lần mua (usage_limit −1)
      let left = o.at ? o.at + F.mins * 60000 - now : 0;
      if (left <= 0 && show && o.n < F.perDay) {
        o.n++;
        o.at = now;
        left = F.mins * 60000;
      }
      if (left > 0 && show) {
        BR.Save.save();
        this.log('offer_show', { id: 'fail_offer' });
      }
      return Math.max(0, left);
    },
    // v0.9.112 mã ngày (đổi ngày theo SDK liveops, như failOfferLeft) — đếm lượt pop-up bán gói mỗi ngày (js/offers.js)
    dayKey(now) {
      return SDK ? SDK.liveops.dayKey(now) : new Date(now).toDateString();
    },
    // v0.9.62 bấm gói lúc thua: mua qua store; mua xong (grant) gọi cont = mở ô 5, chơi tiếp
    buyFailOffer(cont) {
      this.buyRevive(BR.CONFIG.failOffer, cont);
    },
    // v0.9.180 mọi gói ở băng chuyền bảng Out of space ("Free Play On"): mua xong gọi cont (hồi sinh); lời hẹn gắn với đúng gói (sku), huỷ / lỗi thì bỏ
    buyRevive(pack, cont) {
      if (!this.buying) this.failCont = { sku: pack.sku, cont }; // (v0.9.180 đợt 14: bấm lúc lệnh trước còn chờ store — buyBusy, không mua gì — không đổi lời hẹn của lệnh đó)
      this.buy(pack);
    },

    async collect() {
      const list = await P.iap.pending();
      for (const p of list) if (p.state !== 'pending') this.grant(p);
      return list; // (v0.9.180 đợt 14: buyOwned xem đơn của gói còn chờ thanh toán không)
    },

    // Nút Restore purchases
    async restore() {
      const had = BR.Save.data.buys.length;
      if (P && P.iap.restorable) {
        await P.iap.restore();
        await this.collect();
      }
      if (BR.Save.data.buys.length === had) BR.UI.toast('No purchases to restore', 1800);
    },

    // v0.9.56 nút Rate Us (Settings ở màn hình chính): hộp đánh giá của chính store (module review của app). Trình duyệt, app chưa bật module: báo sắp có. Không thưởng, không hỏi lại "đã đánh giá chưa" (luật store)
    // (v0.9.62 Settings đổi nút này thành Privacy; hàm giữ lại cho chỗ mời đánh giá sau này)
    async rate() {
      if (P && P.info.modules.indexOf('review') >= 0) {
        try {
          await P.review();
        } catch (e) { /* store không mở được hộp: không làm gì */ }
      } else BR.UI.toast('Rating is coming soon', 1600);
    },

    /* v0.9.62 nút Privacy ở Settings màn hình chính (người chơi: "đổi "Rate us" -> "Privacy""). Luật SDK: Settings luôn có link Privacy Policy cho mọi người chơi (link https thường, trình duyệt của máy mở,
     * game không rời trang); vùng GDPR (ads.hasPrivacy) thêm Privacy Settings = ads.privacy() (bảng đồng ý của MAX). Link = CONFIG.privacyUrl, chưa có thì báo sắp có. */
    privacy() {
      const url = BR.CONFIG.privacyUrl;
      const policy = () => {
        if (!url) {
          BR.UI.toast('Privacy policy is coming soon', 1800);
          return;
        }
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.click();
      };
      if (P && P.ads.hasPrivacy) BR.UI.showChoice('Privacy', [['Privacy Policy', policy], ['Privacy Settings', () => P.ads.privacy()]]);
      else policy();
    },

    // Nút Help (v0.9.56; trước là Support) ở Settings: email hỗ trợ
    async contact() {
      const r = P ? await P.support.contact({ to: SUPPORT }) : { ok: false };
      if (!r.ok) BR.UI.toast(r.reason === 'offline' ? 'Connect to the internet to contact support' : 'Could not open email', 2000);
    },

    /* v0.9.180 (người chơi: "UI setting thì đổi lại "save progress" thành dạng nút"): nút SAVE PROGRESS ở Settings — lưu ngay trên máy (Save.save → bản dự phòng trong app, mirror) và, khi app
     * có cloud save, đẩy bản lưu lên server ngay (cloud.sync — không chờ uploadDelay 2 phút). Báo: "Progress saved!" · chưa có mạng: "Saved on this device - it uploads when you're online" ·
     * trình duyệt / app không có cloud save: "Progress saved on this device". Đang xung đột bản lưu (conflict: chờ người chơi chọn ở bảng cloud) thì chỉ lưu máy. */
    // v0.9.180 đợt 10: quiet = nút SAVE PROGRESS trong màn chơi (Game.saveProgress đã lưu ván dở) — lưu + đẩy cloud như cũ, không toast (nút tự đổi sang PROGRESS SAVED)
    async saveProgress(quiet) {
      const toast = (t) => (quiet ? null : BR.UI.toast(t, 1800));
      BR.Save.save();
      this.flush();
      const C = P && P.cloud;
      if (!C || !C.enabled) return toast('Progress saved on this device');
      let st = null;
      try {
        st = await C.status();
      } catch (e) {
        st = null;
      }
      if (st && st.state === 'conflict') {
        this.cloudConflict(st, 'play'); // v0.9.181 đợt 16 (D531): xung đột chưa quyết → quyết luôn (cloudDecide); lần này vẫn chỉ báo lưu máy
        return toast('Progress saved on this device');
      }
      try {
        C.sync();
      } catch (e) {
        /* bỏ qua: bản lưu vẫn lên sau (uploadDelay) */
      }
      toast(st && st.state === 'offline' ? "Saved on this device - it uploads when you're online" : 'Progress saved!');
    },

    mirror(json) {
      if (P) P.save.mirror(json);
    },
    flush() {
      if (P) P.save.flush();
    },

    log(name, params) {
      if (P) P.an.log(name, params); // (v0.9.181 đợt monet D550: bỏ tham số ab_inter của A/B D525)
      if (BR.GameLog) BR.GameLog.event(name, params); // Game Log (js/game-log.js, bản build có bật gameLog): ghi sau hàm gốc, tự bọc try/catch
    },
    // v0.9.180 đợt 8 tracking: earn / spend gửi event theo sheet Data (name, value, reason, placement, placement_detail, balance — BR.Track.earn / spend, đồng thời cập nhật coin_balance); thay lời gọi an.earn / an.spend kiểu Firebase (cùng tên event, khác tham số — không để chạy song song)
    // detail = placement_detail nếu nơi gọi biết (sku gói, trang Bộ sưu tập)
    earn(value, source, detail) {
      if (!P) return;
      if (BR.Track) BR.Track.earn(value, source, detail);
    },
    spend(value, item) {
      if (!P) return;
      if (BR.Track) BR.Track.spend(value, item);
    },
    // v0.9.180 đợt 8 tracking: cầu nối user property / số dư cho BR.Track (game không gọi thẳng HorusSDK)
    balance(name, amount) {
      if (P) P.an.balance(name, amount);
    },
    user(props) {
      if (P) P.an.user(props);
    },
    userId(id) {
      if (P && typeof P.an.userId === 'function') P.an.userId(id);
    },
    // Đổi màn hình: 'menu' | 'play' cho Android Game State + báo crash
    screen(mode, level) {
      if (!P) return;
      P.gameState(mode);
      P.crashKeys({ screen: mode, level: level || 0 });
    },
    /* ---------- v0.9.181 đợt 16 (D526, người chơi: "đổi luôn bây giờ đi, để tích hợp remote config update level online"): LEVEL ONLINE (HorusSDK.levels, SDK README mục 8, AGENTS luật 15) ----------
     * Cổng duy nhất tới HorusSDK.levels. Định dạng file + kiểm tra: js/level-json.js (BR.LevelJson); hợp đồng ../review-v0.9.181/wave16/level-format.md.
     * - levelsBoot (Horus.start, sau SDK.start): Remote Config levels_on / levels_check (CONFIG.levelsOnline, một lời gọi applyConfig riêng) → createLevels({ app, format, count: số màn
     *   có sẵn, builtin: LevelJson.fromBuiltin, platform: cầu analytics (levelsPlatform), validate }) → levels.start() (bộ đã lưu trên máy, không chờ mạng). on 0: url '' + bộ nhớ tạm → chỉ màn có sẵn.
     * - levelsSync: bộ đang dùng là bộ online → đọc + kiểm (validate trong SDK) mọi màn ở nền, màn nào xong thì đè (LevelJson.setOverride → BR.getLevelDef); BR.LEVEL_COUNT = levels.count
     *   (bộ online dài / ngắn hơn; tiến độ lưu theo số màn, hết màn thì quay vòng như cũ). Một màn bị từ chối → SDK bỏ cả bộ (sự kiện 'change') → bỏ mọi màn đè, về màn có sẵn.
     * - levelPending / levelWait: Game.play chờ màn chưa đọc xong (tối đa waitMs) — không bao giờ chặn khung hình đầu.
     * - levelsApply: levels.apply() chỉ ở Home khi không có màn dở, hoặc lúc vừa thắng (giữa hai màn) — không bao giờ giữa màn.
     * - Analytics: có levels → level_start / level_end do SDK gửi (started / won / lost: level, level_name, level_set, level_hash, level_source, tries, success, time_s) + số của game (result, secs)
     *   (Horus.log) — không gửi thêm level_start / level_end riêng (không đếm đôi). Không có levels (trang không SDK…) → như cũ. */
    levelsBoot() {
      const C = BR.CONFIG.levelsOnline;
      const LJ = BR.LevelJson;
      if (!P || !SDK.levels || !SDK.levels.createLevels || !LJ || !C) return Promise.resolve();
      try {
        const T = { on: C.on, check: C.check }; // (chỉ 2 khoá này nhận Remote Config / ?levels=)
        SDK.monetize.applyConfig({ levels: T }, P.rc.values, new URLSearchParams(location.search));
        C.on = T.on;
        C.check = T.check;
      } catch (e) { /* giữ số mặc định */ }
      try {
        this.lv = SDK.levels.createLevels(Object.assign({
          app: P.kind === 'ios' && C.appIos ? C.appIos : C.app, // (đợt 16: trang admin có 2 app — Android com.horus.crystal.fill, iOS com.horusent.crystal.fill = ios.bundleId)
          format: LJ.FORMAT,
          count: LJ.builtinCount(),
          builtin: (n) => LJ.fromBuiltin(n),
          platform: this.levelsPlatform(),
          validate: (v, n) => LJ.validate(v, n) === true,
          auto: !!C.check && !!this.levelsServer(), // (không có server level — trình duyệt, app chưa có cloud save: không hẹn giờ hỏi server)
        }, C.on ? {} : { url: '', store: SDK.levels.memoryStore() }));
      } catch (e) {
        this.lv = null;
        return Promise.resolve();
      }
      const inst = this.lv;
      const sync = () => (this.lv === inst ? this.levelsSync() : null); // (chỉ khi bộ đó vẫn là bộ đang dùng)
      inst.on('change', sync);
      inst.on('ready', () => this.levelsHint()); // (bộ mới tải xong — lần mở sau SDK dùng nó ngay lúc start)
      this.lvBoot = inst.start().then(sync, sync);
      /* Chờ lúc mở app CHỈ khi phiên trước có bộ online (đang dùng hoặc đã tải chờ dùng — dấu localStorage 'cf_levels_hint', levelsHint): người mới / chỉ dùng màn có sẵn không chờ gì (sdk_init như cũ).
       * Quá bootWaitMs mà levels.start chưa xong (IndexedDB chậm / treo — vd. trang file://): tạm coi như bộ 0 (màn có sẵn, không màn nào phải chờ); start xong muộn thì levelsSync lại. */
      let hint = '';
      try {
        hint = localStorage.getItem('cf_levels_hint') || '';
      } catch (e) { /* bỏ qua */ }
      const cap = new Promise((r) => setTimeout(r, hint === '1' && C.on ? C.bootWaitMs || 0 : 0)).then(() => {
        if (!this.lvGot && this.lv) this.levelsSync();
      });
      return Promise.race([this.lvBoot.then(() => this.lvAll), cap]).catch(() => {});
    },
    // dấu cho lần mở sau: có bộ online đang dùng / chờ dùng → lúc mở app chờ đọc bộ (levelsBoot)
    levelsHint() {
      try {
        const i = this.lv && this.lv.info();
        localStorage.setItem('cf_levels_hint', i && (i.source === 'online' || i.pending) ? '1' : '0');
      } catch (e) { /* bỏ qua */ }
    },
    // server level của game = cloud save URL + /levels/v1 ('' khi không có — SDK.levels.levelsUrl)
    levelsServer() {
      try {
        return SDK.levels.levelsUrl ? SDK.levels.levelsUrl((P.cloud && P.cloud.url) || '') : '';
      } catch (e) {
        return '';
      }
    },
    // cầu cho SDK: thông tin app / Support ID / cloud URL như platform thật; analytics đi qua Horus.log như mọi event
    levelsPlatform() {
      const H = this;
      return {
        get kind() { return P.kind; },
        get info() { return P.info; },
        get support() { return P.support; },
        get cloud() { return P.cloud; },
        crashKeys: (o) => P.crashKeys && P.crashKeys(o),
        an: { user: (o) => P.an.user(o), log: (name, params) => H.log(name, params) },
      };
    },
    // bộ đang dùng đổi (mở app, apply, bộ bị bỏ): đọc lại mọi màn đè
    levelsSync() {
      const LJ = BR.LevelJson;
      const gen = (this.lvGen = (this.lvGen || 0) + 1);
      LJ.clearOverrides();
      this.lvGot = new Map();
      this.lvWaited = new Set();
      const info = this.lv.info();
      this.lvOnline = info.source === 'online';
      this.levelsHint();
      BR.LEVEL_COUNT = this.lvOnline ? Math.max(1, info.count) : LJ.builtinCount();
      if (!this.lvOnline) return (this.lvAll = Promise.resolve());
      this.lvAll = (async () => {
        for (let n = 1; n <= info.count && gen === this.lvGen; n++) await this.levelGet(n);
      })().catch(() => {});
      return this.lvAll;
    },
    // đọc màn n của bộ online (một lần mỗi bộ) → màn đè
    levelGet(n) {
      const LJ = BR.LevelJson;
      if (!this.lv || !this.lvOnline || LJ.locked(n)) return Promise.resolve();
      if (this.lvGot.has(n)) return this.lvGot.get(n);
      const gen = this.lvGen;
      const p = this.lv.get(n).then((v) => {
        if (gen !== this.lvGen || v == null) return;
        LJ.setOverride(n, LJ.toDef(v, n));
      }).catch(() => {});
      this.lvGot.set(n, p);
      return p;
    },
    // màn n cần chờ đọc từ bộ online? (Game.play) — mỗi màn chờ tối đa một lần
    levelPending(n) {
      const LJ = BR.LevelJson;
      if (!this.lv || !LJ || LJ.locked(n) || (this.lvWaited && this.lvWaited.has(n))) return false;
      if (!this.lvGot) return !!this.lvBoot; // (bộ đang dùng chưa biết: levels.start chưa xong)
      return this.lvOnline && n <= BR.LEVEL_COUNT && !LJ.override(n);
    },
    levelWait(n) {
      (this.lvWaited = this.lvWaited || new Set()).add(n);
      const ms = BR.CONFIG.levelsOnline.waitMs || 0;
      const read = this.lvGot ? this.levelGet(n) : (this.lvBoot || Promise.resolve()).then(() => this.levelGet(n));
      return Promise.race([read, new Promise((r) => setTimeout(r, ms))]).catch(() => {});
    },
    // dòng Level online của công cụ dev (LO-B): bộ đang dùng, bộ chờ, Support ID…
    levelsInfo() {
      const C = BR.CONFIG.levelsOnline || {};
      const i = this.lv ? this.lv.info() : null;
      return {
        on: !!C.on, check: !!C.check, active: !!this.lv, source: i ? i.source : 'app', set: i ? i.set : 0, count: BR.LEVEL_COUNT, format: i ? i.format : 0,
        pending: i ? i.pending : null, bad: i ? i.bad : [], checked: i ? i.checked : 0, uid: this.levelsUid(), resolved: BR.LevelJson ? BR.LevelJson.overrides() : 0,
      };
    },
    levelsUid() {
      try {
        return (P && P.support && P.support.id) || (this.lv ? this.lv.uid : '');
      } catch (e) {
        return '';
      }
    },
    levelsCheck() {
      return this.lv ? this.lv.check({ force: true }).catch(() => this.lv.info()) : Promise.resolve(null);
    },
    // dùng bộ mới đã tải (levels.apply → 'change' → levelsSync) — chỉ giữa hai màn (Game.onWin) / Home không có màn dở (main.js showStart) / công cụ dev; đang chơi dở (đã đi nước, ván lưu dở) → không
    levelsApply() {
      const g = BR.Game;
      if (!this.lv || (g && g.state && g.state.status === 'playing' && (g.state.moves > 0 || g.resumeIntro)) || (BR.Save.data && BR.Save.data.resume)) return Promise.resolve(false);
      const i = this.lv.info();
      if (i.pending == null || i.bad.indexOf(i.pending) >= 0) return Promise.resolve(false);
      return this.lv.apply().then(() => true, () => false);
    },

    levelStart(n) {
      if (this.lv) this.lv.started(n); // v0.9.181 đợt 16 (D526): level_start của SDK (level, level_set, level_hash, level_source, tries) thay level_start riêng
      else this.log('level_start', { level: n });
      if (BR.Save.data) this.failNote(BR.Save.data.ads, BR.CONFIG.ads, n, 'start', Date.now()); // v0.9.181 đợt monet (D550): vào màn khác → chuỗi thua về 0
      if (BR.Track) BR.Track.gameStart(n); // v0.9.180 đợt 8 tracking: game_start chạy song song level_start (giữ nguyên level_start)
      this.screen('play', n);
    },
    // result: 'win' | 'fail' | 'quit'. v0.9.60 đếm lần thắng cho luật quảng cáo xen giữa (Game.onWin lưu ngay sau đó)
    // v0.9.180 đợt 8 tracking: why = 'replay' khi Settings › Replay (game_end retry); giữ nguyên level_end
    levelEnd(n, result, ms, why) {
      if (BR.Track) BR.Track.gameEnd(result === 'win' ? 'win' : result === 'fail' ? 'lose' : why === 'replay' ? 'retry' : 'quit');
      // v0.9.181 đợt monet (D550) luật thua: đếm lần thua thật liên tiếp cùng màn, lần 2 ở màn > 16 ghi mốc failArm; thắng → chuỗi về 0; thoát màn (quit) không tính (failNote)
      if (this.failNote((BR.Save.data || {}).ads, BR.CONFIG.ads, n, result, Date.now()) || result === 'fail') BR.Save.save();
      if (result === 'win') {
        BR.Save.data.wins = (BR.Save.data.wins || 0) + 1;
        this.starterLeft(Date.now()); // (v0.9.62 lần thắng thứ fromWins: đồng hồ 48 giờ của gói khởi đầu bắt đầu chạy — v0.9.180 đợt 12 hours: 0: không có đồng hồ, lời gọi không ghi gì)
      }
      if (!P) return;
      const secs = Math.round((ms || 0) / 1000);
      // v0.9.181 đợt 16 (D526): level_end của SDK (success, time_s, tries, level_set, level_hash…) + số của game result / secs (cột dashboard cũ)
      if (this.lv) (result === 'win' ? this.lv.won(n, { result, secs }) : this.lv.lost(n, { result, secs }));
      else this.log('level_end', { level: n, result, secs });
      P.an.result(result === 'win');
    },
  };

  BR.Horus = Horus;
})();
