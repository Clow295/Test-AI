/* Game Log (công cụ test, kiểu Idle Galaxy): vòng 250 dòng ghi lại sự kiện tracking (Horus.log), lỗi JS / WebGL, và giá trị Remote Config nhận được (remote_test).
 * Xem trong Dev Settings › 📜 Game Log (lọc mức + kênh, Sao chép, Xoá, Bật/Tắt). Công tắc lưu localStorage 'br_gamelog' ('0' = tắt; chưa có = bật). Tắt thì add() thoát ngay.
 * Có trong bản build hay không do tools/build-settings.json › gameLog (mặc định false → build-app.ps1 / tools/apk-local bỏ cả file này + dòng <script>); code game khác chỉ gọi BR.GameLog && BR.GameLog.x().
 * Không rAF / timer riêng: chỉ ghi khi có sự kiện; bảng đang mở mới dồn cập nhật (setTimeout 160 ms). Mọi hook bọc try/catch, gọi hàm gốc trước, không bao giờ ném lỗi ra ngoài.
 * Dữ liệu nhạy cảm bị che (URL, email, token / key = …, chuỗi dài ≥ 32 ký tự). Chữ công cụ dev tiếng Việt, không qua BR.T. */
(function () {
  const BR = (window.BR = window.BR || {});
  if (BR.GameLog) return;
  const KEY = 'br_gamelog';
  const CAP = 250;
  const MERGE_MS = 1500;
  const CH = [['game', 'Game'], ['sdk', 'SDK'], ['ads', 'Quảng cáo'], ['iap', 'Mua hàng'], ['tracking', 'Tracking'], ['remote', 'Remote Config'], ['runtime', 'Lỗi JS / WebGL'], ['save', 'Lưu']];
  const LV = ['info', 'warn', 'error'];
  const LV_LABEL = ['Tất cả', 'Cảnh báo + lỗi', 'Chỉ lỗi'];
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  const REMOTE_TEST_DEF = (BR.CONFIG && BR.CONFIG.remote && +BR.CONFIG.remote.test) || 0; // mặc định trong code, đọc trước khi Remote Config ghi đè
  let isOn = true;
  try {
    isOn = localStorage.getItem(KEY) !== '0';
  } catch (e) { /* file:// chặn localStorage → mặc định bật */ }
  const buf = [];
  const subs = [];
  let seq = 0;
  let attached = false;

  function safeText(v, max) {
    const lim = max || 160;
    let s = String(v == null ? '' : v)
      .replace(/https?:\/\/[^\s"')]+/gi, '[url]')
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
      .replace(/\b(token|key|secret|password|auth|bearer)\b\s*[=:]\s*\S+/gi, '$1=[ẩn]')
      .replace(/[A-Za-z0-9_\-+/=]{32,}/g, '[…]')
      .replace(/\s+/g, ' ')
      .trim();
    if (s.length > lim) s = s.slice(0, lim - 1) + '…';
    return s;
  }
  const base = (p) => String(p || '').split(/[\\/]/).pop().split('?')[0];

  function notify(entry) {
    for (const fn of subs.slice()) {
      try {
        fn(entry);
      } catch (e) { /* bỏ qua */ }
    }
  }

  function add(level, service, message) {
    if (!isOn) return;
    try {
      const lv = LV.indexOf(level) >= 0 ? level : 'info';
      const sv = CH.some((c) => c[0] === service) ? service : 'game';
      const msg = safeText(message);
      const now = Date.now();
      const last = buf[buf.length - 1];
      if (last && last.level === lv && last.service === sv && last.message === msg && now - last.at < MERGE_MS) {
        last.repeat++;
        last.at = now;
        notify(last);
        return;
      }
      const entry = { id: ++seq, at: now, level: lv, service: sv, message: msg, repeat: 1 };
      buf.push(entry);
      if (buf.length > CAP) buf.shift();
      notify(entry);
    } catch (e) { /* log không bao giờ làm hỏng game */ }
  }

  // ---- Horus.log(name, params) → dòng log: kênh theo tên event, mức theo từ khoá ----
  function channelOf(name) {
    if (/^(ad_|rv_|inter_|ads?\b|reward)/.test(name)) return 'ads';
    if (/(iap|purchase|buy|bought|offer|sku|revoke|restore)/.test(name)) return 'iap';
    if (/(save|cloud|backup|resume)/.test(name)) return 'save';
    if (/^(rc|remote|levels?_(set|online))/.test(name)) return 'remote';
    if (/^(level_|game_|session|app_|first_open|loading|tut_)/.test(name)) return 'game';
    return 'tracking';
  }
  function event(name, params) {
    if (!isOn) return;
    try {
      const n = String(name || '?');
      let ps = '';
      if (params && typeof params === 'object') {
        let c = 0;
        for (const k in params) {
          if (c++ >= 6) break;
          const v = params[k];
          ps += ' ' + k + '=' + (v && typeof v === 'object' ? '{…}' : safeText(v, 40));
        }
      }
      const lv = /error|crash/i.test(n) ? 'error' : /fail|unavailable|cancel|timeout|denied|invalid/i.test(n) ? 'warn' : 'info';
      add(lv, channelOf(n), n + ps);
    } catch (e) { /* bỏ qua */ }
  }

  // ---- Remote Config: khoá thử remote_test (CONFIG.remote.test, mặc định 0) ----
  function remote(value, raw, count) {
    try {
      const def = REMOTE_TEST_DEF;
      const got = raw !== undefined && raw !== null && raw !== '';
      add('info', 'remote', 'remote_test = ' + safeText(value, 24) + (got ? ' (có trong snapshot RC)' : ' (không có trong snapshot → mặc định)') + ' · mặc định ' + def + (count != null ? ' · ' + count + ' khoá RC' : ''));
    } catch (e) { /* bỏ qua */ }
  }

  // ---- lỗi JS / WebGL / console.error (gắn một lần) ----
  function attach() {
    if (attached || typeof window === 'undefined') return;
    attached = true;
    try {
      window.addEventListener('error', (e) => {
        try {
          const t = e && e.target;
          if (t && t !== window && t.tagName) add('warn', 'runtime', 'tải lỗi <' + t.tagName.toLowerCase() + '> ' + base(t.src || t.href));
          else add('error', 'runtime', (e && e.message ? e.message : 'lỗi JS') + ' @' + base(e && e.filename) + ':' + ((e && e.lineno) || 0));
        } catch (x) { /* bỏ qua */ }
      }, true);
      window.addEventListener('unhandledrejection', (e) => {
        try {
          const r = e && e.reason;
          add('error', 'runtime', 'promise lỗi: ' + (r && r.message ? r.message : r));
        } catch (x) { /* bỏ qua */ }
      });
      for (const type of ['webglcontextlost', 'webglcontextrestored']) {
        window.addEventListener(type, () => add(type === 'webglcontextlost' ? 'error' : 'warn', 'runtime', type), true);
      }
      const ce = console.error;
      let busy = false;
      console.error = function () {
        try {
          return ce.apply(console, arguments);
        } finally {
          try {
            if (!busy) {
              busy = true;
              add('error', 'runtime', 'console.error ' + Array.prototype.map.call(arguments, (a) => (a && a.message) || a).join(' '));
            }
          } catch (x) { /* bỏ qua */ } finally {
            busy = false;
          }
        }
      };
    } catch (e) { /* bỏ qua */ }
  }

  function setEnabled(v) {
    const was = isOn;
    if (!v && was) add('info', 'game', 'Game Log tắt');
    isOn = !!v;
    try {
      localStorage.setItem(KEY, isOn ? '1' : '0');
    } catch (e) { /* bỏ qua */ }
    if (isOn && !was) add('info', 'game', 'Game Log bật');
  }

  const pad2 = (n) => String(n).padStart(2, '0');
  const hms = (t) => {
    const d = new Date(t);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  };
  const keep = (e, lvF, chF) => (lvF === 0 || LV.indexOf(e.level) >= lvF) && (chF === 0 || e.service === CH[chF - 1][0]);
  function text(lvF, chF) {
    const ver = (BR.CONFIG && BR.CONFIG.version) || '';
    return 'Crystal Fill ' + ver + ' · Game Log ' + new Date().toLocaleString('vi-VN') + '\n' +
      buf.filter((e) => keep(e, lvF || 0, chF || 0)).map((e) => hms(e.at) + ' ' + e.level.toUpperCase().padEnd(5) + ' ' + e.service.padEnd(8) + ' ' + e.message + (e.repeat > 1 ? ' ×' + e.repeat : '')).join('\n');
  }

  // ---- bảng xem trong Dev Settings ----
  let cssDone = false;
  function css() {
    if (cssDone) return;
    cssDone = true;
    const s = document.createElement('style');
    s.id = 'game-log-css';
    s.textContent = [
      '.dev-glog .gl-list { max-height: calc(52 * var(--cw)); overflow-y: auto; text-align: left; padding: calc(1 * var(--cw)); border-radius: calc(2 * var(--cw)); background: rgba(0, 0, 0, 0.28); font: 600 calc(2.5 * var(--cw)) / 1.35 ui-monospace, Menlo, Consolas, monospace; word-break: break-word; }',
      '.dev-glog .gl-i { padding: calc(0.4 * var(--cw)) 0; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }',
      '.dev-glog .gl-t { opacity: 0.6; } .dev-glog .gl-s { color: #9fd0ff; } .dev-glog .gl-n { color: #ffd04a; }',
      '.dev-glog .gl-i.warn { color: #ffd04a; } .dev-glog .gl-i.error { color: #ff8f8f; }',
      '.dev-glog textarea { width: 100%; box-sizing: border-box; height: calc(42 * var(--cw)); font: 600 calc(2.5 * var(--cw)) / 1.3 ui-monospace, Menlo, Consolas, monospace; color: #13233f; background: #fff; border-radius: calc(2 * var(--cw)); }',
    ].join('\n');
    document.head.appendChild(s);
  }
  let lvF = 0;
  let chF = 0;
  let offPanel = null;
  function panel(back, copyText) {
    css();
    const U = BR.UI;
    const render = () => {
      const o = U.overlay;
      const list = o.querySelector('.gl-list');
      if (!list) return false;
      const rows = buf.filter((e) => keep(e, lvF, chF));
      const nearEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
      list.innerHTML = rows.length
        ? rows.map((e) => '<div class="gl-i ' + e.level + '"><span class="gl-t">' + hms(e.at) + '</span> <b class="gl-s">' + e.service + '</b> ' + esc(e.message) + (e.repeat > 1 ? ' <i class="gl-n">×' + e.repeat + '</i>' : '') + '</div>').join('')
        : '<div class="gl-i">' + (isOn ? 'Chưa có dòng nào khớp bộ lọc.' : 'Game Log đang tắt — bật để ghi.') + '</div>';
      if (nearEnd) list.scrollTop = list.scrollHeight;
      const c = o.querySelector('.gl-count');
      if (c) c.textContent = rows.length + ' / ' + buf.length + ' dòng (tối đa ' + CAP + ') · ' + (isOn ? 'đang ghi' : 'đang tắt');
      return true;
    };
    U.show(
      '<div class="card wide dev dev-shop dev-glog"><h2>Game Log</h2>' +
        '<div class="row"><button class="btn" data-action="lvl">Mức: ' + LV_LABEL[lvF] + '</button><button class="btn" data-action="chan">Kênh: ' + (chF ? CH[chF - 1][1] : 'Tất cả') + '</button></div>' +
        '<p class="dv-state gl-count"></p><div class="gl-list"></div>' +
        (copyText ? '<p class="dv-state"><b>Không chép tự động được — giữ ngón tay trên ô dưới để chọn và chép:</b></p><textarea readonly>' + esc(copyText) + '</textarea>' : '') +
        '<div class="row"><button class="btn ghost" data-action="clear">Xoá</button><button class="btn" data-action="copy">Sao chép</button></div>' +
        '<div class="row"><button class="btn ' + (isOn ? 'green' : '') + '" data-action="toggle">Ghi log: ' + (isOn ? 'Bật' : 'Tắt') + '</button><button class="btn green" data-action="back">Quay lại</button></div></div>',
      {
        lvl: () => { lvF = (lvF + 1) % LV_LABEL.length; panel(back); },
        chan: () => { chF = (chF + 1) % (CH.length + 1); panel(back); },
        clear: () => { buf.length = 0; panel(back); },
        toggle: () => { setEnabled(!isOn); panel(back); },
        copy: () => {
          const t = text(lvF, chF);
          const fail = () => panel(back, t);
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => U.toast('Đã chép Game Log', 1600), fallback);
            else fallback();
          } catch (e) {
            fallback();
          }
          function fallback() {
            try {
              const ta = document.createElement('textarea');
              ta.value = t;
              ta.style.cssText = 'position:fixed;left:-9999px;top:0';
              document.body.appendChild(ta);
              ta.select();
              const ok = document.execCommand && document.execCommand('copy');
              document.body.removeChild(ta);
              if (ok) U.toast('Đã chép Game Log', 1600);
              else fail();
            } catch (e) {
              fail();
            }
          }
        },
        back: () => back(),
      },
      'dim'
    );
    render();
    const ta = U.overlay.querySelector('.dev-glog textarea');
    if (ta) { ta.focus(); ta.select(); }
    // bảng đang mở thì dồn cập nhật 160 ms; bảng đóng (overlay không còn .dev-glog) thì tự bỏ đăng ký
    if (offPanel) offPanel();
    let timer = 0;
    offPanel = on(() => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = 0;
        if (!render() && offPanel) {
          offPanel();
          offPanel = null;
        }
      }, 160);
    });
  }

  function on(fn) {
    subs.push(fn);
    return () => {
      const i = subs.indexOf(fn);
      if (i >= 0) subs.splice(i, 1);
    };
  }

  const api = {
    get enabled() { return isOn; },
    setEnabled,
    add,
    info: (service, message) => add('info', service, message),
    warn: (service, message) => add('warn', service, message),
    error: (service, message) => add('error', service, message),
    event,
    remote,
    snapshot: () => buf.map((e) => Object.assign({}, e)),
    clear: () => { buf.length = 0; },
    on,
    attach,
    text,
    panel,
  };
  BR.GameLog = api;
  attach();
  add('info', 'game', 'Game Log ' + (isOn ? 'bật' : 'tắt') + ' · ' + ((BR.CONFIG && BR.CONFIG.version) || '?'));
})();
