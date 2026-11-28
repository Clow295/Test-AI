/* v0.9.181 đợt 15 (D524) Thông báo nhắc chơi của Horus (người chơi: "5. bắt đầu dùng thông báo của Horus").
 * Chỉ LOCAL (đặt lịch trên máy, không server): platform.notif của SDK (README mục 10). File game gọi SDK qua BR.Horus (js/horus.js › pause / resume / notif) — file này không đụng HorusSDK ngoài liveops.noteReturn / planRecord.
 * - Ra nền (pause, lý do 'bg') → onPause: tính danh sách nhắc rồi platform.notif.schedule(list) (thay lịch cũ); quay lại (resume) → onResume: cancelAll() + noteReturn (bộ lập lịch của SDK biết người chơi bấm hay bỏ qua).
 * - 3 loại, mỗi loại tối đa 1 nhắc (comeback có 3 mốc: comeback_1 / _3 / _7):
 *     lives    — tim chưa đầy lúc ra nền → đúng lúc tim đầy lại (js/lives.js: livesAt + regenMin), kênh 'rewards', mở Home.
 *     daily    — Daily Reward (js/daily.js) đã mở mà chưa nhận hết: quà free hôm nay chưa nhận → tối nay (CONFIG.notify.dailyEve giờ) nếu còn ≥ minLead phút, không thì sáng mai (dailyAt giờ); đã nhận free → sáng mai. Bấm → mở bảng Daily ở Home.
 *     comeback — 24 giờ, 3 ngày, 7 ngày sau lúc ra nền (CONFIG.notify.days), kênh 'comeback' (người chơi tắt riêng trong cài đặt Android).
 * - Không bao giờ giữa đêm (giờ máy [nightFrom, nightTo)): lives / comeback đẩy sang wakeAt giờ, daily sang dailyAt giờ. Hai nhắc cách nhau < gapMin phút: giữ nhắc ưu tiên hơn (daily > lives > comeback);
 *   tối đa perDay nhắc / ngày; bỏ qua `quiet` lần liền (liveops.noteReturn → ignored) thì chỉ 1 nhắc / ngày và bỏ lives. Save.data.notify === false (công tắc của người chơi) hoặc đã từ chối quyền → không đặt gì.
 * - Xin quyền (platform.notif.ask) đúng 1 lần: sau khi thắng màn askAfterLevel (3) và đóng bảng thắng (Horus.afterWin gọi afterWin ở đây), không lúc mở app, không trong bài hướng dẫn; từ chối → không hỏi lại
 *   (Save.data.notifyPlan.ask khác rỗng = đã hỏi). Android < 13 không cần hỏi (state.enabled sẵn). Ghi analytics notif_ask {result} + notif_plan {kinds}; app tự ghi notif_shown / notif_open.
 * - Trình duyệt / app cũ: platform.notif thiếu hoặc state().supported false → mọi hàm không làm gì, không lỗi.
 * Save.data.notify (bool, công tắc, mặc định true) giữ nguyên; thêm Save.data.notifyPlan = { plan:[{k,at}], ignored, ask } (dạng liveops.createNotify — bản lưu cũ: ensure() bù).
 * Hàm tính (build / schedule time) là hàm thuần theo (d, now) — autotest ?autotest=notif gọi thẳng với giờ giả và nền tảng giả (Notify.api = …). Mọi con số ở CONFIG.notify (Remote Config notify_*, ?notify=on:0). */
(function () {
  const BR = (window.BR = window.BR || {});
  const SDK = window.HorusSDK;
  const P = SDK ? SDK.platform : null;
  const H1 = 3600000;
  const DAY = 24 * H1;
  const PRI = { daily: 0, lives: 1, comeback: 2 }; // ưu tiên khi hai nhắc quá gần nhau / vượt perDay

  const num = (v, lo, hi, def) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : def;
  };
  const DEF = Object.assign({}, (BR.CONFIG && BR.CONFIG.notify) || {});

  const Notify = {
    api: null, // nền tảng giả cho autotest ({ opened, ask, schedule, cancelAll, state, settings }); null = platform.notif thật
    st: null, // NotifState gần nhất (refresh); null = chưa biết
    last: null, // danh sách đã đặt lần cuối (xem trong Console / autotest)
    pending: null, // nhắc được bấm lúc mở app, đợi Home hiện (route)

    // CONFIG.notify sau Remote Config / ?notify=, kẹp trong khoảng hợp lý (giá trị gõ sai quay về mặc định)
    cfg() {
      const C = (BR.CONFIG && BR.CONFIG.notify) || {};
      const days = String(C.days == null ? DEF.days : C.days)
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((x) => Number.isFinite(x) && x >= 1 && x <= 30)
        .slice(0, 4);
      return {
        on: Number(C.on) !== 0 && C.on !== false,
        askAfterLevel: num(C.askAfterLevel, 0, 1000, DEF.askAfterLevel == null ? 3 : DEF.askAfterLevel),
        nightFrom: num(C.nightFrom, 0, 23, DEF.nightFrom == null ? 22 : DEF.nightFrom),
        nightTo: num(C.nightTo, 0, 23, DEF.nightTo == null ? 8 : DEF.nightTo),
        wakeAt: num(C.wakeAt, 0, 23, DEF.wakeAt == null ? 8 : DEF.wakeAt),
        dailyAt: num(C.dailyAt, 0, 23, DEF.dailyAt == null ? 10 : DEF.dailyAt),
        dailyEve: num(C.dailyEve, 0, 23, DEF.dailyEve == null ? 19 : DEF.dailyEve),
        dailyDone: Number(C.dailyDone) === 1 || C.dailyDone === true,
        minLead: num(C.minLead, 0, 600, DEF.minLead == null ? 15 : DEF.minLead),
        livesOn: Number(C.livesOn) !== 0,
        dailyOn: Number(C.dailyOn) !== 0,
        comebackOn: Number(C.comebackOn) !== 0,
        days,
        gapMin: num(C.gapMin, 0, 1440, DEF.gapMin == null ? 180 : DEF.gapMin),
        perDay: num(C.perDay, 1, 10, DEF.perDay == null ? 2 : DEF.perDay),
        quiet: num(C.quiet, 1, 100, DEF.quiet == null ? 3 : DEF.quiet),
        respond: num(C.respond, 0, 1440, DEF.respond == null ? 240 : DEF.respond),
      };
    },

    // ---- giờ (thuần: giờ máy của now / t) ----
    isNight(t, c) {
      const h = new Date(t).getHours();
      return c.nightFrom > c.nightTo ? h >= c.nightFrom || h < c.nightTo : h >= c.nightFrom && h < c.nightTo;
    },
    // ngày cách now `off` ngày, `hour` giờ tròn (giờ máy)
    atHour(now, off, hour) {
      const d = new Date(now);
      d.setDate(d.getDate() + off);
      d.setHours(hour, 0, 0, 0);
      return d.getTime();
    },
    // giữa đêm → đẩy tới `hour` giờ gần nhất sau t (08:00 / 10:00); ban ngày giữ nguyên
    noNight(t, c, hour) {
      if (!this.isNight(t, c)) return t;
      let r = this.atHour(t, 0, hour);
      if (r < t) r = this.atHour(t, 1, hour);
      return r;
    },
    dayId(t) {
      const x = new Date(t);
      return x.getFullYear() + '-' + x.getMonth() + '-' + x.getDate();
    },

    // lúc tim đầy lại (ms) hoặc 0 (đang đầy / vô hạn tim) — d.lives, d.livesAt như js/lives.js
    livesFullAt(d, now) {
      const L = BR.Lives;
      const max = BR.CONFIG.lives.max;
      if (!L || L.infLeft(d, now) > 0) return 0;
      const s = { lives: d.lives, livesAt: d.livesAt };
      L.tick(s, now);
      if (s.lives >= max) return 0;
      return now + L.left(s, now) + (max - s.lives - 1) * BR.CONFIG.lives.regenMin * 60000;
    },
    // giờ nhắc Daily (ms) hoặc 0: tính năng chưa mở / đã nhận hết (trừ khi dailyDone)
    dailyAt(d, now, c) {
      const D = BR.Daily;
      if (!D) return 0;
      const v = D.view(d, now);
      if (!v.open || !v.on) return 0;
      if (v.done && !c.dailyDone) return 0;
      if (!v.free.claimed) {
        const eve = this.atHour(now, 0, c.dailyEve);
        if (eve - now >= c.minLead * 60000) return eve; // quà free hôm nay chưa nhận → tối nay
      }
      return this.atHour(now, 1, c.dailyAt); // sáng mai (qua 0 giờ quà làm mới)
    },

    /* Danh sách nhắc (chưa có chữ) cho bản lưu d lúc now: [{ id, kind, at, screen, channel }] theo giờ tăng dần.
     * Thuần theo (d, now, state) — state = this.st (kênh bị tắt thì bỏ loại đó). */
    plan(d, now, st) {
      const c = this.cfg();
      const np = this.ensure(d);
      const quiet = (np.ignored || 0) >= c.quiet;
      const ch = (st && st.channels) || {};
      const items = [];
      if (c.livesOn && !quiet && ch.rewards !== false) {
        const at = this.livesFullAt(d, now);
        if (at) items.push({ id: 'lives', kind: 'lives', at: this.noNight(at, c, c.wakeAt), screen: 'home', channel: 'rewards' });
      }
      if (c.dailyOn && ch.rewards !== false) {
        const at = this.dailyAt(d, now, c);
        if (at) items.push({ id: 'daily', kind: 'daily', at: this.noNight(at, c, c.dailyAt), screen: 'daily', channel: 'rewards' });
      }
      if (c.comebackOn && ch.comeback !== false) {
        for (const n of c.days) items.push({ id: 'comeback_' + n, kind: 'comeback', at: this.noNight(now + n * DAY, c, c.wakeAt), screen: 'home', channel: 'comeback' });
      }
      // ưu tiên: daily > lives > comeback (trong cùng loại: sớm trước); bỏ nhắc cách nhắc đã giữ < gapMin hoặc quá perDay / ngày
      const cap = quiet ? 1 : c.perDay;
      const keep = [];
      const perDay = {};
      for (const it of items.slice().sort((a, b) => PRI[a.kind] - PRI[b.kind] || a.at - b.at)) {
        if (keep.some((k) => Math.abs(k.at - it.at) < c.gapMin * 60000)) continue;
        const day = this.dayId(it.at);
        if ((perDay[day] || 0) >= cap) continue;
        perDay[day] = (perDay[day] || 0) + 1;
        keep.push(it);
      }
      return keep.sort((a, b) => a.at - b.at);
    },

    // chữ (BR.T — theo ngôn ngữ người chơi lúc đặt lịch). Tiêu đề = tên game
    textOf(it) {
      let body;
      if (it.kind === 'lives') body = BR.T('Lives are full! ❤️ Your next picture is waiting.');
      else if (it.kind === 'daily') body = BR.T('Your daily reward is ready 🎁');
      else if (it.id === 'comeback_1') body = BR.T('Your gems miss you! Come back and finish your picture.');
      else if (it.id === 'comeback_3') body = BR.T('Your picture is waiting! Come back and fill it in. 🧩');
      else body = BR.T("It's been a while! Your gems are waiting for you. 💎");
      return { title: 'Crystal Fill', body };
    },
    // Reminder của @horus/webgame (platform.notif.schedule)
    build(d, now, st) {
      return this.plan(d, now, st).map((it) => {
        const t = this.textOf(it);
        const r = { id: it.id, at: it.at, title: t.title, body: t.body, screen: it.screen, channel: it.channel };
        if (it.kind !== 'comeback') r.number = 1;
        return r;
      });
    },

    // ---- nối với SDK ----
    notif() {
      if (this.api) return this.api;
      return P && P.notif ? P.notif : null;
    },
    // dạng liveops.createNotify() trong bản lưu: { plan:[{k,at}], ignored, ask } — bản lưu cũ chỉ có notify (bool)
    ensure(d) {
      let np = d.notifyPlan;
      if (!np || typeof np !== 'object') np = d.notifyPlan = { plan: [], ignored: 0, ask: '' };
      if (!Array.isArray(np.plan)) np.plan = [];
      if (!(np.ignored >= 0)) np.ignored = 0;
      if (typeof np.ask !== 'string') np.ask = '';
      return np;
    },
    enabled() {
      const d = BR.Save && BR.Save.data;
      return !!d && d.notify !== false && this.cfg().on;
    },
    // đặt lịch được không: app cũ / trình duyệt (supported false) hoặc người chơi tắt thông báo của máy → không
    usable() {
      const st = this.st;
      if (!this.notif()) return false;
      if (st && st.supported === false) return false;
      if (st && st.supported && st.enabled === false) return false;
      return true;
    },
    async refresh() {
      const n = this.notif();
      if (!n || typeof n.state !== 'function') {
        this.st = null;
        return null;
      }
      try {
        this.st = (await n.state()) || null;
      } catch (e) {
        this.st = null;
      }
      return this.st;
    },
    log(name, params) {
      if (BR.Horus && BR.Horus.log) BR.Horus.log(name, params);
    },

    // Mở game (js/main.js › boot, sau Horus.afterLoad): xoá thông báo cũ, báo bộ lập lịch người chơi quay lại, nhớ nhắc được bấm
    start() {
      const n = this.notif();
      if (!n || !BR.Save || !BR.Save.data) return;
      const o = n.opened || null;
      this.back(o);
      this.refresh();
      if (o) this.pending = o;
    },
    // quay lại game (mở nguội hoặc resume): xoá lịch + số trên icon, noteReturn cho bộ lập lịch
    back(o) {
      const n = this.notif();
      const d = BR.Save && BR.Save.data;
      if (!n || !d) return;
      try {
        n.cancelAll();
      } catch (e) { /* không có thông báo: bỏ qua */ }
      const np = this.ensure(d);
      const st = this.st;
      const opt = { respond: this.cfg().respond, enabled: !st || !st.supported || st.enabled !== false };
      const LO = SDK && SDK.liveops;
      if (LO && LO.noteReturn) LO.noteReturn(np, Date.now(), (o && o.kind) || '', opt);
      else {
        // (không có SDK: cùng luật — chạm vào nhắc hoặc quay lại sớm là phản hồi, bỏ qua thì đếm ignored)
        const t = Date.now();
        const due = np.plan.filter((x) => x.at <= t);
        if ((o && o.kind) || (opt.respond > 0 && due.some((x) => t - x.at <= opt.respond * 60000))) np.ignored = 0;
        else if (opt.enabled) np.ignored += due.length;
        np.plan = [];
      }
    },
    // app ra nền (js/horus.js › P.on('pause')): chỉ 'bg'
    onPause(reason) {
      if (reason && reason !== 'bg') return;
      const n = this.notif();
      const d = BR.Save && BR.Save.data;
      if (!n || !d) return;
      this.schedule(Date.now());
    },
    // đặt lịch lúc now (tách khỏi onPause cho autotest). Trả về danh sách đã đặt ([] = không đặt gì)
    schedule(now) {
      const n = this.notif();
      const d = BR.Save.data;
      if (!n) return [];
      const np = this.ensure(d);
      if (!this.enabled() || !this.usable()) {
        // tắt (công tắc người chơi / Remote Config / từ chối quyền): không đặt gì, xoá lịch cũ nếu còn
        if (np.plan.length || this.last) {
          try {
            n.cancelAll();
          } catch (e) { /* bỏ qua */ }
          np.plan = [];
        }
        this.last = [];
        return [];
      }
      const list = this.build(d, now, this.st);
      try {
        n.schedule(list);
      } catch (e) {
        this.last = [];
        return [];
      }
      this.last = list;
      const LO = SDK && SDK.liveops;
      const rec = list.map((x) => ({ kind: x.id, at: x.at }));
      np.plan = LO && LO.planRecord ? LO.planRecord(rec) : rec.map((x) => ({ k: x.kind, at: x.at }));
      BR.Save.save();
      if (BR.Horus && BR.Horus.flush) BR.Horus.flush();
      if (list.length) this.log('notif_plan', { kinds: list.map((x) => x.id).join(','), n: list.length });
      return list;
    },
    // app quay lại (js/horus.js › P.on('resume')): xoá lịch, nạp lại quyền (người chơi có thể đổi trong cài đặt máy)
    onResume() {
      if (!this.notif()) return;
      this.back(null);
      this.refresh();
    },

    // ---- xin quyền ----
    /* Horus.afterWin gọi lúc người chơi bấm CLAIM / Next ở bảng thắng (bảng thắng sắp đóng), n = màn vừa thắng.
     * Trả về true = đã nhận việc: tự gọi next() đúng 1 lần sau khi người chơi trả lời hộp thoại của máy (hoặc quá waitMs); false = không hỏi, nơi gọi chạy tiếp như cũ. */
    afterWin(n, next) {
      const c = this.cfg();
      const d = BR.Save && BR.Save.data;
      const api = this.notif();
      if (!d || !api || !c.on || !c.askAfterLevel || !(n >= c.askAfterLevel) || d.notify === false) return false;
      if (BR.Tutorial && BR.Tutorial.run) return false; // (đang có bài hướng dẫn: lần thắng sau)
      const np = this.ensure(d);
      if (np.ask) return false; // đã hỏi một lần (được / từ chối / máy đã bật sẵn) — không hỏi lại
      const st = this.st;
      if (!st || !st.supported) return false; // trình duyệt / app cũ / chưa nạp xong: không hỏi, thử lần thắng sau
      if (st.enabled) {
        np.ask = 'ok'; // Android < 13 hoặc đã cho phép từ trước: không cần hỏi
        BR.Save.save();
        return false;
      }
      if (!st.canAsk) {
        np.ask = 'deny'; // đã từ chối hẳn: chỉ còn trang cài đặt máy, game không ép
        BR.Save.save();
        return false;
      }
      np.ask = 'ask'; // ghi trước khi mở hộp thoại: app bị tắt giữa chừng cũng không hỏi lại
      BR.Save.save();
      let went = false;
      const go = () => {
        if (went) return;
        went = true;
        clearTimeout(guard);
        next();
      };
      const guard = setTimeout(go, 60000);
      let pr;
      try {
        pr = Promise.resolve(api.ask()); // (gọi ngay: hộp thoại của máy mở liền)
      } catch (e) {
        pr = Promise.reject(e);
      }
      pr.then(
          (okAsk) => {
            np.ask = okAsk ? 'allow' : 'deny';
            BR.Save.save();
            this.log('notif_ask', { result: okAsk ? 'allow' : 'deny' });
            return this.refresh();
          },
          () => {
            np.ask = 'deny';
            BR.Save.save();
            this.log('notif_ask', { result: 'deny' });
          }
        )
        .then(go, go);
      return true;
    },

    // ---- bấm vào nhắc ----
    // Bấm lúc game đang chạy ('notif' của SDK) hoặc đã mở app từ nhắc (start → pending): mở đúng màn. Thông báo của app tự ghi notif_open
    onOpen(o) {
      if (!o) return;
      this.pending = null;
      this.route(o, 0);
    },
    // mở màn của nhắc o. Daily: bảng Daily khi đang ở Home (rảnh) và tính năng đã mở; nơi khác: chỉ về Home (Away.back lo khi sang ngày mới) — không cắt ngang màn chơi
    route(o, tries) {
      const U = BR.UI;
      const screen = o.screen || (o.kind === 'daily' ? 'daily' : 'home');
      if (screen !== 'daily') return false;
      const D = BR.Daily;
      if (!D || !U || !U.showDaily || !D.open(BR.Save.data)) return false;
      const idle = () => U.homeOn && !U.shopOn && !U.collOn && !U.buyEl && U.overlay && U.overlay.classList.contains('hidden');
      if (idle()) {
        U.showDaily();
        return true;
      }
      // mở nguội: Home đang dựng / pop-up gói đang hiện → đợi một chút (tối đa ~3 giây), hết lượt thì thôi (ô Daily có chấm đỏ)
      if ((tries || 0) < 10) setTimeout(() => this.route(o, (tries || 0) + 1), 300);
      return false;
    },
    // main.js gọi sau khi Home đã dựng
    routePending() {
      const o = this.pending;
      this.pending = null;
      if (o) this.route(o, 0);
    },
  };

  BR.Notify = Notify;
})();
