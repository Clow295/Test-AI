/* v0.9.181 Daily Reward (D517) — logic, lưu, quảng cáo (người chơi: "build thêm daily … dựa trên UI này"; chốt ../review-daily-reward/decisions.md 1–11).
 * Mỗi ngày: 1 quà miễn phí (Daily Free) + 4 nấc xem quảng cáo, nhận lần lượt 1 → 4 (nấc 1 mở ngay từ đầu ngày, không cần nhận quà miễn phí trước).
 * Làm mới lúc 0 giờ giờ máy (cả quà miễn phí và 4 nấc). Hiện khi đã thắng màn 10 (CONFIG.daily.fromLevel 11). Không tự bật (quyết định 10).
 * Save.data.daily = { day: 'YYYY-MM-DD' (ngày của trạng thái này), free: 0|1, step: 0..4 (số nấc đã nhận), hi: ms lớn nhất từng thấy (chống chỉnh lùi đồng hồ) }.
 * Hàm thuần (d = dữ liệu lưu, now = ms) như BR.Lives: cfg / roll / view / rewardFor / claimFree / claimStep / badge — tests.html, autotest gọi thẳng với giờ giả.
 * Hàm có tác dụng phụ (lưu + tracking + quảng cáo): free(done), watch(i, done). Không DOM, không BR.T — UI (js/ui.js › showDaily) lo chữ và hình. */
(function () {
  const BR = (window.BR = window.BR || {});
  const PL = 'daily_reward'; // placement quảng cáo thưởng (horus-game.json › ads.rewarded) — số nấc nằm ở placement_detail 'step_1..4'
  const N = 4; // số nấc xem quảng cáo
  const BACK_MS = 10 * 60000; // đồng hồ lùi quá 10 phút = bị chỉnh lùi (lùi ít hơn: đồng bộ giờ mạng, bỏ qua)
  const TYPES = ['hand', 'shuffle', 'pick', 'fill'];
  // mặc định lúc nạp file (trước Remote Config): giá trị gõ sai trên console thì quay về đây
  const DEF = Object.assign({}, (BR.CONFIG && BR.CONFIG.daily) || {});

  const clamp = (v, lo, hi, def) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : def;
  };
  /* 'coins:75' | 'hand:1' | 'shuffle|pick:1' (đổi loại theo ngày: ngày chẵn loại đầu, ngày lẻ loại sau) → { kind:'coins', coins } | { kind:'booster', types:[…], n } ; sai → null */
  const parseStep = (s) => {
    const m = /^\s*([a-z|]+)\s*:\s*(\d+)\s*$/i.exec(String(s == null ? '' : s));
    if (!m) return null;
    const what = m[1].toLowerCase();
    if (what === 'coins') {
      const c = clamp(m[2], 1, 100000, 0);
      return c > 0 ? { kind: 'coins', coins: c } : null;
    }
    const types = what.split('|').filter((t) => TYPES.indexOf(t) >= 0);
    if (!types.length || types.length !== what.split('|').length) return null;
    const n = clamp(m[2], 1, 10, 0);
    return n > 0 ? { kind: 'booster', types, n } : null;
  };
  // mã ngày giờ máy 'YYYY-MM-DD' — đúng như SDK.liveops.dayKey (đọc horus-sdk.js), viết lại ở đây để tests.html / máy không có SDK ra cùng mã (không lẫn với toDateString)
  const dayKey = (now) => {
    const t = new Date(now);
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  };
  // số thứ tự ngày (chẵn / lẻ chọn loại booster khi nấc ghi 'shuffle|pick')
  const dayNo = (key) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : 0;
  };
  const toMidnight = (now) => new Date(now).setHours(24, 0, 0, 0) - now;
  const fresh = () => ({ day: '', free: 0, step: 0, hi: 0 });

  const Daily = {
    PL,
    busy: false, // đang chờ quảng cáo của một nấc (chạm lần hai không làm gì)
    dayKey,
    toMidnight,

    // CONFIG.daily sau Remote Config / ?daily=, đã kẹp trong khoảng hợp lý
    cfg() {
      const C = (BR.CONFIG && BR.CONFIG.daily) || {};
      const steps = [];
      for (let i = 0; i < N; i++) {
        const k = 's' + (i + 1);
        steps.push(parseStep(C[k]) || parseStep(DEF[k]) || { kind: 'coins', coins: 50 });
      }
      return {
        on: Number(C.on) !== 0 && C.on !== false,
        fromLevel: clamp(C.fromLevel, 1, 100000, DEF.fromLevel || 11),
        free: clamp(C.free, 1, 100000, DEF.free || 50),
        lockedCoins: clamp(C.lockedCoins, 1, 100000, DEF.lockedCoins || 100),
        steps,
      };
    },

    /* Sang ngày mới (0 giờ giờ máy) → quà miễn phí + 4 nấc làm lại từ đầu. Đồng hồ bị chỉnh lùi (now < hi - 10 phút): KHÔNG làm lại, giữ phần đã nhận,
     * nhận ngày của giờ mới làm "hôm nay" và hạ hi xuống now — chỉnh lùi không được thêm quà, người chỉnh nhầm thì nửa đêm kế tiếp vẫn làm mới bình thường (như BR.Lives.tick).
     * Lùi ít (≤ 10 phút, đồng bộ giờ mạng): không làm gì. Chỉnh tiến thì không chặn được khi không có giờ server (như tim). Trả về true nếu d.daily đổi (nên lưu). */
    roll(d, now) {
      let s = d.daily;
      let changed = false;
      if (!s || typeof s !== 'object') {
        s = d.daily = fresh();
        changed = true;
      }
      if (typeof s.day !== 'string') (s.day = ''), (changed = true);
      if (s.free !== 1 && s.free !== 0) (s.free = s.free ? 1 : 0), (changed = true);
      const st = clamp(s.step, 0, N, 0);
      if (st !== s.step) (s.step = st), (changed = true);
      if (!(s.hi >= 0)) (s.hi = 0), (changed = true);
      const key = dayKey(now);
      if (now < s.hi) {
        if (now >= s.hi - BACK_MS) return changed; // lùi ít: coi như cùng lúc
        s.hi = now; // chỉnh lùi: giữ phần đã nhận
        if (s.day !== key) s.day = key;
        return true;
      }
      s.hi = now; // (mốc giờ tăng dần: không tính là "đổi" — lưu theo lần lưu kế)
      if (s.day !== key) {
        s.day = key;
        s.free = 0;
        s.step = 0;
        return true;
      }
      return changed;
    },

    // đã tới màn mở tính năng chưa (thắng màn fromLevel-1 → maxLevel ≥ fromLevel)
    open(d, c) {
      const k = c || this.cfg();
      return k.on && (d.maxLevel || 1) >= k.fromLevel;
    },

    // booster đã mở với người chơi chưa: đã xem bảng BOOSTER MỚI, hoặc đã qua hẳn màn mở (maxLevel > mốc — quà hướng dẫn boosterGift ở màn mở không bị nuốt, js/game.js › boosterIntro)
    unlocked(type, d) {
      if ((d.seenBoosters || {})[type]) return true;
      const at = ((BR.CONFIG && BR.CONFIG.boosterUnlock) || {})[type] || 0;
      return (d.maxLevel || 1) > at;
    },

    /* Quà THẬT của nấc i (0..3) với người chơi d: { kind:'coins', coins } | { kind:'booster', booster, n }.
     * Nấc booster: loại của ngày (nấc ghi 'shuffle|pick' đổi theo ngày); loại đó chưa mở mà loại kia mở rồi → loại kia; chưa mở loại nào → lockedCoins coin
     * (quyết định 7: thẻ hiện đúng thứ sẽ nhận — UI vẽ theo kết quả này, cùng hàm lúc trao). fallback = loại booster gốc khi đã đổi sang coin. */
    rewardFor(i, d, c) {
      const k = c || this.cfg();
      const sp = k.steps[i];
      if (!sp) return null;
      if (sp.kind === 'coins') return { kind: 'coins', coins: sp.coins };
      const t = sp.types;
      const want = t[dayNo((d.daily && d.daily.day) || '') % t.length];
      const got = this.unlocked(want, d) ? want : t.find((x) => this.unlocked(x, d));
      if (got) return { kind: 'booster', booster: got, n: sp.n };
      return { kind: 'coins', coins: k.lockedCoins, fallback: want };
    },

    /* Bảng cho UI (gọi roll trước — sửa d.daily nếu sang ngày):
     * { on, open, free:{ ready, claimed, coins, nextIn }, steps:[{ i, kind, coins?, booster?, n?, fallback?, state:'claimed'|'ready'|'locked' } ×4],
     *   resetIn (ms tới 0 giờ), badge (có gì nhận được), done (nhận hết hôm nay), credit (nấc kế được miễn xem — quảng cáo trước bị ngắt, js/horus.js › recoverAds), busy } */
    view(d, now) {
      this.roll(d, now);
      const c = this.cfg();
      const s = d.daily;
      const open = this.open(d, c);
      const resetIn = toMidnight(now);
      const claimed = s.free === 1;
      const free = { ready: open && !claimed, claimed, coins: c.free, nextIn: claimed ? resetIn : 0 };
      const steps = [];
      for (let i = 0; i < N; i++) {
        const r = this.rewardFor(i, d, c);
        steps.push(Object.assign({ i }, r, { state: i < s.step ? 'claimed' : i === s.step && open ? 'ready' : 'locked' }));
      }
      const badge = free.ready || steps.some((x) => x.state === 'ready');
      return {
        on: c.on, open, free, steps, resetIn, badge,
        done: claimed && s.step >= N,
        credit: !!(d.adCredit && d.adCredit[PL]),
        busy: this.busy,
      };
    },
    // chấm đỏ nút Home: còn quà nhận được (miễn phí hoặc nấc kế)
    badge(d, now) {
      return this.view(d, now).badge;
    },

    // trao quà r vào bản lưu d (hàm thuần)
    grant(d, r) {
      if (r.kind === 'coins') d.coins = (d.coins || 0) + r.coins;
      else {
        if (!d.boosters) d.boosters = {};
        d.boosters[r.booster] = (d.boosters[r.booster] || 0) + r.n;
      }
    },
    // nhận quà miễn phí hôm nay (hàm thuần) → quà | null (chưa mở / đã nhận)
    claimFree(d, now) {
      this.roll(d, now);
      const c = this.cfg();
      if (!this.open(d, c) || d.daily.free === 1) return null;
      const r = { kind: 'coins', coins: c.free };
      this.grant(d, r);
      d.daily.free = 1;
      return r;
    },
    // nhận nấc i (hàm thuần) → quà (kèm i) | null — chỉ nấc kế tiếp (i === d.daily.step) nhận được
    claimStep(d, i, now) {
      this.roll(d, now);
      const c = this.cfg();
      if (!this.open(d, c) || i !== d.daily.step || i < 0 || i >= N) return null;
      const r = Object.assign({ i }, this.rewardFor(i, d, c));
      this.grant(d, r);
      d.daily.step = i + 1;
      return r;
    },

    // lưu + số liệu sau khi trao (detail 'free' | 'step_1..4')
    after(r, detail) {
      BR.Save.save();
      const H = BR.Horus;
      const ad = detail !== 'free';
      if (r.kind === 'coins') {
        if (H) H.earn(r.coins, 'daily', detail); // (js/tracking.js › earn: reason reward / watch_ads, placement daily_reward)
      } else if (BR.Track) BR.Track.boosterEarn(r.booster, r.n, ad ? 'watch_ads' : 'reward', PL, detail);
      if (H) H.log('daily_claim', { step: detail, kind: r.kind, value: r.kind === 'coins' ? r.coins : r.n, booster: r.booster || '' });
    },

    // nút Daily Free: done(quà | null)
    free(done) {
      const d = BR.Save.data;
      const r = this.claimFree(d, Date.now());
      if (r) this.after(r, 'free');
      if (done) done(r);
      return r;
    },

    /* nút CLAIM của nấc i: xem quảng cáo thưởng rồi trao. done(quà | null) gọi đúng một lần:
     * - nấc chưa tới lượt / đã nhận / tính năng chưa mở / đang chờ quảng cáo khác → done(null) ngay (bấm hai lần không làm gì);
     * - không có quảng cáo, đóng giữa chừng, lỗi → done(null), không đổi gì (toast 'No video right now' do js/horus.js › rewarded hiện);
     * - có adCredit (quảng cáo trước đã xem hết mà bị tắt app — recoverAds) → trao luôn không xem.
     * Xem xong mà đã qua 0 giờ (bắt đầu 23:59, xong 00:01): trao nấc đang tới lượt của ngày mới, người chơi không mất quà đã xem.
     * Trả về true nếu đã bắt đầu (UI khoá nút tới khi done). */
    watch(i, done) {
      const cb = done || (() => {});
      if (this.busy || (BR.Horus && BR.Horus.asking)) {
        cb(null);
        return false;
      }
      const d = BR.Save.data;
      const now = Date.now();
      const v = this.view(d, now);
      const st = v.steps[i];
      if (!v.open || !st || st.state !== 'ready') {
        cb(null);
        return false;
      }
      this.busy = true;
      const day = d.daily.day;
      let given = false;
      const give = () => {
        if (given) return;
        given = true;
        this.busy = false;
        const t = Date.now();
        let r = this.claimStep(d, i, t);
        if (!r && d.daily.day !== day) r = this.claimStep(d, d.daily.step, t);
        if (r) this.after(r, 'step_' + (r.i + 1));
        cb(r);
      };
      const fin = () => {
        if (given) return;
        this.busy = false;
        cb(null);
      };
      if (!(((BR.CONFIG.adSlot || {}).seconds || 0) > 0) || !BR.Horus) {
        give(); // (tự kiểm tra: CONFIG.adSlot.seconds 0 = thưởng ngay, như BR.AdSlot.watch)
        return true;
      }
      // (gọi thẳng Horus.rewarded thay vì AdSlot.watch để biết lúc quảng cáo không trao — nó trả lời bằng promise)
      Promise.resolve(BR.Horus.rewarded(PL, give, st.kind === 'coins' ? st.coins : 0)).then(fin, fin);
      return true;
    },
  };

  BR.Daily = Daily;
})();
