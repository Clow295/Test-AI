/* Âm thanh: tiếng cắt từ video (js/sfx-data.js) + tiếng tổng hợp bằng WebAudio, chạy offline.
 * v0.9.3: thêm bus vang (convolver, xung vang tạo bằng nhiễu) + nén nhẹ ở đầu ra; tiếng mới cho nắp kính, xe dồn, xe đổ gem,
 * xe rơi vào ô tràn, 3 booster, đếm coin bảng thắng, thông báo màn Khó, hoàn thành một màu, gần đầy ô chờ, thua.
 * v0.9.5 (nghe thử vòng 3): đàn hạc thật hơn bằng dây gảy Karplus-Strong (pluck); tiếng nào người chơi chưa chốt có 2–3 phương
 * án (ALT, chọn bằng Audio.variant[tên]) để chọn ở sound-test.html — chốt xong thì bỏ các phương án thừa.
 * v0.9.36 (người chơi: "tham khảo âm thanh của vid này ghép vào game"): chạm gem, bấm nút, gem chạm ô, xong một màu, xong tranh, bảng thắng,
 * coin, nhận thưởng dùng tiếng cắt từ video (js/sfx-data.js, tools/build-sfx.ps1) qua Audio.sample; chưa giải mã xong thì dùng tiếng tổng hợp.
 * v0.9.38 (người chơi: "trích từ video này lấy thêm sound effect sau đó gắn thẳng vào game file local"): thêm tiếng vào màn + tiếng booster có tác dụng.
 * v0.9.42 (người chơi: "vừa vào level đã có tiếng sort, trong khi chưa action, âm thanh cũ của game vẫn còn", "sound win vẫn chưa được gắn vào"): bỏ tiếng vào màn, tiếng booster
 * (chỉ có cảnh gem rơi trong video, phát ở đó là có tiếng sort mà không có sort); tiếng sort = nguyên đoạn gem rơi trong video; bỏ hết tiếng gốc + bản tổng hợp dự phòng;
 * tiếng thắng phát đúng lúc bảng hiện. Còn tổng hợp: nắp kính + các tiếng đang chờ chốt (ALT, ô tràn, Magnet) + pháo hoa, video không có cảnh tương ứng. */
(function () {
  const BR = (window.BR = window.BR || {});
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  // Tiếng sort đi lên theo thang Đô trưởng từ SORT_LOW (Đô 5), cao nhất SORT_TOP bậc (2 quãng 8, Đô 7): cùng giọng với tiếng đàn Magnet + tiếng thắng. GEM_NOTE: nốt gốc của gemNote (2001 Hz).
  const SFX_LEVEL = 1.4; // mức chung của tiếng hiệu ứng khi thanh Sound ở 100% (v0.9.45: 0,55 → 1,4, nhạc nền vào thì tiếng sort, tiếng bấm thấp hơn nhạc; nâng đều, giữ tương quan đã duyệt)
  const HARD_VOL = 0.2; // âm lượng còi báo màn Khó / Siêu khó (mỗi sóng)
  const SUPER_VOL = 0.13;
  const SORT_LOW = 72;
  const SORT_TOP = 14;
  const GEM_NOTE = 95.2;
  // Âm lượng tiếng cắt từ video: cùng một mức để giữ tương quan to nhỏ của video, ngang tiếng tổng hợp còn lại (đo bằng OfflineAudioContext).
  // tap nhỏ hơn: phát cùng lúc tiếng nắp kính khi nhấc xe, to bằng video sẽ lấn mất nắp. picture + congrats to hơn: khoảnh khắc lớn nhất màn, phát cùng coin + pháo hoa.
  // (v0.9.180 fireworks: tiếng nổ pháo cắt từ video màn thắng người chơi gửi — nhỏ hơn tiếng thắng ~6–7 dB; ../review-v0.9.180/win-video/analysis.md mục 8)
  const SFX_VOL = { tap: 0.16, click: 0.3, gem: 0.2, gemNote: 0.08, land: 0.3, color: 0.3, picture: 0.45, congrats: 0.45, coinBurst: 0.3, coinGet: 0.3, ding: 0.3, fireworks: 0.3 };

  /* Các phương án đang chờ người chơi chọn: ALT[tên][a|b|c] (gọi với this = Audio). Mặc định 'a'. */
  const ALT = {
    // Hàng xe dồn lên — ngắn, chỉ tiếng bánh xe.
    roll: {
      a() { // bánh lăn "rrr"
        this.hiss({ f: 900, fTo: 700, dur: 0.28, vol: 0.09, q: 1.5, attack: 0.02, am: [24, 0.45] });
        this.hiss({ filter: 'lowpass', f: 300, dur: 0.25, vol: 0.05 });
      },
      b() { // bánh lạch cạch qua khe ray
        [0, 0.06, 0.12, 0.18].forEach((d) => this.hiss({ f: 2500, dur: 0.025, vol: 0.07, q: 4, delay: d, attack: 0.002 }));
        this.hiss({ filter: 'lowpass', f: 600, dur: 0.25, vol: 0.05 });
      },
      c() { // bánh xe đồ chơi nhựa
        this.hiss({ f: 1600, dur: 0.22, vol: 0.06, q: 2, attack: 0.02, am: [35, 0.5] });
        this.voice({ freq: 120, dur: 0.06, vol: 0.06 });
      },
    },
    // Booster Bốc khối (bật).
    hand: {
      a() { // gắp: "bóp" lên + 2 nốt gỗ
        this.blip(300, 650, 0.09, 0.11);
        this.wood(79, 0.09, 0.07);
        this.wood(86, 0.08, 0.13);
      },
      b() { // còi trượt đi lên
        this.voice({ freq: 500, to: 1500, glide: 0.22, dur: 0.26, vol: 0.08, attack: 0.02, vib: [12, 15] });
      },
      c() { // đàn hạc lướt nhanh lên
        [72, 76, 79, 84, 88].forEach((n, i) => this.pluck(n, 0.18, i * 0.035));
      },
    },
    // Còn 1 ô chờ trống.
    near: {
      a() { this.wood(64, 0.12, 0); this.wood(59, 0.12, 0.16); }, // gõ gỗ "cốc cốc"
      b() { // thông báo "bíp-bụp"
        this.voice({ freq: 660, dur: 0.12, vol: 0.08 });
        this.voice({ freq: 494, dur: 0.16, vol: 0.08, delay: 0.15 });
      },
      c() { // "hửm?" trượt lên rồi xuống
        this.voice({ freq: 420, to: 620, glide: 0.12, dur: 0.16, vol: 0.08 });
        this.voice({ freq: 620, to: 520, glide: 0.12, dur: 0.14, vol: 0.07, delay: 0.16 });
      },
    },
    // Ô chờ đầy 5/5 — ngắn.
    full: {
      a() { // "bonk"
        this.voice({ freq: 220, to: 110, dur: 0.22, vol: 0.16 });
        this.voice({ freq: 156, dur: 0.25, type: 'triangle', vol: 0.05, lp: 800 });
      },
      b() { [0, 0.09, 0.18].forEach((d) => this.wood(55, 0.12, d)); }, // 3 tiếng gõ gỗ trầm
      c() { // dây trầm nghịch tai + cú chạm
        this.pluck(50, 0.25, 0);
        this.pluck(51, 0.25, 0);
        this.voice({ freq: 120, to: 60, dur: 0.15, vol: 0.12 });
      },
    },
    // Thua — ngắn, không ngân.
    fail: {
      a() { // 4 nốt gọn đi xuống
        [72, 69, 65, 60].forEach((n, i) => this.voice({ freq: this.midi(n), dur: i === 3 ? 0.3 : 0.16, type: 'triangle', vol: 0.09, delay: i * 0.15, lp: 2200 }));
        this.voice({ freq: 110, to: 60, dur: 0.2, vol: 0.1, delay: 0.45 });
      },
      b() { [72, 68, 65, 60].forEach((n, i) => this.pluck(n, 0.22, i * 0.14, 0.4)); }, // dây gảy tắt nhanh
      c() { // bong bóng xẹp dần
        [[600, 400], [500, 330], [400, 200]].forEach(([a, b], i) => this.voice({ freq: a, to: b, dur: 0.16, vol: 0.09, delay: i * 0.18 }));
      },
    },
  };

  const Audio = {
    ctx: null,
    master: null,
    wet: null,
    enabled: true,
    volume: 1, // v0.9.16 thanh âm lượng bảng Settings (0–1, nhân vào SFX_LEVEL)
    musicVol: 0.5, // thanh Music (0–1)
    musicGain: null,
    musicBuf: null,
    musicSrc: null,
    /* v0.9.182 (D563 — người chơi duyệt việc hiệu năng: "nhạc nền chỉ giải mã khi Music > 0, kéo về 0 thì nhả ra"): bộ đệm nhạc đã giải mã ~28–30 MB RAM (79 s stereo, 44,1–48 kHz, số thực)
     * nay chỉ có khi thanh Music > 0. Music 0: không dựng sẵn lúc rảnh, không giải mã ở lần chạm đầu, hết quảng cáo cũng không. Kéo về 0 → nhả sau MUSIC_OFF_MS (nhạc đã im theo mức nhạc;
     * kéo qua 0 rồi lên lại trước đó thì giữ). Kéo lên lại → giải mã lại, nhạc chạy lại từ đầu vòng (như sau quảng cáo). musicGen tăng mỗi lần nhả: bản giải mã xong muộn của lần trước
     * bị bỏ (cũng chặn nhạc giải mã dở phát giữa quảng cáo). Music > 0: như cũ. */
    musicLoad: false, // đang giải mã nhạc (dựng sẵn lúc rảnh hoặc loadMusic) → không giải mã lần hai
    musicGen: 0,
    musicOffT: 0, // hẹn nhả nhạc khi Music về 0
    MUSIC_OFF_MS: 1000,
    lastPop: 0,
    last: {}, // chống phát dồn cùng một tiếng (tên → thời điểm)
    variant: {}, // tên trong ALT → 'a' | 'b' | 'c' (sound-test.html đổi để nghe thử)
    plucks: {}, // bộ đệm dây gảy đã tạo (nốt:độ ngân → AudioBuffer)
    samples: {}, // tiếng cắt từ video đã giải mã (tên → AudioBuffer)

    /* v0.9.180 đợt 14 (W22, D516; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — W19 đo: âm thanh chỉ được dựng ở lần chạm đầu (unlock) → trang đứng
     * ~150–200 ms (CPU ×6) đúng lúc chạm, và tiếng bấm của lần chạm đó thường mất vì tiếng chưa giải mã xong). Nay dựng sẵn từng phần nhỏ lúc rảnh SAU khi Home / màn 1 đã hiện (BR.Later — js/boot-loading.js:
     * không chạy lúc chuyển cảnh PLAY, lúc vào màn, lúc kéo xe, lúc quảng cáo): AudioContext + bus nén / mức tiếng / mức nhạc, giải mã tiếng (click, tap trước), nhiễu, xung vang (8 phần) + bus vang,
     * byte nhạc (6 phần) + giải mã nhạc. Context dựng sẵn để IM: chưa resume (trình duyệt tự cho chạy thì dừng ngay), chưa gán this.ctx → trước lần chạm đầu mọi hàm phát tiếng, Horus.pause / resume,
     * nhạc vẫn y như cũ (im). Lần chạm đầu (unlock) nhận phần đã dựng, làm nốt phần còn thiếu ngay như cũ (riêng nhạc: hàng việc đang chạy thì giải mã tiếp lúc rảnh, không chen vào lúc chuyển cảnh),
     * rồi resume — luật trình duyệt: âm thanh chỉ chạy sau một lần chạm. Cùng bus, cùng nút, cùng mức → tiếng y như cũ; nhạc bắt đầu ngay ở lần chạm nếu đã giải mã xong. */
    pre: null, // phần dựng sẵn: { c, hushed (đã dừng context tự chạy), master, musicGain, noise, ir, irK, wet, sfx (tên chưa giải mã), mb (byte nhạc), mk, mDec }
    IR_PARTS: 8, // xung vang 2 kênh × 1,6 s chia 8 phần (mỗi phần 0,4 s một kênh)
    MUSIC_PART: 262144, // ký tự base64 mỗi phần nhạc (bội của 4 → ghép lại đúng từng byte như giải mã một lần)

    // AudioContext + nén đầu ra + mức tiếng + mức nhạc (như unlock cũ; mức tiếng đặt lúc nhận ở unlock). quiet = dựng sẵn trước lần chạm
    preCtx(p, quiet) {
      const AC = window.AudioContext || window.webkitAudioContext;
      const c = new AC();
      if (quiet && c.state === 'running') {
        c.suspend(); // (dựng sẵn trước lần chạm: im tới lúc chạm — unlock resume)
        p.hushed = true;
      }
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      comp.connect(c.destination);
      p.master = c.createGain();
      p.master.connect(comp);
      // nhạc đi riêng, không qua mức của tiếng hiệu ứng: thanh Sound và thanh Music độc lập
      p.musicGain = c.createGain();
      p.musicGain.gain.value = 0;
      p.musicGain.connect(comp);
      p.c = c;
    },
    preNoise(p) {
      const c = p.c;
      const len = Math.floor(c.sampleRate * 0.4);
      const noise = c.createBuffer(1, len, c.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      p.noise = noise;
    },
    // Vang phòng nhỏ: nhiễu stereo tắt dần 1,6 s — một phần mỗi lần gọi; true = xung vang đã đủ
    preIr(p) {
      const c = p.c;
      const vl = Math.floor(c.sampleRate * 1.6);
      if (!p.ir) {
        p.ir = c.createBuffer(2, vl, c.sampleRate);
        p.irK = 0;
      }
      if (p.irK >= this.IR_PARTS) return true;
      const per = this.IR_PARTS / 2;
      const ch = Math.floor(p.irK / per);
      const k = p.irK % per;
      const x = p.ir.getChannelData(ch);
      const a = Math.floor((vl * k) / per);
      const b = Math.floor((vl * (k + 1)) / per);
      for (let i = a; i < b; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / vl, 3);
      p.irK++;
      return p.irK >= this.IR_PARTS;
    },
    preVerb(p) {
      const c = p.c;
      while (!this.preIr(p)) { /* (phần xung vang còn thiếu: làm nốt) */ }
      const verb = c.createConvolver();
      verb.buffer = p.ir;
      const wet = c.createGain();
      wet.gain.value = 0.6;
      wet.connect(verb);
      verb.connect(p.master);
      p.wet = wet;
    },
    // Giải mã một tiếng cắt từ video (click, tap trước — tiếng của lần chạm đầu); false = hết tiếng
    preSfx(p) {
      if (!p.sfx) {
        const names = Object.keys(BR.SFX || {});
        p.sfx = ['click', 'tap'].filter((n) => names.indexOf(n) >= 0).concat(names.filter((n) => n !== 'click' && n !== 'tap'));
      }
      const name = p.sfx.shift();
      if (!name) return false;
      this.decode(BR.SFX[name], (buf) => { this.samples[name] = buf; }, p.c);
      return p.sfx.length > 0;
    },
    // Byte nhạc một phần mỗi lần gọi, đủ thì giải mã (xong: phát ngay nếu đã mở âm thanh — chưa thì unlock phát); false = xong phần của hàng việc
    preMusic(p) {
      const M = BR.MUSIC;
      // (v0.9.182 D563: Music 0 → không dựng nhạc; loadMusic đang giải mã → thôi; byte đã ghép dở bỏ luôn — kéo Music lên thì loadMusic giải mã từ đầu)
      if (!M || p.mDec || this.musicBuf || this.musicLoad || !(this.musicVol > 0)) {
        p.mb = null;
        p.mk = 0;
        return false;
      }
      const s = M.data;
      if (!p.mb) {
        const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
        p.mb = new Uint8Array((s.length / 4) * 3 - pad);
        p.mk = 0; // ký tự base64 đã đọc
      }
      if (p.mk < s.length) {
        const bin = atob(s.slice(p.mk, p.mk + this.MUSIC_PART));
        const o = (p.mk / 4) * 3;
        for (let i = 0; i < bin.length; i++) p.mb[o + i] = bin.charCodeAt(i);
        p.mk += this.MUSIC_PART;
        if (p.mk < s.length) return true;
      }
      p.mDec = true;
      const bytes = p.mb;
      p.mb = null;
      const gen = this.musicGen;
      this.musicLoad = true;
      p.c.decodeAudioData(bytes.buffer, (buf) => this.takeMusic(buf, gen), () => this.musicFail(gen));
      return false;
    },
    // Một bước dựng sẵn (BR.Later gọi lúc rảnh); true = còn bước
    warmStep() {
      if (this.ctx && this.pre && this.pre.wet && this.pre.sfx && !this.pre.sfx.length && (this.pre.mDec || this.musicBuf)) return false;
      const p = this.pre || (this.pre = {});
      if (!p.c) {
        this.preCtx(p, !this.ctx);
        return true;
      }
      if (!p.sfx || p.sfx.length) return this.preSfx(p) || true;
      if (!p.noise) {
        this.preNoise(p);
        return true;
      }
      if (!p.wet) {
        if (p.irK == null || p.irK < this.IR_PARTS) this.preIr(p);
        else this.preVerb(p);
        return true;
      }
      return this.preMusic(p);
    },

    unlock() {
      try {
        let hushed = false; // (v0.9.180 đợt 14: context dựng sẵn đã bị dừng — luôn resume, kể cả lúc lệnh dừng chưa xong)
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          // (v0.9.180 đợt 14: nhận phần đã dựng sẵn lúc rảnh — warmStep; còn thiếu thì làm ngay như cũ)
          const p = this.pre || (this.pre = {});
          if (!p.c) this.preCtx(p);
          hushed = !!p.hushed;
          const c = (this.ctx = p.c);
          this.master = p.master;
          this.master.gain.value = this.enabled ? SFX_LEVEL * this.volume : 0;
          this.musicGain = p.musicGain;
          // ẩn tab / khoá máy: dừng cả nhạc lẫn tiếng, quay lại thì phát tiếp
          document.addEventListener('visibilitychange', () => {
            if (document.hidden) c.suspend();
            else if (!(BR.Horus && BR.Horus.paused)) c.resume(); // (v0.9.48: đang có quảng cáo thì im tới khi xong)
          });
          if (!p.noise) this.preNoise(p);
          this.noise = p.noise;
          if (!p.wet) this.preVerb(p);
          this.wet = p.wet;
          while (this.preSfx(p)) { /* (tiếng chưa giải mã: giải mã nốt như cũ) */ }
          if (this.musicBuf) this.startMusic();
          else if (this.musicVol > 0 && !p.mDec && !(BR.Later && BR.Later.on && BR.Later.q.indexOf(this.warmFn) >= 0)) {
            // (v0.9.182 D563: Music 0 → không giải mã; kéo Music lên thì setMusicVolume giải mã)
            // (hàng việc lúc rảnh chưa chạy / đã xong phần của nó — chạm khi màn loading còn hiện, trang công cụ, autotest: giải mã nhạc ngay như cũ)
            p.mDec = true;
            this.loadMusic();
          }
        }
        if ((hushed || this.ctx.state !== 'running') && !document.hidden && !(BR.Horus && BR.Horus.paused)) this.ctx.resume(); // (iOS: 'interrupted' sau cuộc gọi)
      } catch (e) {
        this.ctx = null;
        this.pre = null; // (lần chạm sau dựng lại từ đầu như cũ)
      }
    },

    setEnabled(on) {
      this.enabled = on;
      if (this.master) this.master.gain.value = on ? SFX_LEVEL * this.volume : 0;
    },

    setVolume(v) {
      this.volume = v;
      this.setEnabled(this.enabled);
    },

    midi: (n) => 440 * Math.pow(2, (n - 69) / 12),

    ok() {
      return !!this.ctx && this.enabled;
    },

    decode(base64, done, c, fail) {
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      (c || this.ctx).decodeAudioData(bytes.buffer, done, fail || (() => {})); // (v0.9.180 đợt 14: c = context dựng sẵn, trước lần chạm đầu; v0.9.182 D563: fail cho nhạc)
    },

    // Giải mã tiếng cắt từ video (js/sfx-data.js), lúc mở âm thanh (main.js: lần chạm đầu ở bất kỳ đâu). (v0.9.180 đợt 14: unlock / warmStep giải mã từng tiếng qua preSfx — hàm này giữ cho trang thử)
    loadSamples() {
      const data = BR.SFX || {};
      for (const name of Object.keys(data)) this.decode(data[name], (buf) => { this.samples[name] = buf; });
    },

    /* Nhạc nền (v0.9.45, người chơi: "tạo luôn nhạc nên đi (concept thư giãn, nhẹ nhàng, có thêm nhí nhảnh) (18-24 db)"): tools/build-music.ps1, js/music-data.js. Bắt đầu sau lần chạm
     * đầu (trình duyệt cấm tự phát), lặp mãi qua mọi màn. File chuẩn −18 LUFS, thanh Music nhân thẳng vào: 50% (mặc định) = −24 LUFS, 100% = −18 LUFS. */
    loadMusic() {
      if (!BR.MUSIC || this.musicBuf || this.musicLoad || !(this.musicVol > 0)) return; // (v0.9.182 D563: Music 0 / đang giải mã → không giải mã)
      const gen = this.musicGen;
      this.musicLoad = true;
      this.decode(BR.MUSIC.data, (buf) => this.takeMusic(buf, gen), null, () => this.musicFail(gen));
    },
    // v0.9.182 (D563) nhận bản nhạc vừa giải mã (gen = musicGen lúc bắt đầu): đã nhả trong lúc giải mã (quảng cáo, Music về 0) → bỏ; Music đang 0 → không giữ
    takeMusic(buf, gen) {
      if (gen !== this.musicGen) return;
      this.musicLoad = false;
      if (this.musicBuf || !(this.musicVol > 0)) return;
      this.musicBuf = buf;
      if (this.ctx) this.startMusic();
    },
    musicFail(gen) {
      if (gen === this.musicGen) this.musicLoad = false; // (giải mã lỗi: lần kéo Music / hết quảng cáo sau thử lại)
    },

    startMusic() {
      if (!this.musicBuf || this.musicSrc) return;
      const c = this.ctx;
      const m = BR.MUSIC;
      const src = (this.musicSrc = c.createBufferSource());
      src.buffer = this.musicBuf;
      src.loop = true;
      src.loopStart = m.pre; // (trong vùng tín hiệu tuần hoàn: lệch vài ms do giải mã MP3 cũng không hở điểm nối)
      src.loopEnd = m.pre + m.loop;
      src.connect(this.musicGain);
      src.start(0, m.pre);
      const g = this.musicGain.gain;
      g.setValueAtTime(0, c.currentTime);
      g.linearRampToValueAtTime(this.musicVol, c.currentTime + 1.5);
    },

    // v0.9.48 quảng cáo che game (js/horus.js › lightOn): nhả nhạc đã giải mã, phần nhả được nhiều nhất trên máy yếu; xong giải mã lại, nhạc chạy lại từ đầu vòng
    releaseMusic() {
      if (this.musicSrc) {
        this.musicSrc.stop();
        this.musicSrc.disconnect();
        this.musicSrc = null;
      }
      this.musicBuf = null;
      // (v0.9.182 D563: cũng là chỗ nhả khi Music về 0 — bản đang giải mã dở bỏ khi xong, hẹn nhả cũ thôi)
      this.musicGen++;
      this.musicLoad = false;
      clearTimeout(this.musicOffT);
      this.musicOffT = 0;
    },
    restoreMusic() {
      if (this.ctx && !this.musicBuf) this.loadMusic(); // (v0.9.182 D563: Music 0 → loadMusic không giải mã)
    },

    setMusicVolume(v) {
      this.musicVol = v;
      this.syncMusic();
      if (!this.musicGain) return;
      const g = this.musicGain.gain;
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setTargetAtTime(v, this.ctx.currentTime, 0.03);
    },
    // v0.9.182 (D563) bộ đệm nhạc theo thanh Music: > 0 mà chưa có (đã mở âm thanh) → giải mã; 0 → nhả sau MUSIC_OFF_MS, lên lại trước đó thì giữ
    syncMusic() {
      clearTimeout(this.musicOffT);
      this.musicOffT = 0;
      if (this.musicVol > 0) {
        if (this.ctx && !this.musicBuf) this.loadMusic();
      } else if (this.musicBuf || this.musicLoad) {
        this.musicOffT = setTimeout(() => {
          this.musicOffT = 0;
          if (!(this.musicVol > 0)) this.releaseMusic();
        }, this.MUSIC_OFF_MS);
      }
    },

    // Nhạc nhỏ xuống `sec` giây rồi về lại: tiếng thắng / thua nổi lên.
    duck(sec) {
      if (!this.musicGain) return;
      const g = this.musicGain.gain;
      const t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(this.musicVol * 0.35, t, 0.08);
      g.setTargetAtTime(this.musicVol, t + sec, 0.5);
    },

    // Phát tiếng cắt từ video: o = {rate (tốc độ phát, đổi cao độ), delay, offset (bắt đầu từ giây thứ mấy của tiếng), dur (chỉ phát bao nhiêu giây, tắt dần ở cuối)}.
    sample(name, o) {
      const buf = this.samples[name];
      if (!buf || !this.ok()) return;
      const c = this.ctx;
      const opt = o || {};
      const t = c.currentTime + (opt.delay || 0);
      const v = SFX_VOL[name];
      const src = c.createBufferSource();
      src.buffer = buf;
      if (opt.rate) src.playbackRate.value = opt.rate;
      const g = c.createGain();
      g.gain.value = v;
      src.connect(g);
      this.out(g);
      src.start(t, opt.offset || 0);
      if (opt.dur) {
        g.gain.setValueAtTime(v, t + opt.dur - 0.05);
        g.gain.linearRampToValueAtTime(0, t + opt.dur);
        src.stop(t + opt.dur);
      }
    },

    // true nếu tiếng `name` vừa phát trong `gap` giây (nhiều xe cùng lật nắp, xáo trộn…) → bỏ qua lần này.
    busy(name, gap) {
      const now = this.ctx.currentTime;
      if (now - (this.last[name] || -1) < gap) return true;
      this.last[name] = now;
      return false;
    },

    // Phát phương án đang chọn của tiếng `name` (ALT); key = tên dùng để chọn phương án (mặc định = name).
    alt(name, arg, key) {
      if (!this.ok()) return;
      const set = ALT[name];
      (set[this.variant[key || name]] || set.a).call(this, arg);
    },

    // Nối node ra loa; wet > 0 thì gửi thêm một phần sang bus vang.
    out(node, wet) {
      node.connect(this.master);
      if (wet) {
        const s = this.ctx.createGain();
        s.gain.value = wet;
        node.connect(s);
        s.connect(this.wet);
      }
    },

    /* Một nốt: o = {freq, dur, type, vol, delay, to (trượt tới tần số), glide (thời gian trượt), path: [[giây, tần số], …]
     * (đường cao độ, vd tiếng còi), attack, hold (giữ nguyên âm lượng bao lâu rồi mới tắt dần), lp / lpTo (lọc thấp), hp (lọc cao), q,
     * vib: [tần số rung, độ rung Hz], detune (cent), wet}. */
    voice(o) {
      if (!this.ok()) return;
      const c = this.ctx;
      const t = c.currentTime + (o.delay || 0);
      const osc = c.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || o.dur));
      if (o.path) o.path.forEach(([dt, f]) => osc.frequency.linearRampToValueAtTime(f, t + dt));
      if (o.detune) osc.detune.value = o.detune;
      let node = osc;
      for (let i = 0; o.hp && i < 2; i++) { // 2 tầng: dốc hơn, bỏ hẳn sóng gốc
        const f = c.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = o.hp;
        node.connect(f);
        node = f;
      }
      if (o.lp) {
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.Q.value = o.q || 0.7;
        f.frequency.setValueAtTime(o.lp, t);
        if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + o.dur);
        node.connect(f);
        node = f;
      }
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      const vol = o.vol || 0.1;
      const a = o.attack || 0.006;
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      if (o.hold) g.gain.setValueAtTime(vol, t + a + o.hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      node.connect(g);
      if (o.vib) {
        const l = c.createOscillator();
        const lg = c.createGain();
        l.frequency.value = o.vib[0];
        lg.gain.value = o.vib[1];
        l.connect(lg);
        lg.connect(osc.frequency);
        l.start(t);
        l.stop(t + o.dur + 0.05);
      }
      this.out(g, o.wet);
      osc.start(t);
      osc.stop(t + o.dur + 0.05);
    },

    /* Nhiễu qua lọc: o = {dur, vol, filter ('bandpass' | 'lowpass' | 'highpass'), f, fTo, q, delay, attack, wet,
     * am: [tần số, độ sâu 0–0.5] (âm lượng đập theo nhịp — tiếng bánh xe "rrr")}. */
    hiss(o) {
      if (!this.ok()) return;
      const c = this.ctx;
      const t = c.currentTime + (o.delay || 0);
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.Q.value = o.q || 1.2;
      f.frequency.setValueAtTime(o.f, t);
      if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + o.dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.vol, t + (o.attack || 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      src.connect(f);
      let tail = f;
      if (o.am) {
        const m = c.createGain();
        m.gain.value = 1 - o.am[1];
        const l = c.createOscillator();
        const lg = c.createGain();
        l.frequency.value = o.am[0];
        lg.gain.value = o.am[1];
        l.connect(lg);
        lg.connect(m.gain);
        f.connect(m);
        tail = m;
        l.start(t);
        l.stop(t + o.dur + 0.05);
      }
      tail.connect(g);
      this.out(g, o.wet);
      src.start(t, Math.random() * 0.3);
      src.stop(t + o.dur + 0.05);
    },

    // Gõ gỗ (mộc cầm / marimba): nốt tròn tắt nhanh + hoạ âm ×4 rất ngắn tạo tiếng "cốc" của gỗ.
    wood(n, vol, delay) {
      const f = this.midi(n);
      this.voice({ freq: f, dur: 0.28, vol, delay, attack: 0.002, wet: 0.15 });
      this.voice({ freq: f * 4, dur: 0.04, vol: vol * 0.3, delay, attack: 0.001 });
    },

    // Bong bóng / "bóp": nốt sine trượt nhanh từ `from` lên `to`.
    blip(from, to, dur, vol, delay) {
      this.voice({ freq: from, to, glide: dur * 0.7, dur, vol, delay, attack: 0.003 });
    },

    /* Một hồi còi cảnh báo trầm: 2 sóng cưa lệch nhẹ + sóng vuông lên một quãng 8 chỉ giữ dải giữa, thêm sóng sin làm thân tiếng trầm. Loa điện thoại không phát được dưới ~200 Hz: tai nghe các
     * hoạ âm 200–900 Hz vẫn nhận ra đúng cao độ trầm, nên phải để phần lớn năng lượng ở dải đó (toàn sóng trầm thì đo trên loa nhỏ thấp hơn nhạc 16 dB). Cắt phần cao nên không chói.
     * sag = cuối hồi tụt xuống bao nhiêu lần tần số. */
    alarm(freq, delay, len, vol, sag) {
      const hold = len * 0.45;
      const path = (f) => [[len * 0.65, f], [len, f * sag]];
      const base = { dur: len, delay, attack: 0.025, hold, hp: Math.max(200, freq * 2.4), lp: 1000, lpTo: 500, wet: 0.12 };
      this.voice({ ...base, freq, path: path(freq), type: 'sawtooth', vol });
      this.voice({ ...base, freq, path: path(freq), type: 'sawtooth', vol, detune: 14 });
      this.voice({ ...base, freq: freq * 2, path: path(freq * 2), type: 'square', vol: vol * 0.3 });
      this.voice({ freq, path: path(freq), dur: len, delay, attack: 0.02, hold, vol: vol * 0.3 });
    },

    /* Dây gảy (Karplus-Strong): một đoạn nhiễu ngắn chạy vòng qua bộ lọc trung bình → tiếng dây đàn hạc / guitar gảy thật,
     * khác hẳn nốt điện tử. Mỗi nốt tạo bộ đệm một lần rồi dùng lại. t60 = thời gian tắt hẳn (giây). */
    pluckBuf(n, t60) {
      const key = n + ':' + t60;
      if (this.plucks[key]) return this.plucks[key];
      const c = this.ctx;
      const sr = c.sampleRate;
      const f = this.midi(n);
      const len = Math.floor(sr * Math.min(2, t60 + 0.1));
      const buf = c.createBuffer(1, len, sr);
      const y = buf.getChannelData(0);
      const N = Math.max(2, Math.round(sr / f));
      let prev = 0;
      let peak = 0;
      for (let i = 0; i < N; i++) {
        prev += (Math.random() * 2 - 1 - prev) * 0.5; // nhiễu đã lọc bớt → tiếng gảy mềm như ngón tay
        y[i] = prev;
        peak = Math.max(peak, Math.abs(prev));
      }
      for (let i = 0; i < N; i++) y[i] /= peak || 1;
      const rho = Math.pow(0.001, 1 / (f * t60));
      for (let i = N; i < len; i++) y[i] = rho * 0.5 * (y[i - N] + (i - N - 1 >= 0 ? y[i - N - 1] : 0));
      const fade = Math.floor(sr * 0.05);
      for (let i = 0; i < fade; i++) y[len - 1 - i] *= i / fade;
      return (this.plucks[key] = { buf, rate: (f * (N + 0.5)) / sr });
    },
    pluck(n, vol, delay, t60) {
      if (!this.ok()) return;
      const p = this.pluckBuf(n, t60 || 1.4);
      const t = this.ctx.currentTime + (delay || 0);
      const src = this.ctx.createBufferSource();
      src.buffer = p.buf;
      src.playbackRate.value = p.rate; // bù sai số do độ dài vòng dây phải là số nguyên mẫu
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(g);
      this.out(g, 0.3);
      src.start(t);
    },

    // ---------- Tô ô ----------
    /* Gem chạm ô = tiếng sort, bám đúng lượt sort (v0.9.43, người chơi: "âm thanh sort khớp với action sort (sort ngắn thì âm thanh ngắn, sort dài thì âm thanh dài và âm từ
     * thấp đến cao liên tiếp)"): k = viên thứ mấy trong n viên của lượt. Mỗi viên: 1 cú chạm + 1 nốt, đều từ video; như video các nốt đi lên (4 nốt 1331 → 2001 Hz).
     * Lượt nào cũng bắt đầu từ nốt thấp nhất: lượt ngắn mỗi viên lên một bậc, lượt dài giãn đều để viên cuối chạm nốt cao nhất. Viên cuối ngân lâu hơn một chút rồi hết, không có đuôi cố định.
     * Nhiều ô chạm cùng một lớp: một nốt. Cú chạm chỉ đổi cao độ một nửa, đổi đủ 2 quãng 8 thì nghe méo tiếng. (v0.9.42: nguyên đoạn gem rơi 0,84 s, không theo độ dài lượt.) */
    pop(k, n) {
      if (!this.ok()) return;
      const now = this.ctx.currentTime;
      const end = k >= n - 1;
      if (now - this.lastPop < 0.035 && !end) return;
      this.lastPop = now;
      const deg = Math.round(k * Math.min(1, SORT_TOP / Math.max(1, n - 1)));
      const note = SORT_LOW + MAJOR[deg % 7] + 12 * Math.floor(deg / 7);
      this.sample('gem', { rate: Math.pow(2, (note - 84) / 24) });
      this.sample('gemNote', { rate: Math.pow(2, (note - GEM_NOTE) / 12), dur: end ? 0.36 : 0.16 });
    },

    // Hoàn thành một màu (ô cuối của màu chạm tranh, cùng lúc đợt sáng bóng)
    colorDone() {
      if (this.ok() && !this.busy('colorDone', 0.12)) this.sample('color');
    },

    // ---------- Xe trong hàng đợi ----------
    // Nắp kính bật mở (v0.9.4, đã chốt): "phụt" hơi nhẹ + tiếng "bóp" bật lên như mở nắp hộp + một nốt nhỏ.
    lidOpen() {
      if (!this.ok() || this.busy('lid', 0.06)) return;
      this.hiss({ filter: 'lowpass', f: 1800, dur: 0.08, vol: 0.04, attack: 0.005 });
      this.voice({ freq: 330, to: 880, glide: 0.07, dur: 0.12, vol: 0.12, attack: 0.004 });
      this.voice({ freq: this.midi(84), dur: 0.22, type: 'triangle', vol: 0.035, delay: 0.07, lp: 3000, wet: 0.2 });
    },

    // Hàng xe dồn lên: chỉ tiếng bánh xe, ngắn (~0,3 s).
    roll() {
      if (!this.ok() || this.busy('roll', 0.12)) return;
      this.alt('roll');
    },

    tap() { this.sample('tap'); },
    park() { this.sample('tap'); }, // xe vào ô chờ

    // ---------- Ô chờ / thua ----------
    nearFull() { this.alt('near'); }, // còn 1 ô chờ trống
    slotFull() { this.alt('full'); }, // đầy hẳn ô chờ (thêm một xe nữa là thua)
    warn() { this.nope(); }, // xem trước lúc kéo: nước thả này sẽ làm thua (ô chờ nhấp nháy đỏ)
    clunk() { this.sample('tap'); }, // xe chạm dãy ô chờ đang đầy, Grab đưa xe tới đầu hàng
    // Xe thứ 6 rơi vào ô tràn (~0,6 s): cú "bịch" nặng + xe chao đảo, nền hai nốt trầm nghịch tai (v0.9.5: bỏ "uh-oh" cuối).
    overflow() {
      if (!this.ok()) return;
      this.voice({ freq: 170, to: 50, dur: 0.3, vol: 0.26 });
      this.hiss({ filter: 'lowpass', f: 600, dur: 0.16, vol: 0.12, attack: 0.005 });
      this.voice({ freq: 520, to: 260, glide: 0.4, dur: 0.45, type: 'triangle', vol: 0.07, delay: 0.06, attack: 0.02, lp: 1800, vib: [9, 30] });
      [233, 247].forEach((f) => this.voice({ freq: f, dur: 0.6, type: 'triangle', vol: 0.04, delay: 0.05, attack: 0.04, lp: 900, hold: 0.2 }));
    },
    // thua: ngắn, không ngân
    fail() {
      this.duck(2.5);
      this.alt('fail');
    },

    // ---------- Booster ----------
    handOn() { this.alt('hand'); }, // Bốc khối (bật)
    handOff() { this.click(); },
    slotAdd() { this.sample('ding'); }, // mở thêm ô chờ: tiếng nhận thưởng trong video
    /* Tô màu (v0.9.5: đàn hạc thật bằng dây gảy): lướt thang Đô trưởng lên 2 quãng 8 rồi xuống, lặp suốt `dur` giây (= thời
     * gian cả màu bật lên — tô nhiều ô thì dài hơn), kết bằng hợp âm rải. */
    magicFill(dur) {
      if (!this.ok()) return;
      const D = Math.max(0.6, dur || 0.6);
      const gap = 0.045;
      const count = Math.round(D / gap) + 1;
      const span = 15;
      for (let i = 0; i < count; i++) {
        const cyc = i % (2 * span);
        const s = cyc <= span ? cyc : 2 * span - cyc;
        this.pluck(60 + MAJOR[s % 7] + 12 * Math.floor(s / 7), 0.16, i * gap);
      }
      [60, 64, 67, 72, 76].forEach((n, i) => this.pluck(n, 0.18, D + i * 0.03));
    },

    // ---------- Coin / bảng ----------
    // Bảng thắng, mỗi nhịp đếm coin. Tiếng từ video là một tràng coin (~0,6 s, bằng cả lượt đếm 12 nhịp): chỉ phát ở nhịp đầu.
    coinTick(k) {
      if (k === 1) this.sample('coinBurst');
    },
    coinTotal() { this.sample('coinGet'); }, // đếm xong
    // Nhận thưởng (booster mới, mua booster, nhận tim): mỗi món một tiếng như trong video (3 cây đũa về nút booster, cách nhau 0,19 s), tối đa 3; chờ tiếng bấm nút hết.
    reward(n) {
      for (let i = 0; i < Math.min(n || 1, 3); i++) this.sample('ding', { delay: 0.12 + i * 0.19 });
    },
    /* Báo màn Khó / Siêu khó (v0.9.47, người chơi: "âm thanh mang tính cảnh báo, hz thấp, db cao hơn nhạc nền 1 chút"): còi trầm, 3 hồi trùng 3 nhịp nháy đỏ của #hard-flash (đỉnh ở 0,18 / 0,72 / 1,26 s,
     * css/style.css). Siêu khó trầm hơn, 2 nốt sát nhau nên rền, thêm hồi phụ giữa các nhịp + cú dập, hồi cuối tụt xuống. Mức to đo bằng OfflineAudioContext: cao hơn đoạn to nhất của nhạc 4–5 dB, trên loa điện thoại 1–2 dB (thanh Music mặc định). */
    hardNotice(superHard) {
      if (!this.ok()) return;
      const beats = [0.1, 0.64, 1.18];
      if (!superHard) {
        beats.forEach((d) => this.alarm(92.5, d, 0.44, HARD_VOL, 0.94));
        return;
      }
      beats.forEach((d, i) => {
        const last = i === beats.length - 1;
        [69.3, 73.4].forEach((f) => this.alarm(f, d, last ? 0.85 : 0.4, SUPER_VOL, last ? 0.72 : 0.94));
        this.voice({ freq: 130, to: 48, glide: 0.12, dur: 0.24, vol: 0.13, delay: d });
      });
      [0.37, 0.91].forEach((d) => [69.3, 73.4].forEach((f) => this.alarm(f, d, 0.2, SUPER_VOL * 0.55, 1)));
    },

    sparkle() { this.sample('land', { offset: 0.33 }); }, // xe "?" lộ màu, máy hút hết lượt: đuôi ngân của tiếng gem
    shatter() { this.sample('land'); }, // hộp băng vỡ: gem lộ ra
    /* Pháo hoa màn thắng (v0.9.18, người chơi: "Bạn thêm luôn rồi lưu vào file audio nhé"). v0.9.180 (người chơi gửi video màn thắng: "lấy phần âm thanh pháo hoa này để vào UI win của game"):
     * nổ = tiếng cắt từ video ('fireworks' — nổ trầm rền 0,35 s, ~12 tiếng lách tách, đuôi xèo; tools/build-sfx.ps1 video 3). Video chỉ có MỘT tiếng nổ cho cả loạt pháo → quả đầu (k = 0) phát
     * đủ tiếng, các quả sau chỉ phần lách tách (từ 0,34 s), đổi cao độ nhẹ, cách nhau ≥ 0,3 s; vút: một tiếng cho cả loạt (quả đầu), rơi 5,8 → 2,9 kHz như video (bản cũ đi lên).
     * k = quả thứ mấy của màn pháo (js/fx.js đếm; không truyền = quả đầu). (v0.9.18 – v0.9.178: tiếng tổng hợp — vút đi lên 900 → 3400 Hz, bùm 240 → 60 Hz + nhiễu + lách tách nhỏ mỗi quả) */
    fireworkLaunch(k) {
      if (!this.ok() || k) return;
      this.hiss({ f: 5800, fTo: 2900, q: 4, dur: 0.6, vol: 0.06, attack: 0.15 });
    },
    fireworkBurst(k) {
      if (!this.ok()) return;
      if (!k) this.sample('fireworks');
      else if (!this.busy('fwCrackle', 0.3)) this.sample('fireworks', { offset: 0.34, rate: 0.92 + Math.random() * 0.16 });
    },
    /* Hết màn (v0.9.64, người chơi: "Tạo thêm sound effect cho phần ending level bạn đã làm"): tiếng theo đúng nhịp FX.ending (lớp #glass, css/style.css), giây tính từ lúc tô xong tranh:
     * 0–0,9 s sao lấp lánh: mỗi ngôi sao một nốt chuông cao (ngũ cung, ngẫu nhiên như sao rải khắp tranh) + làn "xì" sáng theo vệt loé chéo cả tranh; 0,55 s khung vàng thu về: tiếng vút,
     * 0,83 s khung khớp: cú "cạch" gỗ; 0,75 s tấm kính trượt xuống: tiếng kính lướt, 1,18 s kính khớp: "keng" kính trong ngân dài, vệt sáng lướt qua kính. Tiếng bảng thắng vào ở 1,4 s (Game.onWin). */
    ending() {
      if (!this.ok()) return;
      this.duck(2);
      const PENTA = [0, 2, 4, 7, 9];
      for (let k = 0; k < 12; k++) {
        const f = this.midi(84 + PENTA[(Math.random() * 5) | 0] + 12 * ((Math.random() * 1.6) | 0));
        const d = k * 0.06 + 0.18 + Math.random() * 0.03; // (sao thứ k: bắt đầu k × 0,06 s, sáng nhất ~0,2 s sau)
        this.voice({ freq: f, dur: 0.32, vol: 0.04, delay: d, attack: 0.003, wet: 0.4 });
        this.voice({ freq: f * 2.76, dur: 0.09, vol: 0.01, delay: d, attack: 0.002 }); // (hoạ âm lệch của chuông)
      }
      this.hiss({ f: 4500, fTo: 9000, q: 1.4, dur: 0.75, vol: 0.02, attack: 0.25, wet: 0.3 });
      // khung vàng thu về rồi khớp
      this.hiss({ f: 500, fTo: 1700, q: 1.2, dur: 0.3, vol: 0.05, attack: 0.18, delay: 0.55 });
      this.wood(62, 0.12, 0.83);
      this.wood(69, 0.05, 0.83);
      this.hiss({ filter: 'lowpass', f: 2600, dur: 0.05, vol: 0.05, attack: 0.002, delay: 0.83 });
      // tấm kính trượt xuống rồi "keng"
      this.hiss({ f: 2200, fTo: 5200, q: 2.5, dur: 0.45, vol: 0.028, attack: 0.15, delay: 0.75, wet: 0.2 });
      // (đo OfflineAudioContext: cả tiếng to nhất −24 dBFS / 100 ms như tiếng xong màu, nhỏ hơn tiếng bảng thắng 11 dB)
      [[2637, 0.9, 0.055], [3729, 0.55, 0.026], [5588, 0.25, 0.012]].forEach(([f, dur, vol]) => this.voice({ freq: f, dur, vol, delay: 1.18, attack: 0.002, wet: 0.5, vib: [6, 4] }));
      this.hiss({ filter: 'highpass', f: 6500, dur: 0.38, vol: 0.012, attack: 0.12, delay: 1.15 });
    },
    /* Lật trang Bộ sưu tập (v0.9.88, người chơi: "sound lật sách như mẫu này" — video mẫu không có tiếng: tiếng giấy tổng hợp, theo nhịp UI.flipColl 0,62 s): mép giấy rời trang (sột ngắn),
     * tờ giấy lướt qua không khí (xì dải giữa lên cao rồi tắt), giấy rung phần phật trong lúc lật, cuối cùng tờ giấy hạ xuống (phạch trầm ngắn). */
    pageFlip() {
      if (!this.ok()) return;
      this.hiss({ filter: 'highpass', f: 2600, dur: 0.07, vol: 0.03, attack: 0.004 });
      this.hiss({ f: 650, fTo: 2300, q: 0.8, dur: 0.32, vol: 0.06, attack: 0.13, delay: 0.03 });
      this.hiss({ filter: 'highpass', f: 3200, dur: 0.26, vol: 0.016, attack: 0.08, delay: 0.07, am: [34, 0.45] });
      this.hiss({ filter: 'lowpass', f: 1500, fTo: 350, dur: 0.13, vol: 0.08, attack: 0.004, delay: 0.37 });
      this.voice({ freq: 240, to: 150, dur: 0.07, vol: 0.03, delay: 0.37, attack: 0.002 });
    },

    nope() { this.sample('tap', { rate: 0.7 }); }, // bấm sai: tiếng chạm trầm xuống, asset rung là tín hiệu chính
    click() { this.sample('click'); },
    // Thắng: gọi trước lúc bảng hiện WIN_LEAD giây (Game.onWin) để cú nặng của tiếng bảng thắng (giây 0,22 của tiếng) rơi đúng lúc bảng hiện, hợp âm rải đi lên từ đó.
    win() {
      this.duck(3.5);
      this.sample('congrats');
      this.sample('picture', { delay: this.WIN_LEAD });
    },
    WIN_LEAD: 0.22,
  };

  BR.Audio = Audio;
  // v0.9.180 đợt 14 (D516): dựng sẵn âm thanh lúc rảnh sau khi màn loading gỡ (BR.Later — js/boot-loading.js); không có màn loading (autotest, công cụ, sound-test.html): như cũ, dựng ở lần chạm đầu
  Audio.warmFn = () => Audio.warmStep();
  if (BR.Later) BR.Later.add(Audio.warmFn);
})();
