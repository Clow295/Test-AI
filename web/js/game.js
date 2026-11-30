/* Điều khiển ván chơi: nhận lượt thả khối (từ drag.js) → gọi luật → phát lại sự kiện bằng hoạt ảnh. */
(function () {
  const BR = (window.BR = window.BR || {});
  // v0.9.27: lượt dựng lại cả hàng xe / dãy ô chờ chạy một mình (đợt tự sort cũng vậy); lượt thả lúc đó xếp hàng
  const SOLO = new Set(['reshuffle', 'grab', 'superfill', 'slotAdded']);
  // v0.9.27: hình phải theo đúng thứ tự luật dù nhiều xe đổ chồng nhau (Game.waitTurn)
  const ORDERED = new Set(['iceBreak', 'shoot', 'blasterGone', 'win', 'fail']);
  // v0.9.31: phần sau khi cả 2 xe nối xích đã đổ xong (Game.playPair)
  const POUR_END = new Set(['park', 'slots', 'win', 'fail']);

  const Game = {
    state: null,
    def: null,
    busy: false,
    live: [], // v0.9.27: các lượt đang phát hình, cũ trước: {solo, ordered, done}
    queued: null, // lượt thả trong lúc booster / đợt tự sort còn chạy: {id, opts, ids}
    gen: 0,
    levelNo: 1,

    /* Vào màn từ giao diện: màn chưa tạo (tranh 32×32 tạo mất ~1 giây) thì hiện "Đang tạo màn…" trước rồi mới tạo,
     * để màn hình không đứng hình im lặng. Màn đã tạo / đã lưu trên máy thì vào ngay. */
    play(n, opts) {
      BR.UI.hideHome(); // v0.9.33: vào màn từ màn hình chính
      const total = BR.LEVEL_COUNT;
      const num = ((Math.max(1, Math.round(n)) - 1) % total) + 1;
      // v0.9.181 đợt 16 (D526 Level online): màn của bộ level online chưa đọc xong (levels.get, IndexedDB) → chờ tối đa CONFIG.levelsOnline.waitMs (quá 150 ms mới hiện "Loading level…")
      // rồi vào màn; không có bộ online / đã đọc xong → vào ngay như cũ. Hết giờ chờ → màn có sẵn.
      if (BR.Horus.levelPending && BR.Horus.levelPending(num)) {
        const token = ++this.playToken;
        this.lvWaiting = token;
        const shown = setTimeout(() => {
          BR.UI.hide();
          BR.UI.loading(true, BR.T('Loading level {n}…', { n: num }));
        }, 150);
        BR.Horus.levelWait(num).then(() => {
          clearTimeout(shown);
          if (this.lvWaiting === token) this.lvWaiting = 0;
          BR.UI.loading(false);
          if (token === this.playToken) this.play(n, opts);
        });
        return;
      }
      const def = BR.getLevelDef(num);
      const o = opts || {};
      // v0.9.12 (người chơi: "bỏ frame thông báo trước khi vào hard level đi"): màn Khó / Siêu khó vào thẳng như màn thường —
      // chỉ còn hiệu ứng đầu lâu + nháy đỏ lúc vào (intro → UI.hardSplash).
      if (BR.Generator.isGenerated(def)) return this.start(num, o);
      BR.UI.hide();
      BR.UI.loading(true, BR.T('Loading level {n}…', { n: num }));
      const token = ++this.playToken;
      setTimeout(() => {
        if (token !== this.playToken) return;
        try {
          this.start(num, o);
        } finally {
          BR.UI.loading(false);
        }
      }, 60);
    },
    playToken: 0,
    lvWaiting: 0, // v0.9.181 đợt 16 (D526): play() đang chờ đọc màn online (main.js không dựng màn ngầm chen vào)

    // quiet: dựng màn phía sau màn hình chính, chưa hiện gợi ý (gọi intro() khi bắt đầu chơi).
    start(n, opts) {
      // v0.9.180 đợt 10 lưu ván dở: ván đã lưu đang chạy thì ghi nốt lần lưu đang hẹn (writeSnap) trước khi dựng lại; dựng lại đúng màn của bản lưu (Away.back đổi ngày, PLAY ở Home)
      // = lượt tracking chỉ tạm dừng (hold — vào lại có game_start play_type resume, cùng play_id), không game_end quit
      this.flushSnap();
      const rs = BR.Save.data.resume;
      const tp = BR.Track && BR.Track.play;
      if (BR.Track && rs && rs.level === n && rs.trk && tp && tp.id === rs.trk.id) BR.Track.hold();
      else if (BR.Track) BR.Track.endOpen('quit'); // v0.9.180 đợt 8 tracking: lượt cũ còn mở (vd. Away.back đổi ngày về Home) → game_end quit
      this.gen++;
      this.playToken++;
      BR.Tween.clear();
      BR.FX.clear();
      if (BR.Tutorial) BR.Tutorial.stop();
      if (BR.Combo) BR.Combo.reset(); // v0.9.181 đợt 17 (D530): vào màn → combo về 0, chữ khen đang hiện tắt
      if (!(opts && opts.quiet)) BR.UI.hide();
      if (BR.Drag) BR.Drag.reset();
      this.busy = false;
      this.live = [];
      this.queued = null;
      this.freshBooster = null; // nút booster vừa mở nhấp nháy tới lần dùng đầu (v0.9.6)
      this.slotTutShown = false; // ván này đã hiện / đã dùng Thêm ô rồi: không mở hướng dẫn Thêm ô nữa (v0.9.8)
      const def = BR.getLevelDef(n);
      this.def = def;
      this.levelNo = n;
      const layout = BR.Generator.generate(def);
      const fresh = () => {
        const st = BR.Rules.createState(layout);
        st.plainEnd = true; // v0.9.44: xe cuối màn theo luật phần dư thường (Rules.play)
        st.layout = BR.Pictures.shownLayout(layout, n); // v0.9.26: màu vẽ ra tươi hơn màu tranh (Pictures.vivid); v0.9.31: tách màu gần nhau
        return st;
      };
      this.state = fresh();
      if (BR.PickBooster) BR.PickBooster.clear(true); // v0.9.10 booster Chọn xe đang chờ chọn vùng: bỏ (v0.9.20 kể cả Grab, Magnet; camera về ngay)
      if (BR.AdSlot) BR.AdSlot.apply(this.state, n); // v0.9.10 ô chờ cuối khoá chờ xem quảng cáo
      /* v0.9.180 đợt 10 (người chơi: "… lưu tiến trình đang chơi dở cho user, lần sau bấm vào play thì sẽ tiếp tục chơi phần tiến trình chơi trước đó"): có bản lưu ván dở của đúng màn này
       * (cùng màn, cùng khoá tạo màn, cùng chữ ký bố cục — BR.Resume.sig) → ván dựng lại y như lúc lưu (bảng, xe, ô chờ, nắp, băng, xích, booster đã dùng…). Không khớp (màn khác, bản cập nhật
       * đổi màn) → bỏ bản lưu, không báo, vào màn từ đầu (resumeSnap). */
      this.layoutKey = BR.Generator.genKey(def);
      this.layoutSig = BR.Resume ? BR.Resume.sig(layout) : '';
      const snap = this.resumeSnap(n, def);
      let resumed = !!snap && !!BR.Resume.restore(this.state, snap.st);
      if (resumed && BR.AdSlot && BR.AdSlot.migrate) BR.AdSlot.migrate(this.state); // wave 21 (D560): ván dở của luật có nắp (nắp còn đóng) → luật mới (5 ô, hồi sinh tới ô 7, không nắp)
      if (snap && !resumed) {
        this.dropProgress(true);
        this.state = fresh();
        if (BR.AdSlot) BR.AdSlot.apply(this.state, n);
      }
      this.resumeOn = resumed; // bản lưu còn sống: lưu lại sau mỗi lượt (writeSnap), nút Settings hiện PROGRESS SAVED
      this.resumeIntro = resumed; // intro() lần tới = chơi tiếp (resumeRest), không phải lượt mới
      this.pausedMs = resumed ? snap.ms || 0 : 0;
      this.rng = BR.util.mulberry32((layout.seed ^ Date.now()) >>> 0);
      this.usedContinue = resumed && !!snap.cont;
      this.lastSlotState = 'ok';
      BR.Render.computeLayout(this.state);
      BR.BoardView.build(this.state);
      BR.Pieces.build(this.state);
      BR.Pieces.setSlotWarning(0, this.state.slotCap);
      if (resumed) {
        BR.Resume.fixView(this.state);
        const used = this.state.slots.filter((x) => x != null).length;
        BR.Pieces.setSlotWarning(used, this.state.slotCap);
        this.lastSlotState = used >= this.state.slotCap ? 'full' : used === this.state.slotCap - 1 ? 'warn' : 'ok';
      }
      const d = BR.Save.data;
      d.level = n;
      BR.Save.save();
      BR.UI.setLevel(def);
      this.refreshHud();
      this.startTime = performance.now();
      this.pendingIntro = true;
      if (!(opts && opts.quiet)) this.intro();
      // v0.9.180 đợt 11 (người chơi: "sửa đi" — một khung "LEVEL 2" trên tranh màn 1 lúc tự sang màn): HUD mới vừa đặt xong → vẽ luôn bảng mới trong cùng khung (main.js › BR.drawNow)
      if (BR.drawNow) BR.drawNow();
    },

    intro() {
      if (!this.pendingIntro) return;
      this.pendingIntro = false;
      if (this.resumeIntro) return this.resumeRest(); // v0.9.180 đợt 10: chơi tiếp ván đã lưu
      this.startTime = performance.now();
      const def = this.def;
      const d = BR.Save.data;
      BR.Save.stat(def.id).plays++;
      BR.Horus.levelStart(this.levelNo);
      // v0.9.12: vào màn Khó / Siêu khó → đầu lâu + chữ + viền nháy đỏ (không còn bảng thông báo trước khi vào)
      if (def.hard) BR.UI.hardSplash(def.superHard);
      // v0.9.6: vào đúng màn mở booster → bảng "BOOSTER MỚI" trước (lần đầu có ít nhất CONFIG.boosterGift lượt dùng thử);
      // đóng bảng thì nút booster đó nhấp nháy tới lần dùng đầu, rồi mới tới hướng dẫn / gợi ý của màn.
      // v0.9.7 (người chơi: "làm tut giới thiệu booster, ít frame thôi nhưng vẫn dễ hiểu"): nút "Dùng thử" → hướng dẫn dùng
      // thử ngay trên màn chơi (Tutorial.beginBooster: chỉ nút booster + bàn tay chạm; Bốc khối / Tô màu thêm một khung chọn
      // xe / chọn màu). Dùng xong mới tính là đã xem — bỏ dở thì lần sau vào màn này hiện lại.
      // v0.9.8: Thêm ô không mở ở đây mà đợi lúc ô chờ đầy (maybeSlotTut).
      const proceed = () => {
        const nb = this.newBooster(this.levelNo);
        if (nb) {
          this.boosterIntro(nb, null, () => this.introRest(def));
          return;
        }
        this.introRest(def);
      };
      const genF = this.gen;
      // [BR playtest] popup "tính năng mới" của BR (14 mốc: màn 7, 13, 20, 26, 41, 61, 81, 101, 121, 141, 171, 201, 251, 301 — js/br-config.js › BRFeatures), một lần mỗi bản lưu
      if (BR.CONFIG.brParity && BR.BRFeatures && BR.BRFeatures.show(this.levelNo, () => { if (genF !== this.gen) return; this.startTime = performance.now(); proceed(); })) return;
      proceed();
    },

    /* Bảng "BOOSTER MỚI" + hướng dẫn dùng thử booster nb (v0.9.6 / v0.9.7). Lần đầu có ít nhất CONFIG.boosterGift lượt; dùng
     * thử xong = đã xem rồi gọi after. reason = 'full': mở giữa màn vì ô chờ vừa đầy (Thêm ô, v0.9.8). */
    boosterIntro(nb, reason, after) {
      const d = BR.Save.data;
      const trkB0 = d.boosters[nb] || 0; // v0.9.180 đợt 8 tracking
      d.boosters[nb] = Math.max(d.boosters[nb] || 0, BR.CONFIG.boosterGift || 0);
      if (BR.Track) BR.Track.boosterEarn(nb, d.boosters[nb] - trkB0, 'reward', 'tutorial'); // (chỉ phần tăng thêm)
      BR.Save.save();
      this.refreshHud();
      const gen = this.gen;
      const done = () => {
        d.seenBoosters = d.seenBoosters || {};
        d.seenBoosters[nb] = 1;
        if (d.boosterCatch && d.boosterCatch.length) d.boosterCatch = d.boosterCatch.filter((t) => t !== nb); // (v0.9.181 đợt 15: đã hiện bù)
        BR.Save.save();
        if (after && gen === this.gen) after();
      };
      BR.UI.showBoosterIntro({ type: nb, count: d.boosters[nb], reason }, () => {
        BR.UI.hide();
        if (gen !== this.gen) return;
        BR.Audio.reward(d.boosters[nb]);
        this.freshBooster = nb;
        this.refreshHud();
        if (!reason) this.startTime = performance.now(); // đầu màn: tính giờ từ lúc đóng bảng
        if (!(BR.Tutorial && BR.Tutorial.beginBooster(nb, done))) done();
      });
    },

    /* v0.9.8 (người chơi: "nên để ô đầy rồi mới mở tut"): hướng dẫn Thêm ô mở đúng lúc ô chờ ĐẦY (còn
     * CONFIG.tutorial.slotTutFree ô trống) — từ màn mở Thêm ô trở đi, lần đầu gặp (vào màn bằng công cụ: luôn hiện ở màn mở,
     * mỗi ván một lần). Không mở khi: đang có hướng dẫn khác, hàng đợi hết xe (ô chờ sắp tự sort), ô chờ đã tối đa, người chơi
     * đã tự dùng Thêm ô trong ván. Game.runAction gọi sau mỗi lượt. */
    slotTutDue() {
      const T = BR.Tutorial;
      const free = (BR.CONFIG.tutorial || {}).slotTutFree;
      const st = this.state;
      if (free == null || !T || !T.enabled || T.run || this.slotTutShown || !st || st.status !== 'playing') return false;
      const at = (BR.CONFIG.boosterUnlock || {}).slot || 0;
      const seen = (BR.Save.data.seenBoosters || {}).slot;
      if (this.levelNo < at || (seen && !(T.forceAll && this.levelNo === at))) return false;
      const used = st.slots.filter((x) => x != null).length;
      return used >= st.slotCap - free && st.slotCap < BR.CONFIG.maxSlots && st.columns.some((c) => c.length > 0);
    },
    maybeSlotTut() {
      if (this.busy || BR.UI.isOpen() || BR.Drag.cur || !this.slotTutDue()) return false;
      this.slotTutShown = true;
      this.boosterIntro('slot', 'full', null);
      return true;
    },

    // Phần sau của intro: hướng dẫn từng bước của màn, hoặc các gợi ý chữ.
    introRest(def) {
      const d = BR.Save.data;
      // v0.8.5: màn có hướng dẫn từng bước (màn 1–3, màn giới thiệu cơ chế — js/tutorial.js) thì hướng dẫn thay các gợi ý chữ;
      // gợi ý chữ chung (một lần) và gợi ý của màn coi như đã xem.
      if (BR.Tutorial && BR.Tutorial.begin(def)) {
        d.seenHints.drag = d.seenHints.v3 = d.seenHints.diag = 1;
        d.seenHints[def.id] = 1;
        BR.Save.save();
        return;
      }
      if (BR.CONFIG.brParity) return; // [BR playtest] BR không có gợi ý chữ lúc vào màn (chỉ hướng dẫn màn 1 + popup tính năng mới)
      // Cách điều khiển mới (kéo thả) báo một lần cho mọi người chơi, kể cả ai đã chơi bản chạm;
      // gợi ý riêng của màn (nếu có) hiện ngay sau đó.
      const tips = [];
      if (!d.seenHints.drag) {
        d.seenHints.drag = 1;
        tips.push(BR.HINTS.drag);
      }
      if (!d.seenHints.v3) {
        // v0.3 đổi luật theo video gốc: báo một lần cho cả người đã chơi bản trước.
        d.seenHints.v3 = 1;
        tips.push(BR.HINTS.v3);
      }
      if (BR.CONFIG.diagonal && !d.seenHints.diag) {
        // v0.4: tranh pixel 32×32 — ô chạm góc chéo cũng liền vùng (báo một lần).
        d.seenHints.diag = 1;
        tips.push(BR.HINTS.diag);
      }
      if (def.hint && !d.seenHints[def.id]) {
        d.seenHints[def.id] = 1;
        if (tips.indexOf(def.hint) < 0) tips.push(def.hint);
      }
      BR.Save.save();
      /* v0.9.162 (người chơi: "sao bị lỗi hiển thị tut ở đây" — chữ gợi ý hiện đè màn hình chính / shop): gợi ý chữ chỉ hiện trên màn chơi. Đang mở Home (Settings › Quit), shop (nút coin
       * trên HUD), sổ sưu tập thì câu kế tiếp đợi tới lúc về lại màn chơi; câu đang hiện tắt ngay khi mở các màn đó (UI.dropTip). Trước: hẹn giờ cố định từng câu, hiện đè cả Home / shop. */
      const gen = this.gen;
      const U = BR.UI;
      const next = (k, ms) => setTimeout(() => {
        if (gen !== this.gen || k >= tips.length) return;
        if (U.homeOn || U.shopOn || U.collOn) return next(k, 500);
        U.toast(tips[k], 6000, true);
        next(k + 1, 6300);
      }, ms);
      if (tips.length) next(0, def.hard ? 1500 : 300);
    },

    /* v0.9.180 đợt 10 vào lại ván đã lưu (PLAY ở Home sau Quit, hoặc mở lại game): không tính là lượt chơi mới (plays, level_start), không chạy lại bảng BOOSTER MỚI / hướng dẫn từng bước /
     * gợi ý chữ / hiệu ứng vào màn Khó — hướng dẫn dựng theo ván lúc đầu màn, chơi tiếp thì bỏ (bàn tay không chỉ vào xe đã đi; cùng phiên chơi mà hướng dẫn còn chạy thì để nguyên).
     * Giờ chơi + đồng hồ tracking tính tiếp (game_start play_type resume, cùng play_id — Track.resumePlay). Ván lưu lúc đang ở bảng thua → bảng thua hiện lại (không được đi lại nước vừa thua);
     * ván lưu lúc vừa thắng mà chưa kịp ghi thắng (tắt app giữa hoạt ảnh) → ghi thắng + bảng thắng. */
    resumeRest() {
      this.resumeIntro = false;
      this.startTime = performance.now() - (this.pausedMs || 0);
      this.pausedMs = 0;
      const rs = BR.Save.data.resume;
      BR.Horus.screen('play', this.levelNo);
      if (BR.Track) BR.Track.resumePlay(rs && rs.trk);
      const st = this.state;
      this.refreshHud();
      if (st.status === 'won') return void this.onWin();
      if (st.status === 'failed') return void this.onFail({ blockIds: [], reason: st.failReason, resumed: true });
      this.scheduleAutoFinish();
    },

    /* v0.9.180 đợt 10 nút SAVE PROGRESS ở Settings trong màn chơi (giao diện nút: js/ui.js › showSettings): lưu ván đang chơi dở vào bản lưu (Save.data.resume, còn sau khi tắt app) + lưu máy /
     * đẩy cloud như nút ở Home (Horus.saveProgress, không toast — nút tự đổi sang PROGRESS SAVED). Từ lúc đó tới hết lượt: bản lưu tự cập nhật sau mỗi lượt / booster (scheduleSnap) — tắt app
     * không lùi được nước đi. true = đã lưu; false = không có ván đang chơi (chưa dựng màn, đã thắng, đang ở bảng thua). */
    saveProgress() {
      const st = this.state;
      if (!st || st.status !== 'playing' || !this.def || !BR.Resume) return false;
      this.resumeOn = true;
      this.writeSnap(true);
      BR.Horus.saveProgress(true);
      return true;
    },
    // true khi lượt đang chơi có bản lưu (nút Settings: PROGRESS SAVED màu cam)
    progressSaved() {
      return !!this.state && !!this.resumeOn && !!BR.Save.data.resume;
    },
    // Ghi bản lưu ván dở (chỉ khi lượt này đã bấm SAVE PROGRESS). noSave = để nơi gọi tự Save.save. Đang chờ vào lại (resumeIntro): giữ lượt tracking của bản lưu
    writeSnap(noSave) {
      clearTimeout(this.snapTimer);
      this.snapTimer = 0;
      const st = this.state;
      if (!this.resumeOn || !st || !this.def || !BR.Resume) return false;
      const d = BR.Save.data;
      const prev = d.resume;
      d.resume = {
        v: BR.Resume.V, level: this.levelNo, id: this.def.id, key: this.layoutKey, sig: this.layoutSig, at: Date.now(),
        ms: Math.round(this.pendingIntro ? this.pausedMs || 0 : performance.now() - this.startTime),
        cont: this.usedContinue ? 1 : 0,
        trk: (this.resumeIntro && prev && prev.trk) || (BR.Track ? BR.Track.snapPlay() : null),
        st: BR.Resume.pack(st),
      };
      if (!noSave) BR.Save.save();
      return true;
    },
    // Lưu lại ngay sau khi luật đổi ván (runAction, dồn ô chờ) — gộp các lần gọi liền nhau, ghi ở nhịp kế (không chen vào khung đang vẽ)
    scheduleSnap() {
      if (!this.resumeOn || this.snapTimer) return;
      this.snapTimer = setTimeout(() => this.writeSnap(), 0);
    },
    flushSnap() {
      if (this.snapTimer) this.writeSnap();
    },
    // Bỏ bản lưu: thắng (lúc ghi thắng), thua hẳn (mất tim ở Level Failed), Replay, bản lưu không khớp màn
    dropProgress(noSave) {
      clearTimeout(this.snapTimer);
      this.snapTimer = 0;
      this.resumeOn = false;
      this.resumeIntro = false;
      const d = BR.Save.data;
      if (!d || d.resume == null) return;
      d.resume = null;
      if (!noSave) BR.Save.save();
    },
    // Bản lưu dùng được cho màn n (cùng màn, khoá tạo màn, chữ ký bố cục) — không thì bỏ luôn (start lưu ngay sau đó)
    resumeSnap(n, def) {
      const s = BR.Save.data.resume;
      if (!s) return null;
      if (BR.Resume && s.v === BR.Resume.V && s.level === n && s.id === def.id && s.key === this.layoutKey && s.sig === this.layoutSig && s.st) return s;
      this.dropProgress(true);
      return null;
    },

    refreshHud() {
      const st = this.state;
      const playing = !!st && st.status === 'playing';
      BR.UI.setCoins(BR.Save.data.coins);
      const locks = {};
      for (const t of ['shuffle', 'hand', 'pick', 'fill']) locks[t] = this.boosterLock(t);
      BR.UI.setBoosters(BR.Save.data.boosters, {
        shuffle: playing, hand: playing, fill: playing, pick: playing, // v0.9.10: Chọn xe thay Thêm ô
      }, locks, this.freshBooster);
    },

    /* Mở booster theo màn (v0.9.6, người chơi: "booster sẽ không được mở ra từ đầu mà được mở ra theo mốc level"): booster
     * dùng được từ màn CONFIG.boosterUnlock[type] trở đi — tính theo màn đang chơi (vào lại màn thấp bằng công cụ thì vẫn
     * khoá, đúng như người mới thấy ở màn đó). Trả về màn mở nếu đang khoá, 0 = dùng được. */
    boosterLock(type) {
      const at = (BR.CONFIG.boosterUnlock || {})[type] || 0;
      // v0.9.180 đợt 6 (mốc mở booster dời 8 / 15 / 25 / 33 → 14 / 19 / 24 / 29): booster người chơi đã mở theo mốc cũ (đã xem bảng BOOSTER MỚI — seenBoosters) giữ mở, không khoá lại
      if ((BR.Save.data.seenBoosters || {})[type]) return 0;
      return this.levelNo < at ? at : 0;
    },

    /* Booster mở đúng ở màn n mà người chơi chưa xem bảng giới thiệu → loại booster đó (null = không). Tắt cùng hướng dẫn
     * (tự kiểm tra, chụp màn hình &tut=0); vào màn bằng công cụ thì luôn hiện lại như hướng dẫn (Tutorial.forceAll). */
    newBooster(n) {
      const T = BR.Tutorial;
      if (!T || !T.enabled) return null;
      const U = BR.CONFIG.boosterUnlock || {};
      const seen = BR.Save.data.seenBoosters || {};
      const later = (BR.CONFIG.tutorial || {}).slotTutFree != null ? 'slot' : null; // v0.9.8: Thêm ô đợi ô chờ đầy (maybeSlotTut)
      /* v0.9.181 đợt 15 (D519 vòng 2): bản lưu cũ đã qua mốc mở (Grab 14 → 9) mà chưa xem bảng → hiện bù MỘT lần ở màn kế (Save.data.boosterCatch — chỉ ghi ở lần nạp đầu bản lưu cũ, js/save.js) */
      const katch = BR.Save.data.boosterCatch || [];
      return ['shuffle', 'hand', 'pick', 'fill'].find((t) => t !== later && ((U[t] === n && (!seen[t] || T.forceAll)) || (katch.indexOf(t) >= 0 && U[t] > 0 && n > U[t] && !seen[t]))) || null;
    },

    // ---------- Lượt thả ----------
    /* Khối có nhấc lên được không; không thì rung. Trả về true nếu được.
     * v0.9.35 (người chơi: "xoá hết các thông báo trong màn hình chơi mà bạn tự viết khi user bấm sai. (chỉ cần hiệu ứng rung nhẹ của asset là user sẽ hiểu không sort được)"): bỏ mọi dòng chữ khi kéo sai / chạm sai, xe (xe xích cùng) rung nhẹ. */
    explainIfBlocked(id) {
      const st = this.state;
      if (BR.Rules.canPlay(st, id)) return true;
      BR.Pieces.nudge(id);
      BR.Audio.nope();
      if (BR.Rules.whyBlocked(st, id) === 'partner') BR.Pieces.nudge(st.blocks[id].link);
      return false;
    },

    // Khối đi cùng khi nhấc: chính nó + khối nối dây (nếu còn trong hàng đợi).
    dragIds(id) {
      return BR.Rules.groupIds(this.state, id);
    },

    /* Thả khối id: opts = {at: ô trên tranh} hoặc {park: true} (thả vào ô chờ = cất).
     * v0.9.27 (người chơi: "thêm logic cho user sort được nhiều xe (không phụ thuộc vào việc phải đợi xe trước sort xong)"): xe đổ luôn dù xe trước chưa đổ xong — luật tính xong ngay lúc thả,
     * theo đúng thứ tự thả, nên kết quả y như chơi lần lượt; hình mỗi lượt chạy song song (runAction, waitTurn). Đang chạy lượt SOLO thì xếp hàng như cũ. */
    commitDrop(id, opts, ids) {
      if (this.live.some((r) => r.solo)) {
        this.queued = { id, opts, ids };
        return;
      }
      this.execDrop(id, opts, ids);
    },

    execDrop(id, opts, ids) {
      const st = this.state;
      if (!st || st.status !== 'playing' || BR.UI.isOpen() || !BR.Rules.canPlay(st, id)) {
        BR.Pieces.endDrag(ids);
        this.scheduleAutoFinish();
        return;
      }
      const events = BR.Rules.play(st, id, { at: opts.at, park: opts.park });
      if (!events) {
        // Thả trượt (màu chưa có ô mở) hoặc cất mà hết ô chờ: không tính nước đi, khối bay về.
        BR.Pieces.endDrag(ids);
        this.explainMiss(id, opts);
        this.scheduleAutoFinish();
        return;
      }
      if (BR.Haptic) BR.Haptic.light(); // v0.9.180 thả xe trúng tranh: rung nhẹ qua bộ rung của app (js/haptic.js; trước: navigator.vibrate(8) — chỉ trình duyệt)
      if (BR.Combo) BR.Combo.onDrop(events); // v0.9.181 đợt 17 (D530): chữ khen combo — xe đổ hết liên tiếp trong CONFIG.combo.window giây (luật + hình ở js/combo.js)
      this.runAction(() => events);
    },

    // Lượt thả không được tính: xe bay về chỗ rồi rung nhẹ (v0.9.35, xem explainIfBlocked)
    explainMiss(id) {
      const st = this.state;
      if (!st || !st.blocks[id]) return;
      BR.Audio.nope();
      this.nudgeAfterReturn(BR.Rules.groupIds(st, id));
    },
    nudgeAfterReturn(ids) {
      BR.Tween.wait(BR.CONFIG.anim.dropBack + 0.04).then(() => ids.forEach((x) => BR.Pieces.nudge(x)));
    },

    // Cho tự kiểm tra / tự chơi: như người chơi kéo khối id tới ô opts.at (hoặc vào ô chờ nếu opts.park).
    // opts = null: thả vào vùng lớn nhất của màu đó, chưa có ô mở thì cất.
    dropBlock(id, opts) {
      const st = this.state;
      if (!st || st.status !== 'playing' || this.queued || BR.Drag.cur || !BR.Rules.canPlay(st, id)) return false;
      let o = opts;
      if (!o) {
        const at = BR.Rules.bestSeed(st.board, st.blocks[id].color);
        o = at == null ? { park: true } : { at };
      }
      const ids = this.dragIds(id);
      BR.Pieces.beginDrag(ids);
      if (o.at != null) {
        const p = BR.Render.cellWorld(o.at);
        p.z = 2.4;
        BR.Pieces.dragTo(ids, p);
      }
      this.commitDrop(id, o, ids);
      return true;
    },

    // Chạm nhẹ (không kéo): không chơi, chỉ nháy các ô thả được; xe không đổ được thì rung nhẹ (v0.9.35, xem explainIfBlocked).
    tapHint(id) {
      const st = this.state;
      const blk = st && st.blocks[id];
      if (!blk || st.status !== 'playing') return;
      if (blk.count > 0 && !(blk.mystery && !blk.revealed) && BR.Rules.hasOpen(st.board, blk.color)) BR.BoardView.flashColor(st.board, blk.color);
      else this.nudgeAfterReturn([id]);
    },

    // player(gen): cách phát riêng cho lượt này (đợt tự sort — playWave); mặc định phát lần lượt từng sự kiện
    // v0.9.27: nhiều lượt chạy cùng lúc (commitDrop). Xong một lượt mà còn lượt khác thì chỉ báo hướng dẫn; phần còn lại đợi lượt cuối cùng.
    async runAction(fn, player) {
      const events = fn();
      if (!events) return;
      BR.Pieces.planPour(events); // v0.9.181 đợt 18 (D536): luật đã tính xong — biết trước xe nào đổ hết (biến mất lúc thả), xe nào còn dư (xe rỗng lui về ô chờ, gem dư bay vào sau)
      this.scheduleSnap(); // v0.9.180 đợt 10: ván đã lưu → lưu lại ngay khi luật vừa tính xong lượt (tắt app giữa hoạt ảnh không lùi được nước đi)
      if (BR.Tutorial && BR.Tutorial.onAction) BR.Tutorial.onAction(events); // v0.9.181 đợt 19: lượt đổ đầu tiên của màn 1 → lớp tối hướng dẫn bắt đầu tắt dần ngay lúc thả
      const before = this.live.slice();
      const run = { solo: !!player || events.some((e) => SOLO.has(e.type)), ordered: events.some((e) => ORDERED.has(e.type)) };
      let finish = null;
      run.done = new Promise((res) => { finish = res; });
      this.live.push(run);
      this.busy = true;
      const myGen = this.gen;
      try {
        await (player ? player(myGen) : this.playPair(events, myGen, before));
      } catch (err) {
        console.error(err);
      }
      if (myGen !== this.gen) return;
      this.live.splice(this.live.indexOf(run), 1);
      run.over = true;
      finish();
      if (this.live.length) {
        if (BR.Tutorial) BR.Tutorial.afterAction(events);
        return;
      }
      this.busy = false;
      this.refreshHud();
      if (this.needsRelayout) this.relayout();
      this.closeSlotGaps();
      if (BR.Tutorial) BR.Tutorial.afterAction(events); // hướng dẫn từng bước: sang bước kế khi lượt vừa rồi xong
      this.maybeSlotTut(); // v0.9.8: ô chờ vừa đầy → hướng dẫn Thêm ô (lần đầu); bảng đang mở thì lượt thả xếp hàng bị trả về
      const q = this.queued;
      this.queued = null;
      if (q) this.execDrop(q.id, q.opts, q.ids); // ván đã kết thúc thì execDrop trả khối về chỗ
      else this.scheduleAutoFinish();
    },

    /* v0.9.20 (người chơi: "xe ở slot 2 đứng im ở chỗ đó làm thừa ra slot 1… đề xuất xem có nên sửa chỗ này cho xe slot sau tự fill vào slot trước" → "nên làm"): xe đổ xong để lại
     * ô trống thì xe ô sau trượt lên lấp, ô trống về cuối dãy, sát ô khoá. Đang đổ / đang kéo xe thì đợi: runAction gọi khi lượt xong, Drag gọi khi thả tay. */
    closeSlotGaps() {
      const st = this.state;
      if (!st || st.status !== 'playing' || this.busy || BR.Drag.cur || !BR.Rules.compactSlots(st)) return;
      BR.Audio.roll();
      BR.Pieces.slideSlots(st);
      this.scheduleSnap(); // v0.9.180 đợt 10
    },

    /* Xe tự sort (v0.8.9, người chơi: "nếu các xe ở dưới = 0, chỉ còn các xe trên slot thì tự động sort nốt các xe còn
     * lại" — thay luật v0.8 "còn 1 xe thì tự chạy"): hàng đợi (các cột xe) đã hết mà ô chờ còn xe → trả về id xe ô chờ
     * kế tiếp có ô mở để tô (ưu tiên xe tô được hết, rồi xe tô được nhiều nhất); không thì null. */
    lastBlock() {
      const st = this.state;
      const R = BR.Rules;
      if (!st || st.status !== 'playing' || st.columns.some((c) => c.length > 0)) return null;
      // v0.9.13 (người chơi: "thêm 1 điều kiện là level đó phải có > 5 xe"): màn ít xe (≤ 5) người chơi tự kéo nốt
      if (Object.keys(st.blocks).length < (BR.CONFIG.autoSortMinCarts || 0)) return null;
      let best = null;
      let bestKey = -1;
      for (const sid of st.slots) {
        if (sid == null || !R.canPlay(st, sid, false) || !R.canPour(st, [sid])) continue;
        const blk = st.blocks[sid];
        const reach = R.reachCount(st.board, blk.color);
        const key = (reach >= blk.count ? 1e6 : 0) + Math.min(reach, blk.count);
        if (key > bestKey) {
          bestKey = key;
          best = sid;
        }
      }
      return best;
    },

    /* Hàng đợi hết xe → chờ một nhịp (anim.autoFinishDelay) rồi xe trong ô chờ tự lên tranh — v0.9.6 cả đợt cùng lúc
     * (autoWave). Người chơi đang kéo / đang mở bảng thì đợi thêm rồi thử lại; người chơi tự kéo xe trước cũng được. */
    scheduleAutoFinish() {
      if (this.lastBlock() == null) return;
      const gen = this.gen;
      const token = (this.autoToken = (this.autoToken || 0) + 1);
      const tryNow = () => {
        if (gen !== this.gen || token !== this.autoToken) return;
        if (this.lastBlock() == null) return;
        // đang có bước hướng dẫn bắt buộc / bảng giới thiệu: người chơi tự kéo xe cuối theo hướng dẫn (v0.8.5)
        if (this.busy || this.queued || BR.Drag.cur || BR.UI.isOpen() || (BR.PickBooster && BR.PickBooster.active) || (BR.Tutorial && BR.Tutorial.holdsAuto())) {
          BR.Tween.wait(0.3).then(tryNow);
          return;
        }
        this.autoWave();
      };
      BR.Tween.wait(BR.CONFIG.anim.autoFinishDelay).then(tryNow);
    },

    /* Đợt tự sort (v0.9.6, người chơi: "khi xe cuối cùng ở dưới sort xong (số xe ở dưới còn lại là 0) → tất cả xe ở slot
     * chờ sẽ nhảy lên sort cùng 1 lúc để tiết kiệm thời gian"; v0.8.9–0.9.5 tự sort TỪNG xe, mỗi xe chờ 0,35 s). Luật tính
     * lần lượt từng xe ô chờ tô được (xe tô được hết trước, rồi xe tô được nhiều nhất; xe nhờ xe trước mở ô cũng đi luôn).
     * Hình: mọi xe cùng bay lên một lúc rồi đổ gem song song (playWave). v0.9.48: một đợt là xong, xe không về ô chờ rồi lên lại (Rules.sweep). */
    autoWave() {
      const st = this.state;
      if (BR.Combo) BR.Combo.cut(); // v0.9.181 đợt 17 (D530): đợt tự sort không tính combo, không hiện chữ khen
      const slotsBefore = st.slots.slice();
      const streams = BR.Rules.sweep(st);
      const all = [].concat(...streams.map((s) => s.events));
      const up = [].concat(...all.filter((e) => e.type === 'launch').map((e) => e.blockIds));
      const stayed = slotsBefore.filter((x) => x != null && up.indexOf(x) < 0).length;
      this.runAction(() => all, (gen) => this.playWave(streams, slotsBefore, stayed, gen));
    },

    /* Phát một đợt tự sort: mọi xe cùng bay lên (xếp ngang theo thứ tự ô chờ, không cắt đường nhau) rồi đổ gem song song,
     * lệch nhau anim.autoWaveStagger giây. Xe làm vỡ hộp băng / bị máy hút lấy gem là một "chặn": các xe đi sau nó (theo thứ
     * tự luật) đợi nó xong mới đổ — tranh luôn khớp luật (không đổ lên ô còn dưới hộp băng, không bị hút mất gem của xe khác).
     * Số trên hộp băng chỉnh lại theo luật sau mỗi chặng; thắng / thua phát sau cùng. v0.9.48: xe còn dư đợi trên tranh, đổ tiếp ở chặng sau (s.pass). */
    async playWave(streams, slotsBefore, stayed, myGen) {
      const P = BR.Pieces;
      const st = this.state;
      const isEnd = (e) => e.type === 'win' || e.type === 'fail';
      const barrier = (e) => e.type === 'iceBreak' || e.type === 'shoot' || e.type === 'blasterGone';
      const ids = [];
      const stages = [[]];
      let pass = 0;
      for (const s of streams) {
        const evs = s.events;
        if (s.pass !== pass) {
          pass = s.pass;
          stages.push([]);
        }
        const track = evs.filter((e) => {
          if (e.type === 'launch') {
            ids.push(...e.blockIds);
            return false;
          }
          return e.type !== 'slots' && !isEnd(e);
        });
        stages[stages.length - 1].push(track);
        if (evs.some(barrier)) stages.push([]);
      }
      ids.sort((a, b) => slotsBefore.indexOf(a) - slotsBefore.indexOf(b));
      this.onSlots(stayed, st.slotCap); // ô chờ trống ngay khi các xe rời đi
      // v0.9.181 đợt 18 (D536): xe đổ hết biến mất ngay trong ô (cả số), xe còn dư thùng rỗng dời sang ô luật chọn — không bay lên tranh nữa; chỉ xe sẽ ra ô tràn (thua) bay lên như cũ
      await Promise.all([P.launch(ids.filter((x) => !P.willLeave(x))), P.depart(ids)]);
      const gap = BR.CONFIG.anim.autoWaveStagger || 0;
      for (const tracks of stages) {
        if (myGen !== this.gen) return;
        if (!tracks.length) continue;
        // số hộp băng: mỗi xe trừ dần theo từng gem (iceGemLanded); xong chặng thì đặt đúng số cuối của luật
        const iceLast = new Map();
        const plays = tracks.map((track) => track.filter((e) => {
          if (e.type !== 'ice') return true;
          iceLast.set(e.ice, e);
          return false;
        }));
        await Promise.all(plays.map((track, k) => BR.Tween.wait(k * gap).then(() => this.playPair(track, myGen))));
        if (myGen !== this.gen) return;
        await this.playEvents([...iceLast.values()], myGen);
      }
      if (myGen !== this.gen) return;
      this.onSlots(st.slots.filter((x) => x != null).length, st.slotCap);
      await this.playEvents([].concat(...streams.map((s) => s.events)).filter(isEnd), myGen);
    },

    /* v0.9.27: xe thả sau không đợi xe trước, trừ những chỗ hình phải theo đúng thứ tự luật:
     * - hộp băng vỡ, máy hút, thắng / thua: đợi mọi xe trước đổ xong;
     * - xe đổ gem: đợi xe trước có hộp vỡ / máy hút (như chặn của đợt tự sort — playWave: không đổ lên ô còn dưới hộp, không đổ vào ô sắp bị hút), rồi đợi ô bắt đầu hiện ra
     *   (ô do xe trước mở: luật đã mở nhưng gem chưa chạm tới). Xe đợi ngay tại chỗ thả. */
    async waitTurn(ev, before, myGen) {
      if (ORDERED.has(ev.type)) await Promise.all(before.map((r) => r.done));
      if (ev.type !== 'fill') return;
      await Promise.all(before.filter((r) => r.ordered).map((r) => r.done));
      const c = ev.cells[0];
      while (c != null && myGen === this.gen && !BR.BoardView.vOpen[c] && before.some((r) => !r.over)) await BR.Tween.wait(0.03);
    },

    /* v0.9.31 (người chơi: "2 xe bị xích vào khi user kéo lên sort cả 2 xe cùng sort (hiện tại đang là phải đợi 1 xe sort xong xe thứ 2 mới sort)"): luật vẫn tính xe kéo trước, xe kia ngay sau (Rules.play);
     * trên hình 2 xe đổ song song như 2 lượt chồng nhau: xe sau chỉ đợi khi xe trước có hộp vỡ / máy hút, hoặc ô bắt đầu của nó chưa hiện (waitTurn). Số trên hộp băng trừ theo từng gem, xong đặt đúng số
     * cuối của luật (như playWave). Xe còn dư về ô chờ sau khi cả 2 đổ xong. */
    async playPair(events, myGen, before = []) {
      const first = events.findIndex((e) => e.type === 'fill');
      const second = first < 0 ? -1 : events.findIndex((e) => e.type === 'fill' && e.blockId !== events[first].blockId);
      if (second < 0) return this.playEvents(events, myGen, before);
      const end = events.findIndex((e, i) => i > second && POUR_END.has(e.type));
      const stop = end < 0 ? events.length : end;
      const iceLast = new Map();
      const track = (list) => list.filter((e) => {
        if (e.type !== 'ice') return true;
        iceLast.set(e.ice, e);
        return false;
      });
      const lead = track(events.slice(first, second));
      const rest = track(events.slice(second, stop));
      await this.playEvents(events.slice(0, first), myGen, before);
      if (myGen !== this.gen) return;
      /* v0.9.180 đợt 8 (người chơi: "các xe có xích khi sort thì chờ nhau sort theo thứ tự, không kéo dài xích ra nữa"): thay cách đổ song song của v0.9.31 —
       * xe trước đổ hết rồi xe sau mới đổ; xe đang chờ bám sát bên cạnh xe đang đổ (Pieces.tether), dây xích giữ nguyên độ dài. Luật, ô tô, ô chờ không đổi (chỉ đổi hình). */
      const firstCell = (list) => { const f = list.find((e) => e.type === 'fill' && e.cells.length); return f ? f.cells[0] : null; };
      const P = BR.Pieces;
      P.tether(events[second].blockId, events[first].blockId, firstCell(lead));
      await this.playEvents(lead, myGen, before);
      P.untether(events[second].blockId);
      if (myGen !== this.gen) return;
      P.tether(events[first].blockId, events[second].blockId, firstCell(rest));
      await this.playEvents(rest, myGen, before);
      P.untether(events[first].blockId);
      if (myGen !== this.gen) return;
      await this.playEvents([...iceLast.values()].concat(events.slice(stop)), myGen, before);
    },

    async playEvents(events, myGen, before) {
      const P = BR.Pieces;
      const st = this.state;
      let leave = null; // v0.9.181 đợt 18 (D536): các xe vừa lên — rời tranh (Pieces.depart) ngay sau khi lật lộ màu xe "?" xong
      for (let k = 0; k < events.length; k++) {
        const ev = events[k];
        if (myGen !== this.gen) return;
        if (leave && !(ev.type === 'reveal' && leave.indexOf(ev.blockId) >= 0)) {
          P.depart(leave);
          leave = null;
        }
        if (before && before.length) {
          await this.waitTurn(ev, before, myGen);
          if (myGen !== this.gen) return;
        }
        switch (ev.type) {
          case 'launch':
            await P.launch(ev.blockIds);
            leave = ev.blockIds;
            break;
          case 'reveal': {
            const blk = st.blocks[ev.blockId];
            if (blk.where === 'queue') P.reveal(ev.blockId, blk);
            else await P.reveal(ev.blockId, blk);
            break;
          }
          case 'shift':
            BR.Audio.roll();
            P.layout(st, true, 'queue');
            break;
          case 'fill':
            await P.fill(ev.blockId, ev.cells, ev.countAfter, ev.auto, ev.path, ev.stay);
            break;
          case 'done':
            await P.vanish(ev.blockId);
            break;
          case 'park': {
            // v0.9.181 đợt 18 (D536): xe đã lui về ô lúc thả — gem dư bay vào (Pieces.refill; tiếng park lúc gem chạm xe); mọi 'park' liền nhau của xe như vậy chạy cùng lúc
            if (P.isAway(ev.blockId)) {
              const all = [ev];
              while (events[k + 1] && events[k + 1].type === 'park' && P.isAway(events[k + 1].blockId)) all.push(events[++k]);
              await Promise.all(all.map((e) => P.refill(e.blockId, e.slot)));
              break;
            }
            BR.Audio.park();
            // v0.9.32: 2 xe xích bay về ô chờ cùng lúc (dây xích không bị kéo dài theo xe đi trước)
            const pair = events[k + 1] && events[k + 1].type === 'park' ? events[++k] : null;
            await Promise.all([P.toSlot(ev.blockId, ev.slot), pair && P.toSlot(pair.blockId, pair.slot)]);
            break;
          }
          case 'slots':
            this.onSlots(st.slots.filter((x) => x != null).length, st.slotCap); // (v0.9.27: không dùng ev.used — xe thả sau có thể đã đổi ô chờ; v0.9.28: cả ev.cap — ô khoá có thể vừa mở lúc xe này đang đổ)
            break;
          case 'slotAdded':
            BR.Audio.slotAdd();
            BR.Render.computeLayout(st);
            // v0.9.181 đợt 18 (D535): ô hồi sinh nối cùng hàng — khung ô cũ thu nhỏ / trượt dần về chỗ mới, ô mới phóng ra (buildSlots animate), xe đang đỗ trượt + nhỏ dần theo (layout 'slot');
            // tranh, hàng xe đứng yên. (v0.9.72–0.9.180 hàng trên: xe lên hàng trên chạy như xe dồn ô, hàng đợi lùi xuống.)
            P.buildSlots(ev.cap, true);
            P.resizeSlots(st);
            break;
          case 'superfill':
            await this.playSuperFill(ev);
            break;
          case 'shoot':
            await BR.BoardView.shoot(ev.blaster, ev.cells, ev.ammo);
            break;
          case 'blasterGone':
            await BR.BoardView.blasterGone(ev.blaster, ev.cells);
            break;
          case 'ice':
            // v0.9.27: nhiều xe cùng đổ thì số đang trừ theo từng gem chạm ô của mọi xe, ev.count chỉ tính tới xe này
            if (this.live.length < 2) BR.BoardView.iceTick(ev.ice, ev.count);
            break;
          case 'iceBreak':
            await BR.BoardView.iceBreak(ev.ice, ev.cells);
            break;
          case 'plankOpen': // [BR playtest] búa đập: tấm ván gỗ vỡ (js/br-mech.js)
            if (BR.Mech) await BR.Mech.view.plankOpen(ev);
            break;
          case 'keyHit':
          case 'lockOpen':
          case 'lockGone':
          case 'hammerHit':
            if (BR.Mech) BR.Mech.view.onEvent(ev, st);
            break;
          case 'reshuffle':
            await P.shuffleAnim(st);
            break;
          case 'grab':
            await P.grabToFront(st, ev.blockIds);
            break;
          case 'fail':
            await this.onFail(ev);
            break;
          case 'win':
            await this.onWin();
            break;
        }
      }
      if (leave && myGen === this.gen) P.depart(leave); // (D536: phần đầu lượt cặp xích — playPair — dừng ngay sau 'launch' / 'shift')
    },

    onSlots(used, cap) {
      BR.Pieces.setSlotWarning(used, cap);
      const s = used >= cap ? 'full' : used === cap - 1 ? 'warn' : 'ok';
      if (s !== 'ok' && s !== this.lastSlotState) {
        if (s === 'warn') BR.Audio.nearFull();
        else BR.Audio.slotFull();
      }
      this.lastSlotState = s;
    },

    async playSuperFill(ev) {
      const P = BR.Pieces;
      for (const id of ev.removed) P.vanish(id);
      const n = ev.cells.length;
      const dur = Math.min(2.6, 0.6 + n * 0.03);
      BR.Audio.magicFill(dur); // tiếng đàn kéo dài đúng bằng lúc cả màu bật lên
      let shown = 0;
      await BR.Tween.run(dur, (e, k) => {
        const want = k >= 1 ? n : Math.floor(k * n);
        while (shown < want) {
          BR.BoardView.fillCell(ev.cells[shown]);
          BR.Audio.pop(shown, n);
          shown++;
        }
      });
    },

    async onWin() {
      const st = this.state;
      const def = this.def;
      BR.Drag.cancel();
      if (BR.Combo) BR.Combo.reset(); // v0.9.181 đợt 17 (D530): thắng → hết combo, chữ khen tắt (màn ăn mừng thắng thay)
      if (BR.Tutorial) BR.Tutorial.endLevel(); // v0.9.181 đợt 15 (D519): hết màn → tắt ngay khung chữ / bàn tay hướng dẫn (không chờ khung hình kế — bảng thắng không bị che)
      BR.FX.confetti(st.layout.palette);
      const ms = performance.now() - this.startTime;
      const s = BR.Save.stat(def.id);
      s.wins++;
      s.totalWinMs += ms;
      s.bestMs = s.bestMs ? Math.min(s.bestMs, ms) : ms;
      s.parks += st.parks;
      s.boosters += st.boostersUsed;
      const d = BR.Save.data;
      // Màn cuối (1000) xong thì quay lại màn 1.
      const next = (this.levelNo % BR.LEVEL_COUNT) + 1;
      d.maxLevel = Math.min(BR.LEVEL_COUNT, Math.max(d.maxLevel, this.levelNo + 1));
      d.level = next;
      this.dropProgress(true); // v0.9.180 đợt 10: thắng đã ghi → bỏ bản lưu ván dở (lưu ngay dưới)
      BR.Save.save();
      this.refreshHud();
      BR.Horus.levelEnd(this.levelNo, 'win', ms);
      BR.Horus.levelsApply(); // v0.9.181 đợt 16 (D526): giữa hai màn — bộ level online mới đã tải thì dùng từ màn kế (không bao giờ giữa màn)
      // v0.9.42 (người chơi: "sound win vẫn chưa được gắn vào"): tiếng thắng đi cùng bảng thắng, sau khi tiếng xong màu cuối cùng ngân hết. (Trước: phát ngay lúc thắng, chồng lên tiếng xong màu, nghe không ra.)
      // v0.9.62 (người chơi: "Phần ending level … thêm một anim lấp lánh cả tranh sau đó đóng khung kính tranh lại -> màn hình UI win"): tranh lấp lánh + khung kính đóng (BR.FX.ending), chờ ít nhất như cũ
      await BR.FX.ending(1.1 - BR.Audio.WIN_LEAD);
      BR.Audio.win();
      await BR.Tween.wait(BR.Audio.WIN_LEAD);
      // v0.9.46 (người chơi: "win level + 40 coin nhưng phải chuyển màn hình chơi sang màn hình UI win mới cộng tiền nhé"): coin vào lúc bảng thắng hiện. (Trước: cộng ngay lúc tô xong tranh, số coin trên HUD nhảy trước.)
      // v0.9.180 số coin theo bậc màn (CONFIG.coinsHard / coinsSuper — winCoins); nút quảng cáo của bảng thắng ×3 số này
      const coins = this.winCoins(def);
      d.coins += coins;
      BR.Horus.earn(coins, 'level');
      BR.Save.save();
      this.refreshHud();
      BR.UI.showWin(
        { coins, ms, moves: st.moves, maxSlots: Math.min(st.maxSlotsUsed, st.slotCap), cap: st.slotCap, perfect: !this.usedContinue && st.boostersUsed === 0 },
        () => {
          if (BR.Track) BR.Track.playType('next'); // v0.9.180 đợt 8 tracking: game_start kế có play_type = next
          this.play(next);
        }
      );
    },
    // v0.9.180 (người chơi: "level hard cho 60, super hard 100 coin"): coin thắng màn — Siêu khó coinsSuper, Khó coinsHard, còn lại coinsPerWin
    winCoins(def) {
      const C = BR.CONFIG;
      return def && def.superHard ? C.coinsSuper : def && def.hard ? C.coinsHard : C.coinsPerWin;
    },

    /* Thua (video "Fail gameplay"): khối thứ 6 bay vào ô tràn phía trên dãy ô chờ (đang viền đỏ), lắc nhẹ, chừng một
     * giây sau mới hiện bảng thua. v0.9.3: xe rơi vào ô tràn có tiếng riêng (toOverflow), lắc ngay lúc đó; tiếng thua
     * phát sau một nhịp để hai tiếng không đè nhau (v0.9.5: tiếng ô tràn dài ~0,6 s → chờ 0,6 s).
     * v0.9.11: không còn ô tràn — xe thừa rơi lên ô khoá (còn thì mở để chơi tiếp) hoặc bật lại tại dãy ô chờ (Pieces.toOverflow). */
    async onFail(ev) {
      if (BR.Combo) BR.Combo.reset(); // v0.9.181 đợt 17 (D530): thua → hết combo
      if (BR.Track) BR.Track.hold(); // v0.9.180 đợt 8 tracking: đồng hồ duration dừng lúc nằm ở bảng thua (doContinue chạy lại)
      BR.Drag.cancel();
      const gen = this.gen;
      if (ev.blockIds.length) await BR.Pieces.toOverflow(ev.blockIds);
      if (gen !== this.gen) return;
      BR.FX.shake(1);
      if (ev.blockIds.length) {
        await BR.Tween.wait(0.6);
        if (gen !== this.gen) return;
      }
      const st0 = this.state;
      /* v0.9.181 đợt 15 (D519) màn 1 (– CONFIG.tutFail.upTo), chưa xem bài thua: ô chờ đầy thật → không bảng thua, không tiếng thua, không tính lần thua — dừng chơi, bài "đầy là thua" rồi bàn tay
       * chạm nắp "+" → ô 5 mở miễn phí, chơi tiếp (js/tutorial.js › beginFail, js/ad-slot.js › unlock, tutContinue) */
      // (wave 21 D560: không còn nắp — bài chạy khi còn lượt hồi sinh; bước 2 là bảng hồi sinh miễn phí của bài → Game.tutRevive)
      if (!ev.resumed && ev.reason === 'slots' && (st0.adLocked > 0 || ((st0.upper || 0) < (st0.reviveUpper || 0) && BR.Rules.canReviveUpper(st0, st0.reviveUpper))) && BR.Tutorial && BR.Tutorial.failTutDue(this.levelNo) && BR.Tutorial.beginFail(false)) {
        if (BR.Track) BR.Track.unhold();
        return;
      }
      if (BR.Tutorial) BR.Tutorial.endLevel(); // v0.9.181 đợt 15: bảng thua sắp hiện → tắt ngay khung chữ / bàn tay
      BR.Audio.fail();
      const s = BR.Save.stat(this.def.id);
      if (!ev.resumed) s.fails++; // (v0.9.180 đợt 10: vào lại ván đã lưu ở bảng thua — lần thua này đã đếm)
      BR.Save.save();
      await BR.Tween.wait(0.9);
      if (gen !== this.gen) return;
      const d = BR.Save.data;
      const st = this.state;
      // v0.9.78 (người chơi: "ok làm theo đề xuất"): hồi sinh lần 2 (hàng trên) trả coin CONFIG.revive.cost = 1.800; lần 1 (ô 5) như cũ continueCost
      // v0.9.80 (người chơi: "từ lần 2 trở đi revive tốn 1800 xu (lần 1 là 900 xu)"): mọi lần thêm ô hàng trên (ô 6, 7, 8) đều 1.800
      // v0.9.181 đợt monet (D552, sheet › Pre lose: "Hoặc trả 900 xu để revive thêm 1 ô (áp dụng cho mọi lần)"): CONFIG.revive.cost = 900 → lần nào cũng 900 (bảng dùng ảnh out-of-space.png "900")
      const more = !st.adLocked && (st.upper || 0) < (st.reviveUpper || 0) && BR.Rules.canReviveUpper(st, st.reviveUpper); // (v0.9.181 đợt 18 D535: trần tổng 7 ô — bản lưu cũ reviveUpper 3 cũng không mời ô thứ 8)
      const KP = BR.CONFIG.brParity && BR.CONFIG.keepPlaying; // [BR playtest] Keep Playing: giá theo bậc 900 → 1.900 → … (KeepPlayingSettingsSO); CF chỉ có 2 lần hồi sinh nên dùng 2 bậc đầu
      const cost = KP ? KP.ladder[Math.min(st.upper || 0, KP.ladder.length - 1)] : more ? (BR.CONFIG.revive || {}).cost || BR.CONFIG.continueCost : BR.CONFIG.continueCost;
      /* v0.9.10: không còn booster Thêm ô. v0.9.11 (người chơi: "bỏ hẳn logic slot thứ 6… slot thứ 5 này được chọn giữa xem ad
       * hoặc tốn 900 coin"): còn ô khoá (xe thừa đang nằm trên đó) → mở ô đó bằng quảng cáo / coin để chơi tiếp; hết ô khoá hoặc
       * hết nước đi → chỉ còn chơi lại (không mở thêm ô nào khác). */
      // v0.9.72 (người chơi: "xem ad lần 2 để revive thì cho 2 xe đầy lên slot 6,7 ở hàng trên… nên giới hạn số lần xem ads để revive"): ô khoá đã mở → lần 2 = thêm hàng trên (add ô, Rules.reviveUpper);
      // đã có hàng trên → hết lượt hồi sinh, vào thẳng Level Failed (tối đa 2 lần mỗi lượt chơi màn)
      // v0.9.80 (người chơi: "Hồi sinh mỗi lần cho +1 slot thôi… giới hạn chỉ có thể revive được đến 8 slot là max"): mỗi lần +1 ô hàng trên tới đủ CONFIG.revive.upper ô (8 ô) rồi mới vào thẳng Level Failed
      const upper = more ? 1 : 0;
      const canOpen = (!!st.adLocked || upper > 0) && ev.reason !== 'stuck';
      const opts = {
        reason: ev.reason, cap: st.slotCap, coins: d.coins, cost, open: canOpen, add: st.adLocked ? 1 : upper,
        onCoins: () => {
          if (!canOpen || d.coins < cost) return;
          d.coins -= cost;
          BR.Horus.spend(cost, 'continue_slot');
          this.doContinue();
        },
        onAd: () => {
          if (!canOpen || this.state !== st) return;
          BR.AdSlot.watch('continue_slot', () => {
            if (this.state === st && st.status === 'failed') this.doContinue();
          }, 0, true); // (v0.9.74: lần 1 = thêm 1 ô → màn "EXTRA SLOT · Unlocked!" trước; v0.9.80: lần nào cũng +1 ô → lần nào cũng có màn này)
        },
        onRetry: () => BR.Lives.need(() => {
          if (BR.Track) BR.Track.playType('replay'); // v0.9.180 đợt 8 tracking
          this.dropProgress(); // v0.9.180 đợt 10 (thường đã bỏ ở onLifeLost): chơi lại từ đầu, không dựng lại ván thua đã lưu
          this.play(this.levelNo);
        }, () => BR.UI.showLose(opts)), // v0.9.34: hết tim thì mở bảng mua tim, đóng bảng về lại Level Failed
        onHome: () => this.onHome(), // v0.9.33: nút X của bảng Level Failed
        onLifeLost: () => { // v0.9.34
          this.dropProgress(); // v0.9.180 đợt 10: thua hẳn (mất tim) → bỏ bản lưu ván dở
          BR.Lives.lose();
          BR.Horus.levelEnd(this.levelNo, 'fail', performance.now() - this.startTime);
        },
      };
      /* v0.9.181 đợt 15 (D519, người chơi: "Free revive the first time the player dies"): lần đầu sắp thua (còn hồi sinh được) → bảng Out of space có nút hồi sinh MIỄN PHÍ (UI.showFreeRevive) — cùng tác dụng
       * lần hồi sinh kế (doContinue: mở ô 5 / thêm ô hàng trên), màn "EXTRA SLOT · Unlocked!" trước như sau quảng cáo; không băng chuyền gói mời / Special Revive Offer, không Horus.offer.
       * Ghi Save.data.freeRevive = 1 khi nhận (vòng 2: bảng không còn nút X / đường bỏ — Back = CLAIM). */
      if (canOpen && this.freeReviveLeft()) {
        opts.free = true;
        opts.onFree = () => {
          if (this.state !== st || st.status !== 'failed') return;
          this.useFreeRevive();
          BR.Horus.log('revive_free', { level: this.levelNo });
          BR.UI.showIntro(BR.UI.slotIntro(), () => {
            if (this.state === st && st.status === 'failed') this.doContinue();
          });
        };
      } else if (canOpen) BR.Horus.offer('continue_slot');
      BR.UI.showFail(opts);
    },
    // v0.9.181 đợt 15 (D519): còn lần hồi sinh miễn phí (CONFIG.freeRevive, một lần mỗi bản lưu)
    freeReviveLeft() {
      const F = BR.CONFIG.freeRevive || {};
      return !!F.on && !!BR.Save.data && !BR.Save.data.freeRevive;
    },
    useFreeRevive() {
      BR.Save.data.freeRevive = 1;
      BR.Save.save();
    },
    /* v0.9.181 đợt 15 (D519) bài thua + "+" của L1: chạm nắp (miễn phí) khi ván đang 'failed' vì ô chờ đầy → mở ô khoá, xe chờ chỗ (nếu có) vào đó, chơi tiếp — như doContinue lần 1 nhưng không
     * tính lần hồi sinh (stats.continues) vì người chơi chưa thua (không có bảng thua). */
    tutContinue(st) {
      if (this.state !== st || st.status !== 'failed' || !st.adLocked) return;
      st.adLocked--;
      this.refreshHud();
      this.runAction(() => BR.Rules.continueGame(st, st.slotCap + 1));
    },
    /* wave 21 (D560, người chơi: "2 slot còn lại sẽ chỉ mở được khi revive"): bài thua + "+" của màn 1 / 2 nay kết bằng bảng hồi sinh miễn phí (js/tutorial.js › failRevivePanel) → nhận →
     * thêm ô hồi sinh (ô 6) như hồi sinh lần 1 — ván đang thua thật (đầy 5 ô): Rules.reviveUpper (xe chờ chỗ vào ô mới); ván còn chơi (minh hoạ xe mờ): Rules.reviveSlot. Không tính lần thua /
     * lần hồi sinh (stats.continues), không trừ coin, không dùng mất lần hồi sinh miễn phí của lần chết thật (Save.data.freeRevive). */
    tutRevive(st) {
      BR.UI.hide();
      if (this.state !== st) return;
      if (BR.Combo) BR.Combo.reset();
      if (st.status === 'failed') {
        if (BR.Track) BR.Track.unhold();
        this.runAction(() => BR.Rules.reviveUpper(st, st.reviveUpper));
      } else if (st.status === 'playing') this.runAction(() => BR.Rules.reviveSlot(st, st.reviveUpper));
    },

    // v0.9.10 / v0.9.11: chơi tiếp (coin / quảng cáo) = mở ô khoá kế tiếp — đúng 1 ô (Rules.continueGame trần slotCap + 1);
    // xe thừa vào ô đó, nắp biến mất. Còn xe thừa (cặp nối dây) mà hết chỗ thì thua lại.
    doContinue() {
      if (BR.Combo) BR.Combo.reset(); // v0.9.181 đợt 17 (D530): hồi sinh → combo đếm lại từ đầu
      if (BR.Track) BR.Track.unhold(); // v0.9.180 đợt 8 tracking
      const st = this.state;
      // v0.9.72 lần 2 (ô khoá đã mở): thêm hàng trên ô 6, 7, 2 xe nhiều gem nhất lên đó (Rules.reviveUpper). Bố cục mới (tranh nhỏ lại) dựng ngay ở sự kiện đầu (slotAdded) khi bảng còn che, rồi mới đóng bảng
      // v0.9.80: mỗi lần +1 ô hàng trên (ô 6, 7, 8), tới đủ st.reviveUpper ô
      if (!st.adLocked && st.status === 'failed' && (st.upper || 0) < (st.reviveUpper || 0) && BR.Rules.canReviveUpper(st, st.reviveUpper)) {
        this.usedContinue = true;
        BR.Save.stat(this.def.id).continues++;
        BR.Save.save();
        this.refreshHud();
        this.runAction(() => BR.Rules.reviveUpper(st, st.reviveUpper));
        BR.UI.hide();
        return;
      }
      BR.UI.hide();
      if (!st.adLocked) return;
      this.usedContinue = true;
      BR.Save.stat(this.def.id).continues++;
      BR.Save.save();
      st.adLocked--;
      this.refreshHud();
      this.runAction(() => BR.Rules.continueGame(st, st.slotCap + 1));
    },

    /* Nút Quit, Replay ở Settings trong màn chơi (người chơi đồng ý đề xuất: thoát giữa màn sau nước đi đầu tiên thì mất 1 tim). kind = 'quit' | 'replay', back(): về lại bảng Settings.
     * v0.9.37 (người chơi: "Dùng lại UI lose, thay chữ bằng thông báo "You will lose 1 life, do you want to quit?". Nút replay đổi thành Yes" + "UI setting trong màn hình chơi thêm lại nút xanh ghi "Replay""): hỏi xác nhận (UI.showLeave). Yes: mất 1 tim, ván này kết thúc: Quit về Home, Play ở Home vào lại từ đầu màn;
     * Replay chơi lại, hết tim thì mở bảng mua tim, đóng bảng về Home. X: về lại Settings, chơi tiếp ván đang dở. Replay cũng mất tim, không thì bấm Replay trước khi thua là né được mất tim. Chưa đi nước nào (cả booster): không hỏi, không mất tim, Quit về Home thì Play vào lại đúng chỗ đang dở. */
    leaveLevel(kind, back) {
      const st = this.state;
      if (BR.Combo) BR.Combo.reset(); // v0.9.181 đợt 17 (D530): bấm Quit / Replay → hết combo
      /* v0.9.180 đợt 10: lượt này đã bấm SAVE PROGRESS → Quit không hỏi, không mất tim, không có game_end: ván tạm dừng (bản lưu ghi lần cuối), về Home; PLAY chơi tiếp đúng chỗ (intro → resumeRest).
       * Replay giữ luật cũ (đã đi nước thì hỏi + mất tim) và bỏ bản lưu → chơi lại từ đầu. */
      if (kind === 'quit' && st && st.status === 'playing' && this.progressSaved()) {
        if (BR.PickBooster) BR.PickBooster.clear(true);
        if (BR.Track) BR.Track.hold();
        this.writeSnap();
        this.pausedMs = performance.now() - this.startTime;
        this.pendingIntro = true;
        this.resumeIntro = true;
        BR.UI.hide();
        this.onHome();
        return;
      }
      const go = () => {
        if (kind === 'replay') this.dropProgress(); // v0.9.180 đợt 10: Replay = chơi lại từ đầu → bỏ bản lưu trước khi dựng màn (không thì start dựng lại đúng ván đã lưu)
        if (kind === 'quit') this.onHome();
        else BR.Lives.need(() => {
          if (BR.Track) BR.Track.playType('replay'); // v0.9.180 đợt 8 tracking
          this.play(this.levelNo);
        }, () => this.onHome());
      };
      if (!st || st.status !== 'playing' || (!st.moves && !st.boostersUsed)) {
        if (BR.Track) BR.Track.gameEnd(kind === 'replay' ? 'retry' : 'quit'); // v0.9.180 đợt 8 tracking: chưa đi nước nào cũng có game_end
        BR.UI.hide();
        go();
        return;
      }
      BR.UI.showLeave({
        kind,
        onClose: back,
        onYes: () => {
          if (BR.PickBooster) BR.PickBooster.clear(true);
          if (BR.Tutorial) BR.Tutorial.stop();
          st.status = 'failed';
          BR.Save.stat(this.def.id).fails++;
          BR.Lives.lose();
          BR.Horus.levelEnd(this.levelNo, 'quit', performance.now() - this.startTime, kind);
          BR.UI.hide();
          go();
        },
      });
    },

    consume(type) {
      const b = BR.Save.data.boosters;
      if (b[type] <= 0) return false;
      b[type]--;
      if (this.freshBooster === type) this.freshBooster = null;
      BR.Save.save();
      this.refreshHud();
      if (BR.Track) BR.Track.boosterUse(type); // v0.9.180 đợt 8 tracking
      return true;
    },

    onBooster(type) {
      const st = this.state;
      if (!st || st.status !== 'playing' || BR.Drag.cur || BR.UI.isOpen()) return;
      // v0.9.6: booster chưa mở ở màn này (nút ghi sẵn màn mở): không mua được, nút rung nhẹ (v0.9.35)
      const btn = document.querySelector('.booster[data-b="' + type + '"]');
      if (this.boosterLock(type)) {
        BR.Audio.nope();
        BR.UI.shake(btn);
        return;
      }
      // bước hướng dẫn bắt buộc: booster tạm khoá (v0.8.5); hướng dẫn dùng thử booster mới: chỉ đúng nút đang chỉ (v0.9.7)
      const T = BR.Tutorial;
      if (T && !T.canBooster(type)) {
        BR.Audio.nope();
        T.nudge();
        return;
      }
      // v0.9.10: booster đang chờ chọn (v0.9.20: Grab, Pick & Pour, Magnet) mà bấm booster khác → thôi chọn
      const P = BR.PickBooster;
      if (P && P.active && P.active.kind !== type) P.clear();
      // v0.8: hết booster (nút hiện "+") → mở bảng mua bằng coin; mở được cả lúc sóng tô đang chạy
      if (BR.Save.data.boosters[type] <= 0) return this.openShop(type);
      if (this.busy) return;
      // tiếng riêng: Bốc khối (handOn/handOff), Thêm ô (slotAdd, sự kiện 'slotAdded'), Tô màu (magicFill khi chọn màu)
      // v0.9.7: dùng xong báo T.boosterUsed — hướng dẫn dùng thử (nếu đang chờ đúng booster này) sang bước kế
      if (type === 'fill' || type === 'pick') {
        // v0.9.10 (thay Thêm ô): Chọn xe; v0.9.20 Magnet: chọn ngay trên màn chơi (js/booster-pick.js; trừ lượt khi dùng xong)
        P.start(type);
      } else if (type === 'hand') {
        // v0.9.21 Grab: chọn xe trong cảnh xem hàng xe, xe lên đầu cột (js/booster-pick.js; trừ lượt khi lấy xe bị chôn)
        if (this.freshBooster === 'hand') {
          this.freshBooster = null;
          this.refreshHud();
        }
        P.start(type);
      } else if (type === 'shuffle') {
        BR.Audio.click();
        const left = st.columns.reduce((a, c) => a + c.length, 0);
        if (left < 2) return BR.UI.shake(btn);
        this.consume('shuffle');
        if (T) T.boosterUsed('shuffle');
        this.runAction(() => BR.Rules.shuffle(st, this.rng));
      }
    },

    /* Mua booster (v0.8, giá người chơi đặt — CONFIG.boosterShop): 2 lựa chọn mua 1 / mua 3. Không đủ coin thì lựa
     * chọn đó mờ đi. Mua xong booster vào kho (bấm nút lần nữa để dùng). */
    // wave 20 (D559): các gói đang bán của một booster — CONFIG.boosterShop, lọc theo CONFIG.boosterShopOnly (Magnet chỉ còn gói 3)
    shopOffers(type) {
      const all = (BR.CONFIG.boosterShop || {})[type] || [];
      const only = (BR.CONFIG.boosterShopOnly || {})[type];
      const kept = only ? all.filter((o) => o[0] === only) : all;
      return kept.length ? kept : all;
    },
    openShop(type) {
      const d = BR.Save.data;
      const offers = this.shopOffers(type);
      if (!offers.length) return;
      BR.Audio.click();
      BR.UI.showBoosterShop({
        type, coins: d.coins, offers,
        onBuy: (k) => {
          const o = offers[k];
          if (!o || d.coins < o[1]) return;
          d.coins -= o[1];
          d.boosters[type] += o[0];
          BR.Horus.spend(o[1], 'booster_' + type);
          if (BR.Track) BR.Track.boosterEarn(type, o[0], 'exchange', 'shop', o[0] === 1 ? 'single' : 'bundle'); // v0.9.180 đợt 8 tracking
          BR.Save.save();
          BR.UI.hide();
          this.refreshHud();
          BR.Audio.reward(o[0]);
          BR.UI.toast(BR.T('Bought {n}× {name} · −{c} coins', { n: o[0], name: BR.UI.boosterName(type), c: o[1] }), 1600);
        },
        onClose: () => BR.UI.hide(),
      });
    },

    // Dựng lại hình xe + bố cục của ván đang chơi, giữ nguyên ván (công cụ "Sửa màn & hình" đổi độ ngả / cỡ xe, v0.9)
    rebuildView() {
      if (!this.state || this.busy) return false;
      BR.Render.computeLayout(this.state);
      BR.BoardView.relayout();
      BR.Pieces.build(this.state);
      return true;
    },

    relayout() {
      if (!this.state) return;
      if (this.busy) {
        this.needsRelayout = true;
        return;
      }
      this.needsRelayout = false;
      BR.Render.computeLayout(this.state);
      BR.BoardView.relayout();
      BR.Pieces.placeSlots();
      BR.Pieces.layout(this.state, false);
    },
  };

  BR.Game = Game;
})();
