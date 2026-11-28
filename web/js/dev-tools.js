/* v0.9.181 công cụ Dev (2026-11-26, người chơi: "thêm 1 tool vào dev tool để bật UI chào mua các gói IAP, mục đích kiểm thử logic show IAP (khi bật thì auto đến thời điểm gói sẽ được
 * pop up đầu tiên, level nào, ect)" + "thêm cả tool đo fps nữa"). Hai bảng mới trong Dev Settings (nút ở js/ui.js › showMenu):
 *
 * 🎁 Thử pop-up gói IAP (BR.DevIap) — mọi chỗ game TỰ bật bảng chào mua gói (js/offers.js, js/horus.js › noAdsOfferDue, js/ui.js › showPreLose):
 *   - mỗi dòng: luật (đọc thẳng từ CONFIG lúc mở bảng — đổi số / Remote Config là bảng đổi theo), màn bật LẦN ĐẦU của người chơi không thua, trạng thái lúc này (điều kiện nào chưa đủ);
 *   - nút ▶ "tới lúc bật": đặt bản lưu về đúng lúc đó như người chơi thật (màn đang chơi + màn cao nhất, số lần thắng = màn − 1, đã qua đoạn chơi liền, booster đã mở, tim / coin / booster
 *     theo điều kiện, bộ đếm hôm nay của gói đó về 0) rồi chạy ĐÚNG đường của game — mở lại game, về Home, bấm PLAY lúc hết tim, vào màn Khó, bấm booster đã hết, quảng cáo xen giữa,
 *     ô chờ đầy — để pop-up TỰ bật theo luật trong code (công cụ không tự gọi bảng gói, trừ nút 👁 Xem UI chỉ để xem ảnh bảng);
 *   - bản lưu trước lần ▶ đầu tiên được cất (localStorage br_dev_iap_backup) — nút "Trả lại tiến trình" để quay về.
 *   Không đổi luật gói / quảng cáo / kinh tế nào. Nút mua trong pop-up vẫn là mua thật qua store (trên app) — thử mua dùng 🛒 Thử mua / thu hồi gói (đơn dev).
 *
 * 📈 Đo FPS (BR.DevFps) — đồng hồ fps ở góc màn hình (không chặn chạm, giữ qua lần mở lại game) + bảng số đo theo cảnh (Chơi, Kéo xe, Bảng thắng, Bảng thua / Out of space, pop-up khác, Home,
 *   Shop, Sổ, Loading): fps trung bình, 10 % giây chậm nhất, giây chậm nhất, số khung khựng > 50 ms, khung lâu nhất; máy: tần số màn hình, giới hạn khung của game (60 / máy nóng 30), mức đồ hoạ,
 *   độ nét, canvas, GPU, RAM; chép kết quả để gửi. Đếm đúng khung game chạy (sau giới hạn 60 / 30 khung của BR.Horus.skipFrame — gắn bộ đếm vào hàm đó khi đồng hồ bật, tháo khi tắt),
 *   không tính lúc quảng cáo / app ở nền / trang ẩn / bảng công cụ dev đang mở. Không đổi đồ hoạ (luật: fps ≤ 60, không tự hạ).
 * Chữ công cụ dev tiếng Việt, không qua BR.T (như các bảng Dev khác). ?autotest=devtools */
(function () {
  const BR = (window.BR = window.BR || {});
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nf = (v) => Math.round(v || 0).toLocaleString('vi-VN');
  const lsGet = (k) => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null; // (file:// chặn localStorage)
    }
  };
  const lsSet = (k, v) => {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
      return true;
    } catch (e) {
      return false;
    }
  };
  const toast = (t, ms) => BR.UI && BR.UI.toast(t, ms || 2400);

  // ---------- giao diện chung (một khối <style> riêng: không đụng css/style.css) ----------
  let cssDone = false;
  function css() {
    if (cssDone || typeof document === 'undefined') return;
    cssDone = true;
    const s = document.createElement('style');
    s.id = 'dev-tools-css';
    s.textContent = [
      '.dev-iap .di-row { flex-direction: column; align-items: stretch; gap: calc(1.2 * var(--cw)); }',
      '.dev-iap .di-lv { color: #ffd04a; }',
      '.dev-iap .dv-name small { margin-top: calc(0.5 * var(--cw)); }',
      '.dev-iap .di-now.ok { color: #8dff9a; }',
      '.dev-iap .di-now.no { color: #ffc0b4; }',
      '.dev-iap .di-btns { display: flex; flex-wrap: wrap; gap: calc(1.2 * var(--cw)); }',
      '.dev-iap .di-btns .dv-btn { flex: 1 1 auto; }',
      '.dev-iap .dv-msg, .dev-fps .dv-msg { color: #ffd04a; }',
      '.dev-fps table { width: 100%; border-collapse: collapse; font-size: calc(2.7 * var(--cw)); }',
      '.dev-fps th, .dev-fps td { padding: calc(0.7 * var(--cw)) calc(0.5 * var(--cw)); border-bottom: 1px solid rgba(255, 255, 255, 0.14); text-align: right; font-weight: 700; }',
      '.dev-fps th { font-size: calc(2.4 * var(--cw)); opacity: 0.8; }',
      '.dev-fps th:first-child, .dev-fps td:first-child { text-align: left; }',
      '.dev-fps .good { color: #8dff9a; } .dev-fps .mid { color: #ffd04a; } .dev-fps .bad { color: #ff8f8f; }',
      '.dev-fps textarea { width: 100%; box-sizing: border-box; height: calc(42 * var(--cw)); font: 600 calc(2.5 * var(--cw)) / 1.3 ui-monospace, Menlo, Consolas, monospace; color: #13233f; background: #fff; border-radius: calc(2 * var(--cw)); }',
      // (z-index 8: trên Home / bảng / pop-up (6–7), dưới câu báo #toast (9) và màn loading (40))
      '#dev-fps { position: absolute; z-index: 8; pointer-events: none; top: calc(15 * var(--cw)); left: calc(1.4 * var(--cw)); padding: calc(0.9 * var(--cw)) calc(1.3 * var(--cw));' +
        ' border-radius: calc(1.6 * var(--cw)); background: rgba(3, 12, 32, 0.68); color: #fff; font: 700 calc(2.45 * var(--cw)) / 1.22 ui-monospace, Menlo, Consolas, monospace;' +
        ' text-align: left; white-space: nowrap; letter-spacing: 0; text-shadow: none; }',
      '#dev-fps.tr, #dev-fps.br { left: auto; right: calc(1.4 * var(--cw)); }',
      '#dev-fps.bl, #dev-fps.br { top: auto; bottom: calc(32 * var(--cw)); }',
      '#dev-fps .f { font-size: calc(4.6 * var(--cw)); }',
      '#dev-fps .good { color: #8dff9a; } #dev-fps .mid { color: #ffd04a; } #dev-fps .bad { color: #ff7b7b; }',
      '#dev-fps canvas { display: block; width: calc(29 * var(--cw)); height: calc(5.8 * var(--cw)); margin-top: calc(0.5 * var(--cw)); }',
    ].join('\n');
    document.head.appendChild(s);
  }

  // =====================================================================================================================================================================================
  // 🎁 Thử pop-up gói IAP
  // =====================================================================================================================================================================================
  const BAK = 'br_dev_iap_backup'; // bản lưu trước lần ▶ đầu tiên: { at, v, save }
  const NOTE = 'br_dev_iap_note'; // (sessionStorage) câu báo sau khi mở lại game
  const cfg = () => BR.CONFIG;
  const oc = () => BR.CONFIG.offers || {};
  const sv = () => BR.Save.data;
  const ftue = () => (BR.Ftue ? BR.Ftue.last() : ((BR.CONFIG.ftue || {}).homeAfter || 0));
  const bun = (id) => (BR.CONFIG.bundles || []).find((b) => b.id === id) || null;
  const today = () => BR.Horus.dayKey(Date.now());
  const perSession = () => oc().perSession || 1;
  const session = () => (BR.Offers ? BR.Offers.session || 0 : 0);
  // lượt pop-up id đã bật hôm nay (Save.data.offers của js/offers.js — chỉ đọc, không tạo / đổi)
  const offN = (id) => {
    const o = sv().offers;
    return o && o.day === today() && o.n ? o.n[id] || 0 : 0;
  };
  // trạng thái bảng No Ads tự mở sau quảng cáo xen giữa (monetize.offerState của SDK — cùng object Save.data.offers, khoá o.no_ads)
  const noAdsSt = () => {
    const o = sv().offers;
    return (o && o.o && o.o.no_ads) || null;
  };
  const unlocks = () => BR.CONFIG.boosterUnlock || {};
  const unlockAll = () => Math.max.apply(null, Object.values(unlocks()).concat([0]));
  const firstBooster = () => Object.keys(unlocks()).sort((a, b) => unlocks()[a] - unlocks()[b])[0] || 'hand';
  // màn Khó / Siêu khó đầu tiên từ màn from (BR.getLevelDef chỉ đọc bảng độ khó, không dựng màn)
  const firstHard = (from) => {
    for (let n = Math.max(1, from); n <= BR.LEVEL_COUNT; n++) if (BR.getLevelDef(n).hard) return n;
    return 0;
  };
  const sec = (ms) => (ms > 0 ? (ms / 1000).toLocaleString('vi-VN') + ' giây' : 'ngay');
  const bname = (k) => (BR.UI && BR.UI.boosterName ? BR.UI.boosterName(k) : k);

  /* Danh sách chỗ bật (dựng lại mỗi lần mở bảng: luật đọc từ CONFIG lúc đó). Mỗi dòng: id, name, lv (màn bật lần đầu — sắp xếp), first (câu "lần đầu"), rule, checks [{ ok, t }] (điều kiện
   * lúc này, không tính "không có bảng nào đang mở"), when (đủ điều kiện thì bật lúc nào), see (xem UI), go [{ k, label }] (nút ▶). */
  function specs() {
    const C = cfg();
    const O = oc();
    const d = sv();
    const F = ftue();
    const fromLv = O.fromLevel || 1;
    const maxNow = d.maxLevel || 1;
    const lvNow = d.level || 1;
    const lives = BR.Lives.count();
    const inf = BR.Lives.infinite();
    const on = !!O.on;
    const ok = (c, t) => ({ ok: !!c, t });
    const sess = ok(session() < perSession(), 'lần mở game này đã tự bật ' + session() + ' / ' + perSession() + ' pop-up');
    const lvGate = ok(maxNow >= fromLv, 'màn cao nhất ' + maxNow + ' (cần ≥ ' + fromLv + ')');
    const onGate = ok(on, 'pop-up gói bật (CONFIG.offers.on)');
    const out = [];
    const launchLv = F + 1;
    const launchRule = 'Mở game: màn loading → Home → ' + sec(O.launchDelay) + ' → bảng gói. Chỉ khi đã qua đoạn chơi liền' + (F ? ' (đã thắng màn ' + F + ')' : '') +
      ', còn tim (hết tim: bảng mua tim thay). Mỗi lần mở game, cả lúc quay lại game vào ngày khác; không tính vào giới hạn ' + perSession() + ' pop-up / lần mở' +
      (O.launchSeq ? '; đóng bảng → Starter Pack nếu đủ điều kiện.' : '.');
    const launchChecks = (wantNoAds) => [
      ok(on && O.launch, 'pop-up lúc mở game bật (offers.launch)'),
      ok(!(BR.Ftue && BR.Ftue.active()), 'đã qua đoạn chơi liền (màn đang chơi ' + Math.max(lvNow, maxNow) + ', cần > ' + F + ')'),
      ok(!!d.noAds === wantNoAds, d.noAds ? 'đã mua No Ads' : 'chưa mua No Ads'),
      ok(lives > 0, 'còn tim (' + lives + ')'),
    ];
    out.push({
      id: 'launch-noads', name: 'No Ads Pack · lúc mở game', lv: launchLv, see: 'noads',
      first: F ? 'lần mở game đầu tiên sau khi thắng màn ' + F : 'lần mở game đầu tiên',
      rule: launchRule + ' Đã mua No Ads thì là Mini Pack (dòng dưới).',
      checks: launchChecks(false), when: 'ở lần mở game tới',
      go: [{ k: 'reload', label: '▶ Mở lại game' }],
    });
    out.push({
      id: 'launch-mini', name: 'Mini Pack · lúc mở game (đã mua No Ads)', lv: launchLv, see: 'mini',
      first: 'như No Ads lúc mở game, khi người chơi đã mua No Ads / Remove Ads',
      rule: launchRule,
      checks: launchChecks(true), when: 'ở lần mở game tới',
      go: [{ k: 'reload', label: '▶ Mở lại game (giả lập đã mua No Ads)' }],
    });
    const sb = bun('starter');
    if (sb && O.starter) {
      const sLv = Math.max(fromLv, (sb.fromWins || 0) + 1);
      const bought = !!(d.starter && d.starter.bought);
      out.push({
        id: 'starter', name: 'Starter Pack · về Home', lv: sLv, see: 'starter',
        first: 'sau lần thắng thứ ' + sb.fromWins + ' — lần về Home kế tiếp (mở game: ngay sau bảng No Ads)',
        rule: 'Về Home (thoát màn / thua rồi về Home; mở game: sau bảng lúc mở game) khi gói đang hiện trong Shop — đã thắng ≥ ' + sb.fromWins + ' lần, chưa mua; màn ≥ ' + fromLv +
          '; tối đa ' + O.starter.perDay + ' lần / ngày; tính vào ' + perSession() + ' pop-up / lần mở game; xếp trước Venti và Grand đang chờ.',
        checks: [onGate, lvGate, ok((d.wins || 0) >= sb.fromWins, 'đã thắng ' + (d.wins || 0) + ' lần (cần ≥ ' + sb.fromWins + ')'), ok(!bought, bought ? 'đã mua' : 'chưa mua'),
          ok(offN('starter') < O.starter.perDay, 'hôm nay đã bật ' + offN('starter') + ' / ' + O.starter.perDay), sess],
        when: 'ở lần về Home tới',
        go: [{ k: 'home', label: '▶ Về Home' }, { k: 'reload', label: '▶ Mở lại game' }],
      });
    }
    const vb = bun('venti');
    if (vb && O.venti) {
      const last = (d.offers && d.offers.venti) || 0;
      const gap = O.venti.everyDays * 86400000;
      out.push({
        id: 'venti', name: 'Venti Bundle · về Home (đã từng mua)', lv: fromLv, see: 'venti',
        first: 'lần về Home đầu tiên sau lần mua đầu tiên (sớm nhất màn ' + fromLv + ')',
        rule: 'Về Home (thoát màn / thua rồi về Home — lúc mở game thì bảng lúc mở game thế chỗ) khi đã từng mua bất kỳ gói nào, màn ≥ ' + fromLv + '; ' + O.venti.everyDays +
          ' ngày / lần; Starter đủ điều kiện thì Starter bật trước; tính vào ' + perSession() + ' pop-up / lần mở game.',
        checks: [onGate, lvGate, ok((d.buys || []).length > 0, 'đã mua ' + (d.buys || []).length + ' đơn'),
          ok(Date.now() - last >= gap, last ? 'lần bật trước: ' + new Date(last).toLocaleString('vi-VN') : 'chưa bật lần nào'), sess],
        when: 'ở lần về Home tới (khi Starter không bật)',
        go: [{ k: 'home', label: '▶ Về Home' + ((d.buys || []).length ? '' : ' (mua thử gói coin rẻ nhất trước — đơn dev)') }],
      });
    }
    if (bun('mini') && O.mini) {
      out.push({
        id: 'mini-lives', name: 'Mini Pack · hết tim', lv: fromLv, see: 'mini',
        first: 'lần đầu hết tim ở màn ≥ ' + fromLv + ' rồi đóng bảng More Lives (X)',
        rule: 'Đóng bảng mua tim (More Lives — hiện khi bấm PLAY / Retry lúc hết tim, hoặc mở game lúc hết tim) mà vẫn hết tim, màn ≥ ' + fromLv + '; tối đa ' + O.mini.perDay +
          ' lần / ngày; tính vào ' + perSession() + ' pop-up / lần mở game; mua xong có tim thì vào màn luôn.',
        checks: [onGate, lvGate, ok(lives <= 0 && !inf, inf ? 'đang vô hạn tim' : 'tim còn ' + lives + ' (cần 0)'), ok(offN('mini') < O.mini.perDay, 'hôm nay đã bật ' + offN('mini') + ' / ' + O.mini.perDay), sess],
        when: 'lúc đóng bảng More Lives',
        go: [{ k: 'lives', label: '▶ Hết tim → bấm PLAY ở Home' }],
      });
    }
    if (bun('grand') && O.grand) {
      const all = unlockAll();
      const hLv = firstHard(all);
      const defer = true; // wave 21 (D562, A): bảng gói không bao giờ mở trên màn chơi — luôn chờ về Home (CONFIG.offers.deferPlay không còn tác dụng)
      const fb = firstBooster();
      const shop = (C.boosterShop || {})[fb] || [];
      const minPrice = shop.length ? Math.min.apply(null, shop.map((x) => x[1])) : 0;
      const bLv = Math.max(fromLv, unlocks()[fb] || 1);
      const shared = 'tối đa ' + O.grand.perDay + ' lần / ngày (chung 2 chỗ bật Grand); tính vào ' + perSession() + ' pop-up / lần mở game.';
      const gChecks = [onGate, lvGate, ok(offN('grand') < O.grand.perDay, 'hôm nay đã bật ' + offN('grand') + ' / ' + O.grand.perDay), sess];
      out.push({
        id: 'grand-hard', name: 'Grand Bundle · màn Khó', lv: hLv || all, see: 'grand',
        first: (hLv ? 'màn Khó đầu tiên từ màn ' + all : 'không có màn Khó nào từ màn ' + all) + (defer ? ' — pop-up lúc về Home sau đó' : ''),
        rule: 'Vào màn Khó / Siêu khó (sau dải HARD) khi đã mở đủ 4 booster (màn ≥ ' + all + '); ' +
          (defer ? 'không chen vào ván: chờ tới lần về Home kế tiếp trong lần mở game đó (thoát màn / thua về Home; Starter đủ điều kiện thì Starter trước); ' : 'hiện ngay trên màn chơi; ') + shared,
        checks: gChecks.concat(BR.Offers && BR.Offers.pend === 'grand' ? [ok(true, 'đang chờ về Home (pend)')] : []),
        when: defer ? 'lúc về Home sau màn Khó' : 'ngay sau dải HARD',
        go: hLv ? [{ k: 'hard', label: '▶ Vào màn ' + hLv + (defer ? ' rồi về Home' : '') }] : [],
      });
      out.push({
        id: 'grand-booster', name: 'Grand Bundle · hết booster, thiếu xu', lv: bLv, see: 'grand',
        first: 'lần đầu bấm booster đang hết (' + bname(fb) + ' mở ở màn ' + (unlocks()[fb] || 1) + ') khi có < ' + nf(minPrice) + ' xu',
        rule: 'Bấm nút booster đang hết (dấu +) khi không đủ xu mua lượt rẻ nhất, màn ≥ ' + fromLv + ': trên màn chơi chỉ mở bảng mua booster (báo thiếu xu), Grand chờ tới lần về Home kế tiếp (wave 21 D562); ' + shared,
        checks: gChecks,
        when: 'lúc về Home sau khi bấm booster đang hết',
        go: [{ k: 'booster', label: '▶ Vào màn ' + bLv + ', bấm ' + bname(fb) + ' (0, ' + nf(Math.max(0, minPrice - 1)) + ' xu)' }],
      });
    }
    const na = C.noAdsOffer || {};
    if (na.on != null) {
      const ads = C.ads || {};
      const fA = na.firstAt || 1;
      const from = ads.interFromRun || 0;
      const every = Math.max(1, ads.interEvery || 1);
      const early = from ? from + (fA - 1) * every : 0; // (mỗi màn đủ lâu cho cooldown: quảng cáo ở mọi mốc cách interEvery màn)
      /* màn thật theo luật quảng cáo xen giữa đang chạy: mô phỏng của js/horus.js › interSim (đợt monet D550: một phiên chơi liền từ màn 1, mỗi màn PACE giây, không thua, không ×2) —
       * quảng cáo thứ fA = lúc bảng No Ads tự mở lần đầu. Không có hàm mô phỏng → mốc sớm nhất. */
      const PACE = 60;
      let sim = null;
      try {
        if (BR.Horus.interSim) sim = BR.Horus.interSim({ sec: PACE, upTo: Math.min(BR.LEVEL_COUNT, 200) }).levels;
      } catch (e) { /* luật quảng cáo đang đổi: dùng mốc sớm nhất */ }
      const iLv = sim && sim.length >= fA ? sim[fA - 1] : early;
      const list = sim && sim.length >= fA ? sim.slice(0, fA) : [];
      if (!list.length) for (let k = 0; k < fA && from; k++) list.push(from + k * every);
      const st = noAdsSt();
      const shown = st && st.day === today() ? st.dayN || 0 : 0;
      out.push({
        id: 'noads-inter', name: 'No Ads Pack · sau quảng cáo xen giữa', lv: iLv || 999, see: 'noads',
        first: 'quảng cáo xen giữa thứ ' + fA + ' trong ngày' + (iLv ? ' — thắng màn ' + iLv + ' (quảng cáo ở màn ' + list.join(' → ') +
          (sim && sim.length >= fA ? '; mô phỏng luật hiện tại: chơi liền từ màn 1, mỗi màn ' + PACE + ' giây' + (early && early !== iLv ? '; sớm nhất màn ' + early + ' nếu màn nào cũng đủ cooldown' : '') : ', nếu lần nào cũng đủ cooldown') + ')' : ''),
        rule: 'Ngay sau một quảng cáo xen giữa: ngày chơi 1–' + Math.max(1, (na.rampDay || 1) - 1) + ' tối đa 1 lần / ngày, ở quảng cáo xen giữa thứ ' + fA + ' trong ngày; từ ngày ' + na.rampDay +
          ' tối đa 2 lần / ngày, lần 2 ở quảng cáo thứ ' + na.secondAt + '; chưa mua No Ads; tính vào ' + perSession() + ' pop-up / lần mở game (Remote Config offer_*).',
        checks: [ok(!!na.on, 'bảng No Ads sau quảng cáo bật (noAdsOffer.on)'), ok(!d.noAds, d.noAds ? 'đã mua No Ads' : 'chưa mua No Ads'),
          ok(!from || maxNow >= from, 'quảng cáo xen giữa có từ màn ' + (from || 1) + ' (màn cao nhất ' + maxNow + ')'),
          ok(true, 'hôm nay: ' + ((d.interDay && d.interDay.day === today()) ? d.interDay.n : 0) + ' quảng cáo xen giữa, bảng No Ads đã tự mở ' + shown + ' lần')],
        when: 'sau quảng cáo xen giữa thứ ' + fA + ' trong ngày',
        go: [{ k: 'inter', label: '▶ Giả lập quảng cáo xen giữa thứ ' + fA + ' hôm nay vừa đóng' }],
      });
    }
    const fo = C.failOffer;
    if (fo) {
      const w = d.failOffer && d.failOffer.day === today() ? d.failOffer : null;
      const left = w && w.at ? Math.max(0, w.at + fo.mins * 60000 - Date.now()) : 0;
      const winTxt = !w ? 'hôm nay chưa mở khung' : w.bought ? 'hôm nay đã mua' : left > 0 ? 'khung đang mở, còn ' + Math.ceil(left / 60000) + ' phút' : 'hôm nay đã mở ' + (w.n || 0) + ' / ' + fo.perDay + ' khung';
      out.push({
        id: 'fail-offer', name: fo.title + ' + Mini · bảng Out of space', lv: fo.from || 1, see: '',
        first: 'lần ô chờ đầy đầu tiên ở màn ≥ ' + fo.from + ' sau lần hồi sinh miễn phí (lần thua đầu tiên của bản lưu là hồi sinh miễn phí, không có gói)',
        rule: 'Bảng Out of space (ô chờ đầy, còn mở thêm ô được) từ màn ' + fo.from + ': băng chuyền thẻ ' + fo.title + ' (' + fo.label + '; khung ' + fo.mins + ' phút mở ở lần đầu gặp bảng trong ngày, ' +
          fo.perDay + ' khung / ngày, mua rồi thì thôi tới hôm sau) + thẻ Mini Pack. Không tính vào giới hạn pop-up / lần mở game.',
        checks: [ok(lvNow >= fo.from, 'màn đang chơi ' + lvNow + ' (cần ≥ ' + fo.from + ')'), ok(!!d.freeRevive, d.freeRevive ? 'đã dùng lần hồi sinh miễn phí' : 'chưa dùng lần hồi sinh miễn phí (lần thua tới là miễn phí, không gói)'),
          ok(!(w && (w.bought || (!(left > 0) && (w.n || 0) >= fo.perDay))), winTxt)],
        when: 'ở lần ô chờ đầy tới',
        go: [{ k: 'fail', label: '▶ Vào màn ' + fo.from + ', ô chờ đầy' }],
      });
    }
    return out.map((x, i) => Object.assign(x, { i })).sort((a, b) => a.lv - b.lv || a.i - b.i);
  }

  // ---- đặt bản lưu ----
  // cất bản lưu trước lần thử đầu tiên (một lần: các lần ▶ sau vẫn giữ bản gốc)
  function backup() {
    if (lsGet(BAK)) return;
    lsSet(BAK, JSON.stringify({ at: Date.now(), v: cfg().version || '', save: JSON.stringify(sv()) }));
  }
  function backupAt() {
    try {
      const b = JSON.parse(lsGet(BAK) || 'null');
      return b && b.at ? b.at : 0;
    } catch (e) {
      return 0;
    }
  }
  // người chơi thật ở màn lv (chơi không thua): màn đang chơi = màn cao nhất = lv, thắng lv − 1 lần, đã qua đoạn chơi liền (đã về Home giới thiệu sổ), đã xem bảng BOOSTER MỚI của các mốc trước lv
  function atLevel(lv) {
    const d = sv();
    if (BR.Game.dropProgress) BR.Game.dropProgress(true); // (ván dở đã lưu của màn cũ)
    d.level = lv;
    d.maxLevel = lv;
    d.wins = Math.max(0, lv - 1);
    if (lv > ftue()) {
      d.ftueHome = true;
      d.collIntro = 1;
    }
    const U = unlocks();
    d.seenBoosters = d.seenBoosters || {};
    for (const k of Object.keys(U)) if (U[k] > 0 && U[k] < lv) d.seenBoosters[k] = 1;
    d.boosterCatch = [];
  }
  function fullLives() {
    const d = sv();
    if (BR.Lives.count() > 0) return;
    d.lives = cfg().lives.max;
    d.livesAt = 0;
  }
  // lượt hôm nay của pop-up id về 0 (đúng bộ đếm của js/offers.js); lần mở game này chưa tự bật pop-up nào
  function freshOffer(id) {
    const O = BR.Offers;
    const s = O.st(Date.now());
    s.n[id] = 0;
    O.session = 0;
  }
  // thôi mọi pop-up đang đợi (bộ đếm Home / Starter sau bảng lúc mở game), đóng bảng công cụ
  function quiet() {
    const O = BR.Offers;
    if (O) {
      clearTimeout(O.homeT);
      clearTimeout(O.seqT);
      O.launchDue = false;
      O.pend = '';
      O.session = 0;
    }
    BR.UI.hide();
  }
  function refresh() {
    BR.Save.save();
    if (BR.Game.state) BR.Game.refreshHud();
    if (BR.UI.setCoins) BR.UI.setCoins(sv().coins);
    if (BR.UI.refreshLives) BR.UI.refreshLives();
  }
  // mở lại game như người chơi mở app (màn loading → Home → …); bỏ tham số công cụ trên địa chỉ (?level / ?play / ?screen / ?editor… = vào bằng công cụ: không có pop-up lúc mở game)
  function reloadGame(note) {
    BR.Save.save();
    if (BR.Horus.flush) BR.Horus.flush();
    BR.Save.locked = true; // (tới lúc tải lại: không gì ghi đè bản lưu vừa đặt bằng trạng thái ván cũ còn trong bộ nhớ)
    try {
      sessionStorage.setItem(NOTE, note);
    } catch (e) { /* bỏ qua */ }
    toast('Mở lại game…', 1200);
    setTimeout(() => {
      const q = new URLSearchParams(location.search);
      let cut = false;
      for (const k of ['level', 'play', 'screen', 'editor', 'edit', 'autoplay', 'view', 'measure', 'tpl', 'tab']) {
        if (q.has(k)) {
          q.delete(k);
          cut = true;
        }
      }
      if (cut) location.replace(location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash);
      else location.reload();
    }, 400);
  }
  // lượt ▶ đang chạy: bấm ▶ khác / cancel() → việc còn chờ của lượt trước thôi (không bấm booster / làm đầy ô chờ trên màn khác)
  let runTok = 0;
  // màn lv đang chơi, đã vào xong (không bảng / dải HARD / hướng dẫn / chờ dựng) → fn; quá ms thì báo
  function whenPlaying(lv, fn, ms) {
    const t0 = Date.now();
    const tok = runTok;
    const look = () => {
      if (tok !== runTok) return;
      const G = BR.Game;
      const tut = document.getElementById('tut');
      const ready = G.levelNo === lv && G.state && G.state.status === 'playing' && !G.pendingIntro && !G.busy && !BR.UI.isOpen() &&
        !document.querySelector('#splash.show') && !(tut && !tut.classList.contains('hidden'));
      if (ready) return fn();
      if (Date.now() - t0 > (ms || 15000)) return toast('Màn ' + lv + ' chưa vào xong — thử lại', 2600);
      setTimeout(look, 200);
    };
    setTimeout(look, 300);
  }
  // đợi cond() (tối đa ms) rồi fn(true / false)
  function waitFor(cond, ms, fn) {
    const t0 = Date.now();
    const tok = runTok;
    const look = () => {
      if (tok !== runTok) return;
      if (cond()) return fn(true);
      if (Date.now() - t0 > ms) return fn(false);
      setTimeout(look, 150);
    };
    look();
  }

  /* ▶ tới lúc bật: id = dòng, k = cách chạy (go[].k). o.inPlace (autotest): 'reload' mở game ngay tại chỗ (BR.Away.open — đúng hàm lúc mở game) thay vì tải lại trang.
   * Trả về câu báo (đã hiện bằng toast). */
  function run(id, k, o) {
    const opt = o || {};
    const d = sv();
    const C = cfg();
    const O = oc();
    const sp = specs().find((x) => x.id === id);
    if (!sp) return '';
    runTok++;
    backup();
    quiet();
    let note = '';
    const say = (t, ms) => {
      note = t;
      toast(t, ms || 3600);
    };
    if (id === 'launch-noads' || id === 'launch-mini') {
      atLevel(sp.lv);
      fullLives();
      d.noAds = id === 'launch-mini'; // (giả lập đã mua / chưa mua: chỉ cờ, không cộng quà — "Trả lại tiến trình" để về như cũ)
      say((id === 'launch-mini' ? 'Mini Pack' : 'No Ads Pack') + ' lúc mở game — màn ' + sp.lv + ': Home → ' + sec(O.launchDelay) + ' → pop-up');
    } else if (id === 'starter') {
      const sb = bun('starter');
      atLevel(sp.lv);
      fullLives();
      d.wins = Math.max(d.wins, sb.fromWins);
      if (d.starter && d.starter.bought) d.starter = {};
      freshOffer('starter');
      say('Starter Pack — màn ' + sp.lv + ', đã thắng ' + d.wins + ' lần: ' + (k === 'reload' ? 'mở lại game → ' + (d.noAds ? 'Mini Pack' : 'No Ads') + ' → đóng → Starter' : 'về Home → Starter'));
    } else if (id === 'venti') {
      atLevel(sp.lv);
      fullLives();
      if (!(d.buys || []).length) {
        const p = C.coinPacks.slice().sort((a, b) => a.usd - b.usd)[0];
        BR.Horus.devBuy(p.sku); // (đơn dev: giao như mua thật — "từng mua gói")
        if (BR.UI.buyEl && BR.UI.closePurchase) BR.UI.closePurchase();
      }
      d.offers = BR.Offers.st(Date.now());
      d.offers.venti = 0;
      freshOffer('venti');
      say('Venti Bundle — màn ' + sp.lv + ', đã mua ' + d.buys.length + ' đơn: về Home → Venti');
    } else if (id === 'mini-lives') {
      atLevel(sp.lv);
      d.lives = 0;
      d.livesAt = Date.now();
      d.livesInf = 0;
      freshOffer('mini');
      say('Mini Pack — màn ' + sp.lv + ', hết tim: bấm PLAY → bảng More Lives → bấm X → Mini Pack', 5200);
    } else if (id === 'grand-hard') {
      atLevel(sp.lv);
      fullLives();
      freshOffer('grand');
      const st = BR.Offers.st(Date.now());
      const sb = bun('starter');
      if (sb && O.starter && !(d.starter && d.starter.bought)) st.n.starter = O.starter.perDay; // (Starter coi như đã bật hôm nay: không chen trước Grand ở Home)
      say('Grand Bundle — vào màn Khó ' + sp.lv + ' (đủ 4 booster): dải HARD → chờ về Home', 4200);
    } else if (id === 'grand-booster') {
      const fb = firstBooster();
      const shop = (C.boosterShop || {})[fb] || [[1, 0]];
      const minPrice = Math.min.apply(null, shop.map((x) => x[1]));
      atLevel(sp.lv);
      fullLives();
      d.boosters[fb] = 0;
      d.coins = Math.max(0, Math.min(d.coins, minPrice - 1));
      freshOffer('grand');
      say('Grand Bundle — màn ' + sp.lv + ': ' + bname(fb) + ' = 0, ' + nf(d.coins) + ' xu (< ' + nf(minPrice) + ') → bấm ' + bname(fb), 4200);
    } else if (id === 'noads-inter') {
      const na = C.noAdsOffer || {};
      d.noAds = false; // (giả lập chưa mua: chỉ cờ)
      d.interDay = { day: today(), n: na.firstAt || 1 };
      const st = noAdsSt();
      if (st) {
        st.day = '';
        st.dayN = 0;
        st.bought = 0;
      }
      if (BR.Offers) BR.Offers.session = 0;
    } else if (id === 'fail-offer') {
      atLevel(sp.lv);
      fullLives();
      d.freeRevive = 1; // (lần thua đầu của bản lưu đã là hồi sinh miễn phí)
      d.failOffer = null; // (khung giờ hôm nay chưa mở)
      say('Special Revive Offer — màn ' + sp.lv + ': vào màn rồi ô chờ đầy → bảng Out of space', 4200);
    }
    refresh();
    // ---- chạy đúng đường của game ----
    const G = BR.Game;
    const tok = runTok;
    const live = () => tok === runTok; // (chưa có lượt ▶ mới / cancel)
    if (k === 'reload') {
      if (opt.inPlace) {
        G.start(d.level, { quiet: true });
        BR.Away.open(false, false);
      } else reloadGame(note);
    } else if (k === 'home') {
      // (vào Home từ màn chơi như Settings › Quit / X ở Level Failed — Game.onHome = main.js › showStart → Offers.home)
      setTimeout(() => live() && G.onHome(), opt.inPlace ? 0 : 150);
    } else if (k === 'lives') {
      G.onHome();
      setTimeout(() => {
        if (!live() || !BR.UI.homeOn) return;
        const play = document.querySelector('#home [data-a="play"]');
        if (play) play.click(); // (bấm PLAY thật: Lives.need → bảng More Lives)
        else BR.Lives.open({ got: () => G.play(sv().level || 1), back: () => {} });
      }, opt.inPlace ? 0 : 500);
    } else if (k === 'hard') {
      G.play(sp.lv);
      const O2 = BR.Offers;
      waitFor(() => O2.pend === 'grand' || G.levelNo !== sp.lv, 9000, (got) => {
        if (!got || G.levelNo !== sp.lv) return toast('Grand không đến hạn ở màn ' + sp.lv + ' — xem dòng "Bây giờ"', 3000);
        toast('Grand Bundle đã đến hạn (không chen vào ván) — về Home để thấy', 2400);
        setTimeout(() => {
          if (live() && G.levelNo === sp.lv && !BR.UI.homeOn && !BR.UI.isOpen()) G.onHome();
        }, opt.inPlace ? 0 : 1600);
      });
    } else if (k === 'booster') {
      G.play(sp.lv);
      whenPlaying(sp.lv, () => G.openShop(firstBooster())); // (bấm nút booster đang 0 = Game.openShop → bảng mua booster → Offers.noBooster)
    } else if (k === 'inter') {
      // (đúng bước sau quảng cáo xen giữa của js/horus.js › afterWin: noAdsOfferDue → bảng No Ads; ở đây không có quảng cáo thật)
      const H = BR.Horus;
      const due = H.noAdsOfferDue ? H.noAdsOfferDue(Date.now()) : false;
      if (due) {
        if (BR.Track) BR.Track.ctx({ placement: 'level_end', trigger: 'popup' });
        // wave 21 (D562, A): như horus.js › winShow — bảng No Ads sau quảng cáo xen giữa không mở trên màn chơi, ghi chờ (Offers.defer) rồi hiện lúc về Home
        BR.Offers.defer('noads');
        if (BR.UI.homeOn) BR.Offers.home();
        say('Giả lập: quảng cáo xen giữa thứ ' + sv().interDay.n + ' hôm nay vừa đóng → noAdsOfferDue = có → bảng No Ads chờ về Home' + (BR.UI.homeOn ? ' (đang ở Home: hiện ngay)' : ''), 4200);
      } else say('noAdsOfferDue = không (luật offer_* của Remote Config / đã mua No Ads?)', 4200);
    } else if (k === 'fail') {
      G.play(sp.lv);
      whenPlaying(sp.lv, () => {
        const st = G.state;
        st.status = 'failed';
        G.onFail({ blockIds: [], reason: 'slots' }); // (ô chờ đầy như thật: Game.onFail → bảng Out of space theo luật)
      });
    }
    return note;
  }

  // xem ảnh bảng gói (không luật) — cùng hàm bảng của game; đóng thì về lại bảng công cụ
  function see(kind, back) {
    const U = BR.UI;
    if (kind === 'noads') U.showNoAds(back);
    else if (kind === 'starter') U.showStarter({ onClose: back });
    else U.showOffer(kind, { onClose: back });
  }

  // bộ đếm pop-up về 0: lượt hôm nay của từng gói, mốc Venti, bảng No Ads sau quảng cáo hôm nay, số quảng cáo xen giữa hôm nay, khung Special Revive hôm nay, lần mở game này
  function resetCounts() {
    const d = sv();
    const O = BR.Offers;
    const s = O.st(Date.now());
    s.n = {};
    s.venti = 0;
    const st = noAdsSt();
    if (st) {
      st.day = '';
      st.dayN = 0;
    }
    if (d.interDay) d.interDay.n = 0;
    d.failOffer = null;
    O.session = 0;
    O.pend = '';
    BR.Save.save();
  }

  function restore() {
    let b = null;
    try {
      b = JSON.parse(lsGet(BAK) || 'null');
    } catch (e) { /* hỏng */ }
    const s = b && BR.Save.parse(b.save);
    if (!s) {
      toast('Không đọc được bản lưu đã cất', 2400);
      return false;
    }
    BR.Save.data = s;
    lsSet(BAK, null);
    reloadGame('Đã trả lại tiến trình trước khi thử pop-up (' + new Date(b.at).toLocaleTimeString('vi-VN') + ')');
    return true;
  }

  function open(back, msg) {
    css();
    const d = sv();
    const O = oc();
    const list = specs();
    const bak = backupAt();
    const fo = cfg().failOffer;
    const stN = (id) => offN(id) + ' / ' + ((O[id] && O[id].perDay) || '–');
    const iDay = d.interDay && d.interDay.day === today() ? d.interDay.n : 0;
    const st = noAdsSt();
    const naN = st && st.day === today() ? st.dayN || 0 : 0;
    const rows = list.map((s) => {
      const bad = s.checks.filter((c) => !c.ok);
      const now = bad.length ? '<small class="di-now no">Bây giờ: chưa — ' + bad.map((c) => '✗ ' + esc(c.t)).join(' · ') + '</small>'
        : '<small class="di-now ok">Bây giờ: ✓ đủ điều kiện — bật ' + esc(s.when) + (s.checks.length ? ' (' + s.checks.map((c) => esc(c.t)).join(' · ') + ')' : '') + '</small>';
      const btns = s.go.map((g) => '<button class="btn green dv-btn" data-action="go" data-arg="' + s.id + '|' + g.k + '">' + esc(g.label) + '</button>')
        .concat(s.see ? ['<button class="btn ghost dv-btn" data-action="see" data-arg="' + s.see + '">👁 Xem UI</button>'] : []).join('');
      return '<div class="dv-row di-row" data-id="' + s.id + '"><div class="dv-name"><b><span class="di-lv">Màn ' + (s.lv >= 999 ? '?' : s.lv) + '</span> · ' + esc(s.name) + '</b>' +
        '<small><b>Lần đầu:</b> ' + esc(s.first) + '</small><small>' + esc(s.rule) + '</small>' + now + '</div>' +
        (btns ? '<div class="di-btns">' + btns + '</div>' : '') + '</div>';
    }).join('');
    BR.UI.show(
      '<div class="card wide dev dev-shop dev-iap"><h2>Thử pop-up gói IAP</h2>' +
        (msg ? '<p class="dv-state"><b class="dv-msg">' + esc(msg) + '</b></p>' : '') +
        '<p class="dv-state">Màn <b>' + (d.level || 1) + '</b> (cao nhất ' + (d.maxLevel || 1) + ') · thắng <b>' + (d.wins || 0) + '</b> lần · Coin <b>' + nf(d.coins) + '</b> · Tim <b>' + BR.Lives.count() + '</b>' +
        ' · No Ads <b>' + (d.noAds ? 'đã mua' : 'chưa mua') + '</b> · Đơn <b>' + (d.buys || []).length + '</b><br>' +
        'Lần mở game này đã tự bật <b>' + session() + ' / ' + perSession() + '</b> pop-up (từ màn ' + (O.fromLevel || 1) + ') · Hôm nay: Starter ' + stN('starter') + ' · Mini ' + stN('mini') +
        ' · Grand ' + stN('grand') + ' · QC xen giữa ' + iDay + ' · No Ads sau QC ' + naN + (fo ? ' · Special Revive ' + ((d.failOffer && d.failOffer.day === today() && d.failOffer.n) || 0) + ' / ' + fo.perDay : '') + '</p>' +
        '<div class="row"><button class="btn ghost" data-action="reset">↺ Bộ đếm hôm nay về 0</button>' +
        '<button class="btn red" data-action="restore"' + (bak ? '' : ' disabled') + '>↩ Trả lại tiến trình' + (bak ? ' (' + new Date(bak).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ')' : '') + '</button></div>' +
        '<p class="note">Xếp theo màn bật lần đầu (người chơi không thua). ▶ đặt bản lưu về đúng lúc đó (màn, số lần thắng, tim, coin, booster…) rồi chạy đúng đường của game để pop-up TỰ bật theo luật — ' +
        'không bật là luật đang chặn (xem "Bây giờ"). Bản lưu trước lần ▶ đầu tiên đã được cất: "Trả lại tiến trình" để quay về (trên app có cloud save, bản lưu thử cũng lên cloud như khi dùng Chọn màn — thử xong nhớ trả lại). ' +
        'Nút mua trong pop-up là mua thật qua store trên app — thử mua dùng 🛒 Thử mua / thu hồi gói.</p>' +
        rows +
        '<button class="btn green" data-action="back">Quay lại</button></div>',
      {
        back: () => back(),
        reset: () => {
          resetCounts();
          open(back, 'Đã đặt lại: lượt hôm nay của mọi pop-up, mốc Venti, bảng No Ads sau quảng cáo, khung Special Revive, lần mở game này');
        },
        restore: () => restore(),
        see: (kind) => see(kind, () => open(back)),
        go: (arg) => {
          const p = String(arg).split('|');
          run(p[0], p[1]);
        },
      },
      'dim'
    );
  }

  // câu báo sau khi mở lại game (▶ Mở lại game / Trả lại tiến trình): đợi màn loading gỡ rồi hiện
  function afterReload() {
    let t = null;
    try {
      t = sessionStorage.getItem(NOTE);
      sessionStorage.removeItem(NOTE);
    } catch (e) { /* bỏ qua */ }
    if (!t) return;
    let n = 0;
    const go = () => {
      const B = BR.BootLoading;
      if (B && !B.gone && document.getElementById('boot') && ++n < 80) return setTimeout(go, 250);
      toast(t, 3000);
    };
    setTimeout(go, 400);
  }

  BR.DevIap = { open, run, see, specs, resetCounts, restore, backupKey: BAK, firstHard, cancel: () => runTok++ };

  // =====================================================================================================================================================================================
  // 📈 Đo FPS
  // =====================================================================================================================================================================================
  const FPS_KEY = 'br_dev_fps'; // đồng hồ đang bật: góc 'tl' | 'tr' | 'bl' | 'br' (không có = tắt)
  const CORNERS = [['tl', 'trên trái'], ['tr', 'trên phải'], ['bl', 'dưới trái'], ['br', 'dưới phải']];
  const SCN = [['play', 'Chơi'], ['drag', 'Kéo xe'], ['win', 'Bảng thắng'], ['fail', 'Bảng thua / Out of space'], ['popup', 'Pop-up khác'], ['home', 'Home'], ['shop', 'Shop'],
    ['coll', 'Sổ'], ['boot', 'Loading']];
  const LONG = 50; // khung > 50 ms: khựng thấy rõ
  const RING = 120; // số khung trên đồ thị

  const DevFps = {
    on: false,
    corner: 'tl',
    sc: {}, // số đo theo cảnh từ lúc bật / đo lại: { n khung, ms tổng, long, max, secs: [fps từng giây] }
    t0: 0, // lúc bắt đầu đo (Date.now)
    win: null, // cửa sổ ~1 giây đang đếm { k, t, last, n }
    ring: new Float32Array(RING),
    ri: 0,
    live: { t: 0, n: 0, raf: 0, d0: 0 },
    fps: 0, // fps nửa giây gần nhất (đồng hồ)
    hz: 0, // lần gọi khung của trang mỗi giây (≈ tần số màn hình)
    hzs: [], // các lần đo hz nửa giây gần nhất
    dps: 0, // số lần vẽ 3D mỗi giây (game chỉ vẽ khi cảnh đổi — js/render-core.js › Render.frame)
    cur: 'play',
    seen: 0, // lúc có lần gọi khung gần nhất
    el: null,
    gpu: '',

    scene() {
      const U = BR.UI;
      if (BR.BootLoading && !BR.BootLoading.gone && document.getElementById('boot')) return 'boot';
      if (!U || !U.overlay) return 'play';
      const ov = !U.overlay.classList.contains('hidden');
      if ((ov && U.overlay.querySelector('.card.dev')) || (BR.EditTool && BR.EditTool.isOpen) || (BR.Editor && BR.Editor.isOpen)) return 'dev';
      if (U.shopOn) return 'shop';
      if (U.collOn) return 'coll';
      if (ov || U.buyEl) {
        if (U.overlay.querySelector('.win-panel')) return 'win';
        if (U.overlay.querySelector('.fr-free, .fl-panel[data-art^="out-of-space"], .fl-panel[data-art="level-failed"]')) return 'fail';
        return 'popup';
      }
      if (U.homeOn) return 'home';
      if (BR.Drag && BR.Drag.cur) return 'drag';
      return 'play';
    },

    // gắn bộ đếm vào BR.Horus.skipFrame (vòng khung js/main.js gọi mỗi lần trang vẽ khung; false = khung game chạy)
    hook() {
      const H = BR.Horus;
      if (!H || typeof H.skipFrame !== 'function') return false;
      if (H.skipFrame.devFps) return true;
      const orig = H.skipFrame;
      const self = this;
      const wrap = function (ms) {
        const skip = orig.apply(this, arguments);
        if (self.on) self.tick(ms, !skip);
        return skip;
      };
      wrap.devFps = orig;
      H.skipFrame = wrap;
      return true;
    },
    unhook() {
      const H = BR.Horus;
      if (H && H.skipFrame && H.skipFrame.devFps) H.skipFrame = H.skipFrame.devFps;
    },

    // mỗi lần trang gọi khung (ran = khung game chạy, ms = từ khung game trước)
    tick(ms, ran) {
      const now = performance.now();
      const L = this.live;
      if (!L.t) {
        L.t = now;
        L.d0 = (BR.Render && BR.Render.draws) || 0;
      }
      L.raf++;
      this.seen = now;
      if (ran) this.frame(ms, now);
      if (now - L.t >= 500) {
        const el = now - L.t;
        const dr = (BR.Render && BR.Render.draws) || 0;
        this.fps = (L.n * 1000) / el;
        // tần số màn hình ≈ lần gọi khung nhiều nhất mỗi giây trong ~10 giây gần nhất (lúc trang bận / bị che, trình duyệt gọi khung thưa hơn — không phải tần số màn hình)
        this.hzs.push((L.raf * 1000) / el);
        if (this.hzs.length > 20) this.hzs.shift();
        this.hz = Math.max.apply(null, this.hzs);
        this.dps = ((dr - L.d0) * 1000) / el;
        L.t = now;
        L.n = 0;
        L.raf = 0;
        L.d0 = dr;
        this.paint();
      }
    },
    // một khung game: đồ thị + số đo theo cảnh (cảnh 'dev' — bảng công cụ đang mở — và khoảng trống > 1 giây: quảng cáo / nền / trang ẩn — không tính)
    frame(ms, now) {
      this.ring[this.ri] = ms;
      this.ri = (this.ri + 1) % RING;
      this.live.n++;
      const k = this.scene();
      this.cur = k;
      if (k === 'dev' || !(ms > 0) || ms > 1000) {
        this.close();
        return;
      }
      let s = this.sc[k];
      if (!s) s = this.sc[k] = { n: 0, ms: 0, long: 0, max: 0, secs: [] };
      s.n++;
      s.ms += ms;
      if (ms > LONG) s.long++;
      if (ms > s.max) s.max = ms;
      const w = this.win;
      if (!w || w.k !== k) {
        this.close();
        this.win = { k, t: now - ms, last: now, n: 1 };
      } else {
        w.n++;
        w.last = now;
        if (now - w.t >= 1000) {
          s.secs.push((w.n * 1000) / (now - w.t));
          this.win = { k, t: now, last: now, n: 0 };
        }
      }
    },
    // đóng cửa sổ đang đếm (đổi cảnh / khoảng trống): đủ nửa giây thì vẫn tính một "giây"
    close() {
      const w = this.win;
      this.win = null;
      if (!w || w.n < 1 || !this.sc[w.k]) return;
      const dur = w.last - w.t;
      if (dur >= 500) this.sc[w.k].secs.push((w.n * 1000) / dur);
    },
    reset() {
      this.close();
      this.sc = {};
      this.win = null;
      this.t0 = Date.now();
      this.ring.fill(0);
      this.ri = 0;
      this.live = { t: 0, n: 0, raf: 0, d0: 0 };
      this.hzs = [];
    },
    // số đo của một cảnh (hoặc gộp mọi cảnh: k = null)
    stat(k) {
      const list = k ? [this.sc[k]].filter(Boolean) : Object.keys(this.sc).map((x) => this.sc[x]);
      const n = list.reduce((a, s) => a + s.n, 0);
      if (!n) return null;
      const ms = list.reduce((a, s) => a + s.ms, 0);
      const secs = [].concat.apply([], list.map((s) => s.secs)).sort((a, b) => a - b);
      return {
        n, ms, avg: (n * 1000) / ms, long: list.reduce((a, s) => a + s.long, 0), max: Math.max.apply(null, list.map((s) => s.max)),
        p10: secs.length ? secs[Math.floor((secs.length - 1) * 0.1)] : 0, min: secs.length ? secs[0] : 0, secs: secs.length,
      };
    },
    cap() {
      const H = BR.Horus;
      return H && H.minFrame > 0 ? Math.round(1000 / H.minFrame) : 0;
    },
    tone(f) {
      const t = this.cap() || 60;
      return f >= t * 0.9 ? 'good' : f >= t * 0.5 ? 'mid' : 'bad';
    },

    // ---- đồng hồ góc màn hình ----
    ensureEl() {
      css();
      if (this.el && this.el.isConnected) return;
      const app = document.getElementById('app') || document.body;
      const el = document.createElement('div');
      el.id = 'dev-fps';
      el.className = this.corner;
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<div><b class="f">--</b> fps <span class="k"></span></div><div class="l2"></div><div class="l3"></div><div class="l4"></div><canvas width="' + RING + '" height="28"></canvas>';
      app.appendChild(el);
      this.el = el;
    },
    paint() {
      const el = this.el;
      if (!el) return;
      const name = (SCN.find((x) => x[0] === this.cur) || [0, this.cur === 'dev' ? 'công cụ' : this.cur])[1];
      el.style.opacity = this.cur === 'dev' ? '0.3' : ''; // (bảng công cụ đang mở: mờ đi, không che chữ của bảng)
      const f = el.querySelector('.f');
      f.textContent = this.fps.toFixed(0);
      f.className = 'f ' + this.tone(this.fps);
      el.querySelector('.k').textContent = BR.Horus && BR.Horus.paused ? '⏸ quảng cáo / nền' : name;
      const s = this.stat(this.cur);
      el.querySelector('.l2').textContent = s ? 'TB ' + s.avg.toFixed(1) + ' · giây chậm ' + (s.secs ? s.min.toFixed(0) : '–') : 'TB –';
      el.querySelector('.l3').textContent = s ? 'khựng ' + s.long + ' · max ' + s.max.toFixed(0) + 'ms' : '';
      const cap = this.cap();
      el.querySelector('.l4').textContent = Math.round(this.hz) + 'Hz' + (cap ? ' · khoá ' + cap : '') + ' · vẽ ' + Math.round(this.dps) + '/s';
      const c = el.querySelector('canvas');
      const g = c.getContext('2d');
      const W = c.width;
      const Hh = c.height;
      const top = 66;
      g.clearRect(0, 0, W, Hh);
      g.fillStyle = 'rgba(255,255,255,0.28)';
      g.fillRect(0, Hh - Math.round((Hh * 16.7) / top), W, 1);
      g.fillRect(0, Hh - Math.round((Hh * 33.3) / top), W, 1);
      for (let i = 0; i < RING; i++) {
        const v = this.ring[(this.ri + i) % RING];
        if (!v) continue;
        const h = Math.max(1, Math.min(Hh, (Hh * v) / top));
        g.fillStyle = v <= 20 ? '#5ee37a' : v <= 34 ? '#ffd04a' : '#ff5d5d';
        g.fillRect(i, Hh - h, 1, h);
      }
    },
    // không có khung nào hơn 1 giây (trang ẩn, app ở nền, quảng cáo): đồng hồ ghi đang dừng
    stale() {
      if (!this.on || !this.el) return;
      if (performance.now() - this.seen > 1000) {
        const k = this.el.querySelector('.k');
        if (k) k.textContent = '⏸ không có khung';
      }
    },

    start() {
      if (this.on) return true;
      if (!this.hook()) {
        toast('Không gắn được bộ đếm khung (BR.Horus.skipFrame)', 2400);
        return false;
      }
      this.on = true;
      this.reset();
      this.ensureEl();
      clearInterval(this.timer);
      this.timer = setInterval(() => this.stale(), 700);
      lsSet(FPS_KEY, this.corner);
      return true;
    },
    stop() {
      this.close();
      this.on = false;
      this.unhook();
      clearInterval(this.timer);
      if (this.el) this.el.remove();
      this.el = null;
      lsSet(FPS_KEY, null);
    },
    setCorner(c) {
      this.corner = c;
      if (this.el) this.el.className = c;
      if (this.on) lsSet(FPS_KEY, c);
    },

    // ---- bảng số đo ----
    info() {
      const R = BR.Render;
      const rd = R && R.renderer;
      if (!this.gpu && rd) {
        try {
          const gl = rd.getContext();
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          this.gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '';
        } catch (e) { /* trình duyệt chặn */ }
      }
      return {
        hz: Math.round(this.hz), cap: this.cap(), hot: !!(BR.Horus && BR.Horus.hot), gfx: BR.Quality && BR.Quality.label ? BR.Quality.label() : '',
        pr: rd ? +rd.getPixelRatio().toFixed(2) : +(window.devicePixelRatio || 1).toFixed(2), w: rd ? rd.domElement.width : 0, h: rd ? rd.domElement.height : 0,
        gpu: this.gpu, mem: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0,
      };
    },
    dur(ms) {
      const s = Math.round(ms / 1000);
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    },
    machine() {
      const i = this.info();
      return 'màn hình ~' + i.hz + ' Hz · game khoá ' + (i.cap ? i.cap + ' khung/giây' + (i.hot ? ' (máy nóng)' : '') : 'theo màn hình (trình duyệt)') + ' · Graphics ' + i.gfx +
        ' · độ nét ×' + i.pr + ' · canvas ' + i.w + '×' + i.h + (i.gpu ? ' · GPU ' + i.gpu : '') + (i.mem ? ' · RAM ~' + i.mem + ' GB' : '') + (i.cores ? ' · ' + i.cores + ' nhân' : '');
    },
    rows() {
      return SCN.map(([k, name]) => [name, this.stat(k)]).filter((r) => r[1]).concat([['Tất cả', this.stat(null)]].filter((r) => r[1]));
    },
    report() {
      const head = 'Crystal Fill ' + (cfg().version || '') + ' · đo FPS ' + (this.t0 ? new Date(this.t0).toLocaleString('vi-VN') + ', ' + this.dur(Date.now() - this.t0) : '') + '\n' +
        'Máy: ' + this.machine() + '\n' + navigator.userAgent + '\n' +
        'Cảnh | thời gian | fps TB | 10% giây chậm | giây chậm nhất | khựng >' + LONG + 'ms | khung lâu nhất';
      return head + '\n' + this.rows().map(([name, s]) => name + ' | ' + this.dur(s.ms) + ' | ' + s.avg.toFixed(1) + ' | ' + (s.secs ? s.p10.toFixed(0) : '–') + ' | ' +
        (s.secs ? s.min.toFixed(0) : '–') + ' | ' + s.long + ' | ' + s.max.toFixed(0) + ' ms').join('\n');
    },
    panel(back, text) {
      css();
      const cName = (CORNERS.find((c) => c[0] === this.corner) || CORNERS[0])[1];
      const td = (v, cls) => '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</td>';
      const rows = this.rows();
      const table = rows.length ? '<table><tr><th>Cảnh</th><th>Thời gian</th><th>fps TB</th><th>10% giây chậm</th><th>Giây chậm nhất</th><th>Khựng &gt;' + LONG + 'ms</th><th>Khung lâu nhất</th></tr>' +
        rows.map(([name, s]) => '<tr>' + td(esc(name)) + td(this.dur(s.ms)) + td(s.avg.toFixed(1), this.tone(s.avg)) + td(s.secs ? s.p10.toFixed(0) : '–', s.secs ? this.tone(s.p10) : '') +
          td(s.secs ? s.min.toFixed(0) : '–', s.secs ? this.tone(s.min) : '') + td(s.long, s.long ? 'bad' : 'good') + td(s.max.toFixed(0) + ' ms', s.max > LONG ? 'bad' : s.max > 34 ? 'mid' : 'good') + '</tr>').join('') + '</table>'
        : '<p class="dv-state">' + (this.on ? 'Đang đo — chơi thử rồi mở lại bảng này (bảng công cụ đang mở không tính).' : 'Chưa có số đo — bật đồng hồ rồi chơi thử.') + '</p>';
      const since = this.t0 && rows.length ? 'Đo từ ' + new Date(this.t0).toLocaleTimeString('vi-VN') + ' (' + this.dur(Date.now() - this.t0) + ')' + (this.on ? '' : ' — đã tắt') : '';
      BR.UI.show(
        '<div class="card wide dev dev-shop dev-fps"><h2>Đo FPS</h2>' +
          '<button class="btn ' + (this.on ? 'green' : '') + '" data-action="toggle">Đồng hồ FPS trên màn hình: ' + (this.on ? 'Bật' : 'Tắt') + '</button>' +
          '<button class="btn ghost" data-action="corner"' + (this.on ? '' : ' disabled') + '>Góc màn hình: ' + cName + '</button>' +
          '<p class="dv-state">Máy: ' + esc(this.machine()) + (since ? '<br><b>' + esc(since) + '</b>' : '') + '</p>' + table +
          (text ? '<p class="dv-state"><b class="dv-msg">Không chép tự động được — giữ ngón tay trên ô dưới để chọn và chép:</b></p><textarea readonly>' + esc(text) + '</textarea>' : '') +
          '<p class="note">fps = số khung game chạy mỗi giây (game khoá 60, máy nóng 30; trình duyệt máy tính theo tần số màn hình). "10% giây chậm" = fps của giây chậm thứ 10 % (càng gần 60 càng mượt); ' +
          'khựng = khung lâu hơn ' + LONG + ' ms (thấy giật). Không tính lúc quảng cáo, app ở nền, trang ẩn, bảng công cụ này đang mở. "vẽ N/s" trên đồng hồ = số lần vẽ cảnh 3D (game không vẽ lại khi cảnh đứng yên). ' +
          'Đồng hồ không chặn chạm và vẫn bật sau khi mở lại game.</p>' +
          '<div class="row"><button class="btn ghost" data-action="reset"' + (this.on ? '' : ' disabled') + '>↺ Đo lại từ đầu</button><button class="btn" data-action="copy"' + (rows.length ? '' : ' disabled') + '>📋 Chép kết quả</button></div>' +
          '<button class="btn green" data-action="back">Quay lại</button></div>',
        {
          toggle: () => {
            if (this.on) this.stop();
            else this.start();
            this.panel(back);
          },
          corner: () => {
            const i = CORNERS.findIndex((c) => c[0] === this.corner);
            this.setCorner(CORNERS[(i + 1) % CORNERS.length][0]);
            this.panel(back);
          },
          reset: () => {
            this.reset();
            this.panel(back);
          },
          copy: () => {
            const t = this.report();
            const fail = () => this.panel(back, t);
            try {
              if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => toast('Đã chép kết quả đo FPS', 1600), fail);
              else fail();
            } catch (e) {
              fail();
            }
          },
          back: () => back(),
        },
        'dim'
      );
      const ta = BR.UI.overlay.querySelector('.dev-fps textarea');
      if (ta) {
        ta.focus();
        ta.select();
      }
    },
  };

  BR.DevFps = DevFps;

  // đồng hồ đã bật ở lần trước (giữ qua lần mở lại game); câu báo sau "▶ Mở lại game". Không chạy trong kiểm tra tự động
  if (typeof location !== 'undefined' && !/[?&]autotest=/.test(location.search)) {
    const c = lsGet(FPS_KEY);
    if (c) {
      DevFps.corner = CORNERS.some((x) => x[0] === c) ? c : 'tl';
      DevFps.start();
    }
    afterReload();
  }
})();
