/* Giao diện HTML phủ trên canvas: HUD, thanh booster, các popup. */
(function () {
  const BR = (window.BR = window.BR || {});
  const $ = (id) => document.getElementById(id);
  const fmtTime = (ms) => {
    const s = Math.round(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  // Asset coin / icon booster (assets/*.png) chèn trong chữ của popup.
  const COIN = '<img class="coin-ico" src="assets/coin.png" alt="coin" draggable="false">';
  // Tên + công dụng booster (bảng mua, v0.8)
  const BOOSTERS = {
    // (v0.9.19 tên theo bảng mua người chơi gửi: Shuffle → Swap, Color Fill → Magnet; mã trong code giữ shuffle / fill)
    shuffle: ['Swap', 'Randomly shuffles every cart in the queue.'],
    hand: ['Grab', 'See every cart in the queue and bring any one to the front of its column.'],
    // v0.9.10: Chọn xe thay Thêm ô
    pick: ['Pick & Pour', 'Pick ANY cart in the queue, then pour it on ANY area of its color — even a closed one.'],
    fill: ['Magnet', 'Fills every tile of one color and removes all carts of that color.'],
  };
  // v0.9.180 tên món vừa mua trong câu Congrats (js/horus.js: 'the No Ads Pack', '5,500 Coins', 'the Grand Bundle'…): bản dịch bỏ "the" (câu dịch tự có giới từ), chữ "Coins" dịch;
  // tên gói giữ tiếng Anh như chữ vẽ trên ảnh gói. Tiếng Anh giữ nguyên câu cũ.
  const buyName = (s) => {
    if (!BR.I18n || BR.I18n.lang === 'en') return s;
    const m = /^([\d.,]+)\u00a0Coins$/.exec(s);
    return m ? BR.T('{n} Coins', { n: m[1] }) : String(s).replace(/^the /, '');
  };
  /* v0.9.104 thẻ gói dùng chung: shop (showCoinShop — nút data-a, bấm qua #cshop.onclick) + băng chuyền gói mời dưới bảng Out of space (showPreLose — nút thêm data-action).
   * attrs = thuộc tính nút mua. (Trước v0.9.104 các hàm này nằm trong showCoinShop.) */
  const Packs = {
    tw: '<i class="tw t1"></i><i class="tw t2"></i><i class="tw t3"></i>',
    /* v0.9.180 đợt 14 (W22, D516; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — W19 đo: pop-up No Ads Pack lúc mở game dựng thành một việc ~60 ms
     * (CPU ×6) đúng lúc thanh loading chạy nốt tới 100 %, 85 % của nó là lần gọi toLocaleString('en-US') đầu tiên trong phiên = dựng bộ định dạng số ICU): số nguyên ≥ 0 tự chèn dấu phẩy
     * mỗi 3 chữ số — y hệt toLocaleString('en-US') (đã so 200 000 số), không dựng ICU; số khác vẫn qua toLocaleString. (ICU dựng sẵn lúc rảnh sau khi Home hiện: js/offers.js) */
    n: (v) => (Number.isSafeInteger(v) && v >= 0 ? String(v).replace(/\B(?=(\d{3})+$)/g, ',') : v.toLocaleString('en-US')),
    keys: () => Object.keys(BR.CONFIG.boosterUnlock).sort((a, b) => BR.CONFIG.boosterUnlock[a] - BR.CONFIG.boosterUnlock[b]),
    buy: (cls, attrs, label, priceCls, promo) => '<button class="' + cls + (promo ? ' promo' : '') + '" ' + attrs + ' aria-label="' + label + '"><img src="assets/shop/btn-buy.png" alt="" draggable="false">' +
      (promo ? '<i class="shine"></i>' + Packs.tw : '') + '<span class="' + priceCls + '"></span></button>',
    bx: (key, k) => '<span class="bx"><img src="assets/booster-' + key + '.png" alt="" draggable="false"><b>x' + k + '</b></span>',
    boosts: (k) => '<span class="bc-boost">' + Packs.keys().map((key) => Packs.bx(key, k)).join('') + '</span>',
    heart: (min, big) => '<span class="bc-inf' + (big ? ' big' : '') + '"><img src="assets/coinshop/heart.png" alt="" draggable="false"><b>∞</b><small>' + BR.Horus.infText(min) + '</small></span>',
    pic: (art, id) => '<img class="' + (/^pack-/.test(art) ? 'bc-pic ' + id : 'bc-ico') + '" src="assets/coinshop/' + art + '.png" alt="" draggable="false">',
    /* v0.9.158 thẻ ảnh của shop (người chơi gửi asset — tools/theme-panels/mock-art.cs › Shop*): ảnh thẻ có số xu / quà vẽ sẵn, giá store trên vé (.sh-tick) hoặc trong nút giá (.sh-price), nút mua
     * xanh bóng rời (.sh-buy). SHOP: toạ độ trong ảnh thẻ (điểm ảnh, = tools/theme-panels/mock-art.js) — vé giá tick, nút mua buy [x, y, w, h].
     * v0.9.164 dùng chung với băng chuyền gói mời dưới bảng Out of space (người chơi: "UI gói no ads pack ở offer chưa cập nhật"; trước: thẻ cam .bc-card); Grand = ảnh người chơi gửi mới */
    /* v0.9.180 (người chơi: "UI các gói (cả trong shop lẫn offer ở UI fail) bạn sửa lại cho nút Buy là bao gồm cả giá luôn (buy + ...$) bỏ cái tờ show giá riêng đi, rồi bạn chỉnh lại cho
     * reward ở vị trí vé show giá"): không thẻ nào còn vé giá (tick) — vé xoá khỏi ảnh thẻ No Ads Pack / Grand / Venti, cụm quà dời vào chỗ vé (tools/theme-panels/panels.html › patch);
     * nút mua mọi thẻ = nút giá ghi "BUY $x" (.sh-price.buy — refreshPrices). (v0.9.158 – v0.9.178: noads tick [834, 354, 381, 171], grand [958, 416, 440, 165], venti [858, 352, 385, 162] + nút "Buy Now") */
    SHOP: {
      noads: { w: 1370, h: 883, buy: [741, 564, 560, 213] },
      removeads: { w: 1370, h: 543, buy: [930, 245, 380, 145] },
      mini: { w: 1741, h: 829, buy: [1071, 524, 610, 235] },
      grand: { w: 1574, h: 952, buy: [843, 616, 660, 240] },
      venti: { w: 1394, h: 847, buy: [772, 549, 565, 209] },
    },
    // (v0.9.158 – v0.9.180 shopCard(key, act, p, promo, label, extra): thẻ = cả ảnh card-<key>.png cỡ gốc + nút đè ô buy của SHOP — v0.9.180 shop thay bằng Packs.wide (thẻ ảnh cỡ wireframe);
    //  SHOP giờ chỉ còn là danh sách gói có thẻ trong shop)
    /* v0.9.180 băng chuyền gói mời dưới bảng Out of space (người chơi: "Gói ở UI thua bạn để lại như thẻ cũ đi, thu nhỏ khung lại 1 xíu cho chiều rộng, chiều dài bằng gói special thôi"): thẻ No Ads Pack
     * cũ (ảnh card-noads.png, nút "BUY $x" đúng ô nút cũ dưới cụm quà, nhãn 95% OFF góc trên trái TV) nới ngang cho cùng tỉ lệ thẻ Special Revive Offer (1412 × 782) — ảnh rv-noads.png
     * (tools/build-shop-cards.py: chèn nền trống giữa TV ↔ cụm quà và bên phải cụm quà, không bóp méo) → hiện 72 × 39,9cw như thẻ Special (css .rv-slide > .sh-card). RV: cỡ ảnh + ô nút [x, y, w, h] */
    // v0.9.180 (người chơi: "gói ở fail offer … đổi gói no ads pack thành gói mini bundle"): + thẻ Mini Pack cũ (card-mini.png) kéo CAO cùng tỉ lệ thẻ Special (rv-mini.png 1741 × 964 — lặp 2 dải
    // hàng nền vàng trơn, tools/build-shop-cards.py); nút ở phần dải vàng bên phải. more = thêm vào trong nút (bong bóng "Free Play On")
    RV: { noads: { w: 1594, h: 883, buy: [853, 564, 560, 213] }, mini: { w: 1741, h: 964, buy: [1076, 582, 560, 213] } },
    oldCard: (key, act, p, promo, label, extra, more) => {
      const s = Packs.RV[key];
      const b = s.buy;
      return '<div class="sh-card" data-id="' + key + '" style="--w:' + s.w + ';--h:' + s.h + '"><img class="sh-art" src="assets/coinshop/rv-' + key + '.png" alt="" draggable="false">' +
        '<button class="sh-buy pr' + (promo ? ' promo' : '') + '" ' + act + ' aria-label="' + label + '" style="--bx:' + b[0] + ';--by:' + b[1] + ';--bw:' + b[2] + ';--bh:' + b[3] + '">' +
        '<img src="assets/coinshop/btn-price.png" alt="" draggable="false">' + (promo ? '<i class="shine"></i>' + Packs.tw : '') + '<span class="sh-price buy" ' + p + '></span>' + (more || '') + '</button>' + (extra || '') + '</div>';
    },
    // v0.9.180 (người chơi: "ở phần fail offer mình muốn chỗ nút buy hiện 1 thông báo nhỏ như này để user hiểu là mua có thể revive (tất cả các gói ở khu vực fail offer đều có)"): bong bóng dưới nút mua
    freeOn: () => '<i class="free-on">' + BR.T('Free Play On') + '</i>',
    /* v0.9.180 Shop theo wireframe A (người chơi: "các gói size đang to quá, nhiều thông tin quá trong 1 khung" → duyệt wireframe: "chọn A nhé, xếp lại theo wireframe A"; "Các thanh chữ heading
     * như "Special offers", "Bundle" "COINS" cho nhỏ xuống, chữ làm mỏng viền lại, dùng font vuông chút, cho thành màu gradient vàng trắng. tất cả các bảng gói cho chiều dài ngắn lại xíu").
     * Wireframe: review-v0.9.180/wireframe-shop (khung 886 điểm = bề ngang máy — css --q). Thẻ gói gọn dựng bằng HTML + asset có sẵn của game (không vẽ lại art): khung xanh viền vàng 822 × 232
     * (No Ads Pack 256, Remove Ads 152), nhãn tên gói nhô góc trái (màu theo gói), hình gói + số coin bên trái, ≤ 2 ô quà (ADS / tim ∞ + giờ / 4 booster ×N), nút "BUY $x" = ảnh nút giá
     * người chơi gửi (btn-price.png, giữ tỉ lệ) bên phải; dấu 95% OFF (offTag) / MUST HAVE! góc phải trên. Tên gói giữ tiếng Anh như ảnh các pop-up gói; câu mô tả qua BR.T.
     * (v0.9.158 – v0.9.178: thẻ = cả ảnh thẻ người chơi gửi card-*.png + bảng coins-board.png) */
    head: (k, t) => '<div class="sh-head" data-k="' + k + '"><i></i><b data-t="' + BR.T(t) + '">' + BR.T(t) + '</b><i></i></div>',
    PK_ART: { noads: 'pack-noads', mini: 'pack-mini', grand: 'coin-4', venti: 'coin-5' },
    pk: (id, o) => {
      const C = BR.CONFIG;
      const it = id === 'noads' ? C.noAds : id === 'removeads' ? C.removeAds : C.bundles.find((x) => x.id === id);
      const name = id === 'noads' ? 'NO ADS PACK' : id === 'removeads' ? 'REMOVE ADS' : String(it.title).toUpperCase();
      const slot = (cls, inner) => '<span class="pk-slot ' + cls + '">' + inner + '</span>';
      const ads = slot('ads', '<img src="assets/noads/badge.png" alt="" draggable="false"><b>NO ADS</b>');
      const heart = (min) => slot('inf', '<img src="assets/coinshop/heart.png" alt="" draggable="false"><i>∞</i><b>' + BR.Horus.infText(min) + '</b>');
      const boosts = (n) => slot('bst', Packs.keys().map((k) => '<img src="assets/booster-' + k + '.png" alt="" draggable="false">').join('') + '<b>x' + n + '</b>');
      let h = '<div class="pk pk-' + id + '" data-id="' + id + '"><i class="pk-in"></i><b class="pk-tab">' + name + '</b>';
      if (id === 'removeads') h += '<img class="pk-badge" src="assets/noads/badge.png" alt="" draggable="false"><p class="pk-cap big">' + BR.T('Remove all forced ads forever!') + '</p>';
      else {
        h += '<img class="pk-art" src="assets/coinshop/' + (Packs.PK_ART[id] || it.art) + '.png" alt="" draggable="false"><b class="pk-amt">' + Packs.n(it.coins) + '</b><span class="pk-gifts">' +
          (id === 'noads' ? ads : it.infMin ? heart(it.infMin) : '') + (it.boosters ? boosts(it.boosters) : '') + '</span>';
        if (id === 'noads') h += '<p class="pk-cap">' + BR.T('Remove all forced ads') + '</p>';
      }
      return h + Packs.pkBuy(o) + (o.extra || '') + '</div>';
    },
    // nút "BUY $x" của thẻ gói (cả thẻ gọn lẫn thẻ ảnh): ảnh nút giá người chơi gửi, chữ giá thật (refreshPrices)
    pkBuy: (o) => '<button class="pk-buy' + (o.promo ? ' promo' : '') + '" ' + o.act + ' aria-label="' + o.label + '"><img src="assets/coinshop/btn-price.png" alt="" draggable="false">' +
      (o.promo ? '<i class="shine"></i>' + Packs.tw : '') + '<span class="sh-price buy" ' + o.p + '></span></button>',
    /* v0.9.180 thẻ ẢNH cỡ wireframe trong shop (CONFIG.shopCards 'art'; người chơi: "Các thẻ trong wireframe shop, bạn thử giữ nguyên như các thẻ cũ nhưng đổi size lại cho giống size của wireframe
     * hiện tại đi" → "Bạn thử phóng to ra đi, nhìn bé quá. Số vàng kiểu 1000, 2000 mình thấy to rồi. Nhưng asset, nút buy, các reward,ect thì cho to"): ảnh thẻ người chơi gửi dựng lại 822 × WIDE
     * (assets/coinshop/wide-*.webp — tools/build-shop-cards.py: thu nhỏ đều cả thẻ cho cao đúng wireframe — hình gói + số coin giữ cỡ đó; kéo dài nền trống bên phải; cụm quà cắt từ ảnh gốc phóng to
     * (Grand, Venti ×1,8; No Ads Pack ×1,45; Remove Ads ×1,15; hộp tim Mini giữ cỡ) đặt giữa hình gói và nút), nút "BUY $x" 280 × 106 sát phải giữa thẻ (Packs.pkBuy), 95% OFF góc phải trên (o.extra).
     * (Băng chuyền dưới Out of space dùng thẻ cũ Packs.oldCard.) */
    // (v0.9.180 + gói khởi đầu: ảnh người chơi gửi — wide-starter.webp, ô 822 × 256 như No Ads Pack; đồng hồ đếm ngược chữ thật trên ô kem trống của ảnh — css .pa-timer)
    WIDE: { starter: 256, noads: 256, removeads: 152, mini: 232, grand: 232, venti: 232 },
    wide: (id, o) =>
      '<div class="pk pa pa-' + id + '" data-id="' + id + '" style="--h:' + Packs.WIDE[id] + '"><img class="pa-art" src="assets/coinshop/wide-' + id + '.webp" alt="" draggable="false">' +
      Packs.pkBuy(o) + (o.extra || '') + '</div>',
    /* bảng Coins 'art' = ảnh bảng coin người chơi gửi (coins-board.png 1118 × 1243 — như v0.9.158 – v0.9.178) bỏ dải chữ "COINS" vẽ sẵn (đã có tiêu đề chữ sống .sh-head), 6 ô giữ đúng ảnh,
     * bề ngang 6 ô = 822 như thẻ gói (css/style.css › .cboard); 6 nút giá (ảnh nút coin, chữ giá thật) đè đúng 6 ô nút vẽ trong ảnh: CB = góc trên trái (điểm ảnh), 284 × 106; Popular (3) +
     * Best Value (6) nút nảy + lấp lánh. Nhãn +N% / Popular / Best Value / số coin là chữ vẽ sẵn của ảnh. */
    CB: [[57, 548], [417, 548], [778, 548], [57, 1092], [417, 1092], [778, 1092]],
    board: () =>
      '<div class="cboard" data-id="coins"><img class="cb-art" src="assets/coinshop/coins-board.png" alt="" draggable="false">' +
      BR.CONFIG.coinPacks.map((p, k) => {
        const hot = k === 2 || k === 5;
        return '<button class="pt-buy' + (hot ? ' promo' : '') + '" data-a="pack" data-k="' + k + '" aria-label="' + p.coins + ' coins" style="--x:' + Packs.CB[k][0] + ';--y:' + Packs.CB[k][1] + '">' +
          '<img src="assets/coinshop/btn-coin.png" alt="" draggable="false">' + (hot ? '<i class="shine"></i>' + Packs.tw : '') + '<span class="sh-price" data-p="pack" data-k="' + k + '"></span></button>';
      }).join('') + '</div>',
    // ô gói coin 264 × 336 (bảng Coins 3 × 2): đống xu coin-1…6, số coin, nút giá (ảnh nút coin người chơi gửi btn-coin.png), nhãn "+N%" (coin mỗi USD hơn gói nhỏ nhất), Popular / Best Value
    PT_W: [150, 160, 170, 180, 180, 176],
    pt: (p, k, more, pop) =>
      '<div class="pt" data-k="' + k + '"><i class="pt-in"></i><img class="pt-art" src="assets/coinshop/coin-' + (k + 1) + '.png" alt="" draggable="false" style="--w:' + (Packs.PT_W[k] || 170) + '">' +
      '<b class="pt-amt">' + Packs.n(p.coins) + '</b><button class="pt-buy' + (pop ? ' promo' : '') + '" data-a="pack" data-k="' + k + '" aria-label="' + p.coins + ' coins"><img src="assets/coinshop/btn-coin.png" alt="" draggable="false">' +
      (pop ? '<i class="shine"></i>' + Packs.tw : '') + '<span class="sh-price" data-p="pack" data-k="' + k + '"></span></button>' + (more ? '<span class="pt-more">+' + more + '%</span>' : '') +
      (pop ? '<span class="pt-pop">' + BR.T(pop) + '</span>' : '') + '</div>',
    // v0.9.164 (người chơi: "nhớ làm lại cả tag giảm 95% cả ở UI fail lẫn trong shop"): nhãn "95% OFF" = dấu đỏ răng cưa như MUST HAVE! của gói Venti (assets/coinshop/off-seal.png), sáng nhấp nháy +
    // vệt sáng + 3 sao lấp lánh, đè góc trên trái hình TV của thẻ No Ads Pack (shop + băng chuyền dưới Out of space). (Trước: mũi tên đỏ CSS góc thẻ cam — .rv-off)
    offTag: (n) => '<span class="off-tag"><i class="off"><b>' + n + '%</b>' + BR.T('OFF') + '</i>' + Packs.tw + '</span>',
    // thẻ gói khởi đầu (.st-card): nhãn % OFF, đồng hồ, đống xu, 4 booster, ô vô hạn tim, dải tên + nút giá
    starter: (b, attrs) => '<div class="st-card" data-id="' + b.id + '">' +
      (b.off ? '<i class="st-off"><b>' + b.off + '%</b>' + BR.T('OFF') + '</i>' : '') + (b.once && b.hours > 0 ? '<span class="st-timer"><i class="clk"></i><b class="bd-timer"></b></span>' : '') + // (v0.9.180 đợt 12 hours: 0 = không đồng hồ)
      // (v0.9.72: đống xu = chồng xu nhỏ của bộ hình mới coin-1.png — người chơi: "thay các asset coin trong shop bằng các chồng coin này")
      '<div class="st-top"><div class="st-coins"><i class="st-rays"></i><img src="assets/coinshop/coin-1.png" alt="" draggable="false">' + Packs.tw + '<b>' + Packs.n(b.coins) + '</b></div>' +
      // (v0.9.78 người chơi: "làm theo kiểu số "x1" "x2" ở từng booster. sửa ở cả gói starter nữa": mỗi booster nhãn "x2" riêng — .bx; trước: một nhãn "x2" chung dưới đáy ô)
      '<div class="st-box"><span class="st-grid">' + Packs.keys().map((k) => Packs.bx(k, b.boosters)).join('') + '</span></div>' +
      (b.infMin ? '<div class="st-box inf"><span class="st-heart"><img src="assets/coinshop/heart.png" alt="" draggable="false"><b>∞</b></span><b class="st-lbl"><i class="clk"></i>' + BR.Horus.infText(b.infMin) + '</b></div>' : '') + '</div>' +
      '<div class="st-band"><b class="st-title">' + b.title + '</b>' + Packs.buy('bd-buy', attrs, 'Buy ' + b.title, 'bd-price', b.promo) + '</div></div>',
  };

  const UI = {
    init(h) {
      this.h = h;
      this.overlay = $('overlay');
      if (BR.I18n) BR.I18n.onChange(() => this.relang()); // v0.9.180 đổi ngôn ngữ: viết lại chữ đang hiện
      $('btn-menu').onclick = () => {
        BR.Audio.click();
        h.onMenu();
      };
      this.orderBoosters();
      document.querySelectorAll('.booster').forEach((b) => {
        b.onclick = () => h.onBooster(b.dataset.b);
      });
      // v0.8.8 (wireframe: coin + nút mua thêm): v0.9.48 mở màn hình mua coin
      $('coins').onclick = () => {
        if (BR.Game.busy || BR.Drag.cur || this.isOpen()) return;
        BR.Audio.click();
        this.showCoinShop();
      };
      // v0.9.58 thanh điều hướng dưới đáy (nav): Shop mở màn hình mua coin, Home đóng màn hình mua coin, ổ khoá báo sắp có. Chạm ô đang chọn: không làm gì
      // v0.9.86 ô thứ 3 (ổ khoá cũ) = Bộ sưu tập: mở sổ tranh đã giải; mỗi lúc chỉ một màn (shop / sổ) mở trên màn hình chính
      $('nav').onclick = (e) => {
        const b = e.target.closest('.nav-tab');
        if (!b) return;
        BR.Audio.click();
        const t = b.dataset.tab;
        if (t === 'shop') {
          if (this.collOn) this.hideCollection();
          if (!this.shopOn) this.showCoinShop();
        } else if (t === 'home') {
          if (this.shopOn) this.hideCoinShop();
          if (this.collOn) this.hideCollection();
        } else if (t === 'coll') {
          // v0.9.180 shop mở từ một bảng lúc đang chơi (thiếu coin — poorTap): ô Collection = quay lại bảng đó (back), không mở sổ đè lên ván đang chờ
          if (this.shopOn && this.shopBack && !this.homeOn) return this.hideCoinShop();
          if (this.shopOn) this.hideCoinShop(true);
          if (!this.collOn) this.showCollection();
        }
      };
      // v0.9.34: số tim + đồng hồ hồi tim đang hiện trên màn
      setInterval(() => {
        if (this.homeOn || this.shopOn || this.overlay.querySelector('.lv-num')) this.refreshLives();
        if (this.homeOn && !this.drTimer) this.dailyBadge(); // v0.9.181 Daily Reward (D517): qua 0 giờ → chấm đỏ ô Daily hiện lại (bảng đang mở thì đồng hồ của bảng lo — showDaily)
        if (this.shopOn || this.overlay.querySelector('.bd-timer')) this.refreshStarter(); // v0.9.62 đồng hồ gói khởi đầu (v0.9.104 + băng chuyền gói mời)
        if (this.overlay.querySelector('.rv-time')) this.refreshRevive(); // v0.9.102 đồng hồ gói Special Revive Offer (bảng Out of space)
        // (v0.9.112–0.9.158 + đồng hồ pop-up gói khởi đầu — v0.9.160 bỏ gói khởi đầu, pop-up gói mới không có đồng hồ)
      }, 1000);
      setTimeout(() => this.preloadPopupImages(), 2500);
    },

    // Giữ màn trước đến khi ảnh của vùng nhìn đầu tiên đã giải mã. Không chờ thẻ dưới nếp cuộn.
    prepareScreen(el, backgrounds) {
      if (!window.HTMLImageElement || !HTMLImageElement.prototype.decode) return;
      const content = el.firstElementChild;
      const viewport = el.getBoundingClientRect();
      const images = [...el.querySelectorAll('img')].filter(image => {
        const rect = image.getBoundingClientRect();
        return rect.bottom > viewport.top && rect.top < viewport.bottom && rect.width > 0;
      });
      for (const path of backgrounds) {
        const image = new Image();
        image.src = 'assets/' + path;
        images.push(image);
      }
      el.classList.add('art-pending');
      const reveal = () => {
        if (el.firstElementChild === content) el.classList.remove('art-pending');
      };
      // Giới hạn thời gian chờ nếu mạng chậm hoặc ảnh hỏng.
      const timer = setTimeout(reveal, 1500);
      Promise.all(images.map(image => image.decode().catch(() => {}))).then(() => {
        clearTimeout(timer);
        reveal();
      });
    },

    preloadPopupImages() {
      const paths = ['settings/panel-home', 'settings/panel-game', 'settings/panel-game-ads', 'settings/btn-old-green', 'settings/btn-old-orange', 'settings/btn-old-mask', 'settings/check', 'settings/sound', 'settings/mute', 'settings/music', 'settings/track', 'settings/fill', 'settings/knob', 'fail/out-of-space', 'fail/level-failed', 'fail/leave-quit', 'fail/leave-replay', 'fail/lives', 'fail/unlock-slot', 'fail/out-of-space-2', 'fail/revive-offer', 'fail/revive-buy', 'coinshop/rv-mini', 'coinshop/btn-price', 'coinshop/pack-noads',
          'win/good-job', 'win/coins', 'win/btn-next', 'win/btn-ad', 'win/digits', 'win/next-label', 'win/next-bar', 'win/next-fill', 'win/next-cart', 'win/unlock/mystery', 'win/unlock/link', 'win/unlock/ice', 'win/unlock/blaster', 'win/unlock/shelf', 'win/unlock/lock', 'win/unlock/hand', 'win/unlock/shuffle', 'win/unlock/pick', 'win/unlock/fill', 'shop/btn-buy', 'shop/buy', 'shop/digits', 'shop/close', 'shop/bs-buy-g', 'shop/bs-buy-y',
          'shop/card-hand', 'shop/card-shuffle', 'shop/card-pick', 'shop/card-fill', 'coinshop/coin-1', 'coinshop/coin-3', 'coinshop/heart', 'noads/badge', 'offers/noads', 'offers/noads-buy', 'intro/slot1', 'intro/chest', 'intro/vacuum', 'congrats/panel', 'congrats/gem', 'congrats/coin'].map(name => name + '.png');
      paths.push(...['bg-top.jpg', 'bg-mid.png', 'book-big.png', 'arrow.png', 'note.png', 'pill.png', 'page-top.png', 'page-back.png', 'bg-mid-back.png', 'clip-pin.png', 'back.png'].map(name => 'collection/' + name));
      let next = 0;

      function schedule() {
        if (next >= paths.length) return;
        if (window.requestIdleCallback) window.requestIdleCallback(loadBatch);
        else setTimeout(loadBatch, 200);
      }

      function loadBatch(deadline) {
        if (BR.Later && BR.Later.busy()) return setTimeout(schedule, 250);
        // Một ảnh mỗi lượt trên WebView cũ. Chỉ thêm ảnh thứ hai khi còn thời gian rảnh.
        const pending = [];
        do {
          const path = paths[next++];
          pending.push(new Promise(resolve => {
            const image = new Image();
            image.fetchPriority = 'low';
            image.decoding = 'async';
            image.onerror = resolve;
            image.onload = () => {
              if (path.startsWith('win/') && image.decode) image.decode().then(resolve, resolve);
              else resolve();
            };
            image.src = 'assets/' + path;
          }));
        } while (next < paths.length && pending.length < 2 && deadline && deadline.timeRemaining() > 4);
        Promise.all(pending).then(schedule);
      }

      schedule();
    },

    setLevel(def) {
      this.lastDef = def; // (v0.9.180 đổi ngôn ngữ giữa màn → viết lại chữ HUD — UI.relang)
      $('lvl-text').textContent = BR.T('LEVEL {n}', { n: def.number }); // v0.8.8 như wireframe (v0.9.180 chữ qua BR.T — js/i18n.js)
      document.querySelector('.hard-badge').textContent = BR.T(def.superHard ? 'SUPER HARD' : 'HARD');
      document.body.classList.toggle('hard', !!def.hard);
      document.body.classList.toggle('super', !!def.superHard);
      this.fit($('lvl-text'));
      this.fit(document.querySelector('.hard-badge'));
    },
    setCoins(n) {
      // v0.9.82: vừa mua gói có coin → thanh coin giữ số cũ (coinHold) tới khi coin từ bảng Congrats bay vào, đếm lên theo từng đồng (flyCoins)
      if (this.coinHold != null) n = this.coinHold;
      for (const el of [$('coin-text'), $('hm-coins'), $('cs-coins'), $('dr-coins')]) { // (v0.9.181 Daily Reward (D517): + bản sao thanh coin Home nổi trên lớp tối của bảng Daily Reward)
        if (!el) continue;
        el.textContent = n;
        el.classList.toggle('long', String(n).length > 4);
      }
    },
    /* v0.9.7 (người chơi đồng ý đề xuất v0.9.6): thứ tự nút booster = thứ tự mở (CONFIG.boosterUnlock, màn nhỏ trước) — thanh
     * booster mở dần từ trái sang phải. Booster mở từ đầu (0 / thiếu) đứng trước; cùng màn thì giữ thứ tự trong index.html. */
    orderBoosters() {
      const bar = $('boosters');
      const U = BR.CONFIG.boosterUnlock || {};
      const btns = [...bar.querySelectorAll('.booster')];
      btns.map((b, k) => ({ b, k, at: U[b.dataset.b] || 0 }))
        .sort((p, q) => p.at - q.at || p.k - q.k)
        .forEach((x) => bar.appendChild(x.b));
    },
    /* Hết booster (v0.8): số lượt thành dấu "+" xanh — bấm để mua bằng coin (không làm mờ nút).
     * v0.9.6 mở booster theo màn: locks[t] = màn mở (0 = đã mở) → nút xám + ổ khoá + nhãn "Màn N" thay số lượt;
     * fresh = booster vừa mở ở màn này (nút nhấp nháy tới lần dùng đầu). */
    setBoosters(counts, avail, locks, fresh) {
      document.querySelectorAll('.booster').forEach((b) => {
        const t = b.dataset.b;
        const lockAt = (locks && locks[t]) || 0;
        const buy = !(counts[t] > 0);
        const cnt = b.querySelector('.cnt');
        cnt.textContent = buy ? '+' : counts[t];
        cnt.classList.toggle('buy', buy);
        b.classList.toggle('off', !lockAt && !avail[t] && !buy);
        let tag = b.querySelector('.lock-lv');
        if (lockAt && !tag) {
          b.insertAdjacentHTML('beforeend', '<span class="lock" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7.5 10.5V7.8a4.5 4.5 0 0 1 9 0v2.7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>' +
            '<rect x="4.5" y="10" width="15" height="11.5" rx="2.6" fill="#fff"/><circle cx="12" cy="15.4" r="1.8" fill="#22306b"/></svg></span><span class="lock-lv"></span>');
          tag = b.querySelector('.lock-lv');
        }
        if (tag) tag.textContent = lockAt ? BR.T('Lv {n}', { n: lockAt }) : '';
        b.classList.toggle('locked', !!lockAt);
        b.classList.toggle('fresh', !lockAt && t === fresh);
      });
    },

    /* Bảng "BOOSTER MỚI" (v0.9.6): vào đúng màn mở booster, trước hướng dẫn dùng thử (v0.9.7, Tutorial.beginBooster).
     * v0.9.12 (người chơi: "thay UI giới thiệu booster này vào những màn có tut booster (UI xuất hiện trước tut)… thay chữ và cắt
     * ảnh, xóa logo gemini giúp tôi để phù hợp từng booster"): cả bảng là ảnh thẻ mẫu người chơi gửi đã sửa chữ cho từng booster
     * (assets/card-<booster>.png — tools/build-booster-cards.ps1: tên + một dòng công dụng, nút "Claim" vẽ sẵn trong ảnh); nút bấm
     * trong suốt đè đúng chỗ nút "Claim". (Trước: bảng HTML icon + tên + công dụng + lúc nên dùng + số lượt + nút "Try It".) */
    showBoosterIntro(o, onPlay) {
      const info = BOOSTERS[o.type] || [o.type, ''];
      this.show(
        '<div class="card booster-new booster-card" data-b="' + o.type + '">' +
          '<img class="bc-img" src="assets/card-' + o.type + '.png" alt="" draggable="false">' +
          '<h2 class="sr">New booster: ' + info[0] + '</h2><p class="sr">' + info[1] + '</p>' +
          '<button class="bc-claim" data-action="play"><span class="sr">Claim</span></button></div>',
        { play: onPlay }, 'dim'
      );
    },
    boosterName(type) {
      return (BOOSTERS[type] || [type])[0];
    },

    /* v0.9.74 màn giới thiệu toàn màn hình (người chơi: "thêm 1 UI giới thiệu mechanic mới như này… cắt đẹp và chèn vào UI + có hào quang sau lưng + word giới thiệu, user bấm vào bất kỳ đâu trên màn hình
     * để qua frameUI này… có hiệu ứng pop up in và pop up out"; "UI khi user xem ad lấy thêm 1 slot"): nền tối, tên (chữ vàng), dòng phụ, hình giữa có tia sáng xoay + quầng sáng + sao lấp lánh phía sau,
     * câu giới thiệu, "Tap to Continue". Bung vào (ui-pop) / thu ra (popOut); chạm bất kỳ đâu sau 0,6 giây để qua (tránh lỡ tay), rồi done().
     * o = { title, sub, text, img } hoặc { …, cart: 'mystery' | 'link' } (xe vẽ từ chính xe 3D của game: Render.cartImage). Ảnh mẫu là màn của game khác: chỉ theo bố cục. */
    showIntro(o, done) {
      // (v0.9.180 tên / dòng phụ / câu giới thiệu qua BR.T — o.vars = số chèn vào câu, vd. số ô dưới máy hút)
      o = Object.assign({}, o, { title: BR.T(o.title), sub: BR.T(o.sub), text: o.text && BR.T(o.text, o.vars) });
      let art = '';
      if (o.cart === 'mystery') {
        art = '<img class="in-img cart" src="' + BR.Render.cartImage('#7d6bc4', '?', false, { lid: true, px: 420 }).url + '" alt="" draggable="false">';
      } else if (o.cart === 'link') {
        let chain = '';
        try { chain = BR.Render.chainTexture().image.toDataURL(); } catch (e) { chain = ''; }
        const hex = (k) => BR.CONFIG.palette[k][1]; // (bảng màu: [tên, mã màu])
        art = '<span class="in-pair"><img class="in-img cart" src="' + BR.Render.cartImage(hex(3), '12', false, { px: 360 }).url + '" alt="" draggable="false">' +
          '<i class="in-chain" style="background-image:url(' + chain + ')"></i>' +
          '<img class="in-img cart" src="' + BR.Render.cartImage(hex(0), '9', false, { px: 360 }).url + '" alt="" draggable="false"></span>';
      } else if (o.cart === 'shelf') {
        // v0.9.76 kệ 2 tầng: tầng trên 2 xe to, tầng dưới 2 xe nhỏ (xem trước) trên khung kệ tím như trong màn chơi (Pieces.placeShelves)
        // v0.9.94 (người chơi: "Đổi asset mechanic bậc thang bằng asset này"): khung = ảnh kệ người chơi gửi (assets/intro/shelf.png, đã xoá 4 xe vẽ sẵn), xe đặt đúng tâm 2 cột × 2 tầng của ảnh
        const hex = (k) => BR.CONFIG.palette[k][1];
        const A2 = BR.Render.obstacleArt2 ? BR.Render.obstacleArt2() : null;
        const sa = A2 && A2.shelf;
        const cart = (k, n, cls, u, v) => '<img class="in-img cart ' + cls + '" src="' + BR.Render.cartImage(hex(k), n, false, { px: 300 }).url + '" alt="" draggable="false"' +
          (sa ? ' style="left:' + (u * 100).toFixed(1) + '%;top:' + (v * 100).toFixed(1) + '%"' : '') + '>';
        if (sa) {
          art = '<span class="in-shelf2"><img class="sh-art" src="assets/intro/shelf.png" alt="" draggable="false">' +
            cart(4, '14', 'up', sa.cols[0], sa.rows[0]) + cart(1, '20', 'up', sa.cols[1], sa.rows[0]) + cart(2, '9', 'low', sa.cols[0], sa.rows[1]) + cart(6, '16', 'low', sa.cols[1], sa.rows[1]) + '</span>';
        } else {
          art = '<span class="in-shelf"><i class="sh-back"></i><span class="sh-row">' + cart(4, '14', '') + cart(1, '20', '') + '</span><i class="sh-plank"></i>' +
            '<span class="sh-row low">' + cart(2, '9', '') + cart(6, '16', '') + '</span><i class="sh-plank"></i></span>';
        }
      } else if (o.cart === 'lock') {
        // v0.9.76 khoá màu: hộp băng + huy hiệu đúng màu khoá của màn (Render.lockBadgeCanvas) + số
        // v0.9.94 (người chơi: "Đổi asset hộp sort theo màu… bằng asset này"): thùng gỗ + huy hiệu tô đúng màu khoá (Render.crateIntroCanvas — như trên tranh) + số giữa huy hiệu
        let hexL = BR.CONFIG.palette[0][1];
        const S = BR.Game && BR.Game.state;
        const ic = S && S.board.ices.find((x) => x.color != null);
        if (ic) hexL = S.layout.palette[ic.color];
        const A2 = BR.Render.obstacleArt2 ? BR.Render.obstacleArt2() : null;
        if (A2 && A2.crate) {
          const cv = BR.Render.crateIntroCanvas(hexL);
          const id = 'in-crate-' + Date.now();
          art = '<span class="in-lock crate"><img class="in-img" id="' + id + '"' + (cv.ready ? ' src="' + cv.toDataURL() + '"' : '') + ' alt="" draggable="false"><b class="in-num">' + (ic ? ic.count : 12) + '</b></span>';
          // (ảnh chưa tải xong lúc mở màn giới thiệu: vẽ xong thì gắn vào — lúc đó bảng đã hiện)
          if (!cv.ready) {
            BR.Render.whenReady(cv, () => {
              const im = document.getElementById(id);
              if (im) im.src = cv.toDataURL();
            });
          }
        } else {
          let badge = '';
          try { badge = BR.Render.lockBadgeCanvas(hexL).toDataURL(); } catch (e) { badge = ''; }
          art = '<span class="in-lock"><img class="in-img" src="assets/intro/chest.png" alt="" draggable="false"><img class="in-badge" src="' + badge + '" alt="" draggable="false">' +
            '<b class="in-num">' + (ic ? ic.count : 12) + '</b></span>';
        }
      } else art = '<img class="in-img" src="' + o.img + '" alt="" draggable="false">';
      const t0 = performance.now();
      let closing = false;
      this.show(
        '<div class="intro" data-action="next" role="dialog" aria-label="' + o.title + ' ' + o.sub + '">' +
          '<b class="in-title">' + o.title + '</b><b class="in-sub">' + o.sub + '</b>' +
          '<div class="in-art"><i class="in-rays"></i><i class="in-glow"></i>' + art + '<i class="tw t1"></i><i class="tw t2"></i><i class="tw t3"></i><i class="tw t4"></i></div>' +
          (o.text ? '<p class="in-text">' + o.text + '</p>' : '') + '<span class="in-tap">' + BR.T('Tap to Continue') + '</span></div>',
        {
          next: () => {
            if (closing || performance.now() - t0 < 600) return;
            closing = true;
            this.popOut(() => {
              this.hide();
              if (done) done();
            });
          },
        }, 'intro-bg'
      );
    },
    // Thu bảng đang mở ra (pop-out: bảng thu nhỏ + mờ, lớp tối nhạt dần) rồi done()
    popOut(done) {
      const o = this.overlay;
      this.popTok = (this.popTok || 0) + 1; // (v0.9.178 thu ra khi bảng còn đợi ảnh: bỏ đợi)
      o.classList.remove('pop-wait');
      o.classList.add('pop-out');
      setTimeout(() => {
        o.classList.remove('pop-out');
        done();
      }, 240);
    },
    // Màn giới thiệu cơ chế mới theo kịch bản hướng dẫn của màn (Tutorial.begin): tên, câu giới thiệu (cùng ý câu hướng dẫn trong màn), hình
    mechIntro(key) {
      // v0.9.80 máy hút to theo cỡ tranh (2 × 2 … 4 × 4 ô — generator.placeObstacles): câu ghi đúng số ô dưới máy ở màn đang chơi; ảnh cắt lại từ ảnh người chơi gửi (tools/build-obstacles.ps1 -IntroDir)
      // v0.9.92 (người chơi: "sau khi biến mất nó hiện ra 9 slot mở, không phải 9 chỗ đã được fill gem"): máy đi thì các ô đó mở ra để đổ gem (trước: "it leaves N gems")
      const S = BR.Game && BR.Game.state;
      const tiles = S && S.board.blasters[0] ? S.board.blasters[0].cells.length : 4;
      const M = {
        mystery: { title: 'MYSTERY CART', text: 'Hidden carts show their color only when they reach the front row', cart: 'mystery' },
        link: { title: 'CHAINED CARTS', text: 'Chained carts go together. They leave only when BOTH are empty', cart: 'link' },
        ice: { title: 'ICE BOX', text: 'Ice box hides the slots under it. Each gem you sort lowers its number - at 0 it breaks', img: 'assets/intro/chest.png' },
        blaster: { title: 'VACUUM', text: 'Vacuum takes gems of its color. When its number hits 0 it leaves and {n} tiles open up to fill', vars: { n: tiles }, img: 'assets/intro/vacuum.png' },
        // v0.9.76 (người chơi: "làm theo cả 2 hướng bạn đề xuất đi, để có thêm 2 cơ chế mới")
        shelf: { title: 'CART SHELF', text: 'Only the top row can go. Clear it all and the next row moves up', cart: 'shelf' },
        lock: { title: 'COLOR LOCK', text: 'Sort gems of the lock color - each gem lowers its number. At 0 it opens', cart: 'lock' },
      };
      return M[key] ? Object.assign({ sub: 'New mechanic!' }, M[key]) : null;
    },
    // Màn "EXTRA SLOT · Unlocked!" sau quảng cáo lấy thêm 1 ô (AdSlot.watch): ô "+1" vẽ lại (assets/intro/slot1.png, tools/build-panels-ui.ps1 -Only intro)
    slotIntro() {
      return { title: 'EXTRA SLOT', sub: 'Unlocked!', text: 'One more parking slot for the rest of this level', img: 'assets/intro/slot1.png' };
    },

    // v0.9.35 (người chơi: "xoá hết các thông báo trong màn hình chơi mà bạn tự viết khi user bấm sai. (chỉ cần hiệu ứng rung nhẹ của asset…)"): bấm sai thì asset rung nhẹ, không hiện chữ (xe: Pieces.nudge)
    shake(el) {
      if (!el) return;
      el.classList.remove('nudge');
      void el.offsetWidth;
      el.classList.add('nudge');
    },

    // tip = gợi ý chữ của màn chơi (Game.introRest): chỉ thuộc màn chơi — mở Home / shop / sổ sưu tập thì tắt ngay (dropTip, v0.9.162)
    toast(text, ms, tip) {
      const t = $('toast');
      t.textContent = BR.T(text); // (v0.9.180 câu báo qua BR.T: câu cố định dịch tại đây, câu có số / tên đã dịch sẵn ở chỗ gọi)
      t.classList.add('show');
      this.tipOn = !!tip;
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2000);
    },
    /* v0.9.162 (người chơi: "sao bị lỗi hiển thị tut ở đây" — chữ gợi ý của màn hiện đè màn hình chính / shop): #toast nằm trên mọi lớp (z-index 9) nên gợi ý 6 giây đầu màn vẫn đè lên
     * Home (Settings › Quit), shop (nút coin trên HUD), sổ sưu tập mở trong lúc đó → các màn đó mở thì gợi ý đang hiện tắt; thông báo thường (chạm nút ở Home / shop) giữ nguyên. */
    dropTip() {
      if (!this.tipOn) return;
      this.tipOn = false;
      clearTimeout(this.toastTimer);
      $('toast').classList.remove('show');
    },

    /* v0.9.180 (người chơi: "bỏ logic chuyển xám khi hết tiền ở tất cả các UI mua, revive, ect. đổi lại thành nút vẫn sáng nhưng user bấm vào sẽ hiện 1 thông báo nhỏ là không đủ tiền, hướng dẫn bấm
     * sang shop mua ở lần đầu user bấm, lần 2 mà user k đủ tiền bấm vào thì auto nhảy sang UI shop"): nút trả coin luôn sáng (bỏ lớp xám .off của v0.9.56 / v0.9.72). Thiếu coin:
     * lần bấm đầu (mỗi lần bảng hiện) → bong bóng nhỏ ngay trên nút "Not enough coins!" + "Tap again to get more in the Shop" (poorTip); lần bấm sau (nút coin nào của bảng cũng được) → go():
     * đóng bảng, mở shop coin; đóng shop → bảng đó mở lại với số coin mới (toShop(back)). Dùng ở Out of space, More Lives, Unlock Slot, mua booster. (Trước: nút xám + bảng rung; More Lives mở shop ngay.) */
    poorTap(btn, go) {
      if (!this.poorN) {
        this.poorN = 1;
        BR.Audio.nope(); // (tiếng bấm sai + 2 nhịp rung — js/haptic.js)
        this.poorTip(btn);
        return;
      }
      this.poorN = 0;
      go();
    },
    toShop(back) {
      this.hide();
      this.showCoinShop(back);
    },
    poorTip(btn) {
      const o = this.overlay;
      if (!btn) return;
      let t = o.querySelector('.poor-tip');
      if (!t) {
        t = document.createElement('span'); // (span, không phải div: luật .overlay > div — hiệu ứng bung ui-pop — sẽ đè transform đặt chỗ của bong bóng)
        t.className = 'poor-tip';
        t.setAttribute('role', 'status');
        t.innerHTML = '<b>' + BR.T('Not enough coins!') + '</b><small>' + BR.T('Tap again to get more in the Shop') + '</small>';
        o.appendChild(t);
      }
      const r = btn.getBoundingClientRect();
      const ro = o.getBoundingClientRect();
      const w = t.offsetWidth;
      const pad = ro.width * 0.03;
      const x = Math.min(Math.max(r.left + r.width / 2 - ro.left, pad + w / 2), ro.width - pad - w / 2);
      t.style.left = x + 'px';
      t.style.top = r.top - ro.top + 'px';
      t.style.setProperty('--ax', r.left + r.width / 2 - ro.left - x + 'px'); // mũi nhọn chỉ đúng giữa nút dù bong bóng bị đẩy vào trong khung
      t.classList.remove('show');
      void t.offsetWidth;
      t.classList.add('show');
      clearTimeout(this.poorTimer);
      this.poorTimer = setTimeout(() => t.classList.remove('show'), 2600);
    },

    show(html, actions, cls) {
      const o = this.overlay;
      o.onpointerdown = o.onpointerup = o.onpointercancel = o.onlostpointercapture = null; // (v0.9.88 giữ để xem màn chơi: chỉ bảng Out of space — peekHold)
      o.className = 'overlay ' + (cls || '');
      o.innerHTML = html;
      this.poorN = 0; // v0.9.180 đếm lần bấm thiếu coin (poorTap) lại từ đầu mỗi lần bảng hiện
      this.popWait(o);
      o.onclick = (e) => {
        const a = e.target.closest('[data-action]');
        if (!a || a.disabled) return;
        const fn = actions && actions[a.dataset.action];
        if (fn) {
          BR.Audio.click();
          fn(a.dataset.arg, a); // (v0.9.180 + nút vừa bấm — bong bóng thiếu coin đặt trên nút đó)
        }
      };
    },
    /* v0.9.178 (người chơi: "UI fail xuất hiện theo hiệu ứng pop up lên nhé (hiện tại đang chỉ xuất hiện)" + "Các UI gói cũng dùng hiệu ứng pop up lên nhé"): bảng vẫn bung (ui-pop 0,36 s)
     * nhưng ảnh bảng to (Out of space 1050 × 1440, pop-up gói 1069 × 1530…) giải mã đúng lúc bung — máy bận ~0,15 giây (điện thoại lâu hơn), khung hình đầu hiện khi hiệu ứng gần xong
     * nên trông như bảng hiện luôn. Nay: lớp tối hiện dần ngay, bảng đứng ở khung đầu (nhỏ, trong suốt — .pop-wait dừng hiệu ứng) tới khi ảnh trong bảng giải mã xong
     * (img.decode(), tối đa POP_WAIT ms) rồi mới bung — đủ nhịp bung trên mọi máy. */
    popWait(o) {
      const imgs = [...o.querySelectorAll('img')];
      if (!imgs.length || typeof imgs[0].decode !== 'function') return;
      const POP_WAIT = 400;
      const tok = (this.popTok = (this.popTok || 0) + 1);
      o.classList.add('pop-wait');
      // bung ở khung hình kế (khung đầu ui-pop đã vẽ); trình duyệt không vẽ khung (tab ẩn, headless) thì requestAnimationFrame đứng — timer 60 ms đi tiếp như màn loading
      // (boot-loading.js) — trước chỉ chờ khung hình: autotest (Edge không giao diện) bảng đứng mãi ở khung đầu
      const go = () => {
        if (tok !== this.popTok) return;
        let fired = false;
        const run = () => {
          if (fired) return;
          fired = true;
          if (tok === this.popTok) o.classList.remove('pop-wait');
        };
        requestAnimationFrame(run);
        setTimeout(run, 60);
      };
      Promise.race([Promise.all(imgs.map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, POP_WAIT))]).then(go, go);
    },
    hide() {
      BR.FX.stopFireworks(this.overlay); // (v0.9.82: pháo hoa của bảng mua thành công — lớp riêng — nổ tiếp)
      BR.FX.clearGlass(); // v0.9.62 khung kính hết màn
      // v0.9.180 bảng thắng đóng mà chưa nhận (vd vào màn khác giữa chừng): thanh coin về lớp thường, thôi giữ số cũ
      if (this.winHold && !this.winClaim) {
        this.winHold = false;
        this.coinHold = null;
        this.setCoins(BR.Save.data.coins);
        $('coins').classList.remove('win-lit');
      }
      const o = this.overlay;
      o.onpointerdown = o.onpointerup = o.onpointercancel = o.onlostpointercapture = null;
      this.overlay.className = 'overlay hidden';
      this.overlay.innerHTML = '';
    },
    isOpen() {
      // (v0.9.33: màn hình chính che màn chơi: xe tự sort, gợi ý, hướng dẫn đợi như lúc mở bảng; v0.9.82: bảng mua thành công cũng vậy)
      return !!this.homeOn || !!this.shopOn || !!this.collOn || !!this.buyEl || !this.overlay.classList.contains('hidden');
    },
    // v0.9.48 nút Back Android: đóng lớp trên cùng đúng như bấm nút X của lớp đó. false = không có gì để đóng, app ra nền
    back() {
      if ($('ad-sim')) return true;
      if (this.buyEl) {
        BR.Audio.click();
        this.closePurchase();
        return true;
      }
      // v0.9.180 đợt 9: bảng thắng tự nhận (màn ≤ CONFIG.winAuto.upTo, không có nút) — Back = nhận ngay như CLAIM
      if (this.winAuto && !this.overlay.classList.contains('hidden') && this.overlay.querySelector('.win-panel.auto')) {
        this.winAuto();
        return true;
      }
      // v0.9.181 đợt 15 (D519 vòng 2): bảng hồi sinh miễn phí không có X — Back = bấm CLAIM
      const frGo = !this.overlay.classList.contains('hidden') && this.overlay.querySelector('.fr-free .fr-go');
      if (frGo) {
        frGo.click();
        return true;
      }
      if (!this.overlay.classList.contains('hidden')) {
        // (v0.9.180 + màn nhận thưởng sổ: Back = CLAIM LATER — đi tiếp, thưởng vẫn chờ trong sổ)
        const b = this.overlay.querySelector('[data-action="close"], [data-action="cancel"], [data-action="back"], [data-action="later"]');
        if (b) b.click();
        return !!b;
      }
      if (this.shopOn) {
        BR.Audio.click();
        this.hideCoinShop();
        return true;
      }
      if (this.collOn) {
        BR.Audio.click();
        if (this.collGame) this.collExitGame(); // (v0.9.180 sổ mở từ màn chơi: về màn chơi)
        else this.hideCollection();
        return true;
      }
      return false;
    },

    /* Màn hình chính (v0.9.33, người chơi: "áp dụng ảnh UI home… thứ tự: loading scene -> UI home -> user bấm Play -> vào màn hình chơi"): ảnh mẫu cắt thành 3 dải nền + huy hiệu màn (assets/home/, tools/build-panels-ui.ps1), toạ độ = điểm ảnh ảnh mẫu 1536 × 2752 (biến --u, css/style.css › #home).
     * Đường đi: màn đang chơi dưới cùng + 3 màn kế; khung cao hơn mẫu thì giãn cách ra. Số màn, số coin, số tim + đồng hồ hồi tim là chữ thật. Ổ khoá có trong mẫu nhưng game chưa có: chỉ là hình, chạm thì báo sắp có. (v0.9.48 nút Shop mở màn hình mua coin, v0.9.56 nút No Ads mở bảng gói No Ads.)
     * v0.9.58: thanh dưới đáy (Shop · Home · ổ khoá) không còn vẽ trong ảnh nền: thanh HTML dùng chung với màn hình mua coin (nav). Huy hiệu màn đang chơi tím (người chơi: "từ màu xanh -> màu tím giống thanh icon bên dưới").
     * a = { play(), settings(), hearts() } */
    /* v0.9.180 (người chơi: "…các hạt đá lấp lánh xíu" → "ảnh back màn home bạn cho lấp lánh hiện kiểu anim, tầm 3 frame mỗi frame là 3 lấp lánh ở chỗ khác nhau chạy liên tiếp"): sao lấp lánh trên
     * vùng hạt đá của ảnh nền Home — toạ độ 0–1 trong ảnh desk-paint.jpg (../review-v0.9.180/home-bg/spec.json): tứ giác vùng hạt (tranh đặt nghiêng) trừ phần lưới chưa đính (góc dưới phải).
     * 9 chỗ cố định (giả ngẫu nhiên, cách nhau đều) chia 3 khung, mỗi khung 3 sao trải trái / giữa / phải; khung 1 → 2 → 3 chớp lần lượt rồi lặp (css hm-tw: mỗi khung 0,7 s, --d = khung × 0,7 s).
     * (Trước: 16 sao trễ rải đều, ~4 sao sáng mỗi lúc.) */
    homeSparkles() {
      // v0.9.180 đợt 10 (người chơi: "thay ảnh home …"): ảnh dọc mới (desk-paint.jpg 1400 × 3114) — tứ giác vùng hạt + đa giác phần lưới chưa đính (góc dưới phải, vẽ lấn vào hạt cho chắc) theo
      // tools/build-desk-paint.py (MOS, GATE; in ra bằng --spec); 9 chỗ đều nằm trên hạt đã đính. (Ảnh vuông đợt 5: Q 0.1218, 0.392 … / HOLE 17 điểm, hạt giống 20261117, cách 0,13, tỉ lệ 2,266.)
      const Q = [[0.1708, 0.346], [0.7524, 0.3085], [0.8485, 0.5197], [0.2113, 0.5605]];
      const HOLE = [[0.4696, 0.5624], [0.4696, 0.4798], [0.4269, 0.4726], [0.4269, 0.4583], [0.5016, 0.4535], [0.5816, 0.4501], [0.5891, 0.4347], [0.7471, 0.4328], [0.8164, 0.4347],
        [0.8591, 0.4367], [0.8666, 0.5624]];
      const inPoly = (x, y, P) => {
        let c = false;
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
        return c;
      };
      let seed = 20261118;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const pts = [];
      for (let k = 0; pts.length < 9 && k < 4000; k++) {
        const u = 0.06 + 0.88 * rnd();
        const v = 0.08 + 0.84 * rnd();
        const tx = Q[0][0] + (Q[1][0] - Q[0][0]) * u;
        const ty = Q[0][1] + (Q[1][1] - Q[0][1]) * u;
        const bx = Q[3][0] + (Q[2][0] - Q[3][0]) * u;
        const by = Q[3][1] + (Q[2][1] - Q[3][1]) * u;
        const x = tx + (bx - tx) * v;
        const y = ty + (by - ty) * v;
        // (ngoài phần lưới chưa đính, cách sao khác ≥ 0,12 bề ngang ảnh — trục dọc nhân tỉ lệ ảnh 2084 / 937; đợt 10 ảnh dọc mới)
        if (inPoly(x, y, HOLE) || pts.some((p) => Math.hypot(p[0] - x, (p[1] - y) * 2.2241) < 0.12)) continue;
        pts.push([x, y]);
      }
      // xếp theo bề ngang, khung = thứ tự % 3 → mỗi khung 1 sao bên trái, 1 giữa, 1 bên phải
      pts.sort((a, b) => a[0] - b[0]);
      return pts.map((p, i) => '<i class="hm-tw" data-f="' + (i % 3) + '" style="--x:' + p[0].toFixed(4) + ';--y:' + p[1].toFixed(4) + ';--s:' + (i % 2 ? 0.048 : 0.059) + ';--d:' + ((i % 3) * 0.7).toFixed(1) + 's"></i>').join('');
    },
    showHome(level, a) {
      this.homeLevel = level; // (v0.9.180 đổi ngôn ngữ khi đang ở Home: viết lại chữ nút Level — relang)
      if (this.toPlayT) this.toPlayEnd(); // (v0.9.172 về lại Home giữa hiệu ứng PLAY → màn chơi: huỷ phần còn lại)
      const el = $('home');
      /* v0.9.160 (người chơi: "thay ảnh màn hình Home bằng ảnh này [Sunlit Cat Mosaic Craft Desk.png], xóa các nút show level, nút Play -> level + số level"):
       * nền = ảnh bàn thủ công người chơi gửi (.hm-desk, assets/home/desk.jpg — tools/build-home-desk.ps1); không còn đường đi + huy hiệu màn (v0.9.33 – v0.9.158: .hm-bar, .hm-node);
       * nút PLAY = nút xanh bóng không chữ (assets/home/play.png) + chữ "Level N" (màn đang chơi). Nền cũ có vẽ sẵn nút cài đặt, thanh tim, thanh coin, nút No Ads (nút trong suốt
       * đè lên): nay là ảnh rời đúng chỗ + cỡ cũ (gear.png, lives-bar.png, coin-bar.png, noads-tile.png — như bản Fuse beads), bấm giữ thì nhỏ lại. */
      const hud = (act, cls, src, name, inner) => '<button class="hm-hud ' + cls + '" data-a="' + act + '" aria-label="' + name + '"><img src="assets/home/' + src + '" alt="" draggable="false">' + (inner || '') + '</button>';
      // v0.9.180 nền = ảnh tranh đính đá (assets/home/desk-paint.jpg) + sao lấp lánh trên hạt đá (homeSparkles)
      el.innerHTML = '<i class="hm-desk"><i class="hm-img">' + this.homeSparkles() + '</i></i>' + hud('settings', 'hm-gear', 'gear.png', 'Settings') + hud('hearts', 'hm-hearts', 'lives-bar.png', 'Lives', '<span id="hm-lives"></span><span id="hm-clock"></span>') +
        hud('coins', 'hm-coinbar', 'coin-bar.png', 'Coins', '<span id="hm-coins"></span>') + hud('noads', 'hm-noads', 'noads-tile.png', 'No Ads') +
        // v0.9.62 nút PLAY: ảnh rời to hơn, nhảy + lấp lánh (css/style.css › .hm-play, .promo)
        '<button class="hm-play promo" data-a="play" aria-label="Play level ' + level + '"><img src="assets/home/play.png" alt="" draggable="false"><b class="hm-lv' + (level >= 1000 ? ' l4' : level >= 100 ? ' l3' : '') + '">' + BR.T('Level {n}', { n: level }) + '</b>' +
        '<i class="shine"></i><i class="tw t1"></i><i class="tw t2"></i><i class="tw t3"></i></button>';
      el.onclick = (e) => {
        const b = e.target.closest('[data-a]');
        if (!b) return;
        BR.Audio.click();
        const act = b.dataset.a;
        if (a[act]) a[act]();
        else if (act === 'coins') this.showCoinShop();
        else if (act === 'noads') this.showNoAds();
        else if (act === 'daily') this.showDaily(); // v0.9.181 Daily Reward (D517)
        else this.toast('This unlocks later', 1800);
      };
      this.homeOn = true;
      el.className = '';
      this.dropTip();
      this.setCoins(BR.Save.data.coins);
      this.refreshLives();
      this.dailyBadge(); // v0.9.181 Daily Reward (D517): ô Daily Reward bên trái (chỉ khi tính năng đã mở) + chấm đỏ
      this.nav();
      BR.Horus.screen('menu');
      this.prepareScreen(el, ['home/desk-paint.jpg']);
      this.collIntro();
    },
    hideHome() {
      this.homeOn = false;
      this.hideCoinShop(true);
      this.hideCollection(true);
      $('home').className = 'hidden';
      this.nav();
    },
    /* Bấm PLAY ở Home → màn chơi. v0.9.174 (người chơi: "chuyển cảnh bị xanh màn thế không ok, bạn dùng hiệu ứng chuyển cảnh mượt hơn dạng powerpoint chuyển màn giữ nguyên cỡ màn (kiểu chuyển màn
     * đen rồi show màn hình chơi, bỏ kiểu thu nhỏ màn như hiện tại)"): mờ qua màn đen như PowerPoint "Fade through black", không phóng / thu khung nào —
     * 1) lớp đen phủ kín màn hình (cả vùng tai thỏ / thanh home / 2 dải bên) đậm dần OUT ms trên Home;
     * 2) đen hẳn: prep() (đóng Home, dựng màn nếu chưa có — dựng lâu thì màn đen giữ lâu hơn chút), rồi lớp đen nhạt dần IN ms lộ màn chơi;
     * 3) done() (vào màn: hướng dẫn, gợi ý, đầu lâu màn Khó — sau khi màn chơi hiện rõ).
     * Lớp đen chặn chạm suốt hiệu ứng; về lại Home giữa chừng (showHome) thì huỷ. Máy bật giảm chuyển động: vào ngay. (css/style.css › .go-fade)
     * (v0.9.172: Home nảy rồi thu nhỏ trên nền xanh đậm, cả màn chơi bung từ nhỏ — người chơi chê) */
    toPlay(prep, done) {
      if (this.toPlayT) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        prep();
        done();
        return;
      }
      const OUT = 280;
      const IN = 360;
      const veil = document.createElement('div');
      veil.className = 'go-fade in';
      document.body.appendChild(veil);
      this.toPlayT = setTimeout(() => {
        prep();
        veil.className = 'go-fade out';
        this.toPlayT = setTimeout(() => {
          this.toPlayEnd();
          done();
        }, IN);
      }, OUT);
    },
    // dọn hiệu ứng PLAY → màn chơi (xong, hoặc về lại Home giữa chừng)
    toPlayEnd() {
      clearTimeout(this.toPlayT);
      this.toPlayT = 0;
      document.querySelectorAll('.go-fade').forEach((v) => v.remove());
    },
    /* v0.9.86 (người chơi: "Tính năng này khi bắt đầu đẩy user ra màn hình home thì giới thiệu luôn"): lần đầu ra màn hình chính (người chơi mới: thắng màn 6 — CONFIG.ftue; người chơi cũ: lần mở game sau)
     * → màn giới thiệu như cơ chế mới (quyển sổ, tia sáng, Tap to Continue) một lần; nút quyển sổ ở thanh dưới nhún nhảy + chấm "!" tới lần đầu mở sổ. Đang có bảng khác mở thì để lần sau. */
    collIntro() {
      const d = BR.Save.data;
      const tab = document.querySelector('#nav [data-tab="coll"]');
      if (tab) this.collBadge(); // (v0.9.180 + còn trang đủ tranh chưa nhận thưởng; trước: chỉ khi chưa mở sổ lần nào)
      // (v0.9.180 đợt 6: giới thiệu sổ lúc về Home sau khi đủ trang 1 — thắng màn 9, CONFIG.ftue; về Home sớm hơn bằng Settings → Quit thì chưa giới thiệu)
      if (BR.CONFIG.brParity || d.collIntro || !this.collComplete(1)) return; // [BR playtest] BR không có bảng giới thiệu sổ
      clearTimeout(this.collIntroT);
      this.collIntroT = setTimeout(() => {
        if (d.collIntro || !this.homeOn || this.shopOn || this.collOn || this.buyEl || !this.overlay.classList.contains('hidden')) return;
        d.collIntro = 1;
        BR.Save.save();
        this.showIntro({ title: 'COLLECTION', sub: 'New feature!', text: 'Every picture you finish goes into your album. Finish levels to fill every page!', img: 'assets/collection/book-big.png' }, () => {});
      }, 450);
    },
    /* Thanh điều hướng dưới đáy (v0.9.58; người chơi duyệt ảnh mẫu: "thanh icon oke rồi"): một thanh chung cho màn hình chính + màn hình mua coin, nằm trên cả hai (index.html #nav, css/style.css › #nav, ảnh assets/nav/ từ tools/build-panels-ui.ps1).
     * Ô đang chọn = màn đang mở: Shop khi màn hình mua coin mở, còn lại Home. Ô đang chọn: icon to lên, nơ cùng màu icon phía sau, nút nổi tím viền trắng, sáng hơn 2 icon bên cạnh (người chơi: "khi bấm vào shop -> mở UI shop + hiệu ứng icon shop
     * to lên thêm nơ ở sau + thêm viền tím trắng nổi lên như button…"); đổi ô có chuyển động (CSS). Thanh ẩn khi cả hai màn đều đóng (đang chơi). */
    nav() {
      const el = $('nav');
      const on = this.shopOn ? 'shop' : this.collOn ? 'coll' : 'home';
      el.classList.toggle('hidden', !this.homeOn && !this.shopOn && !this.collOn);
      // v0.9.160 (người chơi: "dùng thanh icon home, shop, collection (cả icon, hiệu ứng, ect) ở màn hình Home của bên dự án fuse beads bếch sang dự án này dùng"): ô đang chọn (.on) —
      // nút nổi xanh viền trắng trồi lên, quầng sáng, nơ đỏ bung ra sau icon, icon to + nâng lên, nhãn chữ; 2 ô kia icon cỡ thường, tối hơn (css/style.css › .nav-*).
      // (v0.9.154 – v0.9.158: icon rời + huy hiệu vàng mở ra sau icon; v0.9.130 – v0.9.150: đổi ảnh huy hiệu xanh ↔ vàng)
      el.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === on));
      // v0.9.180 sổ mở từ màn chơi (collGame): chỉ hiện Collection ở giữa (css #nav.game)
      el.classList.toggle('game', !!this.collGame && !this.homeOn);
    },

    /* v0.9.86 Bộ sưu tập (người chơi: "tôi muốn làm thêm tính năng Collection ở phần icon khóa ở bảng home… dùng để user vào và xem tất cả những bức tranh đã giải được theo level (tranh chưa giải được thì hiện
     * tối theo bóng và có biểu tượng khóa (tức là chơi done level mới mở)… tôi đã làm sẵn khung UI ở file này, bạn vào thay các ảnh done level, thay text…"; "collection là có nhiều trang nhé, làm thêm cái nút cạnh
     * sách để user lật sang trang khác về sau. Với mình thấy 1 trang nên để 9 tranh thôi"): cuốn sổ trên mặt bàn (assets/collection/ cắt từ ảnh mẫu của người chơi), mỗi trang = một bộ 9 màn liền nhau
     * (bộ N = màn 9N−8 … 9N): dải tên "LEVELS 1 – 9" (đủ 9 tranh: "… COMPLETED!"), thẻ hồng "1st SET" + số tranh đã mở "6/9", 9 tranh khung vàng + nhãn giấy "LEVEL n" — tranh của chính màn đó (Pictures.drawThumb);
     * màn chưa giải: tranh tối như bóng + ổ khoá. Nút lật trang hai bên sổ: từ trang 1 tới trang sau trang có màn đang chơi; trang lật quanh gáy sổ. Mở ở trang có màn vừa giải gần nhất. */
    collDone(n) {
      const d = BR.Save.data;
      const s = d.stats && d.stats['P' + n];
      return n < (d.maxLevel || 1) || !!(s && s.wins > 0);
    },
    collLast() {
      return Math.min(Math.ceil(BR.LEVEL_COUNT / 9), Math.ceil(Math.max(1, BR.Save.data.maxLevel || 1) / 9) + 1);
    },
    collPageEl(p) {
      const n0 = (p - 1) * 9 + 1;
      const n1 = Math.min(BR.LEVEL_COUNT, n0 + 8);
      const ord = (k) => {
        const t = k % 100;
        return k + '<sup>' + (t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][k % 10] || 'th') + '</sup>';
      };
      let done = 0;
      let cards = '';
      for (let n = n0; n <= n1; n++) {
        const open = this.collDone(n);
        if (open) done++;
        // v0.9.92 (người chơi: "các tranh trong collection đã mở thì có hiệu ứng lấp lánh"): tranh đã mở — vệt sáng lướt + 2 sao lấp lánh, lệch nhịp theo thứ tự (--d)
        const sparkle = open ? '<i class="cl-shine"></i><i class="tw t1"></i><i class="tw t2"></i>' : '<img class="cl-lock" src="assets/nav/lock.png" alt="locked" draggable="false">';
        cards += '<div class="cl-card' + (open ? '' : ' lock') + '" data-n="' + n + '" style="--r:' + ((((n * 37) % 9) - 4) * 0.6).toFixed(1) + 'deg;--d:' + (((n - n0) * 0.41) % 2.6).toFixed(2) + 's">' +
          '<div class="cl-frame"><canvas class="cl-pic"></canvas>' + sparkle + '</div><div class="cl-cap"><i class="cl-tape"></i><b>' + BR.T('LEVEL {n}', { n }) + '</b></div></div>';
      }
      const all = n1 - n0 + 1;
      const pg = document.createElement('div');
      pg.className = 'cl-page' + (BR.CONFIG.collReward ? ' rw' : '');
      pg.dataset.page = p;
      pg.innerHTML = '<div class="cl-ribbon"><b>' + BR.T(done === all ? 'LEVELS {a} – {b} COMPLETED!' : 'LEVELS {a} – {b}', { a: n0, b: n1 }) + '</b></div>' + this.collRewardHtml(p, done === all) +
        // (v0.9.88: chữ SET nằm trong ảnh giấy nhớ — assets/collection/note.png; số thứ tự bộ là chữ)
        '<div class="cl-tag' + (p >= 100 ? ' l3' : p >= 10 ? ' l2' : '') + '"><b>' + ord(p) + '</b><span class="sr"> SET</span></div><div class="cl-count">' + done + '/' + all + '</div><div class="cl-grid">' + cards + '</div>';
      pg.querySelectorAll('.cl-card').forEach((c) => {
        const cv = c.querySelector('.cl-pic');
        BR.Pictures.drawThumb(+c.dataset.n, cv);
        // v0.9.92 (người chơi: "Các tranh hình chữ nhật thì sửa lại khung cho khớp với tranh"): khung theo tỉ lệ tranh (phần tranh 334 + 2 × 21 viền, cạnh dài giữ 376) — không còn dải trống 2 bên / trên dưới
        const a = cv.width && cv.height ? cv.width / cv.height : 1;
        if (Math.abs(a - 1) > 0.01) {
          c.style.setProperty('--fw', (42 + 334 * Math.min(1, a)).toFixed(1));
          c.style.setProperty('--fh', (42 + 334 * Math.min(1, 1 / a)).toFixed(1));
        }
      });
      return pg;
    },
    /* v0.9.180 thưởng Collection (người chơi duyệt đề xuất: "Ok duyệt theo bạn đề xuất. Nhớ lấy các asset coin, tim, booster đang dùng trong game"; CONFIG.collReward): mỗi trang đủ tranh →
     * coins coin + infMin phút vô hạn tim, trang thứ boosterEvery, 2·boosterEvery… thêm boosters lượt một booster. Dải quà ngay dưới dải tên bộ: đồng coin (assets/coin.png — đồng xu thanh coin / coin bay),
     * tim ∞ + thời lượng (assets/coinshop/heart.png — như quà các gói), booster (assets/booster-*.png); trang đủ tranh chưa nhận: nút CLAIM (ảnh nút CLAIM bảng thắng assets/win/btn-next.png) nảy + lấp lánh;
     * đã nhận: dải mờ + dấu ✓; chưa đủ tranh: ổ khoá (assets/nav/lock.png — như tranh chưa mở). */
    collReward(p) {
      const C = BR.CONFIG.collReward || {};
      let booster = null;
      if (C.boosterEvery && C.boosters && p % C.boosterEvery === 0) {
        // booster đã mở tới hết trang đó (màn 9p), chọn theo số trang (trông như ngẫu nhiên, trang nào cũng ra đúng một booster — hiện sẵn trên dải quà)
        const U = BR.CONFIG.boosterUnlock;
        const keys = Object.keys(U).filter((k) => U[k] <= p * 9).sort((a, b) => U[a] - U[b]);
        if (keys.length) booster = keys[((p * 2654435761) >>> 0) % keys.length];
      }
      return { coins: C.coins || 0, infMin: C.infMin || 0, booster, n: booster ? C.boosters : 0 };
    },
    collComplete(p) {
      const n0 = (p - 1) * 9 + 1;
      const n1 = Math.min(BR.LEVEL_COUNT, n0 + 8);
      for (let n = n0; n <= n1; n++) if (!this.collDone(n)) return false;
      return n1 >= n0;
    },
    // số trang đủ tranh chưa nhận thưởng (chấm "!" trên nút quyển sổ ở thanh dưới)
    collUnclaimed() {
      if (!BR.CONFIG.collReward) return 0;
      const got = BR.Save.data.collClaim || [];
      let k = 0;
      for (let p = 1; p <= this.collLast(); p++) if (got.indexOf(p) < 0 && this.collComplete(p)) k++;
      return k;
    },
    collBadge() {
      const tab = document.querySelector('#nav [data-tab="coll"]');
      if (tab) tab.classList.toggle('fresh', !BR.Save.data.collSeen || this.collUnclaimed() > 0);
    },
    collRewardHtml(p, full) {
      if (!BR.CONFIG.collReward) return '';
      const r = this.collReward(p);
      const got = (BR.Save.data.collClaim || []).indexOf(p) >= 0;
      const state = got ? 'got' : full ? 'ready' : 'lock';
      const gift = (cls, img, txt) => '<span class="cr-gift ' + cls + '"><img src="' + img + '" alt="" draggable="false">' + txt + '</span>';
      return '<div class="cl-reward ' + state + '" data-page="' + p + '">' + gift('coin', 'assets/coin.png', '<b>' + r.coins + '</b>') +
        gift('inf', 'assets/coinshop/heart.png', '<i>∞</i><b>' + BR.Horus.infText(r.infMin) + '</b>') + (r.booster ? gift('bst', 'assets/booster-' + r.booster + '.png', '<b>x' + r.n + '</b>') : '') +
        (state === 'ready' ? '<button class="cr-claim promo" data-a="claim" aria-label="Claim the reward"><img src="assets/win/btn-next.png" alt="" draggable="false"><i class="shine"></i>' + Packs.tw + '</button>' :
          state === 'got' ? '<i class="cr-got" aria-label="Claimed"></i>' : '<img class="cr-lock" src="assets/nav/lock.png" alt="locked" draggable="false">') + '</div>';
    },
    // nhận thưởng trang p (một lần): cộng quà vào bản lưu, dải quà thành "đã nhận", bảng Congrats (câu riêng, số coin + quà kèm) — coin không bay (sổ không có thanh coin)
    claimColl(p) {
      const d = BR.Save.data;
      d.collClaim = d.collClaim || [];
      if (!BR.CONFIG.collReward || d.collClaim.indexOf(p) >= 0 || !this.collComplete(p)) return false;
      const r = this.collReward(p);
      const from = d.coins;
      d.coins += r.coins;
      BR.Lives.addInf(d, r.infMin, Date.now());
      if (r.booster) d.boosters[r.booster] = (d.boosters[r.booster] || 0) + r.n;
      d.collClaim.push(p);
      BR.Save.save();
      BR.Horus.earn(r.coins, 'collection', 'collection_' + p); // v0.9.180 đợt 8 tracking: placement_detail = trang
      if (r.booster && BR.Track) BR.Track.boosterEarn(r.booster, r.n, 'reward', 'other', 'collection_' + p);
      BR.Horus.log('coll_claim', { page: p, coins: r.coins, inf_min: r.infMin, booster: r.booster || '' });
      $('coll').querySelectorAll('.cl-reward[data-page="' + p + '"]').forEach((x) => (x.outerHTML = this.collRewardHtml(p, true)));
      this.collBadge();
      this.refreshLives();
      this.showPurchase({ name: '', msg: BR.T('Page complete! Enjoy your reward!'), coins: r.coins, from, infMin: r.infMin, one: r.booster, oneN: r.n, noFly: true });
      return true;
    },
    /* v0.9.180 (người chơi: "khi user đạt mốc để mở bộ sưu tập thì khi user bấm claim, hiện 1 màn hình kiểu bạn đã nhận được reward từ bộ sưu tập (cho user 2 lựa chọn là claim later, và claim now,
     * claim later thì next sang level tiếp, claim now thì đẩy sang màn hình bộ sưu tập, lưu ý là khi vào từ màn hình chơi thì tắt thanh home đi chỉ để thanh shop thôi, nhớ chia căn giữa lại). đặt 1 nút
     * mũi tên back ở góc trái bên trên màn hình, để user bấm vào là back về màn hình chơi (nếu user vào collection trực tiếp từ home thì không cần có nút back…)"):
     * thắng màn làm đủ một trang chưa nhận thưởng — mỗi trang hỏi một lần (Save.data.collAsk) — sau khi coin bay vào thanh coin (claimWin): màn nhận thưởng kiểu màn giới thiệu (quyển sổ, tia sáng,
     * dải quà coin / tim ∞ / booster như trên trang sổ). CLAIM LATER → go() (quảng cáo xen giữa nếu tới lượt → màn kế); thưởng vẫn chờ trong sổ (chấm "!"). CLAIM NOW → sổ mở ở trang đó từ màn chơi
     * (collGame: thanh dưới chỉ hiện Collection ở giữa, nút back góc trái trên → go()). */
    collAskPage(n) {
      const p = Math.ceil(n / 9);
      const d = BR.Save.data;
      // (chỉ ở mốc: màn vừa thắng là màn cuối của trang — 9, 18, 27…)
      if (!BR.CONFIG.collReward || p < 1 || n !== Math.min(BR.LEVEL_COUNT, p * 9) || !this.collComplete(p) || (d.collClaim || []).indexOf(p) >= 0 || (d.collAsk || []).indexOf(p) >= 0) return 0;
      return p;
    },
    showCollReward(p, go) {
      const d = BR.Save.data;
      (d.collAsk = d.collAsk || []).push(p);
      BR.Save.save();
      const r = this.collReward(p);
      const gift = (cls, img, txt) => '<span class="cr-gift ' + cls + '"><img src="' + img + '" alt="" draggable="false">' + txt + '</span>';
      const gifts = gift('coin', 'assets/coin.png', '<b>' + r.coins + '</b>') + gift('inf', 'assets/coinshop/heart.png', '<i>∞</i><b>' + BR.Horus.infText(r.infMin) + '</b>') +
        (r.booster ? gift('bst', 'assets/booster-' + r.booster + '.png', '<b>x' + r.n + '</b>') : '');
      let busy = false;
      const leave = (fn) => {
        if (busy) return;
        busy = true;
        this.popOut(() => {
          this.hide();
          fn();
        });
      };
      this.show(
        '<div class="intro cr-ask" role="dialog" aria-label="Collection reward">' +
          '<b class="in-title">' + BR.T('COLLECTION') + '</b><b class="in-sub">' + BR.T('You earned a reward!') + '</b>' +
          '<div class="in-art"><i class="in-rays"></i><i class="in-glow"></i><img class="in-img" src="assets/collection/book-big.png" alt="" draggable="false"><i class="tw t1"></i><i class="tw t2"></i><i class="tw t3"></i><i class="tw t4"></i></div>' +
          '<div class="cl-reward cr-ask-gifts">' + gifts + '</div>' +
          '<div class="cr-ask-btns"><button class="cr-later" data-action="later">' + BR.T('CLAIM LATER') + '</button>' +
          '<button class="cr-now promo" data-action="now"><img src="assets/coinshop/btn-price.png" alt="" draggable="false"><i class="shine"></i>' + Packs.tw + '<b>' + BR.T('CLAIM NOW') + '</b></button></div></div>',
        {
          later: () => leave(go),
          now: () => leave(() => {
            this.collGame = { go };
            this.showCollection(p);
          }),
        }, 'intro-bg'
      );
    },
    // v0.9.180 rời sổ (mở từ màn chơi) — nút back / nút Back Android: đóng sổ (+ shop nếu đang mở), thanh dưới về như cũ, đi tiếp (go: màn kế)
    collExitGame() {
      const g = this.collGame;
      this.collGame = null;
      if (this.shopOn) this.hideCoinShop(true);
      this.hideCollection();
      this.nav();
      if (g && g.go) g.go();
    },
    showCollection(page) {
      const el = $('coll');
      const d = BR.Save.data;
      const p = Math.max(1, Math.min(this.collLast(), page || Math.ceil(Math.max(1, (d.maxLevel || 1) - 1) / 9)));
      this.collPage = p;
      this.collFlipping = false;
      this.collFlipTok = (this.collFlipTok || 0) + 1;
      // (v0.9.92: 2 chiếc kẹp trên trang là ảnh rời — bay xuống bàn lúc lật trang, flipColl)
      // v0.9.172 (người chơi: "xóa luôn cái kẹp xanh này đi"): bỏ kẹp càng cua xanh trên thẻ "happy moments", còn kẹp giấy hồng
      // v0.9.168 (người chơi: "bản build online đang mất 2 mũi tên lật sách"): mũi tên = ảnh <img> trong nút (như ổ khoá, kẹp — vẫn hiện trên máy người chơi), không còn vẽ bằng nền của ::before
      const arrow = '<img src="assets/collection/arrow.png" alt="" draggable="false">';
      el.innerHTML = '<button class="cl-arrow prev" data-a="prev" aria-label="Previous page">' + arrow + '</button><button class="cl-arrow next" data-a="next" aria-label="Next page">' + arrow + '</button>' +
        '<img class="cl-clip pin" src="assets/collection/clip-pin.png" alt="" draggable="false">' +
        // v0.9.180 mở sổ từ màn chơi (Claim now ở màn nhận thưởng — collGame): nút mũi tên back góc trái trên (ảnh người chơi gửi, assets/collection/back.png) → về màn chơi; mở từ Home thì không có
        (this.collGame ? '<button class="cl-ret" data-a="back" aria-label="Back to the game"><img src="assets/collection/back.png" alt="" draggable="false"></button>' : '');
      el.insertBefore(this.collPageEl(p), el.firstChild);
      el.onclick = (e) => {
        const b = e.target.closest('[data-a]');
        if (!b || b.disabled) return;
        if (b.dataset.a === 'back') {
          BR.Audio.click();
          this.collExitGame();
          return;
        }
        // v0.9.180 nút CLAIM thưởng trang (claimColl; đang lật trang thì chờ)
        if (b.dataset.a === 'claim') {
          BR.Audio.click();
          if (!this.collFlipping) this.claimColl(+b.closest('.cl-reward').dataset.page);
          return;
        }
        if (!this.flipColl(b.dataset.a === 'next' ? 1 : -1)) BR.Audio.click(); // (v0.9.88 lật được: tiếng lật giấy thay tiếng bấm)
      };
      this.collOn = true;
      el.className = '';
      this.dropTip();
      this.collArrows();
      if (!d.collSeen) {
        d.collSeen = 1;
        BR.Save.save();
      }
      this.collBadge(); // (v0.9.180 còn trang chưa nhận thưởng: chấm "!" vẫn còn — trước: mở sổ là bỏ chấm)
      this.nav();
      this.prepareScreen(el, ['collection/bg-top.jpg', 'collection/bg-mid.png', 'collection/note.png', 'collection/pill.png']);
    },
    hideCollection() {
      if (!this.collOn) return;
      this.collOn = false;
      this.collFlipTok = (this.collFlipTok || 0) + 1; // (đang lật dở: bỏ bước dọn cuối)
      $('coll').className = 'hidden';
      $('coll').innerHTML = '';
      this.nav();
    },
    collArrows() {
      const el = $('coll');
      el.querySelector('.cl-arrow.prev').disabled = this.collPage <= 1;
      el.querySelector('.cl-arrow.next').disabled = this.collPage >= this.collLast();
    },
    /* Lật trang. v0.9.88 (người chơi: "Anim lúc lật trang sách đang bị lỗi, bạn sửa lại cho thêm hiệu ứng khác lật cả trang sang + sound lật sách như mẫu này"): cả tờ giấy lật qua gáy sổ (3D, css/style.css › .cl-leaf):
     * tới — trang mới nằm dưới, trang đang mở thành mặt trước tờ giấy, lật qua gáy sang trái (mặt sau giấy trơn); lui — trang trước là mặt trước tờ giấy nằm sẵn bên trái, lật về đè lên rồi thành trang đang mở.
     * Bóng tờ giấy đổ lên trang bên dưới (.cl-cast), tiếng lật giấy (Audio.pageFlip). (Trước: trang quay −96° rồi biến mất — lộ mặt trái chữ ngược + khung bóng vuông.) true = đã lật.
     * v0.9.92 (người chơi: "Bạn tạo anim kẹp sách bay xuống bàn để trang sách lật, sau đó bay lại lên kẹp vào trang sách khi dừng lại. Phần trang sách để làm hiệu ứng lật phải lấy hết cả trang…"):
     * 1) 2 chiếc kẹp nhấc khỏi trang bay xuống mặt bàn (.cl-clip.off, CLIP_OFF ms); 2) tờ giấy lật — cả tờ giấy của sổ, gồm lề trên chỗ kẹp + thẻ "happy moments" + lề dưới (.cl-leaf > .cl-front,
     * FLIP ms); 3) kẹp bay về kẹp vào trang (.cl-clip.back, CLIP_BACK ms). Đang lật (cả 3 bước) bấm nút không làm gì. (v0.9.172: còn một kẹp — kẹp giấy hồng) */
    flipColl(dir) {
      const el = $('coll');
      const old = el.querySelector('#coll > .cl-page');
      const p = this.collPage + dir;
      if (!old || this.collFlipping || p < 1 || p > this.collLast()) return false;
      const CLIP_OFF = 300;
      const FLIP = 640;
      const CLIP_BACK = 420;
      this.collFlipping = true;
      this.collPage = p;
      const tok = this.collFlipTok;
      const pg = this.collPageEl(p);
      const clips = [...el.querySelectorAll('.cl-clip')];
      clips.forEach((c) => {
        c.classList.remove('back');
        c.classList.add('off');
      });
      this.collArrows();
      setTimeout(() => {
        if (tok !== this.collFlipTok) return;
        const leaf = document.createElement('div');
        leaf.className = 'cl-leaf ' + (dir > 0 ? 'fwd' : 'back');
        leaf.innerHTML = '<div class="cl-front"></div><i class="cl-back"></i>';
        const front = leaf.firstChild;
        const cast = document.createElement('i');
        cast.className = 'cl-cast ' + (dir > 0 ? 'fwd' : 'back');
        if (dir > 0) {
          el.insertBefore(pg, old); // trang mới nằm dưới
          el.insertBefore(cast, old);
          el.insertBefore(leaf, old);
          front.appendChild(old); // trang đang mở = mặt trước tờ giấy lật đi
        } else {
          el.insertBefore(cast, old.nextSibling);
          el.insertBefore(leaf, cast.nextSibling);
          front.appendChild(pg); // trang trước = mặt trước tờ giấy lật về
        }
        BR.Audio.pageFlip();
        setTimeout(() => {
          if (tok !== this.collFlipTok) return;
          if (dir < 0) {
            el.insertBefore(pg, leaf);
            old.remove();
          }
          leaf.remove();
          cast.remove();
          clips.forEach((c) => {
            c.classList.remove('off');
            c.classList.add('back');
          });
          setTimeout(() => {
            if (tok !== this.collFlipTok) return;
            clips.forEach((c) => c.classList.remove('back'));
            this.collFlipping = false;
          }, CLIP_BACK);
        }, FLIP);
      }, CLIP_OFF);
      return true;
    },

    /* Màn hình mua coin (v0.9.48, người chơi: "thêm UI cho shop… bạn sửa lại một chút cho bảng coin nằm đối xứng nút restore và mái shop"): theo ảnh mẫu 937 × 1678 (assets/coinshop/, tools/build-panels-ui.ps1), --u = 1 điểm ảnh mẫu, nút trong suốt đè đúng chỗ vẽ trong ảnh (css/style.css › #cshop).
     * Mở từ nút shop + dấu + coin ở màn hình chính, dấu + coin trong màn chơi. Tab HOME đóng lại, về đúng chỗ vừa mở (v0.9.58: Shop / Home / ổ khoá là thanh chung nav, không còn vẽ trong ảnh nền). Bấm gói = mua qua store (js/horus.js › buy), giá là chữ thật theo nước người chơi (refreshPrices). Số tim, đồng hồ, số coin là chữ thật. */
    /* v0.9.62 (người chơi: "Bạn giúp mình gen thêm các gói mới, bundle, ect… thêm hiệu ứng lấp lánh + anim nhảy nhảy nút mua ở những gói có giá trị hời"): trên bảng coin là các thẻ bundle (CONFIG.bundles) dựng bằng HTML
     * theo kiểu ảnh mẫu người chơi gửi (đống coin + số coin, 4 booster × số lượt, nút giá xanh, dải góc thẻ), hình lấy từ asset của game (coin của bảng coin, icon booster, nút xanh bảng mua booster).
     * Gói khởi đầu (một lần, có đồng hồ đếm ngược) chỉ hiện khi BR.Horus.starterLeft > 0. Gói hời (promo) nút nhảy + lấp lánh. Cả danh sách cuộn được giữa mái shop và nút Restore (.cs-scroll). */
    /* v0.9.70 (người chơi chọn "Xu + No Ads + Starter"; "phần các gói và xu làm lại theo hàng dọc như này" + ảnh mẫu): danh sách dọc cuộn được giữa mái shop và nút Restore —
     * thẻ gói khởi đầu (.st-card: nhãn "95% OFF" góc trái, đồng hồ ở chỗ dải "One-time!" cũ, đống xu có tia sáng lấp lánh phía sau, ô booster × số lượt, ô vô hạn tim + thời lượng, dải dưới tên gói + nút giá),
     * hàng No Ads, rồi mỗi gói coin một hàng (hình đúng của gói trong ảnh mẫu cũ assets/coinshop/coin-1..6.png, số coin, nút giá). Bỏ bảng coin 3 × 2 (panel.png) và các gói Small / Medium / Large.
     * back (v0.9.70): đóng shop (tab Home, nút Back) thì gọi — vd mở từ bảng mua tim lúc thiếu coin (js/lives.js) để quay lại bảng đó */
    showCoinShop(back) {
      if (!this.shopOn && BR.Track) BR.Track.iapShow({ show_type: 'shop' }); // v0.9.180 đợt 8 tracking (vẽ lại shop không tính là lần hiện mới)
      const el = $('cshop');
      const C = BR.CONFIG;
      const hit = (act, x, y, w, h, r, name, low) => '<button class="hm-hit" data-a="' + act + '" aria-label="' + name + '" style="--x:' + x + ';' + (low ? '--b:' + (1678 - y - h) : '--t:' + y) + ';--w:' + w + ';--h:' + h + ';--r:' + r + '"></button>';
      const starterLeft = BR.Horus.starterLeft(Date.now());
      /* v0.9.96 (người chơi: "1. gói no ads có 2 loại… "Remove Ads"… "No ads pack"… 2. thêm gói Mini Pack, Grand Bundle và gói Venti Bundle… 3. các pack coin lại xếp vào 1 bảng như ban đầu" — mỗi ý "Dùng asset sẵn và sắp xếp như ảnh mẫu này"):
       * dải "Bundles" → gói khởi đầu (khi còn mở) → hàng Remove Ads (huy hiệu ADS + chữ đỏ + nút giá) → thẻ No Ads Pack, Mini Pack, Grand Bundle, Venti Bundle (.bc-card: khung + nền kem có kệ, hình gói + số coin bên trái,
       * quà bên phải — huy hiệu ADS / tim ∞ + thời lượng / 4 booster "xN" —, dải màu dưới: tên gói + nút giá; khung cam / vàng / đỏ như ảnh mẫu) → dải "Coins" + bảng tím 3 × 2 thẻ gói coin (.cc-card).
       * Hình đều là asset sẵn của game: TV "ADS" cắt từ bảng No Ads (assets/coinshop/tv.png, tools/build-panels-ui.ps1 -Only tv) + đống xu coin-1, hình gói coin-<art>, huy hiệu noads/badge.png, tim coinshop/heart.png, icon booster.
       * v0.9.90 nút giá nảy + lấp lánh (.promo): No Ads Pack + 2 gói coin có nhãn Popular / Best Value; đã tắt quảng cáo: nút 2 gói tắt quảng cáo ghi Purchased, đứng yên (css/style.css › .cs-pack.owned) */
      /* v0.9.100 (người chơi: "đổi asset hiển thị phần thưởng coin gói NO ADS… Mini pack… Venti pack trong shop sang asset này (thêm cả tag MUST HAVE trong ảnh)… tất cả các asset trong shop bạn làm sáng
       * (giảm tương phản) thêm lấp lánh effect"): hình gói No Ads Pack / Mini / Venti = ảnh người chơi gửi đã cắt nền (.bc-pic, assets/coinshop/pack-*.png), huy hiệu "MUST HAVE!" góc thẻ (tag: 'must').
       * Mọi hình trong shop sáng lên + giảm tương phản (css/style.css › #cshop --shop-lift); sao lấp lánh quanh hình gói (.bc-art .tw), quanh quà (.bc-gifts), thẻ gói coin, hàng Remove Ads (::before / ::after).
       * v0.9.104: thẻ gói dựng bằng Packs (dùng chung với băng chuyền gói mời của bảng Out of space) */
      /* v0.9.122 (người chơi duyệt đề xuất sửa shop: "làm UI hết như bạn đề xuất đi, nhưng nút restore purchase bạn để lại nút như cũ nhé, nhưng nhét xuống dưới cùng UI để user kéo xuống cuối mới thấy"):
       * dải "Special Offers" + MỘT gói nổi bật (gói khởi đầu khi còn hạn, không thì No Ads Pack khi chưa tắt quảng cáo) → dải "Coins" + bảng 6 gói coin (gói 1,99 thấy ngay màn đầu; nhãn "+N%" =
       * coin mỗi USD hơn gói nhỏ nhất) → dải "Bundles": Mini, Grand (tím), Venti → nút Restore Purchases của ảnh mẫu (cuộn hết mới thấy). Remove Ads = hàng phụ gọn ngay dưới thẻ No Ads Pack ("Remove Ads Only").
       * No Ads Pack không nổi bật (đang có gói khởi đầu) thì đứng đầu Bundles; đã tắt quảng cáo thì xuống cuối Bundles (2 nút ghi Purchased). Không còn gói nổi bật: không có dải Special Offers.
       * (Trước: "Bundles" → gói khởi đầu → Remove Ads → No Ads Pack, Mini, Grand, Venti → "Coins"; nút Restore cố định trên thanh điều hướng.) */
      const card = (b) => Packs.starter(b, 'data-a="bundle" data-id="' + b.id + '"');
      /* v0.9.158 (người chơi: "thay hết UI shop bằng các asset sau … check giá và reward, hình như có gói bị thiếu hình booster … sắp xếp thứ tự cho bảng coins xuống cuối. dựa vào các Ui này
       * tự gen gói remove ads only"): nền shop = ảnh xanh kim cương (assets/coinshop/bg-shop.jpg); thẻ No Ads Pack, Remove Ads, Mini, Grand, Venti + bảng Coins = ảnh người chơi gửi tách nền
       * (tools/theme-panels/mock-art.cs › Shop*, panels.html — No Ads Pack thêm 4 booster ×3 + số 2.000 đúng quà thật, bỏ tim "8" của ảnh; Grand + Remove Ads tự dựng cùng kiểu); dải tiêu đề
       * SPECIAL OFFERS / BUNDLES = dải vàng COINS của ảnh. Giá = chữ store trên vé / trong nút (refreshPrices), nút mua = nút xanh bóng rời (Buy Now / nút giá) nảy + lấp lánh ở gói hời.
       * Thứ tự: Special Offers (gói khởi đầu khi còn hạn, không thì No Ads Pack + Remove Ads) → Bundles → Coins (xuống cuối) → Restore Purchases. Gói khởi đầu giữ thẻ HTML cũ (chưa có ảnh mẫu).
       * SHOP: toạ độ trong ảnh thẻ (điểm ảnh, = tools/theme-panels/mock-art.js): vé giá tick, nút mua buy [x, y, w, h]. Ảnh thẻ có số xu / quà vẽ sẵn — đổi số trong CONFIG thì dựng lại ảnh. */
      // (v0.9.164 thẻ ảnh + toạ độ chuyển sang Packs.SHOP / Packs.shopCard — dùng chung với băng chuyền gói mời dưới Out of space)
      const SHOP = Packs.SHOP; // (gói nào có trong shop: mini / grand / venti)
      const owned = !!BR.Save.data.noAds;
      // (v0.9.164 nhãn 95% OFF trên thẻ No Ads Pack khi chưa mua — CONFIG.failOffer.noAdsOff, như băng chuyền dưới Out of space)
      // (v0.9.180 thẻ gọn theo wireframe A — Packs.pk / Packs.pt / Packs.head; trước: thẻ ảnh shopCard + bảng ảnh coins-board.png)
      // (v0.9.180 sau đó — CONFIG.shopCards 'art': thẻ ảnh cũ dựng lại cỡ wireframe — Packs.wide + bảng ảnh coin Packs.board; 'compact' = thẻ gọn HTML của wireframe A)
      const art = C.shopCards !== 'compact';
      const pack = art ? Packs.wide : Packs.pk;
      const na = pack('noads', { act: 'data-a="noads"', p: 'data-p="noads"', promo: !owned, label: 'Buy the No Ads Pack', extra: owned ? '' : Packs.offTag(C.failOffer.noAdsOff) }) +
        pack('removeads', { act: 'data-a="removeads"', p: 'data-p="removeads"', promo: false, label: 'Buy Remove Ads' });
      // (thẻ ảnh: dấu MUST HAVE! của Venti vẽ sẵn trong ảnh)
      const must = art ? '' : '<img class="pk-seal" src="assets/coinshop/must-have.png" alt="MUST HAVE!" draggable="false">';
      const bundle = (b) => pack(b.id, { act: 'data-a="bundle" data-id="' + b.id + '"', p: 'data-p="bundle" data-id="' + b.id + '"', promo: !!b.promo, label: 'Buy ' + b.title, extra: b.tag === 'must' ? must : '' });
      // bảng Coins: 6 nút giá đè đúng 6 ô nút của ảnh (284 × 106 điểm ảnh); nút gói Popular (3) + Best Value (6) nảy + lấp lánh như trước
      // (v0.9.180 bảng Coins = 6 ô gọn 3 × 2 — gói Popular (3) + Best Value (6) nút nảy + lấp lánh như trước; "+N%" = coin mỗi USD hơn gói nhỏ nhất)
      const P0 = C.coinPacks[0];
      const more = (p) => Math.round((100 * (p.coins / p.usd)) / (P0.coins / P0.usd) - 100);
      const coins = art ? Packs.board() : '<div class="pt-grid" data-id="coins">' + C.coinPacks.map((p, k) => Packs.pt(p, k, k ? more(p) : 0, { 2: 'Popular', 5: 'Best Value' }[k])).join('') + '</div>';
      /* v0.9.180 (người chơi: "thêm UI gói starter pack [ảnh Colorful Starter Pack Game Offer] vào shop"): thẻ 'art' = ảnh thẻ người chơi gửi dựng lại cỡ wireframe 822 × 256 (assets/coinshop/wide-starter.webp
       * — tools/build-shop-cards.py 'starter': bỏ nút X, chữ giờ + nút BUY vẽ sẵn; quà ×1,465, đồng hồ trên nút, dấu BEST DEAL góc phải trên), đồng hồ đếm ngược HH:MM:SS chữ thật trên ô kem
       * (.pa-timer.bd-timer — refreshStarter mỗi giây), nút "BUY $1.99" nảy + lấp lánh. 'compact': thẻ HTML cũ (Packs.starter) */
      /* v0.9.180 đợt 12 (người chơi: "Chỉ cho starter pack vào shop. K đếm ngược nữa"): gói hours: 0 (CONFIG.bundles) — thẻ ở Shop từ lần thắng thứ fromWins tới khi mua, KHÔNG dựng đồng hồ
       * (.bd-timer không có → refreshStarter bỏ qua); ảnh wide-starter.webp dựng lại không còn đồng hồ + ô giờ trên nút BUY (tools/build-shop-cards.py: lớp timer place=False), nút BUY giữa thẻ,
       * dấu BEST DEAL góc phải trên. hours > 0: đồng hồ chữ sống như trước (ảnh phải dựng lại có ô giờ, css .pa-timer theo pill_q). */
      const starterCard = (b) => (art ? pack(b.id, { act: 'data-a="bundle" data-id="' + b.id + '"', p: 'data-p="bundle" data-id="' + b.id + '"', promo: true, label: 'Buy the ' + b.title,
        extra: b.hours > 0 ? '<b class="pa-timer bd-timer"></b>' : '' }) : card(b));
      const starter = C.bundles.filter((b) => b.once && starterLeft > 0).map(starterCard).join('');
      const hero = starter || (owned ? '' : na);
      const bundles = (hero !== na && !owned ? na : '') + C.bundles.filter((b) => !b.once && SHOP[b.id]).map(bundle).join('') + (owned ? na : '');
      // (v0.9.96: shop đang mở mà vẽ lại — vd mua bundle xong, js/horus.js › grant — giữ chỗ đang cuộn; Grand / Venti nằm dưới, trước đây nhảy về đầu danh sách)
      const was = this.shopOn && el.querySelector('.cs-scroll');
      const top = was ? was.scrollTop : 0;
      el.innerHTML = '<div class="cs-scroll"><div class="cs-list">' + (hero ? Packs.head('offers', 'SPECIAL OFFERS') + hero : '') + Packs.head('bundles', 'BUNDLES') + bundles + Packs.head('coins', 'COINS') + coins +
        '<button class="cs-restore" data-a="restore" aria-label="Restore purchases"><img src="assets/coinshop/restore.png" alt="" draggable="false"></button></div></div>' +
        '<span id="cs-lives"></span><span id="cs-clock"></span><span id="cs-coins"></span>' +
        // (v0.9.122 mái thấp đi 64: nút trong suốt đè ⚙ + thanh tim lên 64 — trước 84 / 104)
        hit('settings', 28, 20, 102, 102, 51, 'Settings') + hit('hearts', 332, 40, 234, 68, 34, 'Lives');
      if (top) el.querySelector('.cs-scroll').scrollTop = top;
      el.onclick = (e) => {
        const b = e.target.closest('[data-a]');
        if (!b) return;
        BR.Audio.click();
        const act = b.dataset.a;
        if (act === 'settings') this.h.onMenu();
        else if (act === 'hearts') BR.Lives.open();
        else if (act === 'pack') BR.Horus.buy(C.coinPacks[+b.dataset.k]);
        else if (act === 'bundle') BR.Horus.buy(C.bundles.find((x) => x.id === b.dataset.id));
        else if (act === 'noads' || act === 'removeads') {
          if (!BR.Save.data.noAds) BR.Horus.buy(act === 'noads' ? C.noAds : C.removeAds);
        } else if (act === 'restore') BR.Horus.restore();
        else this.toast('This unlocks later', 1800);
      };
      if (typeof back === 'function') this.shopBack = back;
      else if (!this.shopOn) this.shopBack = null;
      this.shopOn = true;
      el.className = '';
      this.dropTip();
      this.setCoins(BR.Save.data.coins);
      this.refreshLives();
      this.refreshPrices();
      this.nav();
      if (!was) this.prepareScreen(el, ['coinshop/bg-top.jpg', 'coinshop/bg-shop.jpg', 'coinshop/btn-price.png']);
      this.shopSlide(!was); // v0.9.98 vừa mở: thẻ gói trượt từ trái vào; vẽ lại lúc đang mở (vd mua xong) thì đứng yên
    },
    // v0.9.70: shop mở kèm back (vd từ bảng mua tim lúc thiếu coin) → người chơi đóng shop (tab Home, nút Back) thì gọi back; silent = đóng vì đổi màn (vào màn chơi), không gọi
    hideCoinShop(silent) {
      const back = this.shopBack;
      this.shopBack = null;
      this.shopOn = false;
      $('cshop').className = 'hidden';
      this.nav();
      if (back && !silent) back();
    },
    /* v0.9.98 (người chơi: "thêm cho mình một hiệu ứng khi mở shop: bấm icon shop -> UI shop hiện ra -> các gói pack, bundle và coin trượt ngang nhẹ từ trái qua (giống hiệu ứng powerpoint)"):
     * shop vừa mở → khung shop hiện ngay, các thẻ gói (gói khởi đầu, Remove Ads, No Ads Pack, bundle, gói coin) ẩn chờ (.cs-wait) rồi trượt từ ngoài mép trái vào chỗ, chậm dần khi tới (.cs-in, kiểu Fly In của PowerPoint):
     * thẻ đang thấy lần lượt từ trên xuống (sau WAIT, cách nhau STEP); thẻ phải cuộn mới thấy (vd bảng coin) trượt vào lúc cuộn tới lần đầu; 3 thẻ gói coin cùng hàng đi cùng nhau.
     * Dải "Bundles" / "Coins" và nền bảng tím đứng yên. on = false (vẽ lại lúc shop đang mở): thẻ đứng yên. Thẻ tới lượt = đang nằm trong khung cuộn: xét ngay lúc mở + mỗi lần cuộn
     * (không dùng IntersectionObserver: báo trễ theo khung hình, có lúc không báo khi chạy headless). css/style.css › .cs-wait, .cs-in */
    shopSlide(on) {
      const sc = on && $('cshop').querySelector('.cs-scroll');
      if (!sc) return;
      const WAIT = 80; // ms: khung shop hiện trước, thẻ đầu tiên trượt sau
      const STEP = 100; // ms: thẻ sau trượt sau thẻ trước
      // (v0.9.158 thẻ ảnh .sh-card — bảng Coins là một thẻ, trượt vào cả bảng; gói khởi đầu .st-card. Trước: thẻ HTML + 6 thẻ gói coin, 3 thẻ cùng hàng trượt cùng lúc)
      const cards = [...sc.querySelectorAll('.st-card, .sh-card, .pk, .pt-grid, .cboard')]; // (v0.9.180 thẻ gọn / thẻ ảnh .pk + bảng 6 ô coin .pt-grid / bảng ảnh .cboard trượt vào cả bảng)
      cards.forEach((c) => c.classList.add('cs-wait'));
      const reveal = (base) => {
        const box = sc.getBoundingClientRect();
        const visible = [];
        for (const c of cards) {
          if (!c.classList.contains('cs-wait')) continue;
          const r = c.getBoundingClientRect();
          if (r.bottom <= box.top || r.top >= box.bottom) continue;
          visible.push(c);
        }
        // Đọc xong vị trí các thẻ rồi mới ghi style để tránh tính lại layout giữa vòng.
        visible.forEach((c, k) => {
          c.style.animationDelay = base + k * STEP + 'ms';
          c.classList.remove('cs-wait');
          c.classList.add('cs-in');
        });
        if (!sc.querySelector('.cs-wait')) sc.onscroll = null;
      };
      sc.onscroll = () => reveal(0);
      reveal(WAIT);
    },
    // Giá trên 6 gói: giá của store theo nước người chơi, chưa có thì giá trong ảnh mẫu. Giá dài (nhiều chữ số, tiền lẻ) chữ nhỏ lại cho vừa nút. v0.9.56 + nút giá bảng No Ads (đã mua: Purchased)
    refreshPrices() {
      const C = BR.CONFIG;
      // v0.9.158 thẻ ảnh của shop: giá store trên vé (.sh-tick) / trong nút giá (.sh-price) — data-p = gói nào; 2 gói tắt quảng cáo đã mua: "Purchased", nút mua xám, đứng yên
      const noAds = !!BR.Save.data.noAds;
      const itemOf = (p, id, k) => (p === 'noads' ? C.noAds : p === 'removeads' ? C.removeAds : p === 'bundle' ? C.bundles.find((x) => x.id === id) : C.coinPacks[+k]);
      // (v0.9.104 + băng chuyền gói mời dưới bảng Out of space: thẻ No Ads Pack, gói khởi đầu như trong shop — v0.9.164 thẻ ảnh .sh-card của shop)
      const roots = [$('cshop'), this.overlay];
      // (v0.9.180 nút giá của thẻ gói .sh-price.buy: "BUY $9.99" — Packs.SHOP; nút gói coin của bảng Coins giữ chỉ giá)
      roots.forEach((r) => r.querySelectorAll('.sh-tick, .sh-price').forEach((s) => {
        const p = s.dataset.p;
        const buy = s.classList.contains('buy');
        const owned = noAds && (p === 'noads' || p === 'removeads');
        const pr = BR.Horus.price(itemOf(p, s.dataset.id, s.dataset.k));
        s.textContent = owned ? BR.T('Purchased') : buy ? BR.T('BUY {p}', { p: pr }) : pr;
        s.classList.toggle('long', s.textContent.length > (buy && !owned ? 11 : 8));
        UI.fit(s);
      }));
      roots.forEach((r) => r.querySelectorAll('.sh-buy, .pk-buy').forEach((b) => b.classList.toggle('owned', noAds && (b.dataset.a === 'noads' || b.dataset.a === 'removeads'))));
      roots.forEach((r) => r.querySelectorAll('.cs-pack').forEach((b) => {
        const s = b.querySelector('.cs-price');
        const a = b.dataset.a;
        // v0.9.70 hàng No Ads trong shop: giá, đã mua thì Purchased (nút mờ, bấm không mua lại). v0.9.96 2 gói tắt quảng cáo (No Ads Pack, Remove Ads): mua gói nào rồi thì cả 2 nút ghi Purchased
        const owned = (a === 'noads' || a === 'removeads') && !!BR.Save.data.noAds;
        const item = a === 'noads' ? C.noAds : a === 'removeads' ? C.removeAds : a === 'bundle' ? C.bundles.find((x) => x.id === b.dataset.id) : C.coinPacks[+b.dataset.k];
        s.textContent = owned ? BR.T('Purchased') : BR.Horus.price(item);
        b.classList.toggle('owned', owned);
        s.classList.toggle('long', s.textContent.length > 9);
      }));
      // v0.9.62 thẻ bundle + gói lúc thua (v0.9.104 gói khởi đầu ở băng chuyền gói mời: đã mua thì Purchased — trong shop thẻ biến mất)
      roots.forEach((r) => r.querySelectorAll('.bd-buy').forEach((b) => {
        const s = b.querySelector('.bd-price');
        const bd = BR.CONFIG.bundles.find((x) => x.id === b.dataset.id);
        const owned = !!bd.once && !!(BR.Save.data.starter && BR.Save.data.starter.bought);
        s.textContent = owned ? BR.T('Purchased') : BR.Horus.price(bd);
        b.classList.toggle('owned', owned);
        s.classList.toggle('long', s.textContent.length > 9);
      }));
      // v0.9.102 bảng Out of space: giá gói Special Revive Offer
      // (v0.9.180 người chơi: "UI các gói (cả trong shop lẫn offer ở UI fail) … nút Buy là bao gồm cả giá luôn (buy + ...$)": "BUY $1.99")
      const rp = this.overlay.querySelector('.rv-price');
      if (rp) {
        rp.textContent = BR.T('BUY {p}', { p: BR.Horus.price(BR.CONFIG.failOffer) });
        rp.classList.toggle('long', rp.textContent.length > 11);
        UI.fit(rp);
      }
      // v0.9.112 pop-up bán gói (showOffer): giá store của gói. v0.9.160 + bảng No Ads (showNoAds, cùng kiểu pop-up — trước .na-price): đã tắt quảng cáo thì Purchased, nút đứng yên
      const op = this.overlay.querySelector('.of-panel');
      if (op) {
        const s = op.querySelector('.of-price');
        const na = op.dataset.id === 'noads';
        const owned = na && !!BR.Save.data.noAds;
        // (v0.9.180 bảng No Ads Pack: nút giá ghi "BUY $9.99" như thẻ gói trong shop — Mini / Grand / Venti đã có "Buy now!" + giá)
        const pr = BR.Horus.price(na ? C.noAds : C.bundles.find((x) => x.id === op.dataset.id));
        s.textContent = owned ? BR.T('Purchased') : na ? BR.T('BUY {p}', { p: pr }) : pr;
        op.querySelector('.of-buy').classList.toggle('owned', owned);
        s.classList.toggle('long', s.textContent.length > (na && !owned ? 12 : na ? 8 : 9)); // (v0.9.180 "BUY $9.99" vẫn cỡ to trong nút rộng 644)
      }
      this.refreshStarter();
    },
    // v0.9.102 đồng hồ gói Special Revive Offer trên bảng Out of space (mỗi giây): "59m 22s" như ảnh mẫu (v0.9.104 hết khung giờ lúc bảng còn mở: đứng ở 0m 00s — thẻ nằm trong băng chuyền)
    refreshRevive() {
      const t = this.overlay.querySelector('.rv-time');
      if (!t) return;
      if (BR.CONFIG.brParity) { t.style.display = 'none'; return; } // [BR playtest] End Game Offer không có đồng hồ
      const s = Math.ceil(BR.Horus.failOfferLeft(Date.now(), false) / 1000);
      const text = Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's';
      if (t.textContent !== text) t.textContent = text;
    },
    // v0.9.62 đồng hồ gói khởi đầu trong shop (gọi mỗi giây khi shop mở): hết giờ thì thẻ biến mất. v0.9.70 đồng hồ nằm trong khung tròn ở góc thẻ (chỗ dải "One-time!" cũ): chỉ còn giờ:phút:giây
    // (v0.9.104 + thẻ gói khởi đầu ở băng chuyền gói mời của bảng Out of space: hết giờ thì đứng ở 00:00:00)
    // (v0.9.180 đợt 12 gói hours: 0 — "K đếm ngược nữa": không có .bd-timer nên hàm không làm gì; starterLeft = Infinity không bao giờ ra chữ — chặn thêm isFinite cho chắc)
    refreshStarter() {
      for (const root of [$('cshop'), this.overlay]) {
        const t = root.querySelector('.bd-timer');
        if (!t) continue;
        const left = BR.Horus.starterLeft(Date.now());
        if (!isFinite(left)) {
          t.remove();
          continue;
        }
        if (left <= 0 && root !== this.overlay) {
          // (v0.9.122: shop đang mở → vẽ lại, giữ chỗ cuộn: dải Special Offers nhường cho No Ads Pack — hoặc bỏ dải nếu đã tắt quảng cáo)
          if (this.shopOn) this.showCoinShop();
          else {
            const c = t.closest('[data-id]');
            if (c) c.remove();
          }
          continue;
        }
        const s = Math.floor(Math.max(0, left) / 1000);
        const text = String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
        if (t.textContent !== text) t.textContent = text;
      }
    },
    // v0.9.34: số tim + đồng hồ hồi tim trên các màn đang hiện (js/lives.js)
    refreshLives() {
      const n = BR.Lives.count();
      const inf = BR.Lives.infinite(); // v0.9.70 vô hạn tim: ∞ + giờ còn lại thay số tim + đồng hồ hồi tim
      const full = !inf && n >= BR.CONFIG.lives.max;
      const clock = inf ? BR.Lives.infClock() : full ? BR.T('Full') : BR.Lives.clock();
      const num = inf ? '∞' : String(n);
      const put = (el, text) => {
        if (el && el.textContent !== text) el.textContent = text;
      };
      put($('hm-lives'), num);
      put($('hm-clock'), clock);
      if ($('hm-clock')) $('hm-clock').classList.toggle('full', full);
      put($('cs-lives'), num);
      put($('cs-clock'), clock);
      if ($('cs-clock')) $('cs-clock').classList.toggle('full', full);
      for (const id of ['hm-lives', 'cs-lives']) if ($(id)) $(id).classList.toggle('inf', inf);
      const lv = this.overlay.querySelector('.lv-num');
      put(lv, num);
      if (lv) lv.classList.toggle('inf', inf);
      put(this.overlay.querySelector('.lv-clock'), inf ? BR.T('Unlimited lives {t}', { t: clock }) : full ? BR.T('Lives are full') : BR.T('Next life in {t}', { t: clock }));
      if (full) for (const id of ['hm-clock', 'cs-clock']) this.fit($(id)); // (v0.9.180 chữ "Full" dịch ra dài hơn: thu cho vừa thanh tim)
    },

    /* Bảng "TÍNH NĂNG MỚI" (v0.8.5, đầu màn giới thiệu cơ chế — js/tutorial.js): hình cơ chế + một câu giải thích + nút Chơi
     * thử; chơi xong bảng thì hướng dẫn chỉ tiếp trên màn chơi. o = {title, text, art (HTML)}. */
    showFeature(o, onPlay) {
      this.show(
        '<div class="card feature"><div class="ribbon">' + BR.T('NEW FEATURE') + '</div>' +
          '<div class="feat-art">' + o.art + '</div>' +
          '<h2>' + BR.T(o.title) + '</h2><p>' + BR.T(o.text) + '</p>' +
          '<button class="btn big green" data-action="play">' + BR.T('Try It') + '</button></div>',
        { play: onPlay }, 'dim'
      );
    },

    showHelp(back) {
      this.show(
        '<div class="card"><h2>How to Play</h2><ul class="rules">' +
          '<li><b>Drag a cart from the front of a column</b> onto the picture. Open tiles of the same color <b>light up</b> — drop it next to the area you want to reveal. The number on a cart = how many tiles it fills.</li>' +
          '<li>A cart starts filling at the lit tile nearest to where you drop it, then spreads to touching tiles of the same color, <b>only within that area</b>.</li>' +
          '<li>If the area runs out of tiles while the cart still has gems, the leftover <b>follows the path of same-color gems</b> to every empty tile it can reach. Whatever is left <b>goes into a holding slot</b>. Carts in slots don’t leave on their own: <b>drag them onto the picture yourself</b> when their color has an open area. Once the queue is empty, the carts in the slots <b>all go at once</b> to finish up.</li>' +
          '<li>You have up to <b>' + BR.CONFIG.lives.max + ' lives</b>. Failing a level costs 1 life, and a life comes back every ' + BR.CONFIG.lives.regenMin + ' minutes. No lives left: buy one for ' + BR.CONFIG.lives.cost + ' coins or watch an ad.</li>' +
          '<li>At the start only the <b>bottom 2 rows</b> are open. Each filled tile opens the tiles around it — <b>wherever you drop, the picture opens there</b>.</li>' +
          // v0.9.13 (người chơi: "Luật là full 4 ô thì thua. User có thể lựa chọn mua slot thêm hoặc xem ad để mở slot thứ 5")
          '<li>If a color has no open tiles yet, drop its cart into a <b>holding slot</b> to store it. ' + (BR.CONFIG.fullSlotsLose
            ? 'When <b>all your slots are full</b> (a stored cart or leftover gems take the last free slot), <b>you lose</b> — always keep a slot free.</li>'
            : '<b>All slots full plus 1 more cart</b> (leftover or stored) means you lose — once they’re full, keep filling or use a booster.</li>') +
          ((BR.CONFIG.adSlot || {}).count > 0 ? '<li>The <b>last slot is locked</b>: tap it to unlock it for that level — watch an ad or pay ' + BR.CONFIG.continueCost +
            (BR.CONFIG.fullSlotsLose ? ' coins — one more slot before you lose. If your slots fill up first, you can still unlock it to keep playing.</li>'
              : ' coins. If your slots are full and one more cart comes in, it lands on the locked slot: unlock it to keep playing, otherwise you lose.</li>') : '') +
          '<li><b>“?” cart</b>: hides its color and number until it reaches the front row. <b>Chained carts</b>: two carts chained together — drag one and both pour. They stay chained until <b>both are empty</b>: leftover gems in either cart keep both carts in the slots (2 slots).</li>' +
          '<li><b>Ice box</b>: covers the tiles beneath it; every gem you pour (any color counts) lowers its number by 1, and at 0 the box breaks.</li>' +
          '<li><b>Vacuum</b>: pour its color (the color of its body) and it sucks up exactly the gems you just poured; when its number runs out it disappears, leaving 4 gem tiles.</li>' +
          (BR.CONFIG.diagonal ? '<li>Same-color tiles touching at a <b>diagonal corner</b> also count as one area.</li>' : '') +
          '<li>Carts that are <b>lit up</b> can be picked. Tap a cart to see where it can go. Settings ⚙: Fill Speed, Fill Preview.</li>' +
          '<li>Boosters <b>unlock level by level</b>, from left to right (a locked button shows the level that unlocks it). Out of a booster? Tap the <b>+</b> on its button to buy more with coins (+' + BR.CONFIG.coinsPerWin + ' coins for every level you clear).</li>' +
          '</ul><button class="btn green" data-action="back">Got It</button></div>',
        { back }, 'dim'
      );
    },

    /* Chọn màn: 1000 màn chia trang 100 màn; mỗi ô có ảnh tranh, màu bậc độ khó, ✓ nếu đã thắng.
     * Bản thử mở mọi màn (để test); màn đang chơi viền trắng. */
    showLevels(current, stats, onPick, back, page) {
      const total = BR.LEVEL_COUNT;
      const per = 100;
      const pages = Math.ceil(total / per);
      const pg = page == null ? Math.floor((Math.max(1, current) - 1) / per) : page;
      const a = pg * per + 1;
      const b = Math.min(total, a + per - 1);
      let tabs = '';
      for (let p = 0; p < pages; p++) {
        tabs += '<button class="tab' + (p === pg ? ' on' : '') + '" data-action="page" data-arg="' + p + '">' + (p * per + 1) + '–' + Math.min(total, (p + 1) * per) + '</button>';
      }
      let cells = '';
      for (let i = a; i <= b; i++) {
        const D = BR.Difficulty;
        const t = D.tierOf(i);
        const intro = D.introOf(i);
        const st = stats['P' + i];
        const cls = (st && st.wins ? ' done' : '') + (i === current ? ' cur' : '') + ' ' + t.key;
        const badge = t.key === 'super' ? '<i>SIÊU KHÓ</i>' : t.key === 'hard' ? '<i>KHÓ</i>' : intro ? '<i>' + intro.icon + ' MỚI</i>' : '';
        cells += '<button class="lvl' + cls + '" data-action="pick" data-arg="' + i + '" style="--tc:' + t.color + '" title="Màn ' + i + ' · ' + t.name +
          (intro ? ' · giới thiệu ' + intro.name : '') + '">' +
          '<canvas data-thumb="' + i + '"></canvas><span>' + i + '</span>' + badge + '</button>';
      }
      this.show(
        '<div class="card wide levels dev"><h2>Chọn màn <small>' + total + ' màn</small></h2><div class="tabs">' + tabs + '</div>' +
          '<div class="grid thumbs">' + cells + '</div>' +
          '<div class="row"><button class="btn" data-action="back">Quay lại</button><button class="btn purple" data-action="editor">📊 Bảng độ khó</button></div></div>',
        {
          pick: (v) => onPick(+v),
          back,
          page: (v) => this.showLevels(current, stats, onPick, back, +v),
          editor: () => this.h.onEditor && this.h.onEditor(current),
        },
        'dim'
      );
      this.overlay.querySelectorAll('canvas[data-thumb]').forEach((c) => BR.Pictures.drawThumb(+c.dataset.thumb, c));
      // v0.9.20 chỉ cuộn danh sách. (Trước: scrollIntoView cuộn luôn cả #app — overflow: hidden vẫn cuộn được bằng lệnh — khung game kẹt lệch lên ~15 px tới khi tải lại
      // trang, dải đáy lộ ra ngoài lớp tối của mọi popup. Người chơi: "màn đen … chưa bao phủ toàn bộ màn hình (còn thừa 1 ít ở dưới)".)
      const cur = this.overlay.querySelector('.lvl.cur');
      if (cur) {
        const list = cur.parentElement;
        const k = list.getBoundingClientRect().height / list.offsetHeight || 1; // (v0.9.62 bảng đang bung ra từ nhỏ: đổi khoảng đo trên màn hình về cỡ thật)
        list.scrollTop += (cur.getBoundingClientRect().top - list.getBoundingClientRect().top) / k - (list.clientHeight - cur.offsetHeight) / 2;
      }
    },

    /* Màn thắng (v0.9.17, người chơi: "Thay UI màn hình win ở file này, bạn code thêm hiệu ứng pháo hoa nổ giúp mình"): theo ảnh mẫu —
     * "Good Job!", khung tranh (tranh thật của màn), đống coin + số coin thưởng, nút Next Level + nút AD Coins ×3; ảnh cắt từ mẫu
     * (tools/build-panels-ui.ps1, assets/win/), pháo hoa BR.FX.fireworks. Next Level vào thẳng màn sau (v0.9.18, người chơi: "đổi thành
     * nút Next level giúp mình" — mẫu ghi Home). AD Coins: xem quảng cáo (bản thử: màn giả) nhận gấp 3 số coin màn này, một lần; xong bảng
     * hiện lại, nút mờ đi. (Trước: thẻ Level Complete + thống kê + nút Continue.)
     * r.from + r.adDone: bảng hiện lại sau khi nhận thưởng quảng cáo, số coin đếm tiếp từ r.from. */
    /* v0.9.180 thanh "Next Unlock" của bảng thắng (người chơi: "thanh next unlock cũng đưa vào nhé, nhớ dùng skill để cắt asset cho sạch" + ảnh mẫu; trước đó hỏi "thanh next unlock là thanh gì"
     * — thanh tiến trình "còn x level nữa mở thứ mới" của video màn thắng tham khảo): mốc = màn mở booster mới (CONFIG.boosterUnlock) hoặc cơ chế mới (Difficulty.unlock — màn giới thiệu);
     * đoạn = từ mốc trước (màn 1 nếu chưa có) tới mốc kế: thắng màn n → đã qua n − from + 1 / to − from màn (đầy = màn kế mở thứ mới). Qua mốc cuối: không có thanh (null) */
    nextUnlock(n) {
      if (BR.CONFIG.brParity) return null; // [BR playtest] BR không có thanh Next Unlock
      const at = [];
      // v0.9.180 đợt 8 (người chơi: "các thanh next unlock này, chỉ làm cho mechanic ở dưới và trên tranh thôi, không làm cho booster"): chỉ mốc cơ chế mới, bỏ mốc booster
      const bu = {};
      const mu = (BR.Difficulty && BR.Difficulty.unlock()) || {};
      for (const k in mu) at.push(mu[k]);
      const ms = at.filter((x) => x > 1).sort((a, b) => a - b);
      const to = ms.find((x) => x > n);
      if (!n || !to) return null;
      let from = ms.filter((x) => x <= n).pop() || 1;
      // v0.9.180 đợt 10 (CONFIG.nextUnlockWin): đoạn dài từ màn 21 trở đi chỉ hiện `last` màn cuối trước mốc kế, đếm trên `last` màn đó (41–50, 56–65, 71–80); sớm hơn → không có thanh
      const nw = BR.CONFIG.nextUnlockWin || {};
      if (nw.last > 0 && from >= (nw.from || 0) && to - from > nw.last) {
        if (n < to - nw.last) return null;
        from = to - nw.last;
      }
      /* v0.9.180 đợt 8 (người chơi: "cần phải đổi hình mechanic unlock sắp tới chứ (ví dụ sắp mở mechanic xe xích thì bóng đen phải là 2 xe đang bị xích + 1 đống dấu hỏi chấm)… đen và phẳng hẳn"):
       * key = thứ mở ở mốc kế (booster hoặc cơ chế) → ảnh bóng đen assets/win/unlock/<key>.png (tools/build-unlock-icons.py, cùng khung 316 × 350 như next-cart.png cũ) */
      let key = null;
      for (const k in mu) if (mu[k] === to) key = k;
      for (const k in bu) if (bu[k] === to) key = k;
      return { from, to, key, total: to - from, done: Math.min(to - from, n - from + 1) };
    },
    showWin(r, onNext) {
      const A = 'assets/win/';
      const img = (name) => '<img src="' + A + name + '.png" alt="" draggable="false">';
      /* v0.9.180 (người chơi gửi video màn thắng: "thêm giúp mình phần anim xu bay vào thanh xu khi user bấm claim ( hoặc sau khi user bấm nút xem ad và xem ad xong) như trên video"):
       * coin đã vào bản lưu lúc thắng (Game.onWin — luật v0.9.46) nhưng thanh coin giữ số trước khi thắng (coinHold) tới khi coin từ bảng bay vào; thanh coin nổi trên lớp tối (#coins.win-lit —
       * đích nhìn rõ như video). CLAIM → coin bay (claimWin) → bảng mờ → màn kế (v0.9.181 đợt monet D550: quảng cáo xen giữa nay hiện lúc hết hiệu ứng bảng thắng — Horus.winInter); xem quảng cáo ×3 xong → bảng đếm tới ×3 rồi tự bay + sang màn (như video). */
      // v0.9.60 → đợt monet D550: afterWin = xin quyền thông báo (một lần) rồi vào màn kế (quảng cáo xen giữa đã chuyển lên lúc hết hiệu ứng). v0.9.68: vừa thắng lần đầu màn cuối của đoạn người chơi mới (BR.Ftue) → về Home, không vào màn kế
      const goWin = () => BR.Horus.afterWin(!!r.adDone, BR.Ftue && BR.Ftue.takeHome(BR.Game.levelNo) ? () => BR.Game.onHome() : onNext);
      // v0.9.181 đợt 15 (D520): bảng thắng vừa nhận xong (coin đã bay vào thanh) = chỗ mời Rate Us duy nhất — tới lượt (js/offers.js › rateWin) thì mời trước, đóng bảng mời mới đi tiếp như cũ (goWin)
      // v0.9.181 đợt monet (D550): rời bảng mà chưa kiểm quảng cáo xen giữa (bấm CLAIM trước khi hết hiệu ứng) → kiểm đúng một lần ở đây (js/horus.js › winLeave); lần thắng đã có quảng cáo xen giữa → không mời Rate Us
      const go = () => BR.Horus.winLeave((had) => {
        if (had || !(BR.Offers && BR.Offers.rateWin && BR.Offers.rateWin(goWin, !!r.adDone))) goWin();
      });
      this.winClaim = false;
      this.winHold = true;
      /* v0.9.180 đợt 9 (người chơi: "level 1,2 user chơi xong hiện UI win rồi auto chuyển sang level tiếp luôn (UI win ở level 1,2 thì ẩn 2 nút claim và coin), bắt đầu đến level 3 mới về UI win bình thường"):
       * màn ≤ CONFIG.winAuto.upTo → bảng như thường nhưng không có 2 nút, CONFIG.winAuto.delay giây sau thì tự nhận (claimWin — đúng đường bấm CLAIM). Back = nhận ngay (UI.back → winAuto). */
      const wa = BR.CONFIG.winAuto || {};
      const autoWin = !r.adDone && (BR.Game.levelNo || 0) >= 1 && (BR.Game.levelNo || 0) <= (wa.upTo || 0);
      this.winAuto = autoWin ? () => this.claimWin(go) : null;
      /* v0.9.181 đợt monet (D551, sheet "[Crystal] Kịch bản Monet" › Reward › Win Screen: "x2 coin khi win · Level số 4 bắt đầu có x2 coin · Reward ads hiện không giới hạn số lần xem"):
       * nút COINS (xem quảng cáo) chỉ có từ màn CONFIG.winAd.from (4) và không ở màn tự nhận; màn chưa tới mốc (hôm nay màn 3) → một nút CLAIM giữa bảng (.win-panel.solo). Xem xong nhận thêm
       * coin thắng × (mult − 1) → bảng đếm tới coin thắng × mult (×2: 40 → 80, Khó 60 → 120, Siêu khó 100 → 200; trước ×3). Mã chỗ đặt giữ 'win_coins_x3' (dữ liệu liền mạch).
       * (xem xong vẽ lại bảng với r.adDone: nút vẫn hiện, mờ — adBtn tính theo màn nên không đổi) */
      const wad = BR.CONFIG.winAd || {};
      const adMult = +wad.mult || 2;
      const adExtra = Math.max(0, Math.round(r.coins * (adMult - 1)));
      const adBtn = !autoWin && (BR.Game.levelNo || 0) >= (+wad.from || 0) && (adExtra > 0 || !!r.adDone);
      this.coinHold = Math.max(0, BR.Save.data.coins - r.coins);
      this.setCoins(this.coinHold);
      $('coins').classList.add('win-lit');
      /* v0.9.180 thanh Next Unlock (nextUnlock) giữa số coin và 2 nút — ảnh người chơi gửi cắt sạch (assets/win/next-label / next-bar / next-fill / next-cart.png — số đo ../review-v0.9.180/next-unlock/spec.json),
       * số "x/N" chữ thật; thanh xanh dài ra từ phần cũ tới phần mới sau khi bảng hiện (css nu-grow; xem quảng cáo ×3 xong vẽ lại thì đứng yên); đầy: xe "?" nảy. Khung thấp (16 : 9) tranh nhỏ lại chút cho vừa */
      const nu = this.nextUnlock(BR.Game.levelNo || 0);
      const nuP1 = nu ? nu.done / nu.total : 0;
      const nuP0 = nu && !r.adDone ? (nu.done - 1) / nu.total : nuP1;
      const nuHtml = nu ? '<div class="win-next' + (nu.done >= nu.total ? ' full' : '') + '" style="--p0:' + nuP0.toFixed(4) + ';--p1:' + nuP1.toFixed(4) + ';--o0:' + (nuP0 > 0 ? 1 : 0) + '">' +
        '<img class="nu-label" src="' + A + 'next-label.png" alt="Next Unlock:" draggable="false"><img class="nu-bar" src="' + A + 'next-bar.png" alt="" draggable="false"><i class="nu-fill"></i>' +
        '<b class="nu-num">' + nu.done + '/' + nu.total + '</b><img class="nu-cart' + (nu.key && nu.key !== 'mystery' ? ' nu-wide' : '') + '" src="' + A + (nu.key ? 'unlock/' + nu.key : 'next-cart') + '.png" alt="" draggable="false"></div>' : ''; // v0.9.180 đợt 9: 5 ảnh khung rộng 465 (css .nu-wide), xe "?" giữ khung 316; đợt 10 (D501): băng = rương pha lê người chơi gửi (bỏ số), máy hút = ảnh nghiêng của người chơi, xích / kệ / khoá = model trong game góc chéo thấy thân, không số
      this.show(
        '<canvas class="win-fw"></canvas><div class="win-panel' + (nu ? ' nu' : '') + (autoWin ? ' auto' : '') + (autoWin || adBtn ? '' : ' solo') + '"><i class="win-glow"></i><h2 class="sr">Level Complete! Good Job!</h2>' +
          '<div class="win-title">' + img('good-job') + '</div>' +
          '<div class="win-frame"><div class="in"><canvas class="win-pic"></canvas></div><i class="win-star s1"></i><i class="win-star s2"></i><i class="win-star s3"></i></div>' +
          '<div class="win-coins">' + img('coins') + '<span class="win-num"></span></div>' + nuHtml +
          // (v0.9.180 người chơi: "UI win đổi chữ next level thành chữ "CLAIM", nút xem ads cũng viết hoa hết chữ coins lên": ảnh nút CLAIM / COINS — tools/theme-panels/panels.html; bấm CLAIM vẫn vào màn kế)
          /* v0.9.181 đợt 15 (D521; người chơi: "bảng thắng màn đầu ẩn CLAIM thì thêm nút CONTINUE ở giữa (asset nút có sẵn)"): màn tự nhận có một nút CONTINUE giữa bảng — mặt nút xanh viền vàng
           * không chữ assets/coinshop/btn-price.png (như nút CLAIM NOW / Daily Free), chữ "CONTINUE" là HTML (BR.T). Bấm = đúng đường tự nhận (this.winAuto → claimWin: coin bay → màn kế); hẹn giờ
           * tự nhận giữ nguyên. Nhận đúng 1 lần: claimWin xoá this.winAuto ngay khi nhận nên bấm / hẹn giờ / Back tới sau đều không làm gì; nút khoá lúc đang nhận (.claiming .win-btn). */
          (autoWin ? '<div class="win-btns"><button class="win-btn win-go" data-action="cont"><img src="assets/coinshop/btn-price.png" alt="" draggable="false"><b>' + BR.T('CONTINUE') + '</b></button></div></div>' : // (đợt 9: màn tự nhận — không có 2 nút CLAIM / COINS ×3)
          '<div class="win-btns"><button class="win-btn next" data-action="next" aria-label="Claim">' + img('btn-next') + '</button>' +
          // (đợt monet D551: nút COINS chỉ khi adBtn; nhãn đọc "x2" theo CONFIG.winAd.mult — khớp nhãn vẽ trong assets/win/btn-ad.png)
          (adBtn ? '<button class="win-btn ad" data-action="ad" aria-label="Watch an ad: coins x' + adMult + '"' + (r.adDone ? ' disabled' : '') + '>' + img('btn-ad') + '</button>' : '') + '</div></div>'),
        {
          next: () => this.claimWin(go),
          cont: () => { if (this.winAuto) this.winAuto(); }, // v0.9.181 đợt 15 (D521): CONTINUE = tự nhận ngay (winAuto đã null thì đã nhận rồi)
          ad: () => BR.AdSlot.watch('win_coins_x3', () => {
            BR.Save.data.coins += adExtra; // (đợt monet D551: thêm coin thắng × (mult − 1) — ×2: thêm đúng một lần coin thắng; trước thêm 2 lần = ×3)
            BR.Horus.earn(adExtra, 'ad');
            BR.Save.save();
            BR.Game.refreshHud();
            this.showWin(Object.assign({}, r, { coins: r.coins + adExtra, from: r.coins, adDone: true }), onNext);
          }, adExtra),
        }, 'win-bg'
      );
      if (!r.adDone && adBtn) BR.Horus.offer('win_coins_x3'); // (đợt 9: màn tự nhận không mời xem quảng cáo; đợt monet D551: chỉ ghi lời mời khi nút COINS có trên bảng)
      // v0.9.181 đợt monet (D550; chủ dự án: "Hết hiệu ứng là hiện"): hết hiệu ứng bảng thắng (CONFIG.ads.interAfterFx giây) → kiểm quảng cáo xen giữa một lần cho lần thắng này (js/horus.js › winInter);
      // đóng bảng No Ads tự mở sau quảng cáo → vẽ lại bảng thắng (r.back: không kiểm lại, số coin đứng yên)
      BR.Horus.winInter(r, () => this.showWin(Object.assign({}, r, { back: true, from: r.coins }), onNext));
      if (autoWin) {
        const panel = this.overlay.querySelector('.win-panel');
        BR.Tween.wait(wa.delay != null ? wa.delay : 2.4).then(() => {
          // (màn đã thắng vẫn là màn hiện tại — công cụ / tự kiểm tra có thể đã vào màn khác trong lúc chờ: không tự nhảy màn)
          if (panel.isConnected && this.winAuto && BR.Game.state && BR.Game.state.status !== 'playing') this.winAuto();
        });
      }
      this.drawWinPicture(this.overlay.querySelector('.win-pic'));
      this.countCoins(r.coins, r.from || 0);
      // (v0.9.180 quả pháo đầu bắn sau 0,35 s → nổ ~0,9–1,1 s sau khi bảng hiện, sau cú nặng của tiếng thắng — như video; tiếng nổ cắt từ video, Audio.fireworkBurst)
      // v0.9.180 (người chơi duyệt mockup review-v0.9.180/win-title-motion.mp4: "ok phần chữ good job đưa vào đi"): chữ GOOD JOB! đập vào từ to (css win-title-in) và giật +15 % đúng lúc quả pháo đầu nổ
      const title = this.overlay.querySelector('.win-title');
      BR.FX.fireworks(this.overlay.querySelector('.win-fw'), null, 0.35, (k) => {
        if (!k && title && title.isConnected) title.classList.add('punch');
      });
      // xem quảng cáo ×3 xong: đếm xong (+0,3 s) thì tự nhận — coin bay vào thanh rồi sang màn
      if (r.adDone) {
        const panel = this.overlay.querySelector('.win-panel');
        BR.Tween.wait(0.35 + Math.min(r.coins - (r.from || 0), 12) * 0.06 + 0.3).then(() => {
          if (panel.isConnected) this.claimWin(go);
        });
      }
    },
    // v0.9.180 nhận thưởng màn thắng: khoá 2 nút, đống coin của bảng thu lại, coin bay vào thanh coin (winFly), xong bảng mờ đi (0,15 s) rồi go() — tổng ~2,6 s như video tham khảo
    claimWin(go) {
      const panel = this.overlay.querySelector('.win-panel');
      const pile = panel && panel.querySelector('.win-coins > img');
      if (this.winClaim || !pile) return;
      this.winClaim = true;
      this.winAuto = null; // (đợt 9: đã nhận — Back / hẹn giờ không gọi lại)
      panel.classList.add('claiming');
      this.winFly(pile.getBoundingClientRect(), () => {
        panel.classList.add('out');
        BR.Tween.wait(0.16).then(() => {
          this.winClaim = false;
          this.winHold = false;
          $('coins').classList.remove('win-lit');
          // v0.9.180 màn vừa thắng làm đủ một trang sổ chưa nhận thưởng → màn nhận thưởng bộ sưu tập (Claim later / Claim now) trước khi đi tiếp
          // (đợt 6: người chơi mới thắng màn CONFIG.ftue.homeAfter — 9, đủ trang 1 — thì về Home giới thiệu sổ (collIntro), không hiện màn nhận thưởng)
          const pg = this.collAskPage(BR.Game.levelNo || 0);
          if (pg && !(BR.Ftue && BR.Ftue.willTakeHome && BR.Ftue.willTakeHome(BR.Game.levelNo))) this.showCollReward(pg, go);
          else go();
        });
      });
    },
    /* Coin bay của bảng thắng (v0.9.180 — đo trên video tham khảo, ../review-v0.9.180/win-video/analysis.md mục 6; khác flyCoins của bảng mua: bay vòng ngẫu nhiên):
     * 0,30 s: cụm 12 đồng xu (assets/coin.png, 0,10 bề ngang) bung ra quanh đống coin, xoay lật trong quầng vàng + sao lấp lánh; 0,80 s: từng đồng rời cụm cách nhau 40 ms, bay 0,20 s nhanh dần
     * gần như thẳng vào đồng coin của thanh coin, nhỏ dần bằng icon; mỗi đồng tới: số trên thanh đếm lên, thanh sáng dần; đồng đầu tiếng tràng coin, đồng cuối "ching" + thanh toả tia sáng;
     * 1,0 s sau đồng cuối thì xong (done). Chạy theo đồng hồ game (Tween) — tự kiểm tra tua nhanh được. */
    winFly(src, done) {
      const app = $('app');
      const A = app.getBoundingClientRect();
      const t = this.coinTarget(A);
      const d = BR.Save.data;
      const from = this.coinHold != null ? this.coinHold : d.coins;
      const to = d.coins;
      const W = A.width;
      const n = 12;
      const size = W * 0.1;
      const sx = src.left - A.left + src.width / 2;
      const sy = src.top - A.top + src.height / 2;
      const bar = $('coins');
      const extra = [];
      const add = (el) => {
        app.appendChild(el);
        extra.push(el);
        return el;
      };
      const put = (el, x, y, k) => {
        el.style.transform = 'translate(' + (x - size / 2).toFixed(1) + 'px,' + (y - size / 2).toFixed(1) + 'px) scale(' + k.toFixed(3) + ')';
      };
      this.flying = true;
      const glow = add(document.createElement('i'));
      glow.className = 'fly-glow';
      glow.style.left = sx + 'px';
      glow.style.top = sy + 'px';
      for (let k = 0; k < 5; k++) {
        const st = add(document.createElement('i'));
        st.className = 'win-star fly-star';
        st.style.left = sx + (Math.random() - 0.5) * 0.3 * W + 'px';
        st.style.top = sy + (Math.random() - 0.5) * 0.18 * W + 'px';
        st.style.animationDelay = (k * 0.17).toFixed(2) + 's';
      }
      const coins = [];
      for (let i = 0; i < n; i++) {
        const w = document.createElement('div');
        w.className = 'fly-coin spin';
        w.style.width = w.style.height = size + 'px';
        w.innerHTML = '<img src="assets/coin.png" alt="" draggable="false" style="animation-delay:-' + (Math.random() * 0.8).toFixed(2) + 's">';
        const c = { w, x: sx + (Math.random() - 0.5) * 0.12 * W, y: sy + (Math.random() - 0.5) * 0.08 * W };
        put(w, c.x, c.y, 0);
        app.appendChild(w);
        coins.push(c);
      }
      let landed = 0;
      BR.Tween.wait(0.3).then(() => {
        glow.classList.add('on');
        coins.forEach((c, i) => BR.Tween.wait(i * 0.012).then(() => BR.Tween.run(0.18, (e) => put(c.w, c.x, c.y, e), BR.util.ease.outBack)));
      });
      BR.Tween.wait(0.8).then(() => {
        glow.classList.add('off');
        coins.forEach((c, i) => {
          // (điểm uốn = trung điểm lệch nhẹ: đường gần thẳng như video)
          const mx = (c.x + t.x) / 2 + (Math.random() - 0.5) * 0.08 * W;
          const my = (c.y + t.y) / 2 + (Math.random() - 0.5) * 0.08 * W;
          BR.Tween.wait(i * 0.04)
            .then(() => BR.Tween.run(0.2, (e) => {
              const u = 1 - e;
              put(c.w, u * u * c.x + 2 * u * e * mx + e * e * t.x, u * u * c.y + 2 * u * e * my + e * e * t.y, 1 - 0.4 * e);
            }, (k) => k * k))
            .then(() => {
              c.w.remove();
              landed++;
              this.coinHold = from + Math.round(((to - from) * landed) / n);
              this.setCoins(this.coinHold);
              bar.style.filter = 'brightness(' + (1 + (0.7 * landed) / n).toFixed(2) + ') drop-shadow(0 0 ' + ((0.018 * W * landed) / n).toFixed(1) + 'px rgba(255, 214, 80, 0.9))';
              if (landed === 1) BR.Audio.coinTick(1);
              if (landed < n) return;
              BR.Audio.coinTotal();
              this.coinHold = null;
              this.setCoins(d.coins);
              for (let k = 0; k < 10; k++) {
                const ray = add(document.createElement('i'));
                ray.className = 'coin-ray';
                ray.style.left = t.x + 'px';
                ray.style.top = t.y + 'px';
                ray.style.setProperty('--a', k * 36 + 'deg');
              }
              BR.Tween.wait(0.45).then(() => (bar.style.filter = ''));
              BR.Tween.wait(1.0).then(() => {
                extra.forEach((el) => el.remove());
                this.flying = false;
                if (done) done();
              });
            });
        });
      });
    },

    // Tranh màn vừa thắng trong khung. v0.9.26 (người chơi: "Ảnh finish ở UI win đang là tranh pixel… Bạn chuyển lại thành texture gem"): mỗi ô một viên gem như trên tranh (Render.gemSprite), nền ô như khung tranh
    drawWinPicture(c) {
      const st = BR.Game.state;
      if (!c || !st) return;
      const b = st.board;
      const pal = st.layout.palette;
      const s = Math.max(12, Math.round(960 / Math.max(b.W, b.H)));
      c.width = b.W * s;
      c.height = b.H * s;
      const g = c.getContext('2d');
      g.fillStyle = BR.CONFIG.look.panel;
      g.fillRect(0, 0, c.width, c.height);
      const gems = pal.map((h) => BR.Render.gemSprite(h, s));
      for (let i = 0; i < b.N; i++) {
        const x = (i % b.W) * s;
        const y = (b.H - 1 - ((i / b.W) | 0)) * s; // hàng 0 của bảng nằm dưới cùng tranh (Render.cellWorld)
        const k = b.colors[i];
        if (gems[k]) g.drawImage(gems[k], x, y);
        else {
          g.fillStyle = pal[k];
          g.fillRect(x, y, s, s);
        }
      }
    },

    // Số coin ảnh chữ số (assets/win/digits.png — cùng font mọi máy): đếm from → n (tối đa 12 nhịp, mỗi nhịp một tiếng "tinh"), đếm xong thì "ching".
    countCoins(n, from) {
      const el = this.overlay.querySelector('.win-num');
      if (!el) return;
      const put = (v) => {
        el.dataset.n = v;
        el.innerHTML = String(v).split('').map((d) => '<i style="--d:' + d + '"></i>').join('');
      };
      put(from);
      if (n <= from) return;
      const steps = Math.min(n - from, 12);
      let k = 0;
      const tick = () => {
        if (!el.isConnected) return;
        k++;
        put(from + Math.round(((n - from) * k) / steps));
        if (k < steps) {
          BR.Audio.coinTick(k);
          setTimeout(tick, 60);
        } else BR.Audio.coinTotal();
      };
      setTimeout(tick, 350);
    },

    /* v0.9.82 bảng mua thành công (người chơi gửi ảnh mẫu "Congrats! Colorful Coin Reward Popup": "thêm UI mua thành công gói, coin này vào. thêm hiệu ứng pháo hoa nổ bùm bùm. số và chữ bạn đổi theo từng phần gói,
     * coiin có trong shop. nhân vật gem đang nhảy bạn code cho nó chuyển động nhảy lên nhảy xuống chậm như gif"; "thêm nữa là sau UI mua thành công thì có hiệu ứng coin nhảy vào thanh coin và cộng thêm số"):
     * mọi đơn giao xong (js/horus.js › grant: gói coin, No Ads, gói khởi đầu, gói lúc thua, đơn thử Dev Settings) → lớp riêng trên cùng (bảng đang mở bên dưới giữ nguyên): ảnh bảng (assets/congrats/, tools/build-panels-ui.ps1 -Only congrats),
     * câu "Your purchase of <tên gói> was successful!", số coin chữ vàng (goldNumber) + đồng xu, hàng quà kèm (No Ads, +1 ô, 4 booster ×N, vô hạn tim) nếu có, nhân vật gem nhảy lên nhảy xuống chậm (CSS pc-hop),
     * pháo hoa nổ quanh bảng (FX.fireworks, tiếng pháo vút + nổ). AWESOME! (v0.9.84: nút duy nhất; nút Back Android làm như AWESOME!) → bảng thu lại, coin bay từ đồng xu vào thanh coin đang hiện, số trên thanh đếm lên theo từng đồng (flyCoins).
     * p = { name, coins, from (coin trước khi giao), boosters, infMin, noAds, slot }. Đơn tới lúc bảng còn mở: xếp hàng, hiện sau. */
    showPurchase(p) {
      if (this.buyEl || this.flying) {
        (this.buyQ = this.buyQ || []).push(p);
        return;
      }
      const C = BR.CONFIG;
      if (this.coinHold == null) this.coinHold = p.from;
      this.setCoins(this.coinHold);
      const keys = Object.keys(C.boosterUnlock).sort((a, b) => C.boosterUnlock[a] - C.boosterUnlock[b]);
      const extra = [];
      if (p.noAds) extra.push('<img class="pc-ads" src="assets/noads/badge.png" alt="No Ads" draggable="false">');
      if (p.slot) extra.push('<img class="pc-slot" src="assets/intro/slot1.png" alt="+1 slot" draggable="false">');
      if (p.boosters) for (const k of keys) extra.push('<span class="bx"><img src="assets/booster-' + k + '.png" alt="" draggable="false"><b>x' + p.boosters + '</b></span>');
      // (v0.9.180 thưởng Collection: một booster — p.one = booster nào, p.oneN lượt)
      if (p.one) extra.push('<span class="bx"><img src="assets/booster-' + p.one + '.png" alt="" draggable="false"><b>x' + p.oneN + '</b></span>');
      if (p.infMin) extra.push('<span class="pc-inf"><img src="assets/coinshop/heart.png" alt="" draggable="false"><b>∞</b><small>' + BR.Horus.infText(p.infMin) + '</small></span>');
      const num = '+' + p.coins.toLocaleString('en-US');
      const gold = this.goldNumber(num);
      const el = document.createElement('div');
      el.id = 'buy-ok';
      el.className = 'overlay buy-bg';
      // (v0.9.96 gói Remove Ads không có coin: ẩn dòng số coin, huy hiệu No Ads to lên đứng vào chỗ dòng số — .nocoin; đồng xu vẫn giữ chỗ cho closePurchase, flyCoins bỏ qua khi 0 coin)
      const nocoin = !(p.coins > 0);
      // (v0.9.180 p.msg = câu riêng đã dịch — thưởng Collection; không có: câu mua thành công)
      el.innerHTML = '<div class="pc-panel' + (nocoin ? ' nocoin' : extra.length ? ' extra' : '') + '" role="dialog" aria-label="' + (p.msg ? 'Congrats!' : 'Congrats! Purchase successful') + '">' +
        '<img class="pc-art" src="assets/congrats/panel.png" alt="" draggable="false"><h2 class="sr">Congrats!</h2>' +
        '<p class="pc-msg">' + (p.msg || BR.T('Your purchase of {name} was successful!', { name: buyName(p.name) })) + '</p>' +
        '<div class="pc-amt"><img class="pc-num" src="' + gold.url + '" alt="' + num + '" draggable="false" style="--w:' + gold.w + ';--h:' + gold.h + '">' +
        '<img class="pc-coin" src="assets/congrats/coin.png" alt="coins" draggable="false"></div>' +
        (extra.length ? '<div class="pc-extra">' + extra.join('') + '</div>' : '') +
        '<div class="pc-gem"><img src="assets/congrats/gem.png" alt="" draggable="false"></div>' +
        // (v0.9.84, người chơi: "UI mua thành công chỉ cần nút awesome thôi, bỏ dấu X đi": chỉ còn AWESOME!; nút X xoá khỏi ảnh bảng — tools/build-panels-ui.ps1 › BuildCongrats)
        '<button class="pc-hit ok" data-a="ok" aria-label="Awesome!"></button></div>' +
        '<canvas class="pc-fw"></canvas>';
      el.onclick = (e) => {
        if (!e.target.closest('[data-a]')) return;
        BR.Audio.click();
        this.closePurchase();
      };
      $('app').appendChild(el);
      this.buyEl = el;
      this.buyP = p;
      // câu dài (tên gói dài) không quá 2 dòng: chữ nhỏ dần
      const msg = el.querySelector('.pc-msg');
      // (v0.9.140 ảnh Congrats mới: cỡ gốc 44, nhỏ nhất 30 — trước 54 / 36)
      for (let fs = 44; fs > 30 && msg.scrollHeight > msg.clientHeight + 1; fs -= 3) msg.style.fontSize = 'calc(' + (fs - 3) + ' * var(--u))';
      // (pháo nổ quanh dải CONGRATS! và hai bên bảng — toạ độ % khung)
      BR.FX.fireworks(el.querySelector('.pc-fw'), [[24, 9], [76, 8], [50, 5], [11, 24], [89, 22], [36, 12], [64, 11], [9, 46], [91, 43], [50, 8], [16, 70], [84, 68]]);
      if (document.fonts && document.fonts.load) {
        // (chữ số vẽ trên canvas: font game chưa nạp xong thì vẽ lại khi nạp)
        document.fonts.load('700 100px "Crystal UI"').then(() => {
          const im = el.querySelector('.pc-num');
          if (!im || !el.isConnected) return;
          const g2 = this.goldNumber(num);
          if (g2.url === im.src) return;
          im.src = g2.url;
          im.style.setProperty('--w', g2.w);
          im.style.setProperty('--h', g2.h);
        }).catch(() => {});
      }
    },
    // Đóng bảng mua thành công: bảng thu lại rồi coin bay vào thanh coin
    closePurchase() {
      const el = this.buyEl;
      if (!el || el.classList.contains('pop-out')) return;
      const p = this.buyP;
      const coin = el.querySelector('.pc-coin').getBoundingClientRect();
      el.classList.add('pop-out');
      setTimeout(() => {
        BR.FX.stopFireworks(el);
        el.remove();
        this.buyEl = null;
        this.buyP = null;
        this.flyCoins(coin, p, () => {
          const next = this.buyQ && this.buyQ.shift();
          if (next) this.showPurchase(next);
        });
      }, 240);
    },
    // Số "+4,500" kiểu chữ vàng của ảnh mẫu (ruột vàng nhạt → cam từ trên xuống, viền nâu cam dày, bóng nâu thẫm lệch xuống) vẽ trên canvas → ảnh. w, h: cỡ hiện theo đơn vị ảnh mẫu (--u)
    goldNumber(text) {
      const k = 2;
      const em = 112 * k;
      const font = '700 ' + em + 'px "Crystal UI", sans-serif';
      const c = document.createElement('canvas');
      const g = c.getContext('2d');
      g.font = font;
      const pad = Math.round(em * 0.16);
      c.width = Math.ceil(g.measureText(text).width) + pad * 2;
      c.height = Math.round(em * 0.98) + pad * 2;
      g.font = font;
      g.textBaseline = 'alphabetic';
      g.lineJoin = 'round';
      g.lineWidth = em * 0.17;
      const base = pad + em * 0.8;
      g.strokeStyle = g.fillStyle = '#7a3105';
      g.strokeText(text, pad, base + em * 0.055);
      g.fillText(text, pad, base + em * 0.055);
      g.strokeStyle = '#b9580f';
      g.strokeText(text, pad, base);
      const gr = g.createLinearGradient(0, base - em * 0.72, 0, base);
      gr.addColorStop(0, '#fffbd4');
      gr.addColorStop(0.4, '#ffe24c');
      gr.addColorStop(0.72, '#ffc51f');
      gr.addColorStop(1, '#f59a10');
      g.fillStyle = gr;
      g.fillText(text, pad, base);
      return { url: c.toDataURL(), w: c.width / k, h: c.height / k };
    },
    // Chỗ đồng coin của thanh coin đang hiện (shop, màn hình chính, hoặc thanh coin trong màn chơi): {x, y} trong khung, el = ô số để nảy
    coinTarget(A) {
      // (v0.9.181 Daily Reward (D517): bảng Daily Reward đang mở trên Home → đích là thanh coin nổi trên lớp tối #dr-coins, cùng chỗ thanh coin Home)
      const el = this.shopOn ? $('cs-coins') : ($('dr-coins') || (this.homeOn ? $('hm-coins') : $('coin-text')));
      const r = el.getBoundingClientRect();
      return { el, x: r.left - A.left - r.height * 0.9, y: r.top - A.top + r.height / 2 };
    },
    /* Coin bay (v0.9.82, người chơi: "sau UI mua thành công thì có hiệu ứng coin nhảy vào thanh coin và cộng thêm số"): 12 đồng xu bung ra quanh đồng xu của bảng rồi lần lượt bay vòng vào đồng coin của thanh coin;
     * mỗi đồng chạm thanh: số trên thanh cộng thêm một phần (đồng cuối = đúng số coin), ô số nảy lên; tiếng tràng coin ở đồng đầu, "ching" ở đồng cuối. Chạy theo đồng hồ game (Tween) */
    flyCoins(src, p, done) {
      const app = $('app');
      const A = app.getBoundingClientRect();
      const t = this.coinTarget(A);
      // (còn đơn xếp hàng: chỉ đếm tới hết gói này, đơn sau đếm tiếp từ đó)
      const queued = !!(this.buyQ && this.buyQ.length);
      const from = this.coinHold != null ? this.coinHold : p.from;
      const to = queued ? p.from + p.coins : BR.Save.data.coins;
      const n = 12;
      const sx = src.left - A.left + src.width / 2;
      const sy = src.top - A.top + src.height / 2;
      const size = A.width * 0.075;
      let left = n;
      this.flying = true;
      const finish = () => {
        this.flying = false;
        this.coinHold = queued ? to : null;
        this.setCoins(queued ? to : BR.Save.data.coins);
        if (done) done();
      };
      // (v0.9.180 p.noFly: thưởng Collection — sổ không có thanh coin, chỉ cập nhật số)
      if (!(p.coins > 0) || to <= from || p.noFly) {
        finish();
        return;
      }
      for (let i = 0; i < n; i++) {
        const c = document.createElement('img');
        c.className = 'fly-coin';
        c.src = 'assets/coin.png';
        c.alt = '';
        c.draggable = false;
        c.style.width = c.style.height = size + 'px';
        app.appendChild(c);
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        const r = A.width * (0.08 + Math.random() * 0.08);
        const bx = sx + Math.cos(a) * r;
        const by = sy + Math.sin(a) * r * 0.8;
        // đỉnh vòng bay: lệch sang bên, cao hơn đường thẳng
        const cx = (bx + t.x) / 2 + (Math.random() - 0.5) * A.width * 0.3;
        const cy = Math.min(by, t.y) - A.width * (0.1 + Math.random() * 0.1);
        const put = (x, y, s) => {
          c.style.transform = 'translate(' + (x - size / 2).toFixed(1) + 'px,' + (y - size / 2).toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
        };
        put(sx, sy, 0.5);
        BR.Tween.run(0.24, (e) => put(sx + (bx - sx) * e, sy + (by - sy) * e, 0.5 + 0.5 * e), BR.util.ease.outCubic)
          .then(() => BR.Tween.wait(0.05 + i * 0.045))
          .then(() => BR.Tween.run(0.55, (e) => {
            const u = 1 - e;
            put(u * u * bx + 2 * u * e * cx + e * e * t.x, u * u * by + 2 * u * e * cy + e * e * t.y, 1 - 0.3 * e);
          }, BR.util.ease.inOutQuad))
          .then(() => {
            c.remove();
            left--;
            this.coinHold = from + Math.round(((to - from) * (n - left)) / n);
            this.setCoins(this.coinHold);
            t.el.classList.remove('coin-bump');
            void t.el.offsetWidth;
            t.el.classList.add('coin-bump');
            if (left === n - 1) BR.Audio.coinTick(1);
            if (left === 0) {
              BR.Audio.coinTotal();
              finish();
            }
          });
      }
    },

    /* Thua. v0.9.33 (người chơi: "áp dụng UI pre-lose và UI lose"): ảnh mẫu đã cắt (assets/fail/, tools/build-panels-ui.ps1), nút trong suốt đè đúng chỗ, toạ độ = ảnh mẫu trừ gốc 120, 240 (css/style.css › .fl-hit).
     * Pre-lose "Out of space": còn ô khoá để mở (o.open) → mở bằng o.cost coin hoặc quảng cáo, nút X sang Lose. Lose "Level Failed": Retry chơi lại, X về màn hình chính. Hết ô khoá / hết nước đi: vào thẳng Lose.
     * (Trước: thẻ chữ Out of Slots / No Moves Left + nút Hold to View Board; v0.9.11 bỏ hẳn ô thứ 6, chỉ còn ô khoá.) v0.9.34: hiện Level Failed = mất 1 tim, đúng hình "-1" trong ảnh (o.onLifeLost, một lần mỗi lượt thua dù bảng hiện lại). */
    showFail(o) {
      if (o.open && o.free) this.showFreeRevive(o); // v0.9.181 đợt 15 (D519): lần chết đầu — hồi sinh miễn phí
      else if (o.open) this.showPreLose(o);
      else this.showLose(o);
    },
    /* v0.9.181 đợt 15 (D519, người chơi: "Free revive the first time the player dies"): bảng Out of space như thường (ảnh người chơi, giữ nguyên điểm ảnh) — hàng 2 nút Play on 900 / Play on +1 slot vẽ
     * sẵn trong ảnh được phủ một lớp thân xanh (CSS, cùng màu thân bảng) + MỘT nút xanh giữa "Free Play On" (mặt nút assets/coinshop/btn-price.png như nút CONTINUE của bảng thắng, chữ HTML) và
     * nhãn vàng "Your first revive is FREE!" trên nút. Không băng chuyền gói mời. Vẫn có "Hold to see the board".
     * Vòng 2 (người chơi: "NO X button — only one claim button (label "CLAIM"); Android Back = the same as tapping it"): ảnh không nút X (assets/fail/out-of-space-free.png — tools/build-free-revive.py:
     * góc trái trên của chính ảnh lật sang phải đè chỗ nút X), nút "CLAIM" = hồi sinh miễn phí, Back (UI.back) = bấm CLAIM; chỉ hết lần miễn phí khi đã nhận (không còn đường bỏ). */
    showFreeRevive(o) {
      let busy = false;
      this.show(
        '<div class="fl-panel fr-free" data-art="out-of-space-free"><img class="fl-art" src="assets/fail/out-of-space-free.png" alt="" draggable="false"><h2 class="sr">Out of space</h2>' +
          '<i class="fr-cover"></i><b class="fr-tag">' + BR.T('Your first revive is *FREE*!').replace(/\*(.+?)\*/g, '<em>$1</em>') + '</b>' +
          '<button class="fr-go promo" data-action="free" aria-label="Claim the free revive"><img src="assets/coinshop/btn-price.png" alt="" draggable="false"><i class="shine"></i><b>' + BR.T('CLAIM') + '</b></button></div>' +
          '<p class="fl-peek">' + BR.T('Hold to see the board') + '</p>',
        {
          free: () => {
            if (busy) return;
            busy = true;
            o.onFree();
          },
        }, 'fail-bg'
      );
      this.peekHold();
      // chữ dài (de, ru…): thu cỡ chữ nhãn + nút cho vừa khung (không xuống dòng)
      for (const el of this.overlay.querySelectorAll('.fr-tag, .fr-go > b')) {
        let px = parseFloat(getComputedStyle(el).fontSize) || 0;
        for (let k = 0; k < 14 && px > 6 && el.scrollWidth > el.clientWidth + 1; k++) {
          px *= 0.93;
          el.style.fontSize = px + 'px';
        }
      }
    },
    showPreLose(o) {
      const poor = o.coins < o.cost;
      // v0.9.72 hồi sinh lần 2 (o.add = 2: hàng trên ô 6, 7 — Game.onFail): ảnh nút xanh ghi "+2 slots" (assets/fail/out-of-space-2.png)
      const add = o.add > 1 ? o.add : 1;
      /* v0.9.62 gói lúc thua (CONFIG.failOffer): thiếu coin mở ô 5 thì mời mua "+1 slot & 1,000 coins" trong bảng (.fo-card). v0.9.102 (người chơi: "thêm logic hiển thị gói offer ở màn hình
       * pre-lose… đổi hard level -> "Special Revive offer"… Bên cạnh gói này bạn cho thêm UI mini của gói No ads pack vào và cho cả tag giảm 95% vào nhé (cho tag đấy sáng và lấp lánh). setup kiểu
       * dưới UI pre-lose như này"): bảng thu nhỏ dời lên (.rv-up), dưới bảng một hàng (.rv-row): thẻ "Special Revive Offer!" (ảnh người chơi gửi, assets/fail/revive-offer.png — số coin, 4 booster
       * "xN", đồng hồ, giá là HTML; mua = hồi sinh ngay + quà; hiện trong khung giờ của ngày — BR.Horus.failOfferLeft) + thẻ No Ads Pack mini (chưa tắt quảng cáo; nhãn "95% OFF" sáng nhấp nháy +
       * vệt sáng + sao). Cả hai từ màn F.from; không có thẻ nào thì bảng giữ chỗ cũ.
       * v0.9.104 (người chơi: "Hiển thị gói offer ở UI pre-lose sửa lại thành show 1 gói, sau đó thêm hiệu ứng lướt nửa vời để user biết bên cạnh còn gói khác-> user lướt sang để xem gói no ads và gói
       * starter pack như ảnh ví dụ này"): hàng thẻ thành băng chuyền (.rv-view) — mỗi lần một gói to: Special Revive Offer → No Ads Pack (thẻ như trong shop + nhãn 95% OFF sáng nhấp nháy) → gói khởi đầu
       * (khi đang mở); chấm dưới = gói đang xem; gợi ý lướt nửa vời + kéo ngang chuyển gói: offerSwipe */
      const C = BR.CONFIG;
      const F = C.failOffer;
      const st = BR.Game.state;
      const can = o.open && (BR.Game.levelNo || 0) >= F.from;
      const left = can ? BR.Horus.failOfferLeft(Date.now(), true) : 0;
      const reviveCont = () => {
        if (BR.Game.state === st && st && st.status === 'failed' && (st.adLocked || (st.upper || 0) < (st.reviveUpper || 0))) BR.Game.doContinue();
      };
      const slides = [];
      if (left > 0) {
        slides.push('<div class="rv-card"><img class="rv-art" src="assets/fail/revive-offer.png" alt="" draggable="false"><b class="rv-title">' + F.title + '!</b>' +
          '<b class="rv-amt">' + Packs.n(F.coins) + '</b><span class="rv-boost">' + Packs.keys().map((k) => Packs.bx(k, F.boosters)).join('') + '</span>' +
          '<b class="rv-time"></b><button class="rv-buy promo" data-action="revive" aria-label="Revive now and get ' + F.coins + ' coins and ' + F.boosters + ' of each booster">' +
          '<img src="assets/fail/revive-buy.png" alt="" draggable="false"><i class="shine"></i>' + Packs.tw + '<span class="rv-price"></span>' + Packs.freeOn() + '</button></div>');
      }
      // v0.9.164 – v0.9.180: thẻ thứ hai = No Ads Pack (ảnh người chơi gửi, nhãn 95% OFF; v0.9.180 thẻ cũ nới ngang cùng cỡ thẻ Special — Packs.oldCard('noads')); gói khởi đầu (khi đang mở) ở cuối
      // v0.9.180 (người chơi: "gói ở fail offer có nên đổi gói no ads pack thành gói mini bundle (vì gói revive giá trị ngang starter nhưng giá đắt hơn nên không để gói starter ở cùng được) và để 1 nút
      // buy no ads pack/no ads ở setting trong màn hình chơi"): thẻ thứ hai = Mini Pack (cùng cỡ thẻ Special); không còn No Ads Pack (→ nút trong Settings màn chơi) và gói khởi đầu ở đây.
      // Mọi gói ở đây mua xong là hồi sinh luôn ("Free Play On" — Horus.buyRevive)
      const MB = C.bundles.find((b) => b.id === 'mini');
      if (can && MB && !BR.CONFIG.brParity) slides.push(Packs.oldCard('mini', 'data-a="mini" data-action="mini"', 'data-p="bundle" data-id="mini"', false, 'Buy the Mini Pack', '', Packs.freeOn()));
      if (slides.length && BR.Track) BR.Track.iapShow({ placement: 'fail_popup', trigger: 'popup', show_type: 'pack', skus: [left > 0 ? F.sku : null, can && MB ? MB.sku : null].filter(Boolean) }); // v0.9.180 đợt 8 tracking: băng chuyền gói ở bảng Out of space
      const row = slides.length ? '<div class="rv-row"><div class="rv-view"><div class="rv-track">' + slides.map((x) => '<div class="rv-slide">' + x + '</div>').join('') + '</div></div>' +
        (slides.length > 1 ? '<div class="rv-dots">' + slides.map((x, k) => '<i' + (k ? '' : ' class="on"') + '></i>').join('') + '</div>' : '') + '</div>' : '';
      // v0.9.80 (người chơi: "Hồi sinh mỗi lần cho +1 slot thôi… từ lần 2 trở đi revive tốn 1800 xu"): ảnh lần 2+ = nút xanh "+1 slot" như lần 1, nút đỏ "1,800" (trước v0.9.80: "+3 slots")
      // v0.9.181 đợt monet (D552, sheet › Pre lose: "trả 900 xu để revive thêm 1 ô (áp dụng cho mọi lần)"): CONFIG.revive.cost = 900 = continueCost → lần nào cũng ảnh lần 1 ("900"); out-of-space-2 chỉ còn dùng khi cost > continueCost
      const art = BR.CONFIG.brParity ? (o.cost === BR.CONFIG.continueCost ? 'out-of-space' : 'out-of-space-br2') : o.cost > BR.CONFIG.continueCost ? 'out-of-space-2' : 'out-of-space'; // [BR playtest] br2 = ảnh tạm "1,900" (assets/fail/out-of-space-br2.png)
      this.show(
        '<div class="fl-panel' + (row ? ' rv-up' : '') + '" data-art="' + art + '"><img class="fl-art" src="assets/fail/' + art + '.png" alt="" draggable="false"><h2 class="sr">Out of space</h2>' +
          '<button class="fl-hit x" data-action="close" aria-label="Give up"></button>' +
          // v0.9.56 (người chơi: "số 900 chưa tối cùng"): thiếu coin thì lớp mờ của nút phủ cả số giá. v0.9.62: giá 900 nằm trong ảnh mẫu mới
          // v0.9.72 (người chơi: "nếu user không đủ xu thì auto tối nút mua bằng xu đi, chỉ sáng nút xem ad"): thiếu coin → nút coin xám tối hẳn, nút quảng cáo sáng nhấp nháy + vệt sáng (.lit, css/style.css)
          // v0.9.180: nút coin không xám nữa (luôn sáng — poorTap); nút quảng cáo vẫn sáng nhấp nháy khi thiếu coin như v0.9.72
          '<button class="fl-hit coins" data-action="coins" aria-label="Play on for ' + o.cost + ' coins"></button>' +
          '<button class="fl-hit ad' + (poor ? ' lit' : '') + '" data-action="ad" aria-label="Play on: watch an ad for ' + add + ' more slot' + (add > 1 ? 's' : '') + '">' + (poor ? '<i class="shine"></i>' : '') + '</button></div>' + row +
          '<p class="fl-peek' + (row ? ' rv-low' : '') + '">' + BR.T('Hold to see the board') + '</p>',
        {
          // v0.9.180 thiếu coin: lần 1 bong bóng, lần 2 sang shop; đóng shop → bảng này hiện lại (ván vẫn đang chờ ở bảng thua)
          coins: (v, b) => (poor ? this.poorTap(b, () => this.toShop(() => this.showPreLose(Object.assign({}, o, { coins: BR.Save.data.coins })))) : o.onCoins()),
          ad: o.onAd,
          close: () => this.showLose(o),
          // mua xong (js/horus.js › grant): bảng Congrats, rồi hồi sinh ngay — mở ô như trả coin / xem quảng cáo (ván vẫn đang chờ ở bảng này). v0.9.180 cả gói Mini ở băng chuyền ("Free Play On")
          revive: () => BR.Horus.buyFailOffer(reviveCont),
          mini: () => BR.Horus.buyRevive(MB, reviveCont),
        }, 'fail-bg'
      );
      this.peekHold();
      if (row) {
        this.refreshPrices();
        this.refreshRevive();
        this.offerSwipe();
      }
    },
    /* v0.9.88 (người chơi: "khi fail level -> UI prelose hiện lên, bạn thêm một tính năng "Hold to see the board". tính năng này để user bấm giữ vào một vùng tối ngoài UI để xem bảng màn hình chơi khi fail đang như nào"):
     * dòng gợi ý "Hold to see the board" dưới bảng; giữ ngón tay trên vùng tối ngoài bảng → bảng, dòng gợi ý + lớp tối mờ hẳn (lớp .peek, css/style.css) — thấy màn chơi lúc thua; thả / huỷ chạm → hiện lại.
     * Chạm trên bảng (cả nút) không tính. Bảng khác hiện lên (show / hide) thì bỏ hẳn. */
    peekHold() {
      const o = this.overlay;
      const off = () => o.classList.remove('peek');
      o.onpointerdown = (e) => {
        if (e.target !== o || o.classList.contains('pop-out')) return;
        try {
          o.setPointerCapture(e.pointerId);
        } catch (err) {
          /* (chạm giả trong autotest: không giữ được con trỏ) */
        }
        o.classList.add('peek');
      };
      o.onpointerup = o.onpointercancel = o.onlostpointercapture = off;
    },
    /* v0.9.104 băng chuyền gói mời dưới bảng Out of space (người chơi: "show 1 gói, sau đó thêm hiệu ứng lướt nửa vời để user biết bên cạnh còn gói khác-> user lướt sang để xem gói no ads và gói
     * starter pack"): mỗi lần một gói (.rv-track dời theo phần trăm bề rộng khung). Kéo ngang (ngón tay / chuột): quá 15 % bề rộng thì sang gói kế, thả ra trượt về đúng một gói, 2 đầu kéo nặng tay;
     * chấm dưới = gói đang xem, bấm chấm cũng chuyển. Gợi ý lướt nửa vời (.hint: lướt sang ~30 % gói kế rồi trượt về) 0,9 giây sau khi mở, lặp mỗi 4,2 giây, tối đa 3 lần, thôi khi người chơi
     * chạm vào băng chuyền. Kéo xong nhả tay không tính là bấm nút mua. */
    offerSwipe() {
      clearTimeout(this.rvHintT);
      const view = this.overlay.querySelector('.rv-view');
      const track = view && view.querySelector('.rv-track');
      if (!track || track.children.length < 2) return;
      const dots = [...this.overlay.querySelectorAll('.rv-dots i')];
      const N = track.children.length;
      let idx = 0;
      let x0 = null;
      let dx = 0;
      let pid = null;
      let drag = false;
      let touched = false;
      let hints = 0;
      const go = (i) => {
        idx = Math.max(0, Math.min(N - 1, i));
        track.style.transform = 'translateX(' + -idx * 100 + '%)';
        dots.forEach((d, k) => d.classList.toggle('on', k === idx));
      };
      const touch = () => {
        touched = true;
        track.classList.remove('hint');
      };
      view.onpointerdown = (e) => {
        touch();
        x0 = e.clientX;
        dx = 0;
        pid = e.pointerId;
        drag = false;
      };
      view.onpointermove = (e) => {
        if (x0 == null || e.pointerId !== pid) return;
        dx = e.clientX - x0;
        if (!drag && Math.abs(dx) > 8) {
          drag = true;
          track.classList.add('drag');
          try {
            view.setPointerCapture(pid);
          } catch (err) {
            /* (chạm giả trong autotest) */
          }
        }
        if (!drag) return;
        let f = dx / (view.clientWidth || 1);
        if ((idx === 0 && f > 0) || (idx === N - 1 && f < 0)) f *= 0.35;
        track.style.transform = 'translateX(' + (f - idx) * 100 + '%)';
      };
      view.onpointerup = view.onpointercancel = (e) => {
        if (x0 == null || e.pointerId !== pid) return;
        x0 = null;
        if (!drag) return;
        track.classList.remove('drag');
        const w = view.clientWidth || 1;
        go(idx + (dx < -0.15 * w ? 1 : dx > 0.15 * w ? -1 : 0));
      };
      view.addEventListener('click', (e) => {
        if (!drag) return;
        drag = false;
        e.stopPropagation();
        e.preventDefault();
      }, true);
      dots.forEach((d, k) => {
        d.onclick = (e) => {
          e.stopPropagation();
          touch();
          go(k);
        };
      });
      track.addEventListener('animationend', (e) => {
        if (e.target === track) track.classList.remove('hint');
      });
      const hint = () => {
        if (touched || !track.isConnected || idx !== 0) return;
        track.classList.remove('hint');
        void track.offsetWidth;
        track.classList.add('hint');
        if (++hints < 3) this.rvHintT = setTimeout(hint, 4200);
      };
      this.rvHintT = setTimeout(hint, 900);
    },
    showLose(o) {
      if (o.onLifeLost && !o.lifeLost) {
        o.lifeLost = true;
        o.onLifeLost();
      }
      // v0.9.70 vô hạn tim: không mất tim → chữ "-1" vẽ trong ảnh được che bằng ∞ (css/style.css › .lf-inf)
      this.show(
        '<div class="fl-panel" data-art="level-failed"><img class="fl-art" src="assets/fail/level-failed.png" alt="" draggable="false"><h2 class="sr">Level Failed</h2>' +
          (BR.Lives.infinite() ? '<i class="lf-inf" aria-label="Unlimited lives">∞</i>' : '') +
          '<button class="fl-hit x" data-action="close" aria-label="Home"></button>' +
          '<button class="fl-hit retry" data-action="retry" aria-label="Retry"></button></div>',
        { retry: o.onRetry, close: o.onHome }, 'fail-bg'
      );
    },
    /* Hỏi trước khi rời màn đang chơi dở (v0.9.37, người chơi: "Dùng lại UI lose, thay chữ bằng thông báo "You will lose 1 life, do you want to quit?". Nút replay đổi thành Yes"): khung Level Failed, chữ trên dải tiêu đề + nút Yes viết lại (assets/fail/leave-quit.png, leave-replay.png, tools/build-panels-ui.ps1), cùng chỗ nút. Game.leaveLevel.
     * o = { kind: 'quit' | 'replay', onYes(), onClose() } */
    showLeave(o) {
      // v0.9.70 vô hạn tim: rời màn không mất tim → không hỏi, làm luôn như bấm Yes
      if (BR.Lives.infinite()) {
        o.onYes();
        return;
      }
      this.show(
        '<div class="fl-panel" data-art="leave-' + o.kind + '"><img class="fl-art" src="assets/fail/leave-' + o.kind + '.png" alt="" draggable="false"><h2 class="sr">You will lose 1 life, do you want to ' + o.kind + '?</h2>' +
          '<button class="fl-hit x" data-action="close" aria-label="No"></button>' +
          '<button class="fl-hit retry" data-action="yes" aria-label="Yes"></button></div>',
        { yes: o.onYes, close: o.onClose }, 'fail-bg'
      );
    },
    /* Bảng mua tim (v0.9.34, js/lives.js): người chơi: "Mua tim mất 900 coin hoặc 1 lần xem ad". Không có ảnh mẫu: dựng từ khung bảng Out of space (assets/fail/lives.png, tools/build-panels-ui.ps1), cùng chỗ nút.
     * v0.9.56 (người chơi: "số 900 chưa tối cùng, nút xanh đang lỗi, nút xanh bỏ chữ watch đi chỉ để mỗi icon ad"): thiếu coin thì số giá tối cùng nút; nút xanh chỉ còn "+1 Life" + icon AD (ảnh).
     * o = { coins, cost, onCoins(), onAd(), onClose() } */
    showLives(o) {
      const poor = o.coins < o.cost;
      this.show(
        '<div class="fl-panel" data-art="lives"><img class="fl-art" src="assets/fail/lives.png" alt="" draggable="false"><h2 class="sr">More Lives</h2><span class="lv-num"></span><span class="lv-clock"></span>' +
          '<button class="fl-hit x" data-action="close" aria-label="Close"></button>' +
          '<button class="fl-hit coins" data-action="coins" aria-label="Buy 1 life for ' + o.cost + ' coins"></button>' +
          '<button class="fl-hit ad" data-action="ad" aria-label="Watch an ad for 1 life"></button></div>',
        // v0.9.70: thiếu coin → o.onPoor (Lives.open: mở shop coin); không có onPoor thì rung như cũ
        // v0.9.180: nút coin luôn sáng; thiếu coin: lần 1 bong bóng, lần 2 → o.onPoor (shop coin; đóng shop: có tim thì đi tiếp, chưa thì bảng này mở lại)
        { coins: (v, b) => (poor ? this.poorTap(b, o.onPoor || (() => this.toShop(() => this.showLives(Object.assign({}, o, { coins: BR.Save.data.coins }))))) : o.onCoins()), ad: o.onAd, close: o.onClose }, 'fail-bg'
      );
      this.refreshLives();
    },

    /* v0.9.181 Daily Reward (D517; người chơi: "build thêm daily … dựa trên UI này [2 ảnh mẫu DAILY REWARD]. khung UI dùng khung giống các UI khác"; chốt ../review-daily-reward/decisions.md:
     * kiểu B gọn, lối vào = ô mới ở Home + chấm đỏ, không tự bật). Số liệu CHỈ lấy từ BR.Daily (js/daily.js — view / free / watch); file này lo hình, chữ, chuyển động.
     * Bảng = ảnh khung GRAB có tiêu đề DAILY REWARD (assets/daily/panel.png) + phần sống (css/style.css › .dr-panel): đường ray + 4 nút đường, 4 thẻ quà (nấc xem quảng cáo, nhận lần lượt 1 → 4),
     * nút xanh to Daily Free ở dải xanh dưới; nhận rồi → ô tối có đồng hồ "Next Free: hh:mm:ss" tới 0 giờ giờ máy, nhận hết → "COME BACK TOMORROW!".
     * Mở từ Home: thanh coin Home nổi trên lớp tối (bản sao #dr-coins đúng chỗ) để coin nhận được bay vào (flyCoins), số đếm lên. Nút chưa tới lượt (xám): chạm thì lắc nhẹ, không chữ.
     * Đang nhận / đang xem quảng cáo: các nút nhận khoá (drBusy) tới khi quà hiện xong. Nút X = data-action "close" → Back Android đóng được (UI.back). o = { onClose } */
    showDaily(o) {
      const D = BR.Daily;
      const opt = o || {};
      if (!D) return;
      const d = BR.Save.data;
      const v = D.view(d, Date.now());
      if (!v.open) return;
      if (!v.done && BR.Horus && BR.Horus.offer) BR.Horus.offer(D.PL || 'daily_reward'); // (ghi rv_offer + tải sẵn quảng cáo thưởng — như bảng More Lives)
      const lit = this.homeOn && !this.shopOn && !this.collOn;
      this.drBusy = false;
      this.drShut = false;
      this.show(
        (lit ? '<span class="dr-coinbar"><img src="assets/home/coin-bar.png" alt="" draggable="false"><span id="dr-coins"></span></span>' : '') +
          '<div class="fl-panel dr-panel" data-art="daily" role="dialog" aria-label="Daily Reward"><img class="fl-art" src="assets/daily/panel.png" alt="" draggable="false"><h2 class="sr">' + BR.T('Daily Reward') + '</h2>' +
          '<div class="dr-in">' + Object.values(this.dailyParts(v, {})).map((x) => x[1]).join('') + '</div>' +
          '<button class="fl-hit x" data-action="close" aria-label="Close"></button></div>',
        {
          close: () => {
            if (this.drShut) return;
            this.drShut = true;
            clearInterval(this.drTimer);
            this.drTimer = 0;
            this.popOut(() => {
              this.hide();
              this.dailyBadge();
              if (opt.onClose) opt.onClose();
            });
          },
          free: (arg, b) => this.dailyClaim(-1, b),
          step: (arg, b) => this.dailyClaim(+arg, b),
        },
        'dim'
      );
      this.setCoins(d.coins);
      this.dailyFit();
      this.dailyBadge();
      // đồng hồ "Next Free" 1 giây một lần (+ qua 0 giờ: các nấc tự làm mới); dừng khi bảng đóng (close) hoặc bị bảng khác thay
      clearInterval(this.drTimer);
      this.drTimer = setInterval(() => {
        if (this.overlay.querySelector('.dr-panel')) this.refreshDaily();
        else {
          clearInterval(this.drTimer);
          this.drTimer = 0;
        }
      }, 1000);
    },
    // hh:mm:ss tới lúc làm mới (0 giờ giờ máy)
    dailyClock(ms) {
      const s = Math.max(0, Math.ceil((ms || 0) / 1000));
      const p = (n) => String(n).padStart(2, '0');
      return p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60);
    },
    /* Các phần sống của bảng theo BR.Daily.view: { tên phần: [khoá trạng thái, html] } — refreshDaily chỉ thay phần có khoá đổi (ảnh khác đứng yên, không nháy).
     * fx = phần vừa đổi do người chơi nhận quà (chạy hiệu ứng một lần): { free: vừa nhận Daily Free, step: nấc vừa nhận }. Toạ độ = điểm ảnh bảng (hộp kem 90..906 × 248..1044). */
    dailyParts(v, fx) {
      const L = (BR.I18n && BR.I18n.lang) || 'en';
      const img = (src, cls, w, h, extra) => '<img class="' + cls + '" src="assets/' + src + '" alt="" draggable="false" style="width:calc(' + w + ' * var(--u));height:calc(' + h + ' * var(--u))"' + (extra || '') + '>';
      const n = v.steps.filter((x) => x.state === 'claimed').length;
      const cy = (i) => 355 + i * 193.33; // tâm thẻ thứ i (thẻ cao 170, cách nhau 23,33)
      const P = {};
      P.rail = ['rail', '<i class="dr-rail" data-p="rail" data-k="rail" style="--fill:' + this.dailyFill(n) + '"><i></i></i>'];
      v.steps.forEach((st, i) => {
        const s = st.state;
        const gold = s !== 'locked';
        P['n' + i] = [s, '<i class="dr-node ' + s + (fx.step === i || (fx.step === i - 1 && s === 'ready') ? ' pop' : '') + '" data-p="n' + i + '" data-k="' + s + '" style="--y:' + cy(i).toFixed(1) + '">' +
          '<img src="assets/home/' + (gold ? 'node-0' : 'node-next') + '.png" alt="" draggable="false">' + (s === 'claimed' ? '<i class="dr-mk"></i>' : '<b>' + (i + 1) + '</b>') + '</i>'];
        // quà THẬT của nấc (js/daily.js › rewardFor: booster chưa mở → coin): coin = hình gói coin của shop (ít: chồng xu coin-1, từ 200: ví xu coin-2 — ảnh nguyên vẹn; đống xu icon-pile /
        // win/coins của bản mẫu bị cắt phẳng mép dưới), booster = icon booster
        const coin = st.kind === 'coins';
        const ico = coin ? (st.coins >= 200 ? img('coinshop/coin-2.png', 'dr-ico coin', 159, 138, ' data-ico="' + i + '"') : img('coinshop/coin-1.png', 'dr-ico coin', 158, 138, ' data-ico="' + i + '"')) :
          img('booster-' + st.booster + '.png', 'dr-ico bst', 122, 122, ' data-ico="' + i + '"');
        // (nấc tới lượt được miễn xem — quảng cáo trước xem hết mà bị ngắt, v.credit: nút không có dấu quảng cáo)
        const ad = !(s === 'ready' && v.credit);
        const act = s === 'claimed' ? '<i class="dr-got' + (fx.step === i ? ' stamp' : '') + '"></i>' :
          '<button class="dr-btn ' + s + (s === 'ready' && v.free.claimed ? ' hop' : '') + (s === 'ready' && fx.step === i - 1 ? ' unlock' : '') + '" data-action="step" data-arg="' + i + '" aria-label="' + (ad ? 'Watch an ad to claim' : 'Claim') + '">' +
          '<img class="dr-face" src="assets/coinshop/btn-price.png" alt="" draggable="false">' + (ad ? '<img class="dr-ad" src="assets/ad-video.png" alt="" draggable="false">' : '') + '<b>' + BR.T('CLAIM') + '</b></button>';
        const key = [s, st.kind, coin ? st.coins : st.booster + st.n, s === 'ready' ? +v.free.claimed + '' + +ad : '', L].join('|');
        P['c' + i] = [key, '<div class="dr-card ' + s + '" data-p="c' + i + '" data-k="' + key + '" style="--y:' + (cy(i) - 85).toFixed(1) + '">' + ico +
          '<span class="dr-txt"><b>' + (coin ? st.coins : '×' + st.n) + '</b><span>' + (coin ? BR.T('Coins') : this.boosterName(st.booster)) + '</span></span><span class="dr-slot">' + act + '</span></div>'];
      });
      if (!v.free.claimed) {
        const key = ['cta', v.free.coins, +v.free.ready, L].join('|');
        P.foot = [key, '<button class="dr-cta ' + (v.free.ready ? 'ready hop' : 'locked') + '" data-p="foot" data-k="' + key + '" data-action="free" aria-label="Claim the daily free reward"><i class="dr-face3"><i></i><i></i><i></i></i>' +
          img('coinshop/coin-1.png', 'dr-ico', 147, 128, ' data-ico="free"') + '<span class="dr-two"><span class="dr-l1">' + BR.T('Daily Free') + '</span><b class="dr-l2">' + BR.T('CLAIM {n}', { n: v.free.coins }) + '</b></span></button>'];
      } else {
        const key = ['plate', +v.done, L].join('|');
        P.foot = [key, '<div class="dr-plate' + (fx.free ? ' in' : '') + '" data-p="foot" data-k="' + key + '"><i class="dr-got' + (fx.free ? ' stamp' : '') + '"></i><span class="dr-two">' +
          (v.done ? '<b class="dr-l1 gold">' + BR.T('COME BACK TOMORROW!') + '</b>' : '<span class="dr-l1">' + BR.T('Daily Free claimed') + '</span>') +
          '<span class="dr-l2 dr-next">' + BR.T('Next Free: {t}', { t: '<b>' + this.dailyClock(v.free.nextIn || v.resetIn) + '</b>' }) + '</span></span></div>'];
      }
      return P;
    },
    // độ dài dải vàng của đường ray khi đã nhận n nấc (điểm ảnh bảng; tới ngay dưới nút đường của nấc vừa nhận)
    dailyFill(n) {
      return n <= 0 ? 0 : Math.round((Math.min(n, 4) - 1) * 193.33 + 13);
    },
    // chữ dịch dài hơn chữ tiếng Anh: thu cỡ chữ cho vừa chỗ (bề ngang tối đa theo điểm ảnh bảng). root = phần vừa dựng lại, không có = cả bảng
    dailyFit(root) {
      const p = this.overlay.querySelector('.dr-panel');
      if (!p) return;
      const u = p.getBoundingClientRect().width / 991; // (đo lúc bảng đang bung cũng đúng: chữ và bảng cùng tỉ lệ)
      if (!(u > 0)) return;
      const fit = (el, max) => {
        el.style.fontSize = '';
        const w = el.getBoundingClientRect().width;
        if (w > max * u) el.style.fontSize = ((parseFloat(getComputedStyle(el).fontSize) * max * u) / w).toFixed(2) + 'px';
      };
      const all = (sel, max) => (root || p).querySelectorAll(sel).forEach((el) => fit(el, typeof max === 'function' ? max(el) : max));
      all('.dr-btn > b', (el) => (el.parentElement.querySelector('.dr-ad') ? 156 : 212));
      all('.dr-txt > span, .dr-txt > b', (el) => (el.closest('.dr-card').querySelector('.dr-ico.coin') ? 176 : 208));
      all('.dr-cta .dr-l1, .dr-cta .dr-l2', 500);
      all('.dr-plate .dr-l1, .dr-plate .dr-l2', 590);
    },
    /* Vẽ lại phần đã đổi của bảng Daily Reward đang mở (sau khi nhận quà, mỗi giây — đồng hồ + qua 0 giờ, đổi ngôn ngữ) và chấm đỏ ô Home. Bảng không mở: chỉ chấm đỏ.
     * fx — xem dailyParts. */
    refreshDaily(fx) {
      const D = BR.Daily;
      if (!D) return;
      const p = this.overlay.querySelector('.dr-panel');
      if (p) {
        const v = D.view(BR.Save.data, Date.now());
        const P = this.dailyParts(v, fx || {});
        for (const id of Object.keys(P)) {
          const el = p.querySelector('[data-p="' + id + '"]');
          if (!el || el.dataset.k === P[id][0]) continue;
          el.insertAdjacentHTML('afterend', P[id][1]);
          const fresh = el.nextElementSibling;
          el.remove();
          this.dailyFit(fresh);
        }
        const rail = p.querySelector('.dr-rail');
        if (rail) rail.style.setProperty('--fill', this.dailyFill(v.steps.filter((x) => x.state === 'claimed').length));
        const nx = p.querySelector('.dr-next b');
        const clock = this.dailyClock(v.free.nextIn || v.resetIn);
        if (nx && nx.textContent !== clock) nx.textContent = clock;
      }
      this.dailyBadge();
    },
    /* Bấm nút nhận: i = -1 Daily Free (BR.Daily.free), 0..3 nấc xem quảng cáo (BR.Daily.watch). Nút xám (chưa tới lượt): lắc nhẹ, không chữ. Nhận được quà r:
     * nút thu lại → dấu tick đóng xuống (ô đồng hồ / thẻ), coin bay từ icon lên thanh coin + số đếm lên, booster: icon nhấc lên "+N"; dải vàng chạy tới nấc, nút kế đổi xanh + bung.
     * Không nhận được (không có quảng cáo, đóng giữa chừng, đã nhận): mở khoá nút, không đổi gì. */
    dailyClaim(i, btn) {
      const D = BR.Daily;
      if (!D || !btn || this.drBusy || this.drShut || !this.overlay.querySelector('.dr-panel')) return;
      if (btn.classList.contains('locked')) {
        btn.classList.remove('nope');
        void btn.offsetWidth;
        btn.classList.add('nope');
        return;
      }
      const d = BR.Save.data;
      const from = d.coins;
      const busy = (on) => {
        this.drBusy = on;
        const p = this.overlay.querySelector('.dr-panel');
        if (p) p.classList.toggle('busy', on);
        if (!on) clearTimeout(this.drBusyT);
      };
      busy(true);
      const done = (r) => {
        const p = this.overlay.querySelector('.dr-panel');
        if (!r || !p) {
          // (bảng đã đóng trong lúc xem quảng cáo: quà đã vào bản lưu — chỉ cập nhật số coin + chấm đỏ)
          busy(false);
          this.setCoins(d.coins);
          this.refreshDaily();
          return;
        }
        const coins = r.kind === 'coins';
        const step = i < 0 ? -1 : r.i; // (xem xong mà đã qua 0 giờ: js/daily.js trao nấc của ngày mới — r.i)
        const ico = p.querySelector('[data-ico="' + (i < 0 ? 'free' : step) + '"]');
        const src = (ico || p).getBoundingClientRect();
        // thanh coin giữ số cũ tới khi coin bay vào (flyCoins đếm lên theo từng đồng)
        if (coins && this.coinHold == null) {
          this.coinHold = from;
          this.setCoins(from);
        }
        if (btn.isConnected) btn.classList.add('leave');
        setTimeout(() => {
          this.refreshDaily(i < 0 ? { free: true } : { step });
          if (coins) this.flyCoins(src, { coins: r.coins, from }, () => busy(false));
          else {
            this.dailyLift(src, r);
            BR.Audio.reward(1);
            setTimeout(() => busy(false), 520);
          }
        }, 170);
        // (coin bay theo đồng hồ game — tab ẩn / máy không vẽ khung thì đứng: không khoá nút mãi)
        clearTimeout(this.drBusyT);
        this.drBusyT = setTimeout(() => busy(false), 3200);
      };
      if (i < 0) D.free(done);
      else D.watch(i, done);
    },
    // booster vừa nhận: icon nhấc lên khỏi thẻ rồi mờ + chữ "+N" (Home không có ô đếm booster để bay vào)
    dailyLift(src, r) {
      const app = $('app');
      const A = app.getBoundingClientRect();
      const im = document.createElement('img');
      im.className = 'dr-lift';
      im.src = 'assets/booster-' + r.booster + '.png';
      im.alt = '';
      im.draggable = false;
      im.style.left = (src.left - A.left).toFixed(1) + 'px';
      im.style.top = (src.top - A.top).toFixed(1) + 'px';
      im.style.width = src.width.toFixed(1) + 'px';
      im.style.height = src.height.toFixed(1) + 'px';
      const t = document.createElement('b');
      t.className = 'dr-plus';
      t.textContent = '+' + r.n;
      t.style.left = (src.left - A.left + src.width * 1.5).toFixed(1) + 'px';
      t.style.top = (src.top - A.top + src.height * 0.1).toFixed(1) + 'px';
      app.appendChild(im);
      app.appendChild(t);
      setTimeout(() => {
        im.remove();
        t.remove();
      }, 950);
    },
    /* Ô Daily Reward ở Home (bên trái, đối xứng ô No Ads; assets/home/daily-tile.png = ảnh tạm): chỉ có khi tính năng đã mở với người chơi (BR.Daily.view().open — thắng màn 10);
     * còn quà nhận được (view().badge) → chấm đỏ + ô nhún (.fresh). Gọi lúc dựng Home, sau mỗi lần nhận, mỗi giây khi đang ở Home (qua 0 giờ). Trả về true nếu đang có chấm đỏ. */
    dailyBadge() {
      const D = BR.Daily;
      const home = $('home');
      if (!D || !home) return false;
      const v = D.view(BR.Save.data, Date.now());
      let b = home.querySelector('.hm-daily');
      if (b && !v.open) {
        b.remove();
        b = null;
      } else if (!b && v.open && this.homeOn) {
        const na = home.querySelector('.hm-noads');
        if (!na) return false;
        na.insertAdjacentHTML('afterend', '<button class="hm-hud hm-daily" data-a="daily" aria-label="Daily Reward"><img src="assets/home/daily-tile.png" alt="" draggable="false"></button>');
        b = home.querySelector('.hm-daily');
        if (!this.drPre) {
          // ảnh bảng tải sẵn khi ô hiện lần đầu: mở bảng lần đầu không trống (người chơi chưa tới màn mở thì không tải)
          this.drPre = true;
          for (const n of ['daily/panel', 'home/node-0', 'home/node-next', 'coinshop/coin-2', 'ad-video']) new Image().src = 'assets/' + n + '.png';
        }
      }
      if (b) b.classList.toggle('fresh', !!v.badge);
      return !!(b && v.badge);
    },

    /* v0.9.11 chạm nắp ô khoá lúc đang chơi (js/ad-slot.js): mở ô thứ n bằng quảng cáo hoặc o.cost coin.
     * v0.9.46 (người chơi: "thay UI này vào chỗ đề xuất xem ad để lấy slot 5"): bảng theo ảnh mẫu (assets/fail/unlock-slot.png, tools/build-panels-ui.ps1), nút trong suốt đè đúng chỗ (css/style.css › .un-hit). Số ô 5 + giá 900 nằm trong ảnh. Không đủ coin: nút mờ, bấm thì bảng rung.
     * v0.9.56 (người chơi: "thay UI lại cho đồng bộ nhé… đây là UI slot xem ad reward"): mẫu mới, 2 nút Watch Ad + Unlock · 900, đóng bằng nút X (mẫu không có Not Now). */
    showUnlockSlot(o) {
      const poor = o.coins < o.cost;
      this.show(
        '<div class="un-panel"><img class="un-art" src="assets/fail/unlock-slot.png" alt="" draggable="false"><h2 class="sr">Unlock Slot ' + o.n + '</h2>' +
          '<button class="un-hit cancel" data-action="cancel" aria-label="Close"></button>' +
          // v0.9.72 (người chơi: "nếu user không đủ xu thì auto tối nút mua bằng xu đi, chỉ sáng nút xem ad"): như bảng Out of space
          '<button class="un-hit ad' + (poor ? ' lit' : '') + '" data-action="ad" aria-label="Watch an ad to unlock the slot">' + (poor ? '<i class="shine"></i>' : '') + '</button>' +
          // v0.9.180: nút coin luôn sáng (poorTap); thiếu coin: lần 1 bong bóng, lần 2 sang shop, đóng shop → bảng này mở lại
          '<button class="un-hit coins" data-action="coins" aria-label="Unlock for ' + o.cost + ' coins"></button></div>',
        { ad: o.onAd, coins: (v, b) => (poor ? this.poorTap(b, () => this.toShop(() => this.showUnlockSlot(Object.assign({}, o, { coins: BR.Save.data.coins })))) : o.onCoins()), cancel: o.onCancel }, 'dim'
      );
    },

    /* v0.9.160 pop-up gói IAP (người chơi: "thay UI các gói IAP (bạn kiểm tra thêm/xóa text, dùng skill cắt các asset quà còn thiếu vào giúp tôi, xóa logo gemini, ect)" + 4 ảnh
     * No Ads Pack / Mini Pack / Grand Bundle / Venti Bundle): ảnh bảng assets/offers/<gói>.png = ảnh người chơi gửi đã tách nền, quà đúng gói vẽ sẵn trong ảnh (tools/theme-panels/mock-art.cs › Iap*,
     * No Ads Pack thêm đống xu + 2,000 + 4 booster ×3 cắt bằng bg-remover), --u = 1 điểm ảnh bảng (css/style.css › .of-panel). Nút X trong suốt đè nút X của ảnh; nút giá = mặt nút xanh bóng rời
     * assets/offers/<gói>-buy.png nảy + vệt sáng + 3 sao (.promo), chữ "Buy now!" + giá store là HTML (refreshPrices); Venti: dấu MUST HAVE! của ảnh đè đầu phải nút (assets/offers/venti-seal.png).
     * (v0.9.56–0.9.158 bảng No Ads = ảnh mẫu riêng .na-panel + quà HTML; v0.9.112–0.9.158 4 pop-up gói cũ (Starter / Mini / Grand / Venti) + booster / quà Mini HTML, đồng hồ gói khởi đầu.) */
    offerHtml(id, title, desc, now) {
      return '<div class="of-panel of-' + id + '" data-id="' + id + '"><img class="of-art" src="assets/offers/' + id + '.png" alt="" draggable="false"><h2 class="sr">' + title + '</h2><p class="sr">' + desc + '</p>' +
        '<button class="of-hit x" data-action="close" aria-label="Close"></button>' +
        '<button class="of-buy promo" data-action="buy" aria-label="Buy the ' + title + '"><img src="assets/offers/' + id + '-buy.png" alt="" draggable="false"><i class="shine"></i>' + Packs.tw +
        '<span class="of-btxt">' + (now ? '<b class="of-now">' + now + '</b>' : '') + '<span class="of-price"></span></span>' +
        (id === 'venti' ? '<img class="of-seal" src="assets/offers/venti-seal.png" alt="" draggable="false">' : '') + '</button></div>';
    },

    /* Bảng gói No Ads (v0.9.56, người chơi: "thêm UI gói no ads"). Mở từ nút No Ads ở màn hình chính. Nút xanh = mua qua store (js/horus.js › buy, gói CONFIG.noAds, mua một lần),
     * giá là chữ thật theo nước người chơi (refreshPrices). Đã mua: nút ghi Purchased, bấm không mua lại.
     * v0.9.60 cũng tự mở ngay sau quảng cáo xen giữa (CONFIG.noAdsOffer, js/horus.js › afterWin): onClose = vào màn kế khi đóng bảng.
     * v0.9.160 bảng = pop-up gói IAP mới (offerHtml 'noads' — ảnh "No Ads Pack Game UI"): nút giá chỉ ghi giá như bảng cũ */
    showNoAds(onClose) {
      if (BR.Track) BR.Track.iapShow({ show_type: 'pack', skus: [BR.CONFIG.noAds.sku] }); // v0.9.180 đợt 8 tracking
      BR.FX.stopFireworks(this.overlay);
      const C = BR.CONFIG;
      const nb = C.noAds.boosters || 0;
      // (v0.9.180 người chơi: "2 gói remove ads bạn thêm vào text là remove all forced ads": câu cho trình đọc màn hình cũng vậy — ảnh bảng: tools/theme-panels/panels.html › offers/noads)
      this.show(this.offerHtml('noads', 'No Ads Pack', 'Remove all forced ads. ' + (nb ? nb + ' of each booster. ' : '') + Packs.n(C.noAds.coins) + ' coins.', ''), {
        close: () => {
          this.hide();
          if (onClose) onClose();
        },
        buy: () => {
          if (!BR.Save.data.noAds) BR.Horus.buy(BR.CONFIG.noAds);
        },
      }, 'dim');
      this.refreshPrices();
    },

    /* v0.9.112 pop-up bán gói (js/offers.js — chỗ bật, giới hạn): gói CONFIG.bundles id. Mua xong (đơn vào bản lưu): đóng bảng, bảng Congrats ở lớp riêng. o.onClose = sau khi đóng bảng (cả khi mua xong).
     * v0.9.160 ảnh 4 gói mới (offerHtml): chữ nút như ảnh người chơi gửi — Mini "BUY NOW!" + giá, Grand "Buy now!" + giá, Venti chỉ giá */
    showOffer(id, o) {
      const b = BR.CONFIG.bundles.find((x) => x.id === id);
      if (!b) return;
      const opt = o || {};
      if (BR.Track) BR.Track.iapShow({ show_type: 'pack', skus: [b.sku], trigger: 'popup' }); // v0.9.180 đợt 8 tracking: pop-up tự bật
      const done = () => {
        this.hide();
        if (opt.onClose) opt.onClose();
      };
      const desc = Packs.n(b.coins) + ' coins' + (b.boosters ? ', ' + b.boosters + ' of each booster' : '') + (b.infMin ? ', unlimited lives for ' + BR.Horus.infText(b.infMin) : '') + '.';
      this.show(this.offerHtml(id, b.title, desc, id === 'mini' ? BR.T('BUY NOW!') : id === 'venti' ? '' : BR.T('Buy now!')), {
        close: done,
        buy: async () => {
          if (b.once && BR.Horus.starterLeft(Date.now()) <= 0) return;
          const before = BR.Save.data.buys.length;
          await BR.Horus.buy(b);
          if (BR.Save.data.buys.length > before && this.overlay.querySelector('.of-panel[data-id="' + id + '"]')) done();
        },
      }, 'dim');
      this.refreshPrices();
    },

    /* v0.9.181 đợt 15 (D523; người chơi: "Starter giữ trong Shop + pop-up Starter Pack không đếm ngược"): pop-up Starter Pack — ảnh bảng assets/offers/starter.png = ẢNH MẪU GỐC người chơi gửi
     * (../Asset/ui-v0.9.180/starter-pack.png, vốn là pop-up có nút X): tách nền, giữ nút X, gỡ cả đồng hồ + ô giờ, xoá nút BUY vẽ sẵn (tools/cut-card-starter.py … popup). Nút X trong suốt đè nút X
     * của ảnh; nút giá = mặt nút xanh bóng của các pop-up gói (assets/offers/starter-buy.png) nảy + vệt sáng + 3 sao, chữ "BUY $1.99" là HTML như thẻ gói trong Shop (.sh-price.buy — refreshPrices,
     * giá store theo nước). Mua = BR.Horus.buy(gói) — đúng đường thẻ Starter trong Shop; mua xong (đơn vào bản lưu) thì đóng, bảng Congrats ở lớp riêng. Chỗ bật: js/offers.js (Home, perDay).
     * o = { onClose } — sau khi đóng (cả khi mua xong). css/style.css › .sp-panel */
    showStarter(o) {
      const b = BR.CONFIG.bundles.find((x) => x.id === 'starter');
      if (!b) return;
      const opt = o || {};
      if (BR.Track) BR.Track.iapShow({ show_type: 'pack', skus: [b.sku], trigger: 'popup' });
      BR.FX.stopFireworks(this.overlay);
      const done = () => {
        this.hide();
        if (opt.onClose) opt.onClose();
      };
      const desc = Packs.n(b.coins) + ' coins' + (b.boosters ? ', ' + b.boosters + ' of each booster' : '') + (b.infMin ? ', unlimited lives for ' + BR.Horus.infText(b.infMin) : '') + '.';
      this.show(
        '<div class="sp-panel" data-id="starter" role="dialog" aria-label="' + b.title + '"><img class="of-art" src="assets/offers/starter.png" alt="" draggable="false"><h2 class="sr">' + b.title + '</h2><p class="sr">' + desc + '</p>' +
          '<button class="of-hit x" data-action="close" aria-label="Close"></button>' +
          '<button class="sp-buy promo" data-action="buy" aria-label="Buy the ' + b.title + '"><img src="assets/offers/starter-buy.png" alt="" draggable="false"><i class="shine"></i>' + Packs.tw +
          '<span class="sh-price buy" data-p="bundle" data-id="starter"></span></button></div>',
        {
          close: done,
          buy: async () => {
            if (BR.Horus.starterLeft(Date.now()) <= 0) return;
            const before = BR.Save.data.buys.length;
            await BR.Horus.buy(b);
            if (BR.Save.data.buys.length > before && this.overlay.querySelector('.sp-panel')) done();
          },
        }, 'dim'
      );
      this.refreshPrices();
    },

    /* v0.9.181 đợt 15 (D520; người chơi: "Rate Us pop-up" + ảnh mẫu ../Asset/ui-v0.9.181/rate-us-mock.png — bảng xanh viền vàng, gem lục giác cười bám mép trên bảng, vòng cung 5 sao, hộp kem
     * "Show your love by giving Crystal Fill 5 Stars!" ("5 Stars!" đỏ), nút xanh to "Rate Us" đè mép dưới, X đỏ). Bảng dựng trong họ popup của game: khung GRAB rút ngắn assets/rate/panel.png
     * (khung More Lives / Daily Reward, có nút X), mascot + 5 sao cắt nguyên điểm ảnh từ ảnh mẫu (assets/rate/mascot.png, star-1..5.png — tools/build-rate-us.py), nút = mặt nút xanh viền vàng
     * không chữ assets/coinshop/btn-price.png đè mép dưới bảng. Câu + nhãn nút là HTML (BR.T — câu là MỘT khoá 'Show your love|by giving Crystal Fill|*5 Stars!*': dấu | = xuống dòng, phần giữa hai dấu * tô đỏ — người chơi có thể bỏ "5 Stars!" sau). Chuyển động: bảng bung,
     * mascot nhún nhẹ, 5 sao bật ra lần lượt trái → phải rồi nhấp nháy, nút nảy + vệt sáng (.promo). Không thưởng. Chỗ bật + luật: js/offers.js › rateWin (CONFIG.rateUs); iOS không dùng bảng này.
     * o = { onRate() — NGAY trong cú bấm Rate Us (mở store phải nằm trong cú chạm), onClose() — bấm X / Back, onDone() — sau khi bảng thu xong (cả 2 đường) } */
    showRateUs(o) {
      const opt = o || {};
      BR.FX.stopFireworks(this.overlay);
      let shut = false;
      const end = (fn) => {
        if (shut) return;
        shut = true;
        if (fn) fn();
        this.popOut(() => {
          this.hide();
          if (opt.onDone) opt.onDone();
        });
      };
      const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const text = esc(BR.T('Show your love|by giving Crystal Fill|*5 Stars!*')).replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\s*\|\s*/g, '<br>'); // (| = xuống dòng như ảnh mẫu, *…* = đỏ)
      const stars = [1, 2, 3, 4, 5].map((i) => '<img class="ru-star s' + i + '" src="assets/rate/star-' + i + '.png" alt="" draggable="false">').join('');
      this.show(
        '<div class="ru-panel" role="dialog" aria-label="Rate Us"><img class="ru-art" src="assets/rate/panel.png" alt="" draggable="false"><h2 class="sr">Rate Us</h2>' +
          '<span class="ru-stars">' + stars + '</span><img class="ru-mascot" src="assets/rate/mascot.png" alt="" draggable="false">' +
          '<p class="ru-text"><span>' + text + '</span></p>' +
          '<button class="fl-hit x ru-x" data-action="close" aria-label="Close"></button>' +
          '<button class="ru-btn promo" data-action="rate"><img src="assets/coinshop/btn-price.png" alt="" draggable="false"><i class="shine"></i>' + Packs.tw + '<b>' + esc(BR.T('Rate Us')) + '</b></button></div>',
        { close: () => end(opt.onClose), rate: () => end(opt.onRate) }, 'dim'
      );
      // chữ dịch dài hơn tiếng Anh: thu cỡ cho vừa hộp kem / mặt nút (tiếng Anh giữ cỡ gốc)
      const box = this.overlay.querySelector('.ru-text');
      const sp = box && box.firstChild;
      if (sp && BR.I18n && BR.I18n.lang !== 'en') {
        for (let k = 0; k < 12 && sp.getBoundingClientRect().height > box.getBoundingClientRect().height + 0.5; k++) sp.style.fontSize = (parseFloat(getComputedStyle(sp).fontSize) * 0.93).toFixed(2) + 'px';
      }
      this.fit(this.overlay.querySelector('.ru-btn > b'), 0.8);
    },

    /* v0.9.10 quảng cáo có thưởng, màn hình giả: đếm ngược `seconds` giây rồi nút nhận thưởng. v0.9.48: chỉ dùng khi không có quảng cáo thật (js/horus.js › fakeAd), lớp riêng đè lên bảng đang mở như quảng cáo thật, có nút Close để thử đóng sớm. done(true) = xem hết, done(false) = đóng sớm */
    showAd(seconds, done) {
      let left = Math.max(1, Math.round(seconds));
      clearTimeout(this.adTimer);
      const el = document.createElement('div');
      el.id = 'ad-sim';
      el.className = 'overlay dim ad-bg';
      const end = (ok) => {
        clearTimeout(this.adTimer);
        el.remove();
        done(ok);
      };
      const draw = () => {
        el.innerHTML = '<div class="card ad-card"><div class="ad-tag">AD</div><img class="ad-art" src="assets/ad-video.png" alt="" draggable="false">' +
          '<h2>' + BR.T('Rewarded Video') + '</h2><p>' + (left > 0 ? BR.T('Your reward in {n}s…', { n: left }) : BR.T('Thanks for watching!')) + '</p>' +
          (left > 0 ? '<button class="btn big" data-ad="close">' + BR.T('Close') + '</button>' : '<button class="btn big green" data-ad="claim">' + BR.T('Claim Reward') + '</button>') + '</div>';
      };
      const tick = () => {
        left--;
        draw();
        if (left > 0) this.adTimer = setTimeout(tick, 1000);
      };
      el.onclick = (e) => {
        const b = e.target.closest('[data-ad]');
        if (b) end(b.dataset.ad === 'claim');
      };
      draw();
      $('app').appendChild(el);
      this.adTimer = setTimeout(tick, 1000);
    },
    /* v0.9.84 bảng xác nhận mua thử trên trình duyệt (người chơi: "thiết lập trả phí đi để user bấm mua gói (hiện tôi đang bấm vào là hiện đã mua ngay rồi)"; js/horus.js › buy, CONFIG.webPaySheet):
     * Horus SDK trên web mua giả, không có bước trả tiền → bảng dưới đáy màn hình như bảng thanh toán của store: icon + tên game, tên gói + giá, ghi rõ là mua thử không trừ tiền, nút Buy / Cancel
     * (chạm ra ngoài = Cancel). Trong app không hiện: Google Play tự hiện bảng thanh toán thật. o = { name, price } → Promise<true = Buy> */
    showPaySheet(o) {
      return new Promise((resolve) => {
        const el = document.createElement('div');
        el.id = 'pay-sim';
        el.className = 'overlay pay-bg';
        el.innerHTML = '<div class="ps-sheet" role="dialog" aria-label="Confirm purchase"><div class="ps-head"><img class="ps-ico" src="assets/icon-192.png" alt="" draggable="false"><span class="ps-app">Crystal Fill</span>' +
          '<b class="ps-test">TEST</b></div><div class="ps-item"><b class="ps-name"></b><b class="ps-price"></b></div>' +
          '<p class="ps-note">' + BR.T('Test purchase in the browser: no real payment. In the app, Google Play takes the payment.') + '</p>' +
          '<button class="ps-buy" data-pay="buy">' + BR.T('Buy') + '</button><button class="ps-cancel" data-pay="cancel">' + BR.T('Cancel') + '</button></div>';
        el.querySelector('.ps-name').textContent = o.name;
        el.querySelector('.ps-price').textContent = o.price;
        let done = false;
        el.onclick = (e) => {
          const b = e.target.closest('[data-pay]');
          if (done || (!b && e.target.closest('.ps-sheet'))) return;
          done = true;
          BR.Audio.click();
          el.remove();
          resolve(!!b && b.dataset.pay === 'buy');
        };
        $('app').appendChild(el);
      });
    },

    /* v0.9.60 quảng cáo xen giữa giả (js/horus.js › fakeInter: trình duyệt, APK thử chưa có id quảng cáo): lớp riêng như showAd, `seconds` giây sau mới có nút Close; done() lúc đóng */
    showInterAd(seconds, done) {
      let left = Math.max(1, Math.round(seconds));
      clearTimeout(this.adTimer);
      const el = document.createElement('div');
      el.id = 'ad-sim';
      el.className = 'overlay dim ad-bg';
      const draw = () => {
        el.innerHTML = '<div class="card ad-card"><div class="ad-tag">AD</div><img class="ad-art" src="assets/ad-video.png" alt="" draggable="false">' +
          '<h2>' + BR.T('Advertisement') + '</h2><p>' + (left > 0 ? BR.T('You can close this ad in {n}s…', { n: left }) : BR.T('Thanks for watching!')) /* (v0.9.181 đợt monet D550: đóng quảng cáo xen giữa nay về lại bảng thắng / nhận thưởng dự phòng D553, không sang màn kế — bỏ câu "Your next level is ready") */ + '</p>' +
          (left > 0 ? '' : '<button class="btn big" data-ad="close">' + BR.T('Close') + '</button>') + '</div>';
      };
      const tick = () => {
        left--;
        draw();
        if (left > 0) this.adTimer = setTimeout(tick, 1000);
      };
      el.onclick = (e) => {
        if (!e.target.closest('[data-ad]')) return;
        clearTimeout(this.adTimer);
        el.remove();
        done();
      };
      draw();
      $('app').appendChild(el);
      this.adTimer = setTimeout(tick, 1000);
    },

    // v0.9.62 lựa chọn nhỏ đè lên bảng đang mở (vùng GDPR: Privacy Policy / Privacy Settings, js/horus.js › privacy): bấm một mục hoặc ra ngoài thì đóng, bảng bên dưới giữ nguyên
    /* v0.9.180 chữ đã dịch dài hơn tiếng Anh (nút giá "ACQUISTA $19.99", nhãn tim "Pleines", "LIVELLO 12"…): thu cỡ chữ cho vừa ô. Tiếng Anh không đo, giữ y như cũ.
     * Ô co theo chữ (rộng = chữ) thì so với ô cha. Ô đang ẩn (rộng 0) bỏ qua — lần hiện sau gọi lại. room = phần bề ngang ô được dùng. */
    fit(el, room) {
      if (!el) return;
      if (el.style.fontSize) el.style.fontSize = '';
      if (!BR.I18n || BR.I18n.lang === 'en') return;
      let box = el.getBoundingClientRect().width;
      if (!box) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      const w = r.getBoundingClientRect().width;
      if (Math.abs(box - w) < 1.5 && el.parentElement) box = el.parentElement.getBoundingClientRect().width;
      const max = box * (room || 0.9);
      if (w > max) el.style.fontSize = ((parseFloat(getComputedStyle(el).fontSize) * max) / w).toFixed(2) + 'px';
    },
    // v0.9.180 đổi ngôn ngữ (BR.I18n.onChange): viết lại chữ đang hiện — HUD màn chơi, nút Level ở Home, thanh tim, ổ khoá booster, nút giá, chữ cố định của hướng dẫn; đợt 14 + các màn / bảng đang mở (relangOpen)
    relang() {
      if (this.lastDef) this.setLevel(this.lastDef);
      const lv = document.querySelector('#home .hm-lv');
      if (lv && this.homeLevel) {
        lv.textContent = BR.T('Level {n}', { n: this.homeLevel });
        this.fit(lv);
      }
      this.refreshLives();
      this.refreshPrices();
      if (BR.Game && BR.Game.state) BR.Game.refreshHud();
      if (BR.Tutorial && BR.Tutorial.relang) BR.Tutorial.relang();
      this.relangOpen();
    },
    /* v0.9.180 đợt 14 (người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — máy thật TCL T442M, lỗi 3: mở Shop → ⚙ → LANGUAGES → 日本語 → về Shop: nút mua
     * đã ghi 購入 nhưng dải SPECIAL OFFERS / BUNDLES / COINS và câu "Remove all forced ads" vẫn tiếng Anh dù đã có bản dịch): relang chỉ viết lại HUD / nút Level / giá, không vẽ lại màn đang mở
     * bên dưới bảng chọn ngôn ngữ. Nay mọi màn có chữ sống đang mở đều viết lại: Shop vẽ lại cả danh sách (showCoinShop giữ chỗ đang cuộn, thẻ đứng yên, không tính là lần hiện mới);
     * sổ Collection dựng lại trang đang xem (nhãn LEVEL n, dải LEVELS a – b); chữ sống của bảng đang nằm ở lớp overlay viết lại tại chỗ (2 nút rời của Settings trong màn, dòng "Hold to see the board",
     * bong bóng "Free Play On", chữ "BUY NOW!" của pop-up gói, "Tap to Continue"), bong bóng thiếu coin + câu báo nhỏ đang hiện thì bỏ (câu cũ). Chữ vẽ sẵn trong ảnh vẫn tiếng Anh (bước 2). */
    relangOpen() {
      if (this.shopOn) this.showCoinShop();
      const cl = $('coll');
      const pg = this.collOn && !this.collFlipping && cl.querySelector('.cl-page');
      if (pg) cl.replaceChild(this.collPageEl(this.collPage), pg);
      const o = this.overlay;
      if (o.classList.contains('hidden')) return;
      const put = (sel, key) => o.querySelectorAll(sel).forEach((e) => { e.textContent = BR.T(key); });
      put('.fl-peek', 'Hold to see the board');
      put('.free-on', 'Free Play On');
      put('.in-tap', 'Tap to Continue');
      put('.of-mini .of-now', 'BUY NOW!');
      put('.of-panel:not(.of-mini) .of-now', 'Buy now!');
      const tip = o.querySelector('.poor-tip');
      if (tip) tip.remove();
      if (o.querySelector('.dr-panel')) this.refreshDaily(); // v0.9.181 Daily Reward (D517): chữ sống của bảng viết lại (tiêu đề vẽ trong ảnh còn tiếng Anh — bước 2)
      const sv = o.querySelector('.set-pill.save b');
      if (sv) sv.dataset.t = BR.T(sv.closest('.set-pill').classList.contains('saved') ? 'PROGRESS SAVED' : 'SAVE PROGRESS');
      const na = o.querySelector('.set-pill.set-noads b');
      if (na) na.dataset.t = BR.T('NO ADS');
      const hp = o.querySelector('.set-pill.set-help b'); // v0.9.181 đợt 17 (D533): nút rời thứ ba HELP!
      if (hp) hp.dataset.t = BR.T('HELP!');
      if ((sv || na || hp) && this.setFit) this.setFit(); // (cỡ chữ các nút rời theo câu mới — fitPills của showSettings)
    },
    /* v0.9.180 (người chơi: "phần ngôn ngữ ở nút ngôn ngữ bạn gen thêm các ngôn ngữ để user chọn" → "làm các ngôn ngữ tiếng latin trước, dịch thêm nhật, hàn nếu được"): bảng chọn ngôn ngữ,
     * mở từ Settings › LANGUAGES. Mỗi ngôn ngữ một nút ghi tên bằng chính ngôn ngữ đó (BR.I18n.LANGS); nút đang dùng xanh lá + dấu ✓. Chọn → đổi ngay (chữ trong game + bảng này vẽ lại),
     * X hoặc chạm lớp tối → về Settings (back). Chữ vẽ sẵn trong ảnh các bảng (tiêu đề, tên gói, nút trong ảnh) còn tiếng Anh tới bước 2 (js/i18n.js). css/style.css › .lang-panel */
    showLanguages(back) {
      const I = BR.I18n;
      this.show(
        '<i class="lang-bg" data-action="back"></i><div class="lang-panel" data-action="stay" role="dialog" aria-label="' + BR.T('Languages') + '"><h2 class="lang-title">' + BR.T('LANGUAGES') + '</h2>' +
          '<button class="lang-x" data-action="back" aria-label="' + BR.T('Close') + '"><img src="assets/shop/close.png" alt="" draggable="false"></button><div class="lang-list">' +
          I.LANGS.map((l) => '<button class="lang-btn' + (l[0] === I.lang ? ' on' : '') + '" data-action="pick" data-arg="' + l[0] + '" lang="' + l[0] + '">' + l[1] + '</button>').join('') + '</div></div>',
        {
          back: () => back(),
          pick: (code) => {
            if (code === I.lang) return;
            I.set(code);
            this.showLanguages(back); // vẽ lại: tiêu đề theo ngôn ngữ mới, dấu ✓ sang nút vừa chọn
          },
        },
        'dim'
      );
    },
    showChoice(title, items) {
      const el = document.createElement('div');
      el.className = 'choice';
      el.innerHTML = '<div class="card"><h2>' + BR.T(title) + '</h2>' + items.map((it, k) => '<button class="btn" data-k="' + k + '">' + BR.T(it[0]) + '</button>').join('') + '</div>';
      el.onclick = (e) => {
        e.stopPropagation();
        const b = e.target.closest('[data-k]');
        if (!b && e.target.closest('.card')) return;
        el.remove();
        if (b) {
          BR.Audio.click();
          items[+b.dataset.k][1]();
        }
      };
      this.overlay.appendChild(el);
    },

    /* Bảng Settings (nút ⚙). v0.9.33 (người chơi: "áp dụng UI setting mới"): bảng theo ảnh mẫu (assets/settings/, tools/build-panels-ui.ps1), toạ độ trong bảng = ảnh mẫu trừ gốc 100, 660 (biến --u, css/style.css).
     * v0.9.35 (người chơi: "UI setting zoom out như 1 layer đè lên màn hình (không đổi hẳn màn hình như bản hiện tại)… Setting ngoài home đang có 2 nút đỏ và xanh, bạn sửa nút đỏ thành "Log in", nút xanh là "Support". Trong màn hình chơi, 2 nút này của setting đổi lại, nút đỏ là "Quit" user bấm vào sẽ hiện UI level fail nút xanh bỏ đi"):
     * lớp đè lên màn đang mở, bung ra từ giữa. Ở màn hình chính: Log in (chưa có: báo sắp có), Support (v0.9.48: email hỗ trợ của Horus SDK, js/horus.js › contact). Trong màn chơi (o.inGame): Quit + Replay (v0.9.37, người chơi: "UI setting trong màn hình chơi thêm lại nút xanh ghi "Replay""). Không còn nút Save / Cancel: đóng bảng (X) là lưu, âm lượng áp ngay.
     * (v0.9.33–0.9.34: phủ cả màn hình với nền bàn, thanh tim + coin, thẻ Name, 2 nút vàng Chơi lại + Home.)
     * v0.9.56 (người chơi: "thay UI lại cho đồng bộ nhé, đây là UI setting (setting ở home thì nút đỏ đổi thành "Rate Us", nút xanh thành "Help")"): mẫu mới 1084 × 1451, toạ độ = điểm ảnh ảnh mẫu (biến --u, css/style.css › .set-panel).
     * Hàng theo mẫu: âm thanh · nhạc (ray xanh + dải vàng tới tâm núm + núm tím, đều là ảnh cắt từ mẫu) · nút Languages (mới có tiếng Anh: báo sắp có) · Save progress (chỉ lưu lựa chọn, game luôn lưu tiến độ; thay hàng Notifications).
     * Ở màn hình chính: Rate Us (hộp đánh giá của store, js/horus.js › rate) + Help (email hỗ trợ, như nút Support cũ); trong màn chơi: Quit + Replay. Bấm 5 lần vào chữ Settings → o.dev() (bảng công cụ, showMenu, người chơi yêu cầu ở v0.9.17).
     * v0.9.62 (người chơi: "đổi "Rate us" -> "Privacy""): nút đỏ ở màn hình chính là Privacy (link Privacy Policy, js/horus.js › privacy; luật SDK: Settings luôn có link này).
     * o = { sound 0–1, music 0–1, progress, inGame, onSound(v), onMusic(v), close(giá trị), quit(giá trị), replay(giá trị), dev(giá trị) } */
    showSettings(o) {
      const A = 'assets/settings/';
      const v = { sound: o.sound, music: o.music, progress: o.progress };
      const box = (x, y, w, h) => '--x:' + x + ';--t:' + y + ';--w:' + w + ';--h:' + h;
      const hit = (act, x, y, w, h, r, name) => '<button class="set-hit" data-action="' + act + '" aria-label="' + name + '" style="' + box(x, y, w, h) + ';--r:' + r + '"></button>';
      const icon = (key, x, y, w, h) => '<img class="set-ico" data-ico="' + key + '" alt="" draggable="false" style="' + box(x, y, w, h) + '">';
      const slider = (key, y, name) => '<div class="set-slider" data-key="' + key + '" role="slider" aria-label="' + name + '" style="--t:' + y + '">' +
        '<img class="tr" src="' + A + 'track.png" alt="" draggable="false"><img class="fill" src="' + A + 'fill.png" alt="" draggable="false"><img class="knob" src="' + A + 'knob.png" alt="" draggable="false"></div>';
      // v0.9.180 (người chơi: "để 1 nút buy no ads pack/no ads ở setting trong màn hình chơi" + ảnh bảng PAUSE mẫu có nút Remove Ads): trong màn chơi, chưa tắt quảng cáo → ảnh bảng có thêm
      // một nút xanh dưới SAVE PROGRESS (panel-game-ads.png — tools/build-panel-noads.py, hộp kem cao thêm DY = 200 đơn vị), chữ "NO ADS" + huy hiệu ADS là HTML; bấm = bảng No Ads Pack, đóng → về Settings
      const ads = !!o.inGame && !BR.Save.data.noAds;
      /* v0.9.180 đợt 10 (người chơi: "thay nút no ads trên setting bằng nút này [nút bóng viền vàng], đồng bộ nút cho cả nút progress. UI setting trong game bỏ nút language (chỉ để ở UI setting
       * ngoài home) nút save progress đang là màu xanh, khi user bấm vào thì chuyển sang "Progress saved" + nút chuyển sang màu cam và lưu tiến trình đang chơi dở cho user … nhớ xếp lại vị trí
       * các nút theo skill wireframe cho phù hợp"): bảng TRONG MÀN CHƠI không còn LANGUAGES; ảnh bảng không còn nút nào vẽ sẵn trong hộp kem (tools/build-panel-noads.py) — SAVE PROGRESS và
       * NO ADS là lớp nút rời .set-pill cắt từ ảnh nút của người chơi (tools/build-settings-buttons.py: btn-pill-green / btn-pill-orange / btn-noads.png) + chữ thật BR.T co cho vừa nút (fitPill).
       * Thứ tự: Music, Sound, SAVE PROGRESS, NO ADS (chỉ khi chưa tắt quảng cáo), Quit / Replay. Bố cục theo skill game-ui-wireframe (đơn vị bảng): nút 608 × 184 giữa hộp kem (trái 244),
       * Sound hết ở 689 → cách 47 → SAVE PROGRESS 736 → cách 48 → NO ADS 968 → lề dưới 40 → đáy hộp kem; bảng cao 1553,3 (có NO ADS) / 1321,1 (không) — Quit / Replay dời DY.
       * Bảng ở Home giữ nguyên (LANGUAGES + SAVE PROGRESS vẽ sẵn trong panel-home.png). (đợt 9: panel-game-ads cao thêm 200, nút NO ADS 259.6, 1091.8, 577.8 × 152.1 cắt từ ảnh bảng)
       * v0.9.180 đợt 11 (người chơi: "đổi 2 nút bóng mới sang kiểu nút cũ nhé" — xác nhận: trong màn chơi về kiểu cũ, Home giữ nguyên): 2 nút rời .set-pill nay là NÚT XANH VIỀN VÀNG KIỂU CŨ
       * (cùng họ LANGUAGES / SAVE PROGRESS của bảng Home, Quit / Replay) cắt đúng điểm ảnh từ nút trống chữ của ảnh bảng v0.9.180 — btn-old-green.png, bản cam btn-old-orange.png chỉ đổi thân xanh,
       * mặt nạ vệt sáng btn-old-mask.png (tools/build-settings-buttons.py; ảnh 525 × 128 điểm ảnh ảnh bảng, hình nút 519 × 122 ở 3, 3 = 576,67 × 135,56 đơn vị). NO ADS: huy hiệu ADS
       * assets/noads/badge.png + chữ thật như trước đợt 10; chữ kiểu chữ nút cũ (css .set-pill b). Phần còn lại của đợt 10 giữ: không LANGUAGES, cam "PROGRESS SAVED" + nảy, NO ADS nảy + vệt sáng + 3 sao.
       * Bố cục lại theo skill game-ui-wireframe với cỡ nút cũ (đơn vị bảng = điểm ảnh ảnh bảng ÷ 0,9): nút 576,67 × 135,56 giữa hộp kem (trái 258,89 — tâm 547,22 = tâm hộp kem), Sound hết ở 689
       * → cách 47,7 → SAVE PROGRESS 736,67 → cách 47,8 → NO ADS 920 → lề dưới 40 → đáy hộp kem; bảng cao 1456,67 (có NO ADS) / 1273,33 (không) — tools/build-panel-noads.py; vùng bấm = bề ngang đúng hình nút,
       * cao 152,1 như 2 nút cùng kiểu của bảng Home (dư 8,27 trên + dưới hình nút, không thấy: khung nhỏ nhất 375 × 553 vẫn chạm ≥ 37 px — hình nút cao 99,7 px trên khung wireframe 886, R16 ≥ 64).
       * (đợt 10: nút bóng 608 × 184 ở 244, 736 / 968; bảng cao 1553,33 / 1321,11; DY 102.22 / −130)
       * v0.9.181 đợt 17 (D533, người chơi: "nút quit chuyển thành màu đỏ, kéo dài UI để thêm 1 nút Help! cũng màu xanh" — chỉ bảng TRONG MÀN CHƠI, bảng Home giữ nguyên): nút Quit ĐỎ vẽ trong
       * ảnh bảng (tools/build-panel-noads.py › quit_red: chỉ thân xanh + viền chữ đổi sang đỏ của nút X cùng bảng); thêm nút rời thứ ba HELP! (nút xanh kiểu cũ btn-old-green.png, chữ thật
       * BR.T('HELP!') co bằng fitPill) dưới cùng hộp kem: dưới NO ADS ở 1103,33 (chưa tắt quảng cáo) hoặc dưới SAVE PROGRESS ở 920 (đã tắt) — cùng cỡ 576,67 × 135,56, cùng khe 47,8, lề dưới 40;
       * hộp kem + bảng cao thêm đúng một ô nút 183,33: bảng cao 1640 (có NO ADS) / 1456,67 (không), Quit / Replay dời DY 188.89 / 5.56 (đợt 11: 5.56 / −177.78). Bấm HELP! = hành động 'help'
       * dùng chung với nút Help của bảng Home (BR.Horus.contact — email hỗ trợ; muốn đổi sang "cách chơi" thì sửa MỘT chỗ: actions.help bên dưới). */
      const DY = !o.inGame ? 0 : ads ? 188.89 : 5.56;
      const HELP_Y = ads ? 1103.33 : 920; // (đỉnh hình nút HELP!, đơn vị bảng — NO ADS 920 + 135,56 + 47,77)
      const G = BR.Game;
      const saved0 = !!o.inGame && !!G && !!G.progressSaved && !!G.progressSaved();
      const pill = (cls, y, art, text, more, ico) => '<span class="set-pill ' + cls + '" style="--t:' + y + '">' + art + '<span class="lb">' + (ico || '') + '<b data-t="' + text + '">' + text + '</b></span>' + (more || '') + '</span>';
      const bed = (n, c) => '<img class="bed ' + c + '" src="' + A + n + '.png" alt="" draggable="false">';
      const btn = (c, x, n) => '<img class="set-btn ' + c + '" src="' + A + n + '.png" alt="" draggable="false" style="--x:' + x + ';--t:' + (1123.37 + DY).toFixed(2) + '">'; // (lớp nút rời Quit / Replay — đợt 17, D533)
      this.show(
        '<div class="set-panel ' + (o.inGame ? 'game' : 'home') + (ads ? ' ads' : '') + (o.inGame && o.noQuit ? ' noquit' : '') + '"><img class="set-art" src="' + A + 'panel-' + (o.inGame ? 'game' : 'home') + (ads ? '-ads' : '') + '.png" alt="" draggable="false"><h2 class="sr">Settings</h2><i class="set-title"></i>' +
          // v0.9.138 (người chơi: "Dùng ảnh này … để thay UI setting, nhớ đổi chữ (font chữ trong ảnh đang sai)"): bảng = ảnh mẫu Settings người chơi gửi
          // (tools/theme-panels/settings-art.cs, chữ viết lại bằng font game) — nốt nhạc + thanh Music ở trên, loa + thanh Sound ở dưới như mẫu; mọi ô theo số đo ảnh mới
          // (trước: X 946, 113, 124 · Sound 355 / Music 507 · Languages 242, 675, 600 × 151 · Quit / Privacy 144, 1145, 378 × 153 · Replay / Help 562, 1145, 378 × 153)
          hit('close', 898, 127, 181, 181, 90, 'Close') +
          icon('music', 124, 382.6, 156, 164) + slider('music', 417.5, 'Music volume') +
          icon('sound', 124, 551.1, 173, 169) + slider('sound', 583.8, 'Sound volume') +
          // v0.9.140 (người chơi: "nút quit màu đỏ. làm lại các nút như nút này"): 3 nút của mẫu thay bằng nút viền vàng vẽ lại (Languages xanh dương, Quit đỏ / Privacy xanh lá, Replay / Help vàng)
          // — vùng bấm theo ô nút mới (tools/theme-panels/mock-art.js › settings, điểm ảnh ÷ 0,9); v0.9.138: Languages 145, 759.3, 806.6 × 152.1 · Quit 97.7, 1133.5 · Replay 567, 1133.2, 433 × 171
          // (vùng bấm Languages cao 152 như v0.9.138, dư 8 trên + dưới nút vẽ 135,7: khung hẹp nhất vẫn chạm ≥ 37 px)
          // (v0.9.154 người chơi: "thu ngắn nút lại. 2 nút quit và replay cho dài ra thêm": Languages 520 rộng giữa hộp, 2 nút dưới 392 rộng — tools/theme-panels/panels.html › SET_LANG, SET_L, SET_R ÷ 0,9;
          // trước: Languages 165.1 × 766.8 · Quit / Privacy 115.8 · Replay / Help 572.1, 407 rộng)
          // (v0.9.178 nút LANGUAGES lên 11,3 điểm ảnh bảng — giữa thanh Sound và hàng Save progress: 679 ÷ 0,9 − 7,7, trước 759.3)
          // v0.9.180 (người chơi: "UI setting thì đổi lại "save progress" thành dạng nút … nút Privacy để thành dạng link (chữ có underline) cũng được"): hàng Save progress (chữ + ô tick, chỉ lưu
          // lựa chọn) → nút SAVE PROGRESS cùng cỡ LANGUAGES (tools/theme-panels/panels.html › SET_SAVE 233.6, 811, 520 × 122.1 ÷ 0,9); LANGUAGES lên 632 cho 2 nút cách đều (khe 57) —
          // 632 ÷ 0,9 − 8,2; bấm SAVE PROGRESS = lưu ngay + đẩy lên cloud save (BR.Horus.saveProgress). Ở Home: Privacy = chữ "Privacy Policy" gạch chân trong ảnh, vùng bấm như nút cũ.
          // (v0.9.62 – v0.9.178: hit progress 214.4, 937.6, 688.6 × 125.4 bật / tắt ô tick assets/settings/check.png; LANGUAGES 746.7)
          (o.inGame
            ? // v0.9.180 đợt 10: nút SAVE PROGRESS xanh → bấm = lưu ván đang chơi dở (BR.Game.saveProgress) → cam "PROGRESS SAVED" (mở lại bảng vẫn cam khi BR.Game.progressSaved()); vùng bấm = đúng hình nút
              // (đợt 11: nút cũ 576,67 × 135,56 ở 258,89, 736,67, vùng bấm cao 152,1 từ 728,4 — đợt 10: nút bóng 244, 736, 608 × 184, bo 92, ảnh btn-pill-green / -orange)
              hit('progress', 258.89, 728.4, 576.67, 152.1, 55, 'Save progress') + pill('save' + (saved0 ? ' saved' : ''), 736.67, bed('btn-old-green', 'g') + bed('btn-old-orange', 'o'), saved0 ? BR.T('PROGRESS SAVED') : BR.T('SAVE PROGRESS'))
            : hit('language', 259.6, 694, 577.8, 152.1, 48, 'Languages') + hit('progress', 259.6, 892.9, 577.8, 152.1, 48, 'Save progress')) +
          // (v0.9.180 đợt 9, người chơi: "nút no ads trong setting in game làm hiệu ứng sáng loáng chạy qua + anim nhảy nhảy cho hút mắt": lớp nảy cắt từ ảnh bảng + miếng nền kem che nút vẽ sẵn)
          // v0.9.180 đợt 10: nút NO ADS = ảnh nút của người chơi (btn-noads.png: huy hiệu ADS vẽ sẵn, chữ thật bên phải huy hiệu); vẫn nảy + vệt sáng (cắt theo hình nút: btn-pill-mask.png) + 3 sao
          // ("3 ngôi sao giữ"); vùng bấm đứng trước lớp nảy trong DOM (css: bấm giữ → lớp nảy lún 8 %)
          // v0.9.180 đợt 11: nút NO ADS = nút xanh kiểu cũ (btn-old-green.png) + huy hiệu ADS đỏ assets/noads/badge.png + chữ thật "NO ADS" như trước đợt 10; vệt sáng cắt theo hình nút cũ
          // (btn-old-mask.png); hình nút ở 920, vùng bấm cao 152,1 từ 911,73 — đợt 10: hit 244, 968, 608 × 184, bo 92; ảnh btn-noads.png có huy hiệu vẽ sẵn
          (ads ? hit('noads', 258.89, 911.73, 576.67, 152.1, 55, 'No Ads') + pill('set-noads promo', 920, bed('btn-old-green', 'na-art') + '<i class="shine"></i>', BR.T('NO ADS'), Packs.tw, '<img class="bdg" src="assets/noads/badge.png" alt="" draggable="false">') : '') +
          // v0.9.181 đợt 17 (D533): nút HELP! xanh (nút rời thứ ba, luôn có trong màn chơi) — vùng bấm như 2 nút trên: ngang = hình nút, cao 152,1 từ HELP_Y − 8,27
          (o.inGame ? hit('help', 258.89, +(HELP_Y - 8.27).toFixed(2), 576.67, 152.1, 55, 'Help') + pill('set-help', HELP_Y, bed('btn-old-green', 'g'), BR.T('HELP!')) : '') +
          // (v0.9.164 người chơi: "cho 2 nút này to lên, chữ căn giữa": SET_L / SET_R 410 × 172 ÷ 0,9 — trước 392 × 140,6: 95.6 / 553.3 × 1141.1, 435.6 × 156.2)
          // (v0.9.178 người chơi: "… căn giữa 2 asset trên và dưới (nằm giữa khung)": 2 nút xuống 2 điểm ảnh bảng (khe 21 / 21) — 1014 ÷ 0,9, trước 1124.4)
          // v0.9.181 đợt 17 (D533, việc thêm — người chơi xem ảnh nút Quit bị khoá xám: "nút quit biến mất luôn chứ k để đen như kia nhé, đồng thời khi nút quit biến mất thì căn giữa lại nút replay"):
          // trong màn chơi Quit / Replay không còn vẽ trong ảnh bảng — 2 lớp nút rời .set-btn cắt đúng điểm ảnh (btn-quit-red.png, btn-replay-green.png 416 × 178, hình nút ở 3, 3 —
          // tools/build-panel-noads.py), đặt đúng chỗ cũ (ảnh nút lệch −3 điểm ảnh = −3,33 đơn vị so với vùng bấm). Đang khoá Quit (o.noQuit — luật D532 CONFIG.ftue.lockQuit, không đổi):
          // KHÔNG vẽ nút Quit (không ảnh, không vùng bấm), Replay ra giữa hàng: hình nút ở 320 = tâm thân bảng 547,78 − nửa nút 227,78 (ảnh bảng: x 288 = 493 − 205).
          (o.inGame
            ? (o.noQuit ? '' : hit('quit', 82.2, 1126.7 + DY, 455.6, 191.1, 86, 'Quit') + btn('quit', 78.89, 'btn-quit-red')) +
              hit('replay', o.noQuit ? 320 : 546.7, 1126.7 + DY, 455.6, 191.1, 86, 'Replay') + btn('replay', o.noQuit ? 316.67 : 543.33, 'btn-replay-green')
            : hit('privacy', 82.2, 1126.7, 455.6, 191.1, 86, 'Privacy') + hit('help', 546.7, 1126.7, 455.6, 191.1, 86, 'Help')) + '<span class="set-version" dir="ltr"></span></div>',
        {
          close: () => o.close(v),
          quit: () => o.quit(v),
          replay: () => o.replay(v),
          // v0.9.180 bảng chọn ngôn ngữ (UI.showLanguages); quay lại Settings giữ âm lượng đang kéo (v)
          language: () => this.showLanguages(() => this.showSettings(Object.assign(o, { sound: v.sound, music: v.music, progress: v.progress }))),
          // v0.9.180 đợt 10: trong màn chơi = lưu ván dở (js/game.js › saveProgress → true khi đã lưu) rồi nút đổi sang cam; ở Home (và khi Game chưa có hàm này) = lưu máy + cloud như trước
          progress: () => {
            if (!o.inGame || !G || !G.saveProgress) return void BR.Horus.saveProgress();
            if (G.saveProgress()) markSaved();
          },
          noads: () => {
            if (BR.Track) BR.Track.ctx({ placement: 'settings', trigger: 'click' }); // v0.9.180 đợt 8 tracking: iap_show placement settings
            this.showNoAds(() => this.showSettings(Object.assign(o, { sound: v.sound, music: v.music, progress: v.progress })));
          },
          privacy: () => BR.Horus.privacy(),
          help: () => BR.Horus.contact(),
        }
      );
      const root = this.overlay.querySelector('.set-panel');
      root.querySelector('.set-version').textContent = BR.Horus.buildLabel();
      // v0.9.181 (người chơi: "tắt nút quit trong setting in game khi user chơi cho đến level khi user được đẩy ra home"): o.noQuit (D532) — từ việc thêm đợt 17 (D533) nút Quit không được vẽ
      // (xem chỗ dựng hàng Quit / Replay phía trên), Replay ra giữa; trước đó: nút Quit phủ bản sao xám .set-hit.off + disabled
      /* v0.9.180 đợt 10 chữ trên 2 nút rời (.set-pill b): cỡ chữ lớn nhất theo nét chữ ảnh nút của người chơi (--fs, đơn vị bảng), dài hơn chỗ trống thì co lại; còn dưới 72 % mà câu có dấu cách
       * → xuống 2 dòng cân nhau rồi co tiếp cho vừa (14 ngôn ngữ: "SALVAR PROGRESSO", "ЗБЕРЕГТИ ПРОГРЕС", "SEM ANÚNCIOS" …). Đo bằng offsetWidth (không dính hiệu ứng bung bảng); font tải xong đo lại.
       * v0.9.180 đợt 11 (nút kiểu cũ): cỡ chữ lớn nhất 55,8 = cỡ chữ SAVE PROGRESS vẽ trong ảnh bảng Home (50,2 điểm ảnh ÷ 0,9 — tools/theme-panels/panels.html › sizeOf); chỗ cho chữ = mặt nút 552 trừ lề 24 mỗi bên, trừ 0,16 cỡ chữ viền → 496;
       * NO ADS trừ thêm huy hiệu 92 + khe 18 → 386; 2 dòng phải nằm gọn trong mặt nút cao 102 → cỡ chữ ≤ 40. (đợt 10 nút bóng: 500 / 300, cỡ 66 / 78, 2 dòng ≤ 50) */
      const fitPill = (el) => {
        const b = el && el.querySelector('b');
        if (!b) return;
        const u = root.offsetWidth / 1084;
        const na = el.classList.contains('set-noads');
        const maxW = (na ? 386 : 496) * u;
        const maxFs = 55.8;
        const text = b.dataset.t.replace(/\n/g, ' ');
        const put = (t, fs) => {
          b.textContent = t;
          b.dataset.t = t;
          b.style.setProperty('--fs', fs);
          return b.offsetWidth;
        };
        let fs = maxFs;
        let w = put(text, fs);
        if (!w || !u) return;
        if (w > maxW && maxW / w < 0.72 && text.includes(' ')) {
          // 2 dòng: ngắt ở dấu cách gần giữa câu nhất; 2 dòng phải nằm gọn trong mặt nút (cao 102 — đợt 10 nút bóng 139 → ≤ 50) → cỡ chữ ≤ 40
          let cut = -1;
          for (let k = text.indexOf(' '); k >= 0; k = text.indexOf(' ', k + 1)) if (cut < 0 || Math.abs(k - text.length / 2) < Math.abs(cut - text.length / 2)) cut = k;
          fs = Math.min(maxFs, 40);
          w = put(text.slice(0, cut) + '\n' + text.slice(cut + 1), fs);
        }
        if (w > maxW) put(b.dataset.t, Math.floor(fs * (maxW / w) * 10) / 10);
      };
      const fitPills = () => root.isConnected && root.querySelectorAll('.set-pill').forEach(fitPill);
      this.setFit = fitPills; // (v0.9.180 đợt 14: đổi ngôn ngữ lúc bảng đang mở → relangOpen đo lại chữ 2 nút)
      fitPills();
      if (root.querySelector('.set-pill') && document.fonts && document.fonts.ready) document.fonts.ready.then(fitPills);
      // nút SAVE PROGRESS vừa lưu xong: ảnh cam hiện lên (css .set-pill.saved), chữ đổi, nút nảy nhẹ một nhịp (set-save-pop — chỉ transform)
      const markSaved = () => {
        const el = root.querySelector('.set-pill.save');
        if (!el) return;
        const b = el.querySelector('b');
        b.dataset.t = BR.T('PROGRESS SAVED');
        el.classList.add('saved');
        fitPill(el);
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
      };
      const sliders = [...root.querySelectorAll('.set-slider')];
      const sync = () => {
        for (const sl of sliders) {
          const x = v[sl.dataset.key];
          sl.style.setProperty('--v', x);
          sl.classList.toggle('on', x > 0);
          sl.setAttribute('aria-valuenow', Math.round(x * 100));
        }
        root.querySelector('[data-ico="sound"]').src = A + (v.sound > 0 ? 'sound' : 'mute') + '.png';
        root.querySelector('[data-ico="music"]').src = A + 'music.png';
      };
      // thanh trượt: chạm / kéo; cuối thanh = hết cỡ, sát đầu thanh = 0; thả tay nghe thử một tiếng. Ray 627 điểm ảnh mẫu, tâm núm chạy từ 39 tới 588 (v0.9.62: núm hết cỡ che hết đầu ray; trước 45 → 582)
      // v0.9.74 thanh góc vuông: thân núm phủ qua 2 đầu thanh 2 điểm → tâm núm 28 → 599 (css/style.css › .set-slider .knob)
      // v0.9.138 ảnh mẫu mới: ảnh thanh 676 đơn vị, rãnh 8,8 → 667,9; thân núm (ảnh 130, thân 19,3..110,2) vẫn phủ qua 2 đầu rãnh 2 đơn vị → tâm núm 52,25 → 624,45
      for (const sl of sliders) {
        const key = sl.dataset.key;
        let held = false;
        const follow = (e) => {
          const r = sl.getBoundingClientRect();
          const t = (((e.clientX - r.left) / r.width) * 676 - 52.25) / 572.2;
          v[key] = t < 0.03 ? 0 : t > 0.97 ? 1 : Math.round(t * 100) / 100;
          if (key === 'sound') o.onSound(v.sound);
          else o.onMusic(v.music);
          sync();
        };
        sl.addEventListener('pointerdown', (e) => {
          held = true;
          try { sl.setPointerCapture(e.pointerId); } catch (err) { /* sự kiện giả của kiểm tra tự động */ }
          BR.Audio.unlock();
          follow(e);
        });
        sl.addEventListener('pointermove', (e) => { if (held) follow(e); });
        const drop = () => {
          if (held) BR.Audio.click();
          held = false;
        };
        sl.addEventListener('pointerup', drop);
        sl.addEventListener('pointercancel', drop);
      }
      // bấm 5 lần vào chữ Settings (mỗi lần cách nhau dưới 1,5 giây): không tiếng, không dấu hiệu gì cho tới lần thứ 5
      let taps = 0;
      let lastTap = -1e9;
      root.querySelector('.set-title').addEventListener('click', () => {
        const now = performance.now();
        taps = now - lastTap > 1500 ? 1 : taps + 1;
        lastTap = now;
        if (taps >= 5) {
          BR.Audio.click();
          o.dev(v);
        }
      });
      sync();
    },

    /* v0.9.180 (người chơi: "bấm 5 lần xong phải gõ mật khẩu"): ô mật khẩu trước bảng Dev Settings. o = { test(chữ) → đúng/sai, ok(), back() }.
     * Sai: ô rung (tut-shake), xoá chữ, hiện dòng "Wrong password", vẫn ở ô này. Enter = OK. Back (cả nút Back của Android) → bảng Settings.
     * Chữ của công cụ dev không qua BR.T (như bảng Dev Settings bên dưới). */
    showDevPass(o) {
      this.show(
        '<div class="card dev dev-pass"><h2>Dev Settings</h2>' +
          '<input class="dev-pw" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Password" aria-label="Password">' +
          '<p class="dev-pw-err" hidden>Wrong password</p>' +
          '<button class="btn green" data-action="ok">OK</button>' +
          '<button class="btn" data-action="back">Back</button></div>',
        { ok: () => submit(), back: () => o.back() },
        'dim'
      );
      const box = this.overlay.querySelector('.dev-pw');
      const err = this.overlay.querySelector('.dev-pw-err');
      const submit = () => {
        if (o.test(box.value)) {
          o.ok();
          return;
        }
        box.value = '';
        err.hidden = false;
        box.classList.remove('dev-pw-bad');
        void box.offsetWidth; // chạy lại hiệu ứng rung khi sai liên tiếp
        box.classList.add('dev-pw-bad');
        box.focus();
      };
      box.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        BR.Audio.click();
        submit();
      });
      setTimeout(() => {
        if (box.isConnected) box.focus();
      }, 60);
    },

    /* Bảng Dev Settings (bấm 5 lần chữ Settings, v0.9.17; trước là nút More — v0.9.16; v0.9.180 sau ô mật khẩu showDevPass): công cụ + chỉnh thử, không dành cho người chơi.
     * o = { speedName, graphics (mức đang chạy), preview, diagonal, actions } */
    showMenu(o) {
      this.show(
        '<div class="card dev"><h2>Dev Settings</h2>' +
          // v0.9.180 đợt 13 (người chơi: "thêm vào dev setting 1 nút xoá tiến trình nữa, để ở đầu nút này bấm vào auto reset tất cả từ đầu"): nút đầu bảng — bấm là xoá luôn (js/main.js › devResetAll)
          '<button class="btn red" data-action="reset">Xoá tiến trình — chơi lại từ đầu</button>' +
          '<button class="btn" data-action="speed">Fill Speed: ' + o.speedName + '</button>' +
          '<button class="btn" data-action="graphics">Graphics: ' + o.graphics + '</button>' +
          '<button class="btn" data-action="preview">Xem trước ô sẽ tô: ' + (o.preview ? 'Bật' : 'Tắt') + '</button>' +
          '<button class="btn" data-action="diagonal">Ô chạm góc chéo liền vùng: ' + (o.diagonal ? 'Bật' : 'Tắt') + '</button>' +
          '<button class="btn" data-action="levels">Chọn màn</button>' +
          '<button class="btn purple" data-action="editor">📊 Bảng độ khó</button>' +
          '<button class="btn purple" data-action="edittool">🛠 Sửa màn &amp; hình</button>' +
          '<button class="btn" data-action="help">How to Play</button>' +
          '<button class="btn" data-action="stats">Số liệu playtest</button>' +
          '<button class="btn" data-action="tutorials">Xem lại hướng dẫn các màn</button>' +
          '<button class="btn ghost" data-action="refill">+2 mỗi booster (bản thử)</button>' +
          '<button class="btn ghost" data-action="lives">Đầy tim (bản thử)</button>' +
          '<button class="btn purple" data-action="devshop">🛒 Thử mua / thu hồi gói</button>' +
          /* v0.9.181 công cụ Dev (2026-11-26, người chơi: "thêm 1 tool vào dev tool để bật UI chào mua các gói IAP … khi bật thì auto đến thời điểm gói sẽ được pop up đầu tiên, level nào" +
           * "thêm cả tool đo fps nữa"): 2 bảng của js/dev-tools.js (BR.DevIap, BR.DevFps) — tự mở bảng riêng như Level online, không cần dòng wiring ở js/main.js */
          (BR.DevIap ? '<button class="btn purple" data-action="deviap">🎁 Thử pop-up gói IAP (màn bật lần đầu)</button>' : '') +
          (BR.DevFps ? '<button class="btn purple" data-action="devfps">📈 Đo FPS: ' + (BR.DevFps.on ? 'Bật' : 'Tắt') + '</button>' : '') +
          (BR.GameLog ? '<button class="btn purple" data-action="devlog">📜 Game Log: ' + (BR.GameLog.enabled ? 'Bật' : 'Tắt') + '</button>' : '') +
          // v0.9.181 đợt 16 (D527): dòng Level online (bộ đang dùng / bộ chờ / Support ID / Kiểm tra ngay / Dùng bộ mới) — tự mở bảng riêng, không cần dòng wiring ở js/main.js
          '<button class="btn purple" data-action="levelsonline">🌐 Level online</button>' +
          '<button class="btn green" data-action="back">Back</button></div>',
        Object.assign({
          levelsonline: () => this.showDevLevels({ back: () => this.showMenu(o) }),
          deviap: () => BR.DevIap.open(() => this.showMenu(o)),
          devfps: () => BR.DevFps.panel(() => this.showMenu(o)),
          devlog: () => BR.GameLog.panel(() => this.showMenu(o)),
        }, o.actions), 'dim'
      );
    },

    /* v0.9.68 (người chơi: "Thêm setting mua gói, thu hồi gói mua vào tool dev để tôi thử nghiệm"): Dev Settings › Thử mua / thu hồi gói — mọi gói đang bán (No Ads, bundle,
     * gói khởi đầu, gói lúc thua, 6 gói coin), số đơn đã giao của từng gói, nút Mua (BR.Horus.devBuy: đơn thử, không qua store) và Thu hồi (BR.Horus.devRevoke: như store hoàn tiền).
     * o = { buy(sku), revoke(sku), revokeAll(), back() } */
    showDevShop(o) {
      const C = BR.CONFIG;
      const d = BR.Save.data;
      const n = (v) => (v || 0).toLocaleString('vi-VN');
      // (v0.9.96 + gói Remove Ads, Mini Pack, Grand Bundle, Venti Bundle; ghi cả vô hạn tim của gói)
      const items = [{ sku: C.noAds.sku, name: 'No Ads Pack', price: C.noAds.label, what: 'tắt quảng cáo + ' + n(C.noAds.coins) + ' coin + ' + C.noAds.boosters + ' mỗi booster', once: true },
        { sku: C.removeAds.sku, name: 'Remove Ads', price: C.removeAds.label, what: 'chỉ tắt quảng cáo', once: true }]
        .concat(C.bundles.map((b) => ({ sku: b.sku, name: b.title, price: b.label, what: n(b.coins) + ' coin + ' + b.boosters + ' mỗi booster' + (b.infMin ? ' + ∞ tim ' + BR.Horus.infText(b.infMin) : '') + (b.once ? ' · mua 1 lần' : ''), once: !!b.once })))
        .concat([{ sku: C.failOffer.sku, name: C.failOffer.title, price: C.failOffer.label, what: n(C.failOffer.coins) + ' coin + mỗi booster ' + C.failOffer.boosters + ' (hồi sinh nếu đang thua)' }])
        .concat(C.coinPacks.map((p, i) => ({ sku: p.sku, name: 'Gói coin ' + (i + 1), price: p.label, what: n(p.coins) + ' coin' })));
      const rows = items.map((it) => {
        const k = d.buys.filter((b) => b.sku === it.sku).length;
        return '<div class="dv-row"><div class="dv-name"><b>' + it.name + '</b> · ' + it.price + '<small>' + it.what + (k ? ' · <em>đã mua ×' + k + '</em>' : '') + '</small></div>' +
          '<button class="btn green dv-btn" data-action="buy" data-arg="' + it.sku + '"' + (it.once && k ? ' disabled' : '') + '>Mua</button>' +
          '<button class="btn ghost dv-btn" data-action="revoke" data-arg="' + it.sku + '"' + (k ? '' : ' disabled') + '>Thu hồi</button></div>';
      }).join('');
      /* v0.9.180 đợt 12 (người chơi: "Tôi check trên bản online cả trong shop lẫn bảng fail offer cũng có gói starter đâu?"): dòng trạng thái gói khởi đầu (vì sao shop có / không có thẻ) + nút
       * "Mở lại 48 giờ" (js/main.js › starterOpen → BR.Horus.devStarterOpen). Tính tay, không gọi Horus.starterLeft (hàm đó mở khung khi đủ lần thắng). Bảng thua không có Starter là luật D472. */
      /* v0.9.180 đợt 12 sau đó (người chơi: "Chỉ cho starter pack vào shop. K đếm ngược nữa" — CONFIG.bundles starter hours: 0): không còn khung giờ → dòng ghi "đang hiện trong Shop tới khi mua" /
       * "chưa hiện: mới thắng N / 15 lần" / "đã mua — bấm Thu hồi ở dòng Starter Pack"; nút thành "Đủ 15 lần thắng" (đặt số lần thắng = fromWins), mờ khi thẻ đang hiện hoặc đã mua.
       * hours > 0: dòng + nút "Mở lại N giờ" như trước. */
      const sb = C.bundles.find((b) => b.once);
      let starterRow = '';
      if (sb) {
        const s = d.starter || {};
        const wins = d.wins || 0;
        const timed = sb.hours > 0;
        const left = !s.bought && wins >= sb.fromWins && s.at ? Math.max(0, s.at + sb.hours * 3600000 - Date.now()) : 0;
        const hm = (ms) => Math.floor(ms / 3600000) + ' giờ ' + Math.floor((ms % 3600000) / 60000) + ' phút';
        const st = s.bought ? 'đã mua — bấm Thu hồi ở dòng ' + sb.title + (timed ? ' để mở lại' : '')
          : wins < sb.fromWins ? 'chưa hiện: mới thắng ' + wins + ' / ' + sb.fromWins + ' lần'
          : !timed ? 'đang hiện trong Shop tới khi mua'
          : !s.at ? 'đủ ' + sb.fromWins + ' lần thắng — khung ' + sb.hours + ' giờ mở ở lần vào shop / thắng kế tiếp'
          : left > 0 ? 'đang hiện trong Shop, còn ' + hm(left)
          : 'khung ' + sb.hours + ' giờ đã hết — Shop không còn thẻ';
        const off = !!s.bought || (!timed && wins >= sb.fromWins);
        starterRow = '<div class="dv-row dv-st"><div class="dv-name"><b>' + sb.title + (timed ? ' — khung ' + sb.hours + ' giờ' : ' — từ lần thắng ' + sb.fromWins + ', không giới hạn giờ') + '</b><small>' + st +
          ' · chỉ ở Shop, không ở bảng thua</small></div>' +
          '<button class="btn green dv-btn" data-action="starterOpen"' + (off ? ' disabled' : '') + '>' + (timed ? 'Mở lại ' + sb.hours + ' giờ' : 'Đủ ' + sb.fromWins + ' lần thắng') + '</button></div>';
      }
      const keys = Object.keys(C.boosterUnlock).sort((a, b) => C.boosterUnlock[a] - C.boosterUnlock[b]);
      const dev = d.buys.filter((b) => typeof b.token === 'string' && b.token.indexOf('dev-') === 0).length;
      this.show(
        '<div class="card wide dev dev-shop"><h2>Thử mua / thu hồi gói</h2>' +
          '<p class="dv-state">Coin <b>' + n(d.coins) + '</b> · No Ads <b>' + (d.noAds ? 'Bật' : 'Tắt') + '</b><br>' + keys.map((k) => this.boosterName(k) + ' <b>' + (d.boosters[k] || 0) + '</b>').join(' · ') +
          '<br>Đơn đã giao: ' + d.buys.length + ' (đơn thử: ' + dev + ')</p>' + starterRow + rows +
          // (v0.9.160 bỏ gói khởi đầu: câu về gói mua một lần chỉ hiện khi còn gói đó trong CONFIG.bundles)
          '<p class="note">Mua ở đây không qua store: đơn thử mã “dev-…”, giao hàng đúng như mua thật, không tính doanh thu, không đồng bộ cloud. Thu hồi = như store hoàn tiền: gỡ đúng phần đã giao (coin, booster không xuống dưới 0) và xoá đơn. Thu hồi No Ads: quảng cáo + bảng No Ads tự mở trở lại.' +
          (C.bundles.some((b) => b.once) ? ' Thu hồi gói khởi đầu: gói ' + (sb.hours > 0 ? 'mở lại ' + sb.hours + ' giờ' : 'hiện lại trong Shop') + ' (shop chỉ hiện khi đủ ' + sb.fromWins + ' lần thắng).' : '') + '</p>' +
          '<div class="row"><button class="btn" data-action="back">Quay lại</button><button class="btn ghost" data-action="revokeAll"' + (d.buys.length ? '' : ' disabled') + '>Thu hồi hết</button></div></div>',
        o, 'dim'
      );
    },
    /* v0.9.181 đợt 16 (D527): Dev Settings › Level online (GAME-GUIDE "Tools ẩn của game có dòng Level online"). Chỉ đọc / điều khiển qua cổng BR.Horus (không gọi HorusSDK trực tiếp):
     * BR.Horus.levelsInfo() → { on, check, active, source 'app'|'online', set, count, format, pending, bad[], checked, uid (Support ID), resolved } · levelsCheck() → Promise (hỏi ngay, không chờ 1 giờ) · levelsApply() → Promise<true khi đã dùng>.
     * Hiện: bộ đang dùng, bộ chờ, nguồn (app / online), Support ID (QA dán vào mục Máy thử của trang Level online), lần hỏi server cuối; nút "Kiểm tra ngay" (hỏi server không chờ 1 giờ) và
     * "Dùng bộ mới" (chỉ bấm được khi đang ở Home — levels.apply() không bao giờ chạy giữa màn). o = { back(), msg (dòng kết quả lần bấm trước) }. Chữ công cụ dev không qua BR.T. */
    showDevLevels(o) {
      const H = BR.Horus;
      const info = (H && H.levelsInfo && H.levelsInfo()) || null;
      const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const home = !!this.homeOn;
      let body;
      if (!info) {
        body = '<p class="dv-state">Cổng Level online (BR.Horus.levelsInfo) chưa có trong bản này.</p>';
      } else {
        const inUse = info.source === 'online' ? 'bộ <b>' + info.set + '</b> · online · ' + info.count + ' level' : 'level trong app (bộ 0) · ' + info.count + ' level';
        const pend = info.pending == null ? 'không có' : info.pending === 0 ? 'quay về level trong app' : 'bộ <b>' + info.pending + '</b> đã tải xong';
        const when = info.checked ? new Date(info.checked).toLocaleString('vi-VN') : 'chưa lần nào';
        const rows = [
          ['Bộ đang dùng', inUse],
          ['Bộ chờ', pend + (info.pending != null ? '<br>dùng từ lần mở app sau, hoặc bấm “Dùng bộ mới” ở Home' : '')],
          ['Nguồn', info.source === 'online' ? 'online (từ Horus)' : 'app (level có sẵn trong game)'],
          ['Support ID', '<b class="dv-id">' + esc(info.uid || '—') + '</b><br>QA dán mã này vào mục “Máy thử” trên trang Level online'],
          ['Hỏi server lần cuối', esc(when) + (info.bad && info.bad.length ? '<br>bộ lỗi trên máy này: <em>' + esc(info.bad.join(', ')) + '</em>' : '')],
          ['Công tắc cả game', (info.on ? 'levels_on <b>bật</b>' : '<em>levels_on TẮT</em> (chỉ level trong app)') + ' · ' + (info.check ? 'levels_check bật' : '<em>levels_check tắt</em> (không tải bộ mới)') + (info.active ? '' : '<br><em>Không có cloud save / SDK: chỉ level trong app</em>')],
        ];
        body = '<div class="dv-state">' + (o.msg ? '<b class="dv-msg">' + esc(o.msg) + '</b>' : 'Level online của game') + '</div>' +
          rows.map((r) => '<div class="dv-row"><div class="dv-name"><b>' + r[0] + '</b><small>' + r[1] + '</small></div></div>').join('');
      }
      const canApply = !!info && info.pending != null && home;
      this.show(
        '<div class="card wide dev dev-shop"><h2>Level online</h2>' + body +
          (info && info.pending != null && !home ? '<p class="note">“Dùng bộ mới” chỉ chạy ở màn Home (không bao giờ giữa màn chơi): thoát ra Home rồi mở lại bảng này.</p>' : '') +
          '<div class="row"><button class="btn" data-action="back">Quay lại</button>' +
          '<button class="btn green" data-action="check"' + (info ? '' : ' disabled') + '>Kiểm tra ngay</button>' +
          '<button class="btn purple" data-action="apply"' + (canApply ? '' : ' disabled') + '>Dùng bộ mới</button></div></div>',
        {
          back: () => o.back(),
          check: async () => {
            this.showDevLevels(Object.assign({}, o, { msg: 'Đang hỏi server…' }));
            let msg;
            try {
              const r = await H.levelsCheck();
              msg = !r ? 'Level online không chạy trên máy này (không có cloud save)' : r.pending != null ? 'Có bộ ' + r.pending + ' đã tải xong' : 'Xong: không có bộ mới';
            } catch (e) {
              msg = 'Không hỏi được server: ' + (e && e.message || e);
            }
            if (this.overlay.querySelector('.dev-shop')) this.showDevLevels(Object.assign({}, o, { msg }));
          },
          apply: async () => {
            if (!this.homeOn) return;
            let msg;
            try {
              const r = await H.levelsApply();
              const i2 = H.levelsInfo();
              msg = r ? 'Đã dùng bộ ' + i2.set + ' (' + i2.count + ' level)' : 'Chưa dùng được (đang có ván dở hoặc chưa có bộ chờ)';
            } catch (e) {
              msg = 'Không dùng được: ' + (e && e.message || e);
            }
            if (this.overlay.querySelector('.dev-shop')) this.showDevLevels(Object.assign({}, o, { msg }));
          },
        },
        'dim'
      );
    },
    showStats(stats, onReset, back) {
      let rows = '';
      const ids = Object.keys(stats).filter((k) => /^P\d+$/.test(k)).map((k) => +k.slice(1)).sort((x, y) => x - y);
      for (const i of ids) {
        const s = stats['P' + i];
        const t = BR.Difficulty.tierOf(i);
        const avg = s.wins ? fmtTime(s.totalWinMs / s.wins) : '–';
        const parks = s.wins ? (s.parks / s.wins).toFixed(1) : '–';
        rows += '<tr><td>' + i + (t.key === 'super' ? ' 💀' : t.key === 'hard' ? ' 😈' : '') + '</td><td>' + s.plays + '</td><td>' + s.wins + '</td><td>' + s.fails +
          '</td><td>' + s.continues + '</td><td>' + avg + '</td><td>' + parks + '</td></tr>';
      }
      this.show(
        '<div class="card wide dev"><h2>Số liệu playtest</h2>' +
          (rows
            ? '<table><tr><th>Màn</th><th>Vào</th><th>Thắng</th><th>Thua</th><th>Cứu</th><th>TB thắng</th><th>Ô chờ/ván</th></tr>' + rows + '</table>'
            : '<p>Chưa có dữ liệu.</p>') +
          '<p class="note">Lưu trên máy này. “Cứu” = số lần mở thêm ô chờ sau khi thua.</p>' +
          '<div class="row"><button class="btn" data-action="back">Quay lại</button>' +
          '<button class="btn ghost" data-action="reset">Xoá dữ liệu</button></div></div>',
        { back, reset: onReset }, 'dim'
      );
    },

    /* Bảng mua booster (v0.8; v0.9.19 người chơi: "Thay màn hình UI mua booster (xuất hiện khi bấm vào nút booster có dấu +) và tên Booster cho
     * khớp"): thẻ cắt từ 4 ảnh mẫu (assets/shop/card-<booster>.png, tools/build-panels-ui.ps1), toạ độ theo khung thẻ 1430 × 1855 (biến --u,
     * css/style.css). Số lượng + giá lấy từ CONFIG.boosterShop, vẽ bằng ảnh chữ số để cùng font trên mọi máy. Không đủ coin: nút xám, bấm thì báo
     * còn thiếu bao nhiêu. Nút X lấy từ bảng Settings (mẫu không có nút đóng; v0.9.58 người chơi: "nút X vuông hãy đổi sang X tròn để đồng bộ màu và size nút với các UI khác": nút X tròn đỏ của bảng Settings mới, cùng cỡ trên màn hình).
     * o = {type, coins, offers: [[số booster, giá]], onBuy(k), onClose} */
    showBoosterShop(o) {
      // v0.9.112 (bảng đề xuất pop-up v0.9.102: "Hết booster mà không đủ xu mua → Grand Bundle, 1 lần/ngày"): không đủ xu cho lượt rẻ nhất → pop-up Grand Bundle (js/offers.js).
      // wave 21 (D562; người chơi: "tại sao gói lại hiện trong màn hình chơi như này, … chỉ hiện ngoài màn hình chơi"): đây là màn chơi → KHÔNG bảng gói; bảng mua booster hiện thẳng ở trạng thái thiếu xu
      // (nút mua bấm → poorTap báo còn thiếu bao nhiêu), Grand ghi chờ và hiện lúc về Home (Offers.noBooster)
      if (!o.noOffer && BR.Offers && o.coins < Math.min(...o.offers.map((x) => x[1]))) BR.Offers.noBooster();
      const A = 'assets/shop/';
      const info = BOOSTERS[o.type] || [o.type, ''];
      const num = (v) => String(v).split('').map((d) => '<i class="dg" style="--d:' + d + '"></i>').join('');
      // v0.9.144 (người chơi: "dùng khung UI mới thay cả các UI mua booster"): thẻ = khung Unlock Slot 5 (tools/theme-panels/mock-art.cs › BoosterShop), 2 nút mua đúng 2 ô nút của khung —
      // trái xanh lá, phải vàng (luật màu nút v0.9.140), mặt nút assets/shop/bs-buy-g / bs-buy-y.png; nút X là nút X vẽ trong khung (vùng bấm trong suốt như các bảng khác)
      // (v0.9.130: --x 143 / 696 trên thẻ 1430 đơn vị, nút btn-buy.png thu 0,84)
      // v0.9.154 (người chơi: "Thay khung UI mới cho UI booster (cả new booster và mua booster), dùng tool cắt asset"): thẻ = khung ảnh mẫu GRAB tách nền (mock-art.cs › BoostShop),
      // 2 nút mua đúng 2 ô nút của ảnh mẫu --x 82 / 504 trên thẻ 991 điểm ảnh (trước 89,7 / 462,9 trên thẻ 900)
      // (v0.9.180 nút mua luôn sáng — không còn .off khi thiếu coin; bấm thì poorTap)
      // wave 20 (D559, người chơi: "booster nam châm chỉ để nút buy 3 thôi, xoá nút buy 1 đi"): chỉ 1 gói → 1 nút nằm giữa thẻ ((991 − 404) / 2 = 293,5), mặt nút của nút bên phải (nút "Buy 3" cũ)
      const solo = o.offers.length === 1;
      const offers = o.offers.map(([n, price], k) => '<button class="shop-buy" data-action="buy" data-arg="' + k + '" data-n="' + n + '" data-price="' + price +
        '" style="--x:' + (solo ? 293.5 : k ? 504 : 82) + '" aria-label="Buy ' + n + ' for ' + price + ' coins"><img class="face" src="' + A + (solo || k ? 'bs-buy-y.png' : 'bs-buy-g.png') + '" alt="" draggable="false">' +
        '<span class="q"><img src="' + A + 'buy.png" alt="" draggable="false">' + num(n) + '</span>' +
        '<span class="p">' + num(price) + '<img src="assets/coin.png" alt="" draggable="false"></span></button>').join('');
      this.show(
        '<div class="shop-card" data-b="' + o.type + '"><img class="shop-art" src="' + A + 'card-' + o.type + '.png" alt="" draggable="false"><h2 class="sr">' + info[0] + '</h2><p class="sr">' + info[1] + '</p>' +
          offers + '<button class="shop-x" data-action="close" aria-label="Close"></button></div>',
        {
          // v0.9.180 thiếu coin: lần 1 bong bóng trên nút, lần 2 sang shop coin; đóng shop → bảng mua booster này mở lại với số coin mới (không mời Grand Bundle lần nữa)
          buy: (v, b) => {
            const price = o.offers[+v][1];
            if (o.coins >= price) o.onBuy(+v);
            else this.poorTap(b, () => this.toShop(() => this.showBoosterShop(Object.assign({}, o, { coins: BR.Save.data.coins, noOffer: true }))));
          },
          close: o.onClose,
        }, 'dim'
      );
    },

    /* Vào màn Khó / Siêu khó (Game.intro). v0.9.12 (người chơi: "bỏ frame thông báo trước khi vào hard level đi, chỉ có 1 hiệu
     * ứng hiện asset này kèm chữ hard level và hiệu ứng nháy đỏ… super hard thì dùng asset này"): đầu lâu (assets/skull-hard.png
     * / skull-super.png, ảnh người chơi gửi) bật ra + chữ, viền màn hình nháy đỏ (#hard-flash) — không còn bảng thông báo.
     * v0.9.35 (người chơi: "bạn lấy UI thông báo level hard- super hard ở đây"): dải neon đỏ / tím giữa màn hình như ảnh mẫu (css/style.css › #splash). Ảnh mẫu ghi VERY HARD: giữ tên bậc trong game là SUPER HARD. */
    hardSplash(superHard) {
      const s = $('splash');
      const f = $('hard-flash');
      s.querySelector('b').textContent = BR.T(superHard ? 'SUPER HARD' : 'HARD');
      s.classList.toggle('super', !!superHard);
      for (const el of [s, f]) {
        if (!el) continue;
        el.classList.remove('show');
        void el.offsetWidth;
        el.classList.add('show');
      }
      BR.Audio.hardNotice(superHard);
      clearTimeout(this.splashTimer);
      this.splashTimer = setTimeout(() => {
        s.classList.remove('show');
        if (f) f.classList.remove('show');
        if (BR.Offers) BR.Offers.hard(); // v0.9.112 dải HARD tắt → pop-up Grand Bundle (js/offers.js: đã mở đủ 4 booster, 1 lần/ngày)
      }, 2100);
    },

    loading(on, text) {
      const el = $('loading');
      if (text) el.textContent = BR.T(text);
      el.classList.toggle('show', !!on);
    },
  };

  BR.UI = UI;
})();
