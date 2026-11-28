/* v0.9.180 Đa ngôn ngữ (người chơi: "phần ngôn ngữ ở nút ngôn ngữ bạn gen thêm các ngôn ngữ để user chọn" → "thế thì làm các ngôn ngữ tiếng latin trước, dịch thêm nhật, hàn nếu được").
 * Chữ gốc tiếng Anh là khoá: BR.T('Not enough coins!') → bản dịch của ngôn ngữ đang chọn (BR.I18N_DATA — js/i18n-data.js); chưa có bản dịch thì giữ tiếng Anh.
 * {tên} trong chữ = chỗ chèn số / tên: BR.T('Next life in {t}', { t: '09:41' }). Dấu *…* trong chữ hướng dẫn (tô màu) giữ nguyên trong bản dịch.
 * Ngôn ngữ: bản lưu (Save.data.lang) — chọn ở Settings › LANGUAGES (UI.showLanguages); chưa chọn thì tiếng Anh, hoặc (CONFIG.i18n.auto) theo ngôn ngữ máy
 * (Horus platform.info.lang / navigator.language) — auto tắt tới khi chữ vẽ sẵn trong ảnh các bảng cũng dịch xong (bước 2).
 * Tiếng Nhật / Hàn / Trung phồn thể / Nga / Ukraina / Hindi (+ Thổ Nhĩ Kỳ: ğ ş İ Ğ Ş): font game (Fredoka, Lilita One) chỉ có chữ Latin cơ bản → các ký tự đó lấy font có sẵn của máy
 * (Android: Roboto / Noto Sans, Noto Sans Devanagari, Noto Sans CJK TC; iOS: Hiragino / Apple SD Gothic / PingFang TC / Kohinoor), không tải thêm — chuỗi font theo ngôn ngữ ở css/style.css (html[lang=…]). */
(function () {
  const BR = (window.BR = window.BR || {});
  // thứ tự trong bảng chọn: English, rồi theo danh sách của designer (BR / TR / FR / ID / RU / KO / HI / UK / IT / MX / 繁體), cuối cùng de, ja (giữ lại)
  const LANGS = [
    ['en', 'English'], ['pt', 'Português (Brasil)'], ['tr', 'Türkçe'], ['fr', 'Français'], ['id', 'Bahasa Indonesia'], ['ru', 'Русский'], ['ko', '한국어'], ['hi', 'हिन्दी'],
    ['uk', 'Українська'], ['it', 'Italiano'], ['es', 'Español (México)'], ['zh-Hant', '繁體中文'], ['de', 'Deutsch'], ['ja', '日本語'],
  ];
  const codes = LANGS.map((l) => l[0]);
  // 'pt-BR' → 'pt', 'es-MX' → 'es', 'in' (mã cũ của tiếng Indonesia trên Android) → 'id', zh-TW / zh-HK / zh-MO / zh-Hant(-…) → 'zh-Hant' (zh-CN / zh-Hans / zh trơn KHÔNG ánh xạ: chưa có tiếng Trung giản thể)
  const norm = (s) => {
    const t = String(s || '').toLowerCase().replace(/_/g, '-');
    if (/^zh-(hant|tw|hk|mo)(-|$)/.test(t)) return 'zh-Hant';
    const c = t.split('-')[0];
    return c === 'in' ? 'id' : c;
  };
  const I18n = {
    LANGS,
    norm, // mã ngôn ngữ của máy → mã trong LANGS (autotest kiểm zh-TW → zh-Hant)
    lang: 'en',
    listeners: [],
    init() {
      const d = BR.Save && BR.Save.data;
      let l = d && d.lang;
      if (codes.indexOf(l) < 0) {
        l = 'en';
        if ((BR.CONFIG.i18n || {}).auto) {
          const P = window.HorusSDK && window.HorusSDK.platform;
          const dev = norm((P && P.info && P.info.lang) || navigator.language);
          if (codes.indexOf(dev) >= 0) l = dev;
        }
      }
      this.apply(l);
    },
    apply(l) {
      this.lang = codes.indexOf(l) >= 0 ? l : 'en';
      const html = document.documentElement;
      html.lang = this.lang;
      html.classList.toggle('cjk', this.lang === 'ja' || this.lang === 'ko' || this.lang === 'zh-Hant');
      this.applyStatic();
    },
    // đổi ngôn ngữ (bảng chọn ngôn ngữ): lưu vào bản lưu, báo các phần đang hiện vẽ lại chữ
    set(l) {
      this.apply(l);
      if (BR.Save && BR.Save.data) {
        BR.Save.data.lang = this.lang;
        BR.Save.save();
      }
      for (const f of this.listeners) f(this.lang);
    },
    onChange(f) {
      this.listeners.push(f);
    },
    t(s, v) {
      const D = this.lang === 'en' ? null : (BR.I18N_DATA || {})[this.lang];
      let r = (D && D[s]) || s;
      /* Chữ hướng dẫn sửa tay (tab "📝 Chữ hướng dẫn" của công cụ Sửa màn — BR.LevelEdit.tutText, khoá = chữ tiếng Anh gốc):
       * '' = xoá chữ (mọi ngôn ngữ); chữ khác chỉ thay bản tiếng Anh (bản dịch của các ngôn ngữ khác khoá theo chữ gốc, giữ nguyên). */
      const E = BR.LevelEdit && BR.LevelEdit.tutText ? BR.LevelEdit.tutText() : null;
      if (E && Object.prototype.hasOwnProperty.call(E, s) && typeof E[s] === 'string' && (E[s] === '' || this.lang === 'en')) r = E[s];
      if (v) r = r.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : m));
      return r;
    },
    has(s) {
      const D = (BR.I18N_DATA || {})[this.lang];
      return this.lang === 'en' || !!(D && D[s]);
    },
    name(l) {
      const x = LANGS.find((y) => y[0] === l);
      return x ? x[1] : l;
    },
    // chữ tĩnh trong index.html: data-i18n = chữ hiện ra, data-i18n-title = title (chữ khi giữ chuột), data-i18n-aria = aria-label — giá trị là chữ tiếng Anh gốc
    applyStatic() {
      if (typeof document === 'undefined') return;
      document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = this.t(e.dataset.i18n); });
      document.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = this.t(e.dataset.i18nTitle); });
      document.querySelectorAll('[data-i18n-aria]').forEach((e) => { e.setAttribute('aria-label', this.t(e.dataset.i18nAria)); });
    },
  };
  BR.I18n = I18n;
  BR.T = (s, v) => I18n.t(s, v);
})();
