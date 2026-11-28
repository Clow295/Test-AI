/* v0.9.112 pop-up bán gói (người chơi gửi 4 ảnh UI gói IAP: "Tôi cung cấp các ảnh UI gói IAP để bạn set up phần pop up"). Chỗ bật = bảng đề xuất v0.9.102 (CONFIG.offers):
 * - (v0.9.160 người chơi: "bỏ starter pack" — trước: Starter Pack về Home khi gói khởi đầu đang mở, 1 lần / ngày)
 * - Venti Bundle: người đã từng mua gói, mở game (Home) — 1 lần mỗi 3 ngày.
 * - Mini Pack (có ∞ tim 1h): hết tim, đóng bảng mua tim mà vẫn hết tim — 2 lần / ngày; mua xong có tim thì vào màn luôn.
 * - Grand Bundle (mỗi booster ×3): vào màn Khó / Siêu khó (sau dải HARD) khi đã mở đủ 4 booster, hoặc bấm booster đã hết mà không đủ xu mua — 1 lần / ngày (chung 2 chỗ).
 * - v0.9.174 mở game (đã qua màn 6): Home + No Ads Pack (chưa mua No Ads) / Mini Pack — mỗi lần mở game, ngoài perSession (launch).
 * - v0.9.181 đợt 15 (D523): Starter Pack — về Home khi gói đang hiện trong Shop (BR.Horus.starterLeft > 0: thắng đủ fromWins lần, chưa mua), starter.perDay lần / ngày, trước Venti;
 *   bảng riêng UI.showStarter (ảnh mẫu gốc của người chơi, KHÔNG đồng hồ). Thẻ trong Shop không đổi.
 * - v0.9.181 đợt 15 (D520): Rate Us sau khi thắng màn (rateWin, CONFIG.rateUs) — cuối file.
 * Luật chung: không bật trước màn fromLevel (6 màn đầu), mỗi lần mở game tự bật tối đa perSession pop-up (tính cả bảng No Ads tự mở sau quảng cáo; không tính bảng thua),
 * không chồng lên bảng / shop / hướng dẫn đang mở, luôn có nút X. Đếm theo ngày trong bản lưu (Save.data.offers), sự kiện offer_show { id }. Bảng: UI.showOffer.
 * wave 21 (D562; người chơi: "tại sao gói lại hiện trong màn hình chơi như này, rà soát lại đảm bảo các UI pop up gói chỉ hiện ngoài màn hình chơi"): KHÔNG pop-up gói nào tự bật khi màn chơi đang hiện
 * (bàn chơi, bảng thắng / thua, giữa các màn) — Grand (dải HARD, bấm booster hết mà thiếu xu), Mini (đóng bảng mua tim vẫn hết tim), No Ads sau quảng cáo xen giữa đều ghi chờ (this.pend) rồi hiện
 * lúc về Home (home → showPend). Màn người chơi tự mở (shop coin từ dấu +, nút No Ads ở Home / Settings, thẻ trong Shop) không phải pop-up nên giữ nguyên. */
(function () {
  const BR = (window.BR = window.BR || {});

  const Offers = {
    session: 0, // pop-up đã tự bật trong lần mở game này
    pend: '', // v0.9.181 đợt 18 (D538): pop-up đến hạn lúc đang chơi, chờ về Home. wave 21 (D562): 'grand' | 'mini' | 'noads' (một chỗ chờ, bậc cao hơn đè bậc thấp — defer)

    // lượt đã bật hôm nay (đổi ngày thì đếm lại; venti = lúc bật Venti gần nhất, giữ qua ngày)
    st(now) {
      const d = BR.Save.data;
      const day = BR.Horus.dayKey(now);
      if (!d.offers || d.offers.day !== day) d.offers = { day, n: {}, venti: (d.offers && d.offers.venti) || 0 };
      return d.offers;
    },
    // không có bảng / shop / sổ / hướng dẫn / quảng cáo nào đang mở (Home thì được). v0.9.114: không đang chọn xe bằng booster (cảnh xem hàng xe, chọn màu Magnet), không đang kéo xe
    free() {
      const U = BR.UI;
      const tut = document.getElementById('tut');
      return U.overlay.classList.contains('hidden') && !U.shopOn && !U.collOn && !U.buyEl && !document.getElementById('ad-sim') && !(tut && !tut.classList.contains('hidden')) &&
        !(BR.QueueView && BR.QueueView.on) && !(BR.PickBooster && BR.PickBooster.active) && !(BR.Drag && BR.Drag.cur);
    },
    // wave 21 (D562): màn chơi đang hiện (không phải Home) — pop-up gói không được bật lúc này, chỉ ghi chờ
    inPlay() {
      return !BR.UI.homeOn;
    },
    // gói id có được tự bật lúc này không (chưa ghi lượt). wave 21 (D562): loose = bỏ qua điều kiện "không bảng nào đang mở" (kiểm lúc ghi chờ; lúc bật ở Home kiểm lại đủ)
    can(id, now, loose) {
      const C = BR.CONFIG.offers;
      const t = now || Date.now();
      const d = BR.Save.data;
      if (!C || !C.on || !C[id] || (d.maxLevel || 1) < C.fromLevel || this.session >= C.perSession || (!loose && !this.free())) return false;
      const s = this.st(t);
      if (id === 'starter') return BR.Horus.starterLeft(t) > 0 && (s.n.starter || 0) < C.starter.perDay; // v0.9.181 đợt 15 (D523): gói đang hiện trong Shop, chưa mua, chưa quá perDay lần hôm nay
      if (id === 'venti') return (d.buys || []).length > 0 && t - (s.venti || 0) >= C.venti.everyDays * 86400000;
      if (id === 'mini') return BR.Lives.count() <= 0 && !BR.Lives.infinite() && (s.n.mini || 0) < C.mini.perDay;
      if (id === 'grand') return (s.n.grand || 0) < C.grand.perDay;
      return false;
    },
    // bật bảng gói id ngay (không để trống màn hình giữa 2 bảng); next = sau khi đóng bảng
    show(id, next) {
      if (this.inPlay()) { // wave 21 (D562): chốt cuối — màn chơi đang hiện thì không bật bảng gói, ghi chờ về Home
        this.defer(id);
        return false;
      }
      const now = Date.now();
      const s = this.st(now);
      s.n[id] = (s.n[id] || 0) + 1;
      if (id === 'venti') s.venti = now;
      this.session++;
      BR.Save.save();
      BR.Horus.log('offer_show', { id: id + '_pop' });
      if (id === 'starter') BR.UI.showStarter({ onClose: next }); // v0.9.181 đợt 15 (D523): bảng riêng theo ảnh mẫu Starter Pack (không đồng hồ)
      else BR.UI.showOffer(id, { onClose: next });
      return true;
    },

    // ---- chỗ bật ----
    /* v0.9.174 (người chơi: "sửa cả logic user có tiến trình sau level 6 thì khi vào game auto để user ở màn hình home + pop up gói no ads hoặc mini pack rồi cho user tự action vào game"):
     * mở game (main.js › Away.open — cả khi quay lại hôm sau) với người chơi đã qua màn 6 (BR.Ftue, kể cả tới bằng công cụ) → Home (như v0.9.168) + một pop-up: No Ads Pack khi chưa mua
     * No Ads, đã mua thì Mini Pack. Đóng / mua xong: ở lại Home, người chơi tự bấm PLAY. Một lần mỗi lần mở game; không tính vào perSession (pop-up hết tim / màn Khó trong lần chơi đó
     * vẫn bật được); thay chỗ Venti lúc mở game. Mở game lúc hết tim (bảng mua tim) thì không bật. Bảng khác đang mở (giới thiệu Bộ sưu tập) thì đợi đóng, tối đa ~10 giây;
     * bấm PLAY trước khi kịp bật thì thôi. CONFIG.offers.launch = 0 tắt. */
    launch() {
      this.launchDue = true;
    },
    // pop-up lúc mở game: id đã bật ('noads' | 'mini'), không bật thì null. v0.9.181 đợt 18 (D538): bảng đóng xong → afterLaunch (Starter Pack nếu đủ điều kiện)
    showLaunch() {
      const C = BR.CONFIG.offers;
      if (!C || !C.on || !C.launch || (BR.Ftue && BR.Ftue.active())) return null;
      const id = BR.Save.data.noAds ? 'mini' : 'noads';
      BR.Horus.log('offer_show', { id: id + '_launch' });
      const next = () => this.afterLaunch();
      if (id === 'noads') {
        if (BR.Track) BR.Track.ctx({ placement: 'home', trigger: 'popup' }); // v0.9.180 đợt 8 tracking: iap_show của pop-up lúc mở game
        BR.UI.showNoAds(next);
      } else BR.UI.showOffer('mini', { onClose: next });
      return id;
    },
    /* v0.9.181 đợt 18 (D538; người chơi: "user mới từ ngoài vào thì sau loading -> màn home -> 1s rồi mới pop up lên gói no ads, sau đó là UI gói starter (cũng chỉ hiện khi user chơi đến level hiện
     * gói starter pack)"): pop-up lúc mở game đóng xong → Starter Pack, chỉ khi can('starter') — đủ màn fromLevel, gói còn hiện trong Shop (đủ lần thắng, chưa mua), chưa quá perDay, chưa quá perSession.
     * Không bao giờ hai bảng cùng lúc: chờ bảng khác (bảng mua thành công của No Ads, giới thiệu sổ...) đóng hết (free), tối đa starterWait; về lại màn chơi thì thôi. CONFIG.offers.launchSeq 0 = tắt. */
    afterLaunch() {
      const C = BR.CONFIG.offers;
      if (!C || !C.on || !C.launchSeq || !C.starter) return;
      clearTimeout(this.seqT);
      let tries = 0;
      const wait = (ms) => {
        this.seqT = setTimeout(() => {
          if (!BR.UI.homeOn) return; // người chơi đã vào màn
          if (!this.free() && ++tries < 16) return wait(600);
          if (this.free() && this.can('starter')) this.show('starter');
        }, ms);
      };
      wait(C.seqGap != null ? C.seqGap : 350);
    },
    // màn loading (js/boot-loading.js, #boot) còn che Home? (không có màn loading — ?autotest, ?boot=0, công cụ — thì không)
    loading() {
      return !!(BR.BootLoading && !BR.BootLoading.gone && document.getElementById('boot'));
    },
    // Màn hình chính vừa hiện (main.js › showStart): pop-up lúc mở game (v0.9.174, launch), không thì Starter / Pack chờ từ màn chơi / Venti (v0.9.160: không còn gói khởi đầu bật trước).
    // Đợi chút: bảng mua tim lúc mở game / giới thiệu Bộ sưu tập mở trước thì thôi (pop-up lúc mở game: đợi bảng đó đóng)
    /* v0.9.181 đợt 18 (D538; người chơi: "Sửa lại logic hiện gói no ads (hiện tại đang là hiện gói sau loading scene)"): nguyên nhân cũ — showStart gọi home() lúc Home dựng NGẦM dưới màn loading
     * (còn chạy tối thiểu 1,5 giây + mờ dần), bộ đếm 700 ms đã hết trước khi loading gỡ nên bảng No Ads bung ngay lúc loading vừa mờ xong. Nay pop-up lúc mở game: chờ màn loading gỡ hẳn → Home
     * hiện rõ → đợi CONFIG.offers.launchDelay (1 giây) → bảng No Ads / Mini → (đóng) → Starter (afterLaunch). Lần về Home thường (từ màn chơi): giữ 700 ms như cũ. */
    home() {
      clearTimeout(this.homeT);
      clearTimeout(this.seqT);
      const C = BR.CONFIG.offers || {};
      let tries = 0;
      let armed = 0; // (đã đợi launchDelay sau khi loading gỡ)
      const wait = (ms) => {
        this.homeT = setTimeout(() => {
          if (!BR.UI.homeOn || BR.UI.toPlayT) { // (v0.9.181 đợt 18: đang chuyển PLAY → màn chơi cũng thôi)
            this.launchDue = false;
            return;
          }
          if (this.launchDue) {
            if (this.loading()) return wait(100); // (loading còn che: chưa đếm)
            if (!armed && C.launchDelay > 0) {
              armed = 1;
              return wait(C.launchDelay);
            }
            if (!this.free() && ++tries < 16) return wait(600);
            this.launchDue = false;
            if (this.free() && this.showLaunch() === null) this.afterLaunch(); // (không có pop-up lúc mở game — tắt / người chơi mới: Starter như Home thường)
            return;
          }
          // v0.9.181 đợt 15 (D523): Starter Pack trước (gói rẻ nhất, người chưa mua gì), không thì Venti như cũ — vẫn chỉ 1 pop-up (perSession)
          // v0.9.181 đợt 18 (D538): pop-up đến hạn lúc đang chơi (this.pend — hard()) hiện ở đây, sau Starter
          // wave 21 (D562): chỗ chờ có thêm Mini (hết tim ở màn chơi) và No Ads (sau quảng cáo xen giữa) — showPend
          if (this.can('starter')) this.show('starter');
          else if (this.pend && this.showPend()) return;
          else if (this.can('venti')) this.show('venti');
        }, ms);
      };
      wait(this.launchDue ? 0 : 700); // (pop-up lúc mở game: không có 700 ms cũ — đếm launchDelay từ lúc loading gỡ)
    },
    // wave 21 (D562): ghi pop-up gói id chờ về Home (bậc: grand < noads < mini — gói nào cần hơn thì đè). Id lạ (starter...) không ghi
    defer(id) {
      const rank = { grand: 1, noads: 2, mini: 3 };
      if (!rank[id]) return;
      if (!this.pend || rank[id] >= (rank[this.pend] || 0)) this.pend = id;
    },
    // wave 21 (D562): pop-up đang chờ còn hợp lệ không (loose: không tính bảng đang mở — để biết giữ hay bỏ). noads đã tính perSession lúc quảng cáo (noAdsOfferDue) nên chỉ cần chưa mua No Ads
    pendOk(loose) {
      const id = this.pend;
      if (!id) return false;
      if (id === 'noads') return !BR.Save.data.noAds && (loose || this.free());
      return this.can(id, 0, loose);
    },
    // wave 21 (D562): Home đang hiện — bật pop-up đang chờ (một cái). false = không bật (không còn hợp lệ → bỏ khỏi chỗ chờ; còn hợp lệ mà có bảng khác đang mở → giữ)
    showPend() {
      if (!this.pend) return false;
      if (!this.pendOk(true)) {
        this.pend = '';
        return false;
      }
      if (!this.pendOk(false)) return false;
      const id = this.takePend();
      if (id !== 'noads') return this.show(id);
      if (BR.Track) BR.Track.ctx({ placement: 'home', trigger: 'popup' }); // (iap_show của No Ads: nay ở Home, không còn level_end)
      BR.UI.showNoAds(() => {});
      return true;
    },
    // lấy id pop-up đang chờ về Home (và xoá)
    takePend() {
      const id = this.pend;
      this.pend = '';
      return id;
    },
    // Đóng bảng mua tim mà vẫn hết tim (js/lives.js): Mini Pack; mua xong có tim thì đi tiếp (got), không thì như đóng bảng (back). false = không bật
    // wave 21 (D562): đóng bảng mua tim lúc đang ở màn chơi (Retry / Replay hết tim) → không chen Mini vào màn chơi: ghi chờ, hiện lúc về Home (bảng mua tim mở từ Home thì hiện ngay như cũ)
    noLives(got, back) {
      if (!this.can('mini', 0, true)) return false;
      if (this.inPlay()) {
        this.defer('mini');
        return false;
      }
      if (!this.can('mini')) return false;
      return this.show('mini', () => {
        if (BR.Lives.count() > 0 && got) got();
        else if (back) back();
      });
    },
    // Dải HARD / SUPER HARD vừa tắt (UI.hardSplash): Grand Bundle khi đang chơi màn đó và đã mở đủ 4 booster
    // v0.9.181 đợt 18 (D538; người chơi: "user đang ở màn hình chơi, ra home thì hiện"): đến hạn lúc đang chơi thì KHÔNG chen vào ván — ghi chờ (this.pend), hiện lúc người chơi về Home
    // (Offers.home). CONFIG.offers.deferPlay 0 = hiện ngay trên màn chơi như v0.9.112
    // wave 21 (D562): luôn ghi chờ — CONFIG.offers.deferPlay 0 (hiện ngay trên màn chơi) không còn tác dụng
    hard() {
      const G = BR.Game;
      const all = Math.max(...Object.values(BR.CONFIG.boosterUnlock || { x: 0 }));
      if (!G.state || G.state.status !== 'playing' || !G.def || !G.def.hard || (G.levelNo || 0) < all || BR.UI.homeOn || !this.can('grand')) return false;
      this.defer('grand');
      return false;
    },
    // Bấm booster đã hết mà không đủ xu mua lượt rẻ nhất (UI.showBoosterShop).
    // wave 21 (D562; người chơi: "tại sao gói lại hiện trong màn hình chơi như này"): trước đây Grand Bundle bật ngay trên màn chơi rồi mới tới bảng mua booster. Nay: KHÔNG bảng gói trên màn chơi —
    // bảng mua booster hiện thẳng ở trạng thái thiếu xu (nút bấm báo còn thiếu bao nhiêu), Grand (nếu còn lượt hôm nay) ghi chờ và hiện lúc về Home. Luôn false (không bảng nào được bật).
    noBooster() {
      if (this.can('grand', 0, true)) this.defer('grand');
      return false;
    },

    /* v0.9.181 đợt 15 (D520; người chơi: "Rate Us pop-up" + ảnh mẫu rate-us-mock.png) — mời đánh giá, luật ở CONFIG.rateUs (khoá phẳng; Remote Config rate_on / rate_mode / rate_afterLevel /
     * rate_max / rate_gapDays, thử trên trình duyệt ?rate=afterLevel:3,gapDays:0 — rateCfg). Bản lưu: Save.data.rate = { n: số lần đã mời, at: lần mời gần nhất, done: 1 = đã bấm Rate Us }.
     * Chỗ mời DUY NHẤT: bảng thắng vừa nhận xong (coin đã bay vào thanh), trước khi sang màn kế (UI.showWin › go → rateWin). Không bao giờ: sau khi thua (chỉ gọi từ bảng thắng), lúc có hướng dẫn
     * (màn vừa thắng / màn kế có bài hướng dẫn hoặc bảng booster mới — BR.Tutorial.levels; khung hướng dẫn đang hiện), cùng lần mở game với pop-up tự bật khác (session ≥ perSession — đúng bộ đếm của
     * các gói + bảng No Ads tự mở; mời xong cũng tính 1 lượt nên các gói thôi bật), khi lần thắng này đã có quảng cáo xen giữa (v0.9.181 đợt monet D550; trước: khi tới lượt quảng cáo ngay sau lời mời), khi sắp về Home giới thiệu sổ (Ftue),
     * khi màn nhận thưởng sổ vừa chen vào (bảng thắng không còn), khi shop / sổ / bảng mua / quảng cáo đang mở. Pop-up lúc mở game (launch) nằm ngoài perSession theo luật cũ nên không chặn —
     * chặn thì người đã qua màn 10 (lần mở game nào cũng có pop-up đó) không bao giờ được mời lần 2, 3. */
    rateCfg() {
      // (Remote Config rate_* + ?rate= áp một lần lúc khởi động ở js/horus.js › applyConfig cùng các khoá ads_* / daily_* — luật SDK: chỉ horus.js gọi HorusSDK)
      return BR.CONFIG.rateUs;
    },
    rateSt() {
      const d = BR.Save.data;
      if (!d.rate || typeof d.rate !== 'object') d.rate = { n: 0, at: 0, done: 0 };
      return d.rate;
    },
    // 'ios' | 'android' | 'web' (không có SDK: 'web')
    rateOs() {
      const SDK = window.HorusSDK;
      return (SDK && SDK.platform && SDK.platform.kind) || 'web';
    },
    // lv = màn vừa thắng; x3 = bảng thắng đã xem quảng cáo ×3 (cho luật quảng cáo xen giữa). Chưa ghi lượt
    rateCan(lv, x3, now) {
      const C = this.rateCfg();
      const O = BR.CONFIG.offers || {};
      const U = BR.UI;
      const t = now || Date.now();
      if (!C || !C.on || !(lv >= C.afterLevel)) return false;
      const s = this.rateSt();
      if (s.done || s.n >= C.max || (s.at && t - s.at < C.gapDays * 86400000)) return false;
      if (this.session >= (O.perSession || 1)) return false;
      // chỉ ngay trên bảng thắng vừa nhận (không bảng nào khác chen vào), không shop / sổ / bảng mua / quảng cáo / hướng dẫn
      const tut = document.getElementById('tut');
      if (!U.overlay.querySelector('.win-panel') || U.shopOn || U.collOn || U.buyEl || document.getElementById('ad-sim') || (tut && !tut.classList.contains('hidden'))) return false;
      const T = BR.Tutorial;
      const next = (lv % BR.LEVEL_COUNT) + 1;
      const tl = T && T.levels ? T.levels() : [];
      if (tl.indexOf(lv) >= 0 || tl.indexOf(next) >= 0) return false;
      if (BR.Ftue && BR.Ftue.willTakeHome && BR.Ftue.willTakeHome(lv)) return false;
      // v0.9.181 đợt monet (D550): quảng cáo xen giữa nay hiện TRÊN bảng thắng lúc hết hiệu ứng (hoặc lúc rời bảng nếu bấm CLAIM sớm — trước lời mời này) → lần thắng đã có quảng cáo xen giữa
      // thì không mời Rate Us (trước: chặn khi quảng cáo sắp tới lượt ngay sau lời mời — interDue)
      if (BR.Horus.winHadInter && BR.Horus.winHadInter()) return false;
      return true;
    },
    // Bảng thắng vừa nhận xong: tới lượt mời thì mời rồi mới gọi next (đóng bảng / bấm Rate Us); true = đã nhận việc gọi next
    rateWin(next, x3) {
      const lv = BR.Game.levelNo || 0;
      const now = Date.now();
      if (!this.rateCan(lv, x3, now)) return false;
      const C = BR.CONFIG.rateUs;
      const s = this.rateSt();
      const os = this.rateOs();
      s.n++;
      s.at = now;
      this.session++;
      BR.Save.save();
      const P = window.HorusSDK && window.HorusSDK.platform;
      const review = () => {
        try {
          return P && P.info.modules.indexOf('review') >= 0 ? Promise.resolve(P.review()).catch(() => {}) : Promise.resolve();
        } catch (e) {
          return Promise.resolve();
        }
      };
      if (os === 'ios') {
        // iOS: Apple cấm bảng mời tự làm — hỏi thẳng hộp đánh giá của App Store (store tự quyết có hiện không), game đi tiếp sau khi store trả lời (tối đa 1,5 giây)
        BR.Horus.log('rate_show', { n: s.n, level: lv, via: 'review' });
        let went = false;
        const go = () => {
          if (went) return;
          went = true;
          next();
        };
        review().then(go);
        setTimeout(go, 1500);
        return true;
      }
      BR.Horus.log('rate_show', { n: s.n, level: lv, via: 'popup' });
      BR.UI.showRateUs({
        // (ngay trong cú bấm: mở store phải nằm trong cú chạm của người chơi)
        onRate: () => {
          s.done = 1;
          BR.Save.save();
          BR.Horus.log('rate_tap', { n: s.n, level: lv, mode: C.mode });
          if (C.mode === 'review' && P && P.info.modules.indexOf('review') >= 0) review();
          else this.rateStore();
        },
        onClose: () => BR.Horus.log('rate_close', { n: s.n, level: lv }),
        onDone: next, // bảng thu xong (bấm Rate Us hay X): đi tiếp như bảng thắng thường
      });
      return true;
    },
    // mở trang game trên store bằng trình duyệt / app store của máy — cùng cách link Privacy Policy của Settings (js/horus.js › privacy): thẻ <a target=_blank>, game không rời trang
    rateStore() {
      const url = (BR.CONFIG.rateUs || {}).url;
      if (!url) return;
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.click();
    },
  };

  BR.Offers = Offers;
  /* v0.9.180 đợt 14 (W22, D516; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — W19 đo: pop-up No Ads Pack lúc mở game (showLaunch) là một việc ~60 ms
   * (CPU ×6) rơi đúng lúc thanh loading chạy nốt tới 100 %; 85 % là lần gọi toLocaleString('en-US') đầu tiên = dựng bộ định dạng số ICU). Pop-up vẫn bật đúng lúc cũ, cùng thứ tự (Offers.home: 700 ms
   * sau Home), nay dựng nhanh vì số trong pop-up không qua ICU nữa (js/ui.js › Packs.n, chữ y hệt). Bộ ICU còn dùng ở bảng mua thành công / bảng mua thử → dựng sẵn lúc rảnh sau khi màn loading
   * gỡ (BR.Later — js/boot-loading.js), để lần dựng đó không rơi vào lúc bảng bung. */
  if (BR.Later) BR.Later.add(() => { (1000).toLocaleString('en-US'); });
})();
