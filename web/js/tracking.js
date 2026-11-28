/* v0.9.180 đợt 8 tracking (kế hoạch: review-v0.9.180/batch8/tracking-plan.md; sheet event của team Data): module gửi các event theo sheet (chỉ level base — không liveops / MKT).
 * - Mọi event đi qua BR.Horus.log → HorusSDK.platform.an.log (game không gọi thẳng HorusSDK, luật horus-sdk/AGENTS.md). Hàm của module KHÔNG bao giờ ném lỗi ra ngoài (tracking hỏng không được làm hỏng ván chơi).
 * - Giá trị null / undefined / NaN: bỏ hẳn key (an.log chỉ nhận string | number | boolean). stage_config_version, game_mode: luôn null (game không có version bộ màn, chỉ 1 chế độ).
 * - Không gửi lại ad_impression / in_app_purchase / first_open / session_start… (SDK + Firebase tự gửi). Giữ nguyên level_start / level_end / rv_* / inter_* / offer_show của js/horus.js.
 * - earn_virtual_currency / spend_virtual_currency: Horus.earn / spend gọi vào đây (thay lời gọi an.earn / an.spend kiểu Firebase — không đếm đôi cùng tên event).
 * - Chế độ debug ?track=1: in console.table mỗi event + cảnh báo vi phạm giới hạn (tên ≤ 40, ≤ 25 param, chuỗi ≤ 100, tiền tố firebase_ / google_ / ga_). BR.Track.log = 200 event cuối (autotest dùng). */
(function () {
  const BR = (window.BR = window.BR || {});
  const SDK = window.HorusSDK;
  const P = SDK ? SDK.platform : null;
  const BOOSTERS = ['fill', 'pick', 'hand', 'shuffle'];
  const RESERVED = /^(firebase_|google_|ga_)/;
  const MAX_NAME = 40;
  const MAX_STR = 100;
  const MAX_PARAMS = 25;
  const now = () => performance.now();

  const uuid = () => {
    try {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) { /* WebView cũ / không phải ngữ cảnh an toàn: dùng bản dự phòng */ }
    const b = new Uint8Array(16);
    for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    try {
      crypto.getRandomValues(b);
    } catch (e) { /* giữ số ngẫu nhiên Math.random */ }
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => (x + 256).toString(16).slice(1));
    return h.slice(0, 4).join('') + '-' + h.slice(4, 6).join('') + '-' + h.slice(6, 8).join('') + '-' + h.slice(8, 10).join('') + '-' + h.slice(10).join('');
  };

  // bỏ key null / undefined / NaN / chuỗi rỗng; chuỗi cắt còn 100 ký tự
  const clean = (o) => {
    const r = {};
    for (const k of Object.keys(o || {})) {
      let v = o[k];
      if (v == null) continue;
      if (typeof v === 'number') {
        if (!isFinite(v)) continue;
      } else if (typeof v === 'string') {
        if (!v) continue;
        if (v.length > MAX_STR) v = v.slice(0, MAX_STR);
      } else if (typeof v !== 'boolean') continue;
      r[k] = v;
    }
    return r;
  };

  const trk = () => {
    const d = BR.Save && BR.Save.data;
    if (!d) return {};
    return d.trk || (d.trk = {});
  };
  const utcDay = () => new Date().toISOString().slice(0, 10);

  // tên gói (placement_detail của offer) theo sku: no_ads, remove_ads, mini, grand, venti, starter, fail_offer
  const offerName = (sku) => {
    const C = BR.CONFIG;
    if (sku === C.noAds.sku) return 'no_ads';
    if (sku === C.removeAds.sku) return 'remove_ads';
    if (sku === C.failOffer.sku) return 'fail_offer';
    const b = C.bundles.find((x) => x.sku === sku);
    return b ? b.id : sku;
  };

  const API = {
    // ---------- nền ----------
    uuid,
    clean,
    // stage_* của event: số màn trên UI (ưu tiên Game.levelNo khi có ván — quảng cáo cuối màn, win x3 vẫn thuộc màn vừa chơi); chưa vào màn: màn đang chơi dở trong bản lưu
    stage() {
      const G = BR.Game;
      const live = G && G.state && G.levelNo;
      const n = live ? G.levelNo : (BR.Save.data && BR.Save.data.level) || 1;
      const id = live && G.def && typeof G.def.number === 'number' ? G.def.number : n;
      return { stage_id: id, stage_number: n };
    },
    send(name, params) {
      const out = clean(params);
      const rec = { n: name, p: out, t: Date.now() };
      this.log.push(rec);
      if (this.log.length > 200) this.log.shift();
      try {
        if (this.debug) this.check(name, params, out);
      } catch (e) { /* kiểm tra debug hỏng không được chặn event */ }
      BR.Horus.log(name, out);
    },
    // ?track=1: bảng + cảnh báo giới hạn
    check(name, raw, out) {
      const w = [];
      if (name.length > MAX_NAME) w.push('tên event > ' + MAX_NAME);
      if (RESERVED.test(name)) w.push('tên event dùng tiền tố cấm');
      const keys = Object.keys(out);
      if (keys.length > MAX_PARAMS) w.push(keys.length + ' param > ' + MAX_PARAMS);
      for (const k of Object.keys(raw || {})) {
        if (k.length > MAX_NAME) w.push('tên param "' + k + '" > ' + MAX_NAME);
        if (typeof raw[k] === 'string' && raw[k].length > MAX_STR) w.push('"' + k + '" dài > ' + MAX_STR);
        if (typeof raw[k] === 'number' && !isFinite(raw[k])) w.push('"' + k + '" không phải số hợp lệ');
        if (raw[k] !== null && raw[k] !== undefined && ['string', 'number', 'boolean'].indexOf(typeof raw[k]) < 0) w.push('"' + k + '" sai kiểu');
      }
      console.log('[track] ' + name);
      console.table(out);
      if (w.length) console.warn('[track] ' + name + ': ' + w.join('; '));
    },

    // ---------- khởi động ----------
    /* Sau Save.load (js/main.js › boot): id người chơi (UUID tự sinh, lưu trong bản lưu — đi theo cloud), day_play, device_ram, highest_stage_start, các *_balance;
     * bản lưu thật sự mới: ghi grant khởi đầu (coin + booster) một lần cho khớp balance. */
    boot() {
      const t = trk();
      if (!t.uid) t.uid = uuid();
      if (typeof BR.Horus.userId === 'function') BR.Horus.userId(t.uid);
      this.touchDay();
      const props = { highest_stage_start: t.hiStart || 0 };
      const mem = typeof navigator !== 'undefined' ? navigator.deviceMemory : 0;
      if (mem > 0) props.device_ram = Math.min(8192, Math.round(mem * 1024));
      BR.Horus.user(props);
      const d = BR.Save.data;
      const fresh = !t.init && (d.wins || 0) === 0 && (d.maxLevel || 1) === 1 && Object.keys(d.stats || {}).length === 0;
      t.init = 1;
      if (fresh) {
        this.econ('earn_virtual_currency', 'coin', BR.CONFIG.startCoins, 'grant', 'system', 'initial_grant');
        for (const k of BOOSTERS) this.boosterEarn(k, (BR.CONFIG.startBoosters || {})[k] || 0, 'grant', 'system', 'initial_grant');
      }
      BR.Horus.balance('coin', d.coins);
      for (const k of BOOSTERS) BR.Horus.balance(k, (d.boosters || {})[k] || 0);
      BR.Horus.balance('lives', d.lives);
      BR.Save.save();
    },
    // day_play = số ngày UTC khác nhau đã mở app − 1 (ngày đầu = 0); gọi lúc mở game và khi quay lại sang ngày UTC mới
    touchDay() {
      const t = trk();
      const day = utcDay();
      if (t.lastDay !== day) {
        t.lastDay = day;
        t.dayCount = (t.dayCount || 0) + 1;
        BR.Save.save();
      }
      BR.Horus.user({ day_play: Math.max(0, (t.dayCount || 1) - 1) });
    },
    appOpen() {
      this.send('app_open', {});
    },
    // app ra nền (reason 'bg') / sang quảng cáo ('ad'): chỉ lần quay lại từ 'bg' mới tính là mở app
    onPause(reason) {
      this.lastPause = reason || '';
    },
    onResume() {
      const was = this.lastPause;
      this.lastPause = '';
      this.touchDay();
      if (was === 'bg') this.appOpen();
    },
    // loading_start / loading_end quanh một bước mở game (loading_context luôn app_startup)
    loadBegin(type, order) {
      const u = { id: uuid(), type, order, t0: now() };
      this.send('loading_start', { loading_id: u.id, loading_context: 'app_startup', loading_order: order, loading_type: type });
      return u;
    },
    loadEnd(u, err) {
      if (!u) return;
      this.send('loading_end', {
        loading_id: u.id, loading_context: 'app_startup', loading_order: u.order, loading_type: u.type,
        status: err ? 'fail' : 'success', duration: Math.round(now() - u.t0),
        fail_reason: err ? String((err && (err.name || err.message)) || err).slice(0, 60) : null,
      });
    },
    // tut_step: n = 0 bắt đầu bài, n = i + 1 khi bước i hoàn thành
    tut(run, n, action) {
      if (!run) return;
      const kind = run.cur && run.cur.s && run.cur.s.kind;
      this.send('tut_step', {
        tut_name: String(run.key || '').replace(/:/g, '_'), step_number: n,
        step_name: n === 0 ? 'start' : (kind || 'step') + '_' + n, action: action || null,
      });
    },

    // ---------- lượt chơi ----------
    // play_type của lượt kế (Game gọi ngay trước this.play): 'next' | 'replay'; quá 10 giây không ai dùng thì bỏ
    playType(t) {
      this.nextType = { t, at: now() };
    },
    gameStart(n) {
      if (this.play) this.endOpen('quit');
      const G = BR.Game;
      const t = trk();
      const def = G && G.def;
      const nt = this.nextType;
      this.nextType = null;
      const st = this.stage();
      const plays = def ? BR.Save.stat(def.id).plays : 0;
      this.play = {
        id: uuid(), stage: st, loop: t.loop || 0, type: nt && now() - nt.at < 10000 ? nt.t : 'home', plays,
        ms: 0, since: BR.Horus.paused ? null : now(), held: false, used: {},
      };
      const p = this.play;
      this.send('game_start', Object.assign({ play_id: p.id }, st, { loop_number: p.loop, play_type: p.type, stage_play_number: plays }));
      if (n > (t.hiStart || 0)) {
        t.hiStart = n;
        BR.Horus.user({ highest_stage_start: n });
      }
    },
    // result: win | lose | quit | retry
    gameEnd(result) {
      const p = this.play;
      if (!p) return;
      this.play = null;
      const G = BR.Game;
      const b = G && G.state && G.state.board;
      const progress = result === 'win' ? 100 : b && b.total ? Math.round((100 * b.filledCount) / b.total) : 0;
      const o = Object.assign({ play_id: p.id }, p.stage, {
        loop_number: p.loop, play_type: p.type, stage_play_number: p.plays, game_result: result,
        lose_reason: result === 'lose' && G && G.state ? G.state.failReason : null,
        duration: Math.round(p.ms + (p.since != null ? now() - p.since : 0)), progress,
      });
      for (const k of BOOSTERS) if (p.used[k] > 0) o[k + '_used'] = p.used[k];
      this.send('game_end', o);
      // thắng màn cuối → vòng chơi mới (loop_number tăng; stage_number giữ số trên UI)
      if (result === 'win' && p.stage.stage_number === BR.LEVEL_COUNT) trk().loop = (trk().loop || 0) + 1;
    },
    // lượt cũ còn mở khi vào màn khác (vd. Away.back đổi ngày về Home): kết thúc như quit
    endOpen(result) {
      if (this.play) this.gameEnd(result || 'quit');
    },
    // đồng hồ duration: tạm dừng lúc quảng cáo / ra nền (Horus.pause) và lúc nằm ở bảng thua (hold → unhold ở doContinue)
    pause() {
      const p = this.play;
      if (p && p.since != null) {
        p.ms += now() - p.since;
        p.since = null;
      }
    },
    resume() {
      const p = this.play;
      if (p && !p.held && p.since == null && !BR.Horus.paused) p.since = now();
    },
    hold() {
      const p = this.play;
      if (!p) return;
      this.pause();
      p.held = true;
    },
    unhold() {
      const p = this.play;
      if (!p || !p.held) return;
      p.held = false;
      this.resume();
    },
    /* v0.9.180 đợt 10 lưu ván đang chơi dở (Settings › SAVE PROGRESS — js/game.js › writeSnap): lượt đang mở đi theo bản lưu (cùng play_id, đồng hồ duration, booster đã dùng) để ván chơi tiếp
     * (Quit rồi PLAY, hay tắt app rồi mở lại) không thành lượt mới: Quit sau khi lưu không có game_end (lượt chỉ tạm dừng — hold); vào lại có game_start CÙNG play_id với play_type 'resume'
     * (sheet không định nghĩa enum play_type → lấy theo code game, như home / next / replay); game_end về sau giữ play_type gốc của lượt. Đếm số lượt chơi thật: bỏ game_start play_type resume. */
    snapPlay() {
      const p = this.play;
      if (!p) return null;
      return { id: p.id, stage: p.stage, loop: p.loop, type: p.type, plays: p.plays, ms: Math.round(p.ms + (p.since != null ? now() - p.since : 0)), used: Object.assign({}, p.used) };
    },
    resumePlay(s) {
      try {
        let p = this.play;
        if (!(p && s && p.id === s.id)) {
          if (p) this.endOpen('quit');
          const G = BR.Game;
          const o = s || {};
          p = this.play = {
            id: o.id || uuid(), stage: o.stage || this.stage(), loop: o.loop != null ? o.loop : trk().loop || 0, type: o.type || 'home',
            plays: o.plays != null ? o.plays : G && G.def ? BR.Save.stat(G.def.id).plays : 0, ms: o.ms || 0, since: null, held: false, used: Object.assign({}, o.used),
          };
        }
        p.held = false;
        p.since = null;
        this.resume();
        this.send('game_start', Object.assign({ play_id: p.id }, p.stage, { loop_number: p.loop, play_type: 'resume', stage_play_number: p.plays }));
      } catch (e) { /* tracking không làm hỏng ván */ }
    },

    // ---------- economy / booster / resource ----------
    bal(name) {
      const d = BR.Save.data;
      if (name === 'coin') return d.coins;
      if (name === 'lives') return d.lives;
      return (d.boosters || {})[name] || 0;
    },
    econ(ev, name, value, reason, placement, detail) {
      const v = Math.round(value);
      if (!(v > 0)) return;
      const balance = this.bal(name);
      this.send(ev, Object.assign({ name, value: v, reason, placement, placement_detail: detail || null, balance }, this.stage()));
      BR.Horus.balance(name, balance);
    },
    // dịch nguồn cũ của Horus.earn(value, source[, detail]) sang reason / placement / placement_detail của sheet
    earn(value, source, detail) {
      let r = ['other', 'other', detail || source];
      if (source === 'level') r = ['reward', 'game_end', 'base'];
      else if (source === 'ad') r = ['watch_ads', 'game_end', 'x3'];
      else if (source === 'collection') r = ['reward', 'other', detail];
      else if (source === 'daily') r = [detail === 'free' ? 'reward' : 'watch_ads', 'daily_reward', detail]; // v0.9.181 Daily Reward (D517): detail 'free' | 'step_1..4' (js/daily.js › after)
      else if (source === 'iap') r = ['purchase'].concat(this.shopPlace(detail));
      this.econ('earn_virtual_currency', 'coin', value, r[0], r[1], r[2]);
    },
    // gói coin: shop; gói quà (No Ads / bundle / gói lúc thua): offer nếu mua từ pop-up game tự mở, còn lại shop (detail = sku)
    shopPlace(sku) {
      const coinPack = BR.CONFIG.coinPacks.some((x) => x.sku === sku);
      if (!coinPack && this.iap && this.iap.trigger_type === 'popup') return ['offer', offerName(sku)];
      return ['shop', sku];
    },
    spend(value, source) {
      const s = String(source || '');
      let r = ['activate', 'other', s];
      if (s === 'unlock_slot') r = ['activate', 'ingame', 'unlock_slot'];
      else if (s === 'continue_slot') r = ['activate', 'fail_popup', 'continue_slot'];
      else if (s.indexOf('booster_') === 0) r = ['acquire', 'shop', s];
      else if (s === 'extra_life') r = ['acquire', 'other', 'energy_lives'];
      this.econ('spend_virtual_currency', 'coin', value, r[0], r[1], r[2]);
    },
    boosterEarn(type, n, reason, placement, detail) {
      this.econ('booster_earn', type, n, reason, placement, detail);
    },
    boosterUse(type) {
      if (this.play) this.play.used[type] = (this.play.used[type] || 0) + 1;
      this.econ('booster_use', type, 1, 'activate', 'ingame', 'manual');
    },
    // tim: kind 'earn' | 'use'
    resource(kind, name, value, reason, placement, detail) {
      const v = Math.round(value);
      if (!(v > 0)) return;
      const balance = this.bal(name);
      this.send('resource_' + kind, Object.assign({ resource_type: 'energy', name, value: v, reason, placement, placement_detail: detail || null, balance }, this.stage()));
      BR.Horus.balance(name, balance);
    },

    // ---------- IAP ----------
    // ghi đè placement / trigger cho lần iapShow kế (quá 2 giây không dùng thì bỏ)
    ctx(c) {
      this.ctxNext = Object.assign({ at: now() }, c);
    },
    // o = { show_type: 'shop' | 'pack', skus: [...], placement?, trigger? }
    iapShow(o) {
      const c = this.ctxNext && now() - this.ctxNext.at < 2000 ? this.ctxNext : {};
      this.ctxNext = null;
      const U = BR.UI;
      const placement = o.placement || c.placement || (U && U.homeOn ? 'home' : 'ingame');
      const trigger = o.trigger || c.trigger || 'click';
      const s = {
        iap_session_id: uuid(), placement, trigger_type: trigger, show_type: o.show_type,
        product_id: o.show_type === 'pack' && o.skus && o.skus.length ? o.skus.join(',') : null,
      };
      this.iap = s;
      this.send('iap_show', Object.assign({}, s, this.stage()));
    },
    iapAction(sku) {
      const s = this.iap || {};
      this.send('iap_action', Object.assign({
        iap_session_id: s.iap_session_id, placement: s.placement, trigger_type: s.trigger_type, show_type: s.show_type,
        action: 'buy', product_id: sku,
      }, this.stage()));
    },
    /* iap_purchase. Giá = giá USD trong bảng giá của game (CONFIG), currency USD — doanh thu thật theo giá bản địa đã có ở in_app_purchase / ltv_revenue của SDK.
     * o = { status: 'Confirmed' | 'Failed', orderId, reason } */
    iapPurchase(item, o) {
      if (!item) return;
      const failed = o.status === 'Failed';
      const kind = P && P.kind;
      this.send('iap_purchase', Object.assign({
        transaction_id: failed ? null : o.orderId, product_id: item.sku, quantity: 1,
        price: item.usd, currency: 'USD', value: item.usd,
        placement: this.iap ? this.iap.placement : null,
        payment_gateway: kind === 'android' ? 'google_play_billing' : kind === 'ios' ? 'app_store' : null,
        status: o.status, failure_reason: failed ? o.reason : null,
      }, this.stage()));
    },
    // đơn đã giao (Horus.grant, không phải đơn dev): iap_purchase Confirmed + booster_earn của gói (mỗi trong 4 loại)
    purchased(item, orderId) {
      this.iapPurchase(item, { status: 'Confirmed', orderId });
      if (item && item.boosters) {
        const pl = this.shopPlace(item.sku);
        for (const k of BOOSTERS) this.boosterEarn(k, item.boosters, 'purchase', pl[0], pl[1]);
      }
    },

    // ---------- quảng cáo (rewarded + interstitial) ----------
    onPaid(a) {
      if (a && typeof a.value === 'number') this.paid = { value: a.value, network: a.network, precision: a.precision, pl: a.placement, at: Date.now() };
    },
    adBegin() {
      return { id: uuid(), t0: now(), at: Date.now() };
    },
    // format: 'rewarded' | 'interstitial'. r = { ok, reason } của quảng cáo thưởng ({ ok: true } cho quảng cáo xen giữa chạy xong)
    adShown(format, pl, r, b) {
      if (!b) return;
      const shown = !!(r && (r.ok || r.reason === 'closed'));
      const paid = this.paid && this.paid.pl === pl && this.paid.at >= b.at ? this.paid : null;
      const base = Object.assign({ ad_request_id: b.id, ad_platform: 'appLovin', ad_format: format, placement: pl }, this.stage());
      if (paid) Object.assign(base, { value: paid.value, currency: 'USD', precision: paid.precision, ad_source: paid.network });
      this.send('ad_display', Object.assign({}, base, { status: shown ? 'success' : (r && r.reason) || 'error' }));
      if (shown) {
        this.send('ad_complete', Object.assign({}, base, {
          end_type: format === 'rewarded' ? (r.ok ? 'done' : 'quit') : 'na', duration: Math.round(now() - b.t0),
        }));
      }
    },
  };

  const Track = {
    log: [], // 200 event cuối (autotest, ?track=1)
    play: null, // lượt chơi đang mở (game_start → game_end)
    iap: null, // phiên IAP của lần iapShow gần nhất
    nextType: null,
    ctxNext: null,
    paid: null,
    lastPause: '',
    debug: /[?&]track=1(&|$)/.test(location.search),
  };
  // mọi hàm công khai bọc try / catch: tracking lỗi chỉ in console ở chế độ debug, không bao giờ làm hỏng game
  for (const k of Object.keys(API)) {
    Track[k] = function () {
      try {
        return API[k].apply(Track, arguments);
      } catch (e) {
        if (Track.debug) console.error('[track] ' + k, e);
      }
    };
  }

  BR.Track = Track;
})();
