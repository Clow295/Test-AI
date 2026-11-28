/* Lưu tiến độ + số liệu playtest vào localStorage (dữ liệu thuần, có version).
 * v0.9.181 đợt 16 (D531, người chơi: "check lại cả phần migrate data"): đọc bản lưu KHÔNG BAO GIỜ xoá tiến độ —
 * - Trước: lệch `v` (saveVersion) hay coins sai kiểu là load() bỏ hết, về bản mới (tăng saveVersion một lần là mất tiến độ mọi người chơi); Object.assign nông (object con không được bù, sai kiểu giữ nguyên).
 * - Nay: chuỗi migrate theo version (MIGRATE[v]: v → v+1, chạy lần lượt tới CONFIG.saveVersion); bản lưu của bản game MỚI HƠN (v lớn hơn) vẫn nạp, giữ nguyên v + mọi trường lạ (ghi lại không mất gì,
 *   bản gốc cất thêm ở <saveKey>.newer); thiếu v coi như v1. Các bước bù theo trường đã có (slot→pick, wins, freeSlot, freeLid, boosterCatch, freeRevive) thành bước có tên trong STEPS, kết quả y như cũ.
 * - Bù mặc định SÂU + kiểm kiểu từng trường (cùng luật HorusSDK.save.fill: object con bù tới mọi tầng, số phải hữu hạn, đúng / sai, chữ, mảng; sai kiểu → mặc định của trường đó, phần còn lại giữ),
 *   kẹp vài giá trị (màn ≥ 1, coin / tim / lần thắng / booster ≥ 0, âm lượng 0–1).
 * - Bản tốt gần nhất: mỗi lần mở game đọc được bản lưu → chép nguyên chuỗi đó sang <saveKey>.bak. JSON hỏng (không đọc được) → cất bản hỏng ở <saveKey>.bad, lấy lại .bak, rồi bản dự phòng
 *   trong app (platform.save.backup); chỉ khi cả hai đều không dùng được mới là bản mới. Event save_recover { from: bak | app | none }.
 * - Vì sao không dùng thẳng HorusSDK.save.createSaveStore: kho của SDK cũng không nạp bản lưu có `v` khác (người chơi mất tiến độ — đúng điều cần tránh) và không có bản tốt gần nhất; luật bù / kiểm
 *   kiểu thì chép y hệt (fill), JSON lưu giữ nguyên hình dạng cũ (không thêm _seal / econ). Xung đột cloud: js/horus.js › cloudRules (parse = Save.parse), cloudConflict. */
(function () {
  const BR = (window.BR = window.BR || {});
  const BAK = '.bak'; // bản tốt gần nhất (chuỗi JSON đọc được ở lần mở game gần nhất)
  const BAD = '.bad'; // bản hỏng gần nhất (để hỗ trợ xem lại, không bao giờ đọc vào game)
  const NEWER = '.newer'; // bản gốc của bản game mới hơn (v lớn hơn saveVersion) lần đầu gặp
  const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
  const get = (k) => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null; // (file:// bị chặn localStorage)
    }
  };
  const set = (k, v) => {
    try {
      localStorage.setItem(k, v);
      return true;
    } catch (e) {
      return false;
    }
  };

  /* Bù mặc định sâu, kiểm kiểu — cùng luật HorusSDK.save.fill (horus-sdk.d.ts: "saved's values over defaults (in place, to any depth); wrong kinds fall back to the default"):
   * trường có trong defaults: object → bù tiếp bên trong (bản lưu không phải object thì giữ mặc định) · mảng → lấy mảng đã lưu · số → chỉ số hữu hạn · đúng / sai · chữ → cùng kiểu, không thì mặc định ·
   * mặc định null (resume) → lấy mọi giá trị; trường không có trong defaults (noAds, lang, adPend…) → chép nguyên. Viết lại ở đây để không phụ thuộc SDK (tests.html, trang công cụ). */
  function fill(def, saved) {
    if (!isObj(saved)) return def;
    for (const k of Object.keys(saved)) {
      const s = saved[k];
      if (s === undefined) continue;
      if (!(k in def)) {
        def[k] = s;
        continue;
      }
      const d = def[k];
      if (isObj(d)) {
        if (isObj(s)) fill(d, s);
      } else if (Array.isArray(d)) {
        if (Array.isArray(s)) def[k] = s;
      } else if (typeof d === 'number') {
        if (typeof s === 'number' && Number.isFinite(s)) def[k] = s;
      } else if (typeof d === 'boolean' || typeof d === 'string') {
        if (typeof s === typeof d) def[k] = s;
      } else def[k] = s;
    }
    return def;
  }

  /* Chuỗi migrate theo version: MIGRATE[v](d) sửa bản lưu đã đọc (chưa bù mặc định) từ định dạng v sang v+1. saveVersion còn là 1 (từ v0.9.112) nên chưa có bước nào.
   * Đổi cấu trúc sau này: thêm MIGRATE[1] = (d) => { … }, rồi tăng CONFIG.saveVersion lên 2 — bản lưu cũ đi qua bước đó, không bao giờ bị bỏ. Thêm trường mới thì KHÔNG cần tăng version (defaults + fill). */
  const MIGRATE = {};

  /* Các bước bù theo trường (không đổi version, mỗi lần nạp đều chạy, tự kiểm điều kiện trên bản ĐÃ LƯU `d` nên chạy lại không đổi gì): before(d) trước khi bù mặc định, after(s, d) sau
   * (s = bản đã bù). Giữ đúng thứ tự cũ của load() — freeLid đọc freeSlot đã bù. */
  const STEPS = [
    // v0.9.10: booster Thêm ô (slot) thành Chọn xe (pick) — lượt Thêm ô còn lại chuyển sang Chọn xe
    {
      name: 'slotToPick',
      before(d) {
        const b = d.boosters;
        if (!isObj(b)) return;
        if (b.slot != null && b.pick == null) b.pick = b.slot;
        delete b.slot;
      },
    },
    // v0.9.60 bản lưu cũ chưa đếm lần thắng: tính theo màn đã qua
    {
      name: 'wins',
      after(s, d) {
        if (typeof d.wins !== 'number') s.wins = Math.max(0, (s.maxLevel || 1) - 1);
      },
    },
    // v0.9.180 đợt 6 lần mở nắp ô 5 đầu tiên miễn phí là phần của bài màn adSlot.from — bản lưu cũ đã qua màn đó coi như đã dùng (không bật bài nắp / quà bất ngờ cho người chơi cũ)
    {
      name: 'freeSlot',
      after(s, d) {
        if (typeof d.freeSlot !== 'number') s.freeSlot = (s.maxLevel || 1) > ((BR.CONFIG.adSlot || {}).from || 0) ? 1 : 0;
      },
    },
    /* v0.9.181 đợt 15 (D519) bản lưu trước đợt 15 (chưa có freeLid): người chơi cũ không có bài hướng dẫn thua / "+" của L1–L2 → còn đúng 1 lần tự chạm miễn phí nếu chưa dùng lần miễn phí cũ
     * (freeSlot 1 = đã dùng → hết). */
    {
      name: 'freeLid',
      after(s, d) {
        if (typeof d.freeLid === 'number') return;
        const ff = Math.max(0, (BR.CONFIG.adSlot || {}).firstFree || 0);
        s.freeLid = (s.maxLevel || 1) > 2 ? (s.freeSlot ? ff : Math.max(0, ff - 1)) : 0;
      },
    },
    /* v0.9.181 đợt 15 (D519 vòng 2, người chơi: "players whose save is already past level 9 … and never saw the Grab intro get it once at their next level"): Grab mở 14 → 9 —
     * bản lưu có TỪ TRƯỚC bản này (chưa có freeLid: lần đầu nạp ở bản đợt 15) đã qua màn mở Grab mà chưa xem bảng Grab → ghi boosterCatch ['hand'] (một lần, lưu lại); bản lưu mới
     * (Save.reset / người mới / bản lưu tự kiểm tra tạo ở màn cao) không bao giờ có. Chỉ Grab: các booster khác không dời mốc. */
    {
      name: 'boosterCatch',
      after(s, d) {
        if (d.freeLid != null) return;
        const uh = (BR.CONFIG.boosterUnlock || {}).hand || 0;
        const seenB = s.seenBoosters || {};
        s.boosterCatch = uh > 0 && Math.max(s.level || 1, s.maxLevel || 1) > uh && !seenB.hand ? ['hand'] : [];
      },
    },
    // v0.9.181 đợt 15 (D519) hồi sinh miễn phí: bản lưu cũ đã từng thua (stats.fails) coi như đã qua "lần chết đầu"
    {
      name: 'freeRevive',
      after(s, d) {
        if (typeof d.freeRevive !== 'number') s.freeRevive = Object.values(s.stats || {}).some((x) => x && x.fails > 0) ? 1 : 0;
      },
    },
  ];

  // Kẹp giá trị (sau khi đã đúng kiểu): số âm / màn 0 / âm lượng ngoài 0–1 không bao giờ là bản lưu thật — kẹp về chỗ gần nhất, không về mặc định
  const atLeast = (s, k, min) => {
    if (typeof s[k] === 'number' && s[k] < min) s[k] = min;
  };
  function clampValues(s) {
    for (const k of ['level', 'maxLevel']) s[k] = Math.max(1, Math.floor(s[k]));
    for (const k of ['coins', 'wins', 'lives', 'livesAt', 'freeSlot', 'freeLid', 'freeRevive']) atLeast(s, k, 0);
    for (const k of ['soundVol', 'musicVol']) s[k] = Math.min(1, Math.max(0, s[k]));
    for (const k of Object.keys(s.boosters)) {
      const n = s.boosters[k];
      if (typeof n !== 'number' || !Number.isFinite(n)) s.boosters[k] = 0;
      else if (n < 0) s.boosters[k] = 0;
    }
    if (!isObj(s.resume)) s.resume = null; // (ván dở: Game.resumeSnap còn kiểm màn / khoá / chữ ký)
    for (const k of ['buys', 'collClaim', 'collAsk', 'boosterCatch']) s[k] = s[k].filter((x) => x != null);
  }

  const Save = {
    data: null,
    MIGRATE,
    STEPS,
    fill,
    keys: { bak: BAK, bad: BAD, newer: NEWER },
    lastLoad: null, // lần nạp gần nhất: { from (v đã lưu), newer, steps (bước version đã chạy), recovered: '' | bak | app | none } — cho autotest / Dev
    locked: false, // true = không ghi nữa (đang tải lại trang sau khi lấy bản cloud — js/horus.js › cloudDecide)

    defaults() {
      const C = BR.CONFIG;
      return {
        v: C.saveVersion, level: 1, maxLevel: 1, coins: C.startCoins,
        boosters: Object.assign({}, C.startBoosters), sound: true, soundVol: 1, musicVol: 0.5, notify: true, lives: C.lives.max, livesAt: 0, speed: C.defaultSpeed, preview: C.previewDefault, seenHints: {}, stats: {},
        seenTut: {}, // v0.8.5: hướng dẫn từng bước đã xem (theo kịch bản: basic1..3, mystery, link, ice, blaster)
        seenBoosters: {}, // v0.9.6: bảng "BOOSTER MỚI" đã xem (shuffle, hand, pick, fill — v0.9.10 pick thay slot)
        freeSlot: 0, // v0.9.180 đợt 6 lần mở nắp ô 5 miễn phí đã dùng (0/1 — chỉ còn để đọc bản lưu cũ; v0.9.181 đợt 15 thay bằng freeLid)
        freeLid: 0, // v0.9.181 đợt 15 (D519): SỐ lần mở nắp ô 5 miễn phí đã dùng (js/ad-slot.js › freeLeft, tối đa CONFIG.adSlot.firstFree = 1 lần bài hướng dẫn L1/L2 + 1 lần tự chạm)
        boosterCatch: [], // v0.9.181 đợt 15 (D519 vòng 2): booster cần hiện bù bảng "BOOSTER MỚI" ở màn kế (bản lưu cũ đã qua mốc mở mới — js/game.js › newBooster); chỉ 'hand'
        freeRevive: 0, // v0.9.181 đợt 15 (D519): lần hồi sinh miễn phí ở bảng Out of space đã dùng / đã bỏ (js/game.js › freeReviveLeft) — một lần mỗi bản lưu
        buys: [], adCredit: {}, // v0.9.48 js/horus.js: đơn mua đã giao (mỗi token một lần), quảng cáo đã xem hết mà chưa được thưởng; adPend = quảng cáo đang xem
        // v0.9.60 quảng cáo xen giữa (js/horus.js › afterWin): số lần thắng, nhịp quảng cáo (monetize.pacingState của SDK), ngày cài + phiên chơi (liveops), số quảng cáo xen giữa trong ngày; offers = bảng No Ads tự mở (monetize.offerState)
        wins: 0, ads: {}, meta: {}, interDay: { day: '', n: 0 },
        collClaim: [], // v0.9.180 trang Collection đã nhận thưởng (số trang — js/ui.js › claimColl)
        collAsk: [], // v0.9.180 trang đã hiện màn nhận thưởng sau CLAIM màn thắng (mỗi trang hỏi một lần — js/ui.js › showCollReward)
        trk: {}, // v0.9.180 đợt 8 tracking (js/tracking.js): uid, hiStart, loop, lastDay, dayCount, init — không đổi saveVersion (Object.assign bù cho bản lưu cũ)
        resume: null, // v0.9.180 đợt 10 ván đang chơi dở đã lưu (Settings › SAVE PROGRESS — js/game.js › writeSnap, js/resume.js); null = không có. Không đổi saveVersion
        notifyPlan: { plan: [], ignored: 0, ask: '' }, // v0.9.181 đợt 15 thông báo nhắc chơi (D524, js/notify.js): lịch đã đặt lần ra nền gần nhất (liveops.planRecord), số lần bỏ qua liền (liveops.noteReturn), đã xin quyền chưa ('' chưa · ask · allow · deny · ok) — Save.data.notify (bool) vẫn là công tắc. Không đổi saveVersion: Notify.ensure bù cho bản lưu cũ
        daily: { day: '', free: 0, step: 0, hi: 0 }, // v0.9.181 Daily Reward (D517, js/daily.js): ngày của trạng thái, quà miễn phí đã nhận, số nấc quảng cáo đã nhận, mốc giờ lớn nhất (chống chỉnh lùi). Không đổi saveVersion — bản lưu cũ: Daily.roll tự bù
        ab: { inter: '' }, // v0.9.181 đợt 15 (D525) nhóm A/B quảng cáo xen giữa: '' chưa chia · 'A' · 'B' · 'old' (bản lưu cũ / A/B tắt: không vào thử nghiệm). Không đổi saveVersion — js/horus.js › abAssign
      };
    },


    /* Bản lưu đã đọc (object, sẽ bị sửa) → bản đầy đủ của bản game này: chuỗi migrate theo version → bước before → bù mặc định sâu + kiểm kiểu → bước after → kẹp giá trị.
     * info (không bắt buộc) nhận { from, newer, steps }. */
    normalize(d, info) {
      const cur = BR.CONFIG.saveVersion;
      let v = Number.isInteger(d.v) && d.v >= 1 ? d.v : 1; // (thiếu / hỏng v: bản lưu cũ nhất = v1)
      const out = info || {};
      out.from = v;
      out.newer = v > cur ? v : 0;
      out.steps = [];
      for (; v < cur; v++) {
        if (MIGRATE[v]) {
          MIGRATE[v](d);
          out.steps.push(v + '→' + (v + 1));
        }
      }
      d.v = Math.max(v, cur); // bản mới hơn: giữ nguyên v của nó
      for (const st of STEPS) if (st.before) st.before(d);
      const s = fill(this.defaults(), d);
      s.v = d.v;
      // màn hỏng mà màn kia còn: lấy màn kia (không về màn 1 khi chỉ một trong hai hỏng)
      const okLv = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 1;
      if (!okLv(d.level) && okLv(d.maxLevel)) s.level = d.maxLevel;
      if (!okLv(d.maxLevel) && okLv(d.level)) s.maxLevel = d.level;
      for (const st of STEPS) if (st.after) st.after(s, d);
      clampValues(s);
      return s;
    },

    // Chuỗi JSON → bản lưu đầy đủ, hoặc null khi không đọc được / không phải bản lưu của game (cần ít nhất level, maxLevel hoặc coins là số). Dùng cả cho cloud save (js/horus.js › cloudRules)
    parse(json, info) {
      if (typeof json !== 'string' || !json) return null;
      let o = null;
      try {
        o = JSON.parse(json);
      } catch (e) {
        return null;
      }
      if (!isObj(o) || !['level', 'maxLevel', 'coins'].some((k) => typeof o[k] === 'number')) return null;
      try {
        return this.normalize(o, info);
      } catch (e) {
        return null;
      }
    },

    load() {
      const key = BR.CONFIG.saveKey;
      const raw = get(key);
      const info = { recovered: '' };
      let s = raw ? this.parse(raw, info) : null;
      if (s) {
        if (get(key + BAK) !== raw) set(key + BAK, raw); // bản tốt gần nhất = bản vừa đọc được
        if (info.newer && get(key + NEWER) == null) set(key + NEWER, raw);
      } else if (raw) {
        // JSON hỏng: cất lại để xem, lấy bản tốt gần nhất rồi bản dự phòng trong app; không được mới về bản mới
        set(key + BAD, raw.length > 500000 ? raw.slice(0, 500000) : raw);
        const app = BR.Horus && BR.Horus.backupJson ? BR.Horus.backupJson() : null;
        for (const [from, json] of [['bak', get(key + BAK)], ['app', app]]) {
          const t = json && json !== raw ? this.parse(json, info) : null;
          if (t) {
            s = t;
            info.recovered = from;
            break;
          }
        }
        if (!s) info.recovered = 'none';
      }
      this.data = s || this.defaults();
      this.lastLoad = info;
      if (info.recovered) {
        if (s) this.save(); // ghi đè bản hỏng bằng bản lấy lại (bản hỏng vẫn ở .bad)
        if (BR.Horus && BR.Horus.log) BR.Horus.log('save_recover', { from: info.recovered });
      }
      return this.data;
    },

    save() {
      if (this.locked || !this.data) return;
      const json = JSON.stringify(this.data);
      BR.Horus.mirror(json); // v0.9.48 bản dự phòng trong app + cloud save: cài lại game vẫn còn tiến độ
      set(BR.CONFIG.saveKey, json); // (file:// bị chặn localStorage thì vẫn chơi được, chỉ không lưu)
    },

    stat(levelId) {
      const s = this.data.stats;
      if (!s[levelId]) s[levelId] = { plays: 0, wins: 0, fails: 0, continues: 0, bestMs: 0, totalWinMs: 0, parks: 0, boosters: 0 };
      return s[levelId];
    },

    reset() {
      this.data = this.defaults();
      this.save();
      const json = get(BR.CONFIG.saveKey);
      if (json) set(BR.CONFIG.saveKey + BAK, json); // (bản tốt gần nhất không giữ tiến độ trước khi xoá)
    },
  };

  BR.Save = Save;
})();
