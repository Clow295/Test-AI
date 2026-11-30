/* [BR playtest] Config GỐC của Block Reveal! 1.4.5 cho bản chơi thử (nạp sau js/br-levels.js; CHỈ có trong bản sao private/blockreveal-studio và bản web dựng từ nó
 * — không có trong repo game gốc). Số lấy từ dữ liệu đã đục trong private/blockreveal/ (code/mechanics, code/monetization, ui/): BoosterDefinitionSO, HeartSettingsSO,
 * KeepPlayingSettingsSO, ShopBundleSO_EGO, GameSetupConfigSO, LevelFeatureSO / LevelFeatureLevelsSO, TutorialManager (LevelData_0). Asset giữ của CF (dùng tạm).
 * Cờ chung BR.CONFIG.brParity — các bản vá engine (apply_br_engine.mjs mục 6) chỉ đổi hành vi khi cờ bật; engine gốc không có cờ nên không đổi.
 * Tắt toàn bộ: BR.CONFIG.brParity = false (và bỏ thẻ <script> này) → quay về config CF.
 * KHÔNG đổi ở đây (cần vẽ lại ảnh, số coin / giá vẽ cứng trong ảnh shop): coinPacks, bundles, noAds, removeAds — xem MECHANIC_CROSSWALK.md mục 7. */
(function () {
  const BR = (window.BR = window.BR || {});
  const C = BR.CONFIG;
  if (!C || !BR.BR_LEVELS) return;
  const merge = (k, o) => { C[k] = Object.assign({}, C[k], o); };

  C.brParity = true;

  /* ---- Booster (BoosterDefinitionSO resources.assets#4085–4089; boosters.csv) ----
   * Ánh xạ hiệu ứng (suy từ mô tả BR / DESIGN của CF): Shuffle = xáo (shuffle) · Picker "chọn khối bất kỳ trong hàng" = Bốc khối (hand) · Free Drop "chọn và kéo khối tới ô cùng màu bất kỳ" = Chọn xe (pick) ·
   * Super Fill "chọn màu, gom cung của màu đó" = Tô màu / nam châm (fill). BR có thêm "+1 Holder" nhưng Enabled = 0 mặc định → không có.
   * Mở ở màn: Shuffle 6, Picker 9, Free Drop 12, Super Fill 16. Mua theo gói 3 (PurchaseAmount 3): 1.500 / 1.900 / 1.900 / 2.900 coin. Tặng 1 lượt khi mở (UnlockGiftCount 1). Không phát sẵn booster. */
  C.boosterUnlock = { shuffle: 6, hand: 9, pick: 12, fill: 16 };
  C.boosterGift = 1;
  C.startBoosters = { fill: 0, pick: 0, hand: 0, shuffle: 0 };
  C.boosterShop = { shuffle: [[3, 1500]], hand: [[3, 1900]], pick: [[3, 1900]], fill: [[3, 2900]] };
  C.boosterShopOnly = { shuffle: 3, hand: 3, pick: 3, fill: 3 };

  /* ---- Tim (HeartSettingsSO resources.assets#4095): tối đa 5, 30 phút / tim, mua lại 900 coin (xem quảng cáo +1 như CF) ---- */
  C.lives = { max: 5, regenMin: 30, cost: 900 };

  /* ---- Thắng (GameManager.LevelWinCurrencyReward = level_win_coin_amount, mặc định 40; WinPanelPresenter: nút ×2 từ màn 15, thưởng thêm base × (2 − 1)) ----
   * BR không phân thưởng theo Hard / Very Hard (Battle Pass tắt mặc định), không tự nhận ở màn 1–2 (WinPanel → Claim). Coin khởi đầu 400 (GameSetupConfigSO) = CF. */
  C.coinsPerWin = 40;
  C.coinsHard = 40;
  C.coinsSuper = 40;
  C.winAd = { from: 15, mult: 2 };
  C.winAuto = { upTo: 0, delay: 2.4 };
  C.startCoins = 400;

  /* ---- Thua (FailPanelPresenter, KeepPlayingSettingsSO resources.assets#4096, ShopBundleSO_EGO #4113) ----
   * Keep Playing trả coin theo bậc 900 → 1.900 → 2.900 → 3.900 → 4.900 (từ lần 6 vẫn 4.900); không có hồi sinh miễn phí lần đầu; End Game Offer 4,99 USD = 2.400 coin + 1 mỗi booster,
   * không giới hạn lần mua (usage_limit −1), không đồng hồ. CF giữ cách hồi sinh "thêm ô chờ" (tối đa revive.upper = 2 lần), nên chỉ hai bậc đầu (900, 1.900) dùng tới. */
  C.keepPlaying = { ladder: [900, 1900, 2900, 3900, 4900] };
  C.freeRevive = { on: 0 };
  C.tutFail = { on: 0, upTo: 0 };
  merge('failOffer', { usd: 4.99, label: '$4.99', coins: 2400, boosters: 1, title: 'End Game Offer', from: 1, mins: 1440, perDay: 1000, noAdsOff: 0 });

  /* ---- Hệ thống chỉ có ở CF, BR không có: tắt ---- */
  merge('daily', { on: 0 }); // thưởng ngày
  merge('offers', { on: 0, launch: 0 }); // pop-up gói Starter / Venti / Mini / Grand
  merge('rateUs', { on: 0 });
  merge('notify', { on: 0, livesOn: 0, dailyOn: 0, comebackOn: 0 }); // thông báo đẩy
  merge('noAdsOffer', { on: 0 }); // bảng No Ads tự mở
  C.bundles = (C.bundles || []).filter((b) => b.id !== 'starter'); // thẻ Starter Pack trong shop (BR không có)
  C.collReward = null; // thưởng sổ Collection (sổ tranh vẫn xem được; không nhận quà, không bảng giới thiệu sổ — ui.js collIntro)
  C.nextUnlockWin = { from: 0, last: 0 };
  C.ftue = { homeAfter: 0, lockQuit: 0 }; // không ép về Home sau màn 9 (để giới thiệu sổ)

  /* ---- Hướng dẫn: màn 1 của BR = 6 bước kéo bằng tay, không chữ (TutorialManager, tutorial_steps.csv T01–T06); không còn kịch bản CF ở màn 2 / 3 / 8, gợi ý chữ, bàn tay ngồi yên ---- */
  merge('tutorial', { scripts: { 1: 'br1' }, handUntil: 1, layouts: {}, bandParks: {}, fillText: 0, spot: { on: 0, alpha: 0.55, fadeIn: 0.35, fadeOut: 1 } });
  merge('hint', { on: 0 });

  /* ---- Popup "tính năng mới" (LevelFeaturePanelView; LevelFeatureSO + LevelFeatureLevelsSO): 14 mốc.
   * Cơ chế bản chơi thử CÓ (Hidden / Link / Ice / Vacuum): giữ bảng giới thiệu CF (UI.mechIntro). Cơ chế CHƯA có: khung chữ ghi tên + mô tả (asset tạm). Hiện một lần mỗi bản lưu. ---- */
  const PLACEHOLDER = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256' viewBox='0 0 256 256'><rect x='28' y='28' width='200' height='200' rx='44' fill='%23ffd23f' stroke='%23b8860b' stroke-width='10'/><text x='128' y='176' font-size='150' font-weight='900' text-anchor='middle' fill='%237a4b00' font-family='Arial,sans-serif'>!</text></svg>";
  const LEVELS = {
    7: { key: 'mystery' },
    13: { key: 'link' },
    20: { key: 'ice' },
    26: { key: 'blaster' },
    41: { title: 'BLOCK PIPE', text: 'Carts wait inside the pipe. When the front of the column is clear, the pipe releases its next cart' },
    61: { title: 'LOCK & KEY', text: 'Locked carts cannot be moved. Fill any pixel of the key group on the board to unlock them' },
    81: { title: 'HAMMER', text: 'Hammers smash the wood planes that cover the board. Bring a hammer to the front of its column to use it' },
    101: { title: 'SHUTTER', text: 'A shutter covers part of the board. Fill the gems of each target color to open it' },
    121: { title: 'FROZEN CART', text: 'Frozen carts cannot be dragged. They thaw as you finish other carts' },
    141: { title: 'WALL', text: 'Walls cover pixels of the picture. Those pixels stay hidden behind the wall' },
    171: { title: 'FRAME', text: 'A frame hides the pixels inside it. Fill the pixels around the frame to break it and reveal the inside' },
    201: { title: 'CHAINED BLOCKS', text: 'Chained blocks go together. Drag one and the whole chain moves; the chain breaks once they are placed' },
    251: { title: 'CONTAINER', text: 'A container holds carts. Fill the target colors on the board to open it' },
    301: { title: 'CURTAIN', text: 'A curtain hides rows of the picture. Fill the target colors to open it bit by bit' },
  };
  BR.BRFeatures = {
    LEVELS,
    // mọi màn có popup / hướng dẫn / mở booster (để quảng cáo không chen ngay trước — Tutorial.levels)
    levels() {
      const b = Object.values(C.boosterUnlock || {}).filter((n) => n > 0);
      return [...new Set([1, ...b, ...Object.keys(LEVELS).map(Number)])].sort((x, y) => x - y);
    },
    // Màn n có popup chưa xem → hiện, gọi done khi người chơi đóng; trả true nếu đã hiện (người gọi đợi done).
    show(n, done) {
      const f = LEVELS[n];
      const d = BR.Save && BR.Save.data;
      if (!C.brParity || !f || !d || !BR.UI || !BR.UI.showIntro) return false;
      d.brFeat = d.brFeat || {};
      if (d.brFeat[n]) return false;
      const o = f.key ? BR.UI.mechIntro(f.key) : { title: f.title, sub: 'New mechanic!', text: f.text, img: PLACEHOLDER };
      if (!o) return false;
      d.brFeat[n] = 1;
      BR.Save.save();
      BR.UI.showIntro(o, done);
      return true;
    },
  };
})();
