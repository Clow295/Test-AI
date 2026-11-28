/* Block Reveal – bản chơi thử. Mọi số tinh chỉnh nằm ở đây, không rải trong code. */
(function () {
  const BR = (window.BR = window.BR || {});

  BR.CONFIG = {
    version: '0.9.182', // nhãn bản web (đợt 14 = 0.9.180; đợt 15–19 + monet + công cụ Dev IAP/FPS = 0.9.181, bản online 2026-11-26 11:40; đợt 20–21 = 0.9.182). Số bản trên store do luật VERSION_RULE của Horus (từ 19/11/2026): iOS bản đầu 0.1.0, Android quay về 0.0.1.0, sau mỗi bản production +1 ở số cuối — đặt ở "version" của horus-game.json. Các nhãn "v0.9.180 đợt N" trong chú thích là tên đợt làm việc
    saveKey: 'br_proto_save',
    saveVersion: 1,

    // --- Luật cốt lõi (quan sát từ bản gốc, xem DESIGN.md) ---
    // Khối chỉ tô vùng liền màu tại chỗ thả; phần dư vào ô chờ NGAY (màn 18). Ô chờ đầy mà thêm 1 khối nữa (phần dư
    // hay khối cất) → thua (video "Fail gameplay", v0.6). v0.9.11: không còn "ô thứ 6" (ô tràn) — xe thừa rơi lên ô khoá (adSlot)
    // nếu còn, mở ô đó để chơi tiếp; hết ô khoá thì thua hẳn.
    // Ô chờ không tự xả: người chơi tự kéo khối trong ô chờ lên tranh.
    openRows: 2, // số hàng đáy mở sẵn khi vào màn
    // v0.9.11 (người chơi: "có tạo lại level cho 4 ô"): 5 → 4 ô chờ. Máy tạo màn, lời giải, bot đo độ khó tính theo số này
    // (mọi màn tạo lại theo 4 ô — generator.STORE_V).
    // wave 20 (D558): slotCount = số ô của DỮ LIỆU màn (máy tạo màn, lời giải, bot, khoá gói màn '11-s4-f-m9' — đổi số này là tạo lại mọi màn); số ô MỞ lúc chơi là openSlots
    slotCount: 4,
    /* wave 20 (D558, người chơi: "Đổi sang luật mới, mở slot 5, dấu + giờ nằm cạnh slot 5 biểu thị cho việc full slot"): vào màn có openSlots ô chờ MỞ (ô 5 mở sẵn), nắp "+" (adSlot) là ô 6 ngay
     * sau ô 5 — js/ad-slot.js › apply. Đầy 5 ô là thua (6 ô sau khi mở nắp). Dữ liệu màn giữ nguyên (không tạo lại): màn vẫn đo / giải theo slotCount ô nên dễ hơn — bảng số đo
     * ../review-v0.9.181/wave20/SL20/. Bản lưu ván dở cũ (4 ô + nắp) chơi tiếp đúng như lúc lưu. 0 = luật cũ (slotCount ô + nắp). */
    openSlots: 5,
    // wave 21 (D560, người chơi: "giữ 5 ô mở sẵn, 2 slot còn lại sẽ chỉ mở được khi revive (cho revive tối đa 2 lần)"): maxSlots 6 → 5 — không còn nắp "+" (adSlot.count 0), dãy mặc định 5 ô;
    // cỡ gốc dãy ô chờ theo 5 ô (Render.computeLayout), ô hồi sinh 6, 7 nối cuối hàng thì cả dãy thu nhỏ cho vừa (D535) — hàng xe / tranh đứng yên
    maxSlots: 5, // v0.9.11: tối đa 4 ô + 1 ô khoá (không có ô thứ 6). v0.9.72: hồi sinh lần 2 thêm revive.upper ô hàng trên (ô 6, 7) — Rules.reviveUpper, không theo trần này (v0.9.80: mỗi lần +1 ô, tới ô 8). v0.9.181 đợt 18 (D535): ô hồi sinh cùng hàng, trần tổng revive.max = 7. wave 20 (D558): 5 → 6 = 5 ô mở + ô nắp "+" (ô 6); cỡ gốc dãy ô chờ theo 6 ô (Render.computeLayout)
    /* v0.9.13 (người chơi: "Luật là full 4 ô thì thua. User có thể lựa chọn mua slot thêm hoặc xem ad để mở slot thứ 5"): ô chờ
     * vừa ĐẦY (xe cất / phần dư vào ô trống cuối cùng) = thua ngay → bảng thua mời mở ô 5 (quảng cáo / coin) để chơi tiếp; mở
     * sẵn ô 5 (chạm nắp) thì được giữ tới 4 xe. Trước (v0.6–v0.9.12, theo video bản gốc): đầy chưa thua, thêm 1 xe nữa mới thua.
     * Lời giải / bot đo độ khó / máy tạo màn theo luật này: dùng tối đa slotCount − 1 ô cùng lúc. false = luật cũ. */
    fullSlotsLose: true,
    /* Ô chờ khoá (v0.9.10, người chơi: "đóng 1 slot cuối… slot thứ 5 sẽ phải xem ad để mở. thêm 1 nắp trong suốt đóng slot lại
     * và chèn asset này lên"; v0.9.11: "slot thứ 5 này được chọn giữa xem ad hoặc tốn 900 coin"): từ màn `from`, thêm `count` ô
     * chờ sau slotCount ô thường, có nắp kính + icon quảng cáo (assets/ad-video.png). Chạm nắp → chọn xem quảng cáo (bản thử:
     * màn hình giả `seconds` giây) hoặc trả continueCost coin → mở ô đó cho HẾT MÀN NÀY (màn sau đóng lại). Ô chờ đầy mà thêm 1 xe:
     * xe rơi lên ô khoá → bảng thua mời mở ô đó (quảng cáo / coin) để chơi tiếp; ô khoá đã mở rồi thì thua hẳn. count 0 = tắt.
     * v0.9.174 (người chơi: "level 1,2 mở slot 5 ra cho user chơi, đến level 3 bắt đầu giới thiệu mới khóa slot 5 bằng ad vào (như hiện tại)"): from 1 → 3 — màn 1, 2 ô 5 mở sẵn
     * (js/ad-slot.js › apply), màn 3 hướng dẫn giới thiệu nắp xem quảng cáo rồi khoá như cũ.
     * v0.9.180 đợt 6 (làm lại màn 1–21, người chơi chọn "Màn 9, lần mở đầu miễn phí"): from 3 → 9 — màn 1–8 ô 5 mở sẵn (5 ô, không nắp), từ màn 9 ô 5 có nắp "+" như cũ. firstFree 1: lần chạm
     * nắp ĐẦU TIÊN (cả đời bản lưu) mở ô miễn phí — không bảng Watch Ad / 900 coin, chỉ màn "EXTRA SLOT · Unlocked!" (js/ad-slot.js › freeLeft, Save.data.freeSlot); bài nắp ô 5 chạy ở màn
     * `from` (js/tutorial.js › lid, BR.tutScriptMap). Bảng Out of space (thua) KHÔNG dùng lần miễn phí. 0 = tắt. */
    /* v0.9.181 đợt 15 (D519, người chơi: "1 lần bắt buộc ở L1 hoặc L2 + 1 lần người chơi tự bấm"): firstFree = SỐ lần mở nắp miễn phí cả đời bản lưu (Save.data.freeLid đếm) — lần 1 là bài hướng dẫn
     * thua / "+" (js/tutorial.js › failLid, CONFIG.tutFail), lần 2 người chơi tự chạm nắp; hết thì nắp như cũ (xem quảng cáo / coin). (Trước: 1 = chỉ lần chạm đầu.) */
    // v0.9.181 đợt 15 (D518, người chơi: "Slot-5 '+' lid exists from L1 (4 open slots + lid)"): from 9 → 1 — ô 5 có nắp "+" ngay từ màn 1 (bài thua / "+" màn 1 hoặc 2 — js/tutorial.js)
    // wave 20 (D558): nắp "+" nay là ô 6 (sau openSlots = 5 ô mở) — giá, quảng cáo, firstFree giữ nguyên
    /* wave 21 (D560, người chơi: "giữ 5 ô mở sẵn, 2 slot còn lại sẽ chỉ mở được khi revive (cho revive tối đa 2 lần)"): count 1 → 0 — bỏ nắp "+" lúc đang chơi (không ô nắp, không mở ô bằng
     * quảng cáo / coin giữa màn, không bảng "Unlock Slot"); ô 6, 7 chỉ mở bằng hồi sinh (revive). seconds vẫn là độ dài quảng cáo giả của quảng cáo thưởng (AdSlot.watch — hồi sinh,
     * tim…); from / firstFree chỉ còn cho bản lưu ván dở cũ có nắp (AdSlot.migrate). count 1 = bật lại nắp như wave 20. */
    adSlot: { count: 0, from: 1, seconds: 5, firstFree: 2 },
    /* v0.9.181 đợt 15 (D519) bài thua + "+" ở L1 / L2 (js/tutorial.js › failTutDue, beginFail): upTo = màn cuối còn chạy bài này khi người chơi chưa xem. Màn 1: ô chờ đầy thật (4 ô) → dừng chơi,
     * bài "đầy là thua" rồi bàn tay chạm nắp "+" → ô 5 mở miễn phí, chơi tiếp (không thua). Màn 2 (chưa xem ở màn 1): sau nước đầu tiên minh hoạ xe mờ lấp ô chờ → YOU LOSE! → chạm "+" miễn phí.
     * on 0 = tắt.
     * wave 20 (D558, 5 ô mở + nắp ô 6): ô chờ còn ĐÚNG 1 ô trống (5 − 1 = 4 xe — màn 2 'bands' cất 4 xe) → xe mờ lấp ô 5 → đủ 5 ô = YOU LOSE! → bàn tay chạm "+" cạnh ô 5 → ô 6 mở miễn phí,
     * chơi tiếp (js/tutorial.js › failDemoDue). Ô chờ đầy THẬT (5 xe) vẫn chạy bài như cũ (Game.onFail). */
    /* wave 21 (D560, không còn nắp): bài dạy HỒI SINH — xe mờ lấp ô 5 → YOU LOSE! → chạm → bảng Out of space hồi sinh miễn phí (CLAIM) → "EXTRA SLOT" → ô 6 mở (hồi sinh 1),
     * chơi tiếp (js/tutorial.js › failSteps, failRevivePanel; Game.tutRevive). Lần hồi sinh của bài KHÔNG dùng mất lần hồi sinh miễn phí của lần chết thật đầu tiên (freeRevive). */
    tutFail: { on: 1, upTo: 2 },
    /* v0.9.181 đợt 15 (D519, người chơi: "Free revive the first time the player dies"): lần đầu sắp thua (bảng Out of space, màn bất kỳ, một lần mỗi bản lưu — Save.data.freeRevive) → bảng có nút
     * hồi sinh MIỄN PHÍ (cùng tác dụng lần hồi sinh kế — Game.doContinue), không băng chuyền gói mời / Special Revive Offer. Bỏ (X) cũng tính là đã dùng. on 0 = tắt. */
    freeRevive: { on: 1 },
    /* v0.9.72 hồi sinh ở bảng Out of space (người chơi: "khi out of space, user xem ad để revive thì mở slot 5 cho user, xem ad lần 2 để revive thì cho 2 xe đầy lên slot 6,7 ở hàng trên,
     * tôi nghĩ nên giới hạn số lần xem ads để revive, bạn đề xuất xem"): lần 1 = mở ô khoá (ô 5, như cũ); lần 2 = thêm `upper` ô thành hàng trên dãy ô chờ (ô 6, 7), `upper` xe còn nhiều gem nhất
     * ở dãy dưới lên đó (dãy dưới trống chỗ cho xe tiếp theo; tranh thu nhỏ lại cho đủ chỗ hàng trên). Coin cũng được (continueCost). Hết 2 lần trong một lượt chơi màn → Level Failed
     * (đề xuất giới hạn: tối đa 2 lần mỗi lượt — đúng 2 bước ô 5 → ô 6, 7; mở ô 5 bằng nắp lúc đang chơi thì lần hồi sinh đầu là ô 6, 7). Từ màn có ô khoá (adSlot.from). upper 0 = tắt lần 2.
     * v0.9.74 (người chơi: "đề xuất ok, nhưng để 8 slot đi. và khi cho 3 xe lên slot phụ bạn thu nhỏ xe lại và lùi hàng xe xuống dưới để không ảnh hưởng đến kích thước tranh"): 3 ô hàng trên (ô 6, 7, 8 —
     * tổng 8 ô), 3 xe lên; tranh giữ nguyên cỡ, ô chờ + xe nhỏ lại, hàng xe lùi xuống (Render.computeLayout).
     * v0.9.78 (người chơi: "hồi sinh coin có nên tăng không" → đề xuất 1.800 → "ok làm theo đề xuất"): lần 2 trả bằng coin `cost` = 1.800 (lần 1 / mở ô 5 giữ continueCost 900); quảng cáo vẫn miễn phí.
     * Giá vẽ trên nút đỏ của assets/fail/out-of-space-2.png (tools/build-panels-ui.ps1 -Only fail) — đổi số ở đây thì dựng lại ảnh đó.
     * v0.9.80 (người chơi: "Hồi sinh mỗi lần cho +1 slot thôi… giới hạn chỉ có thể revive được đến 8 slot là max. từ lần 2 trở đi revive tốn 1800 xu (lần 1 là 900 xu)"): mỗi lần hồi sinh từ lần 2
     * thêm đúng 1 ô hàng trên (ô 6 → 7 → 8, xe lẻ nhiều gem nhất lên đó), mỗi lần `cost` 1.800 hoặc quảng cáo; `upper` = số ô hàng trên tối đa (3 → tổng 8 ô, tối đa 4 lần hồi sinh mỗi lượt).
     * v0.9.181 đợt 18 (D535, người chơi: "phần thêm slot không để ở hàng phụ nữa mà chuyển sang thu nhỏ các slot khác khi các slot phụ hiện lên (hiện sang hàng ngang), chỉ giới hạn còn 7 slot thôi"):
     * không còn hàng trên — ô hồi sinh nối vào CUỐI dãy ô chờ (một hàng ngang), cả dãy thu nhỏ cho vừa (Render.computeLayout); không xe nào đổi ô. `upper` 3 → 2 (ô 6, 7), `max` = trần TỔNG số ô
     * (4 ô + ô nắp 5 + ô hồi sinh 6, 7 = 7) — Rules.reviveUpper không bao giờ tạo ô thứ 8 (màn có 5 ô mở sẵn cũng dừng ở 7). Giá giữ nguyên (+1 ô mỗi lần, 1.800 coin / quảng cáo).
     * v0.9.181 đợt monet (D552, sheet "[Crystal] Kịch bản Monet" › Reward › Pre lose: "Revive thêm 1 ô · Hoặc trả 900 xu để revive thêm 1 ô (áp dụng cho mọi lần)"): `cost` 1.800 → 900 —
     * lần hồi sinh nào cũng 900 coin (= continueCost) hoặc quảng cáo; vẫn +1 ô mỗi lần, trần 7 ô (D535). Bảng Out of space lần 2, 3… dùng lại ảnh lần 1 assets/fail/out-of-space.png ("900" —
     * UI.showLose chọn ảnh theo o.cost > continueCost); assets/fail/out-of-space-2.png ("1,800") giữ trên đĩa, hiện không dùng (đặt cost > continueCost thì ảnh đó hiện lại — số vẽ sẵn 1.800). */
    // wave 20 (D558): 5 ô mở + nắp ô 6 → trần 7 giữ nguyên: hồi sinh 1 = mở nắp (ô 6), hồi sinh 2 = ô 7, hết (2 lần mỗi lượt chơi màn — trước 3: ô 5, 6, 7)
    // wave 21 (D560): không nắp — hồi sinh 1 = ô 6, hồi sinh 2 = ô 7 (upper 2 = tối đa 2 lần mỗi lượt chơi màn), lần 3 đầy → Level Failed. Giá / quảng cáo / lần miễn phí như cũ
    revive: { upper: 2, cost: 900, max: 7 },
    /* v0.9.181 đợt 18 (D535, người chơi: "bảng tranh luôn chiếm tỉ lệ 2/3 màn hình dọc"): dải tranh CỐ ĐỊNH mọi màn — mép dưới dải (= mép trên dãy ô chờ trước khi dời tay slotsY) ở `band` chiều cao
     * màn chơi; tranh (vuông / dọc / ngang) vừa + căn giữa trong dải dưới HUD. `bandFrom`: 'screen' = 2/3 tính từ mép trên màn (HUD nằm trong 2/3 — chọn: 402×725 còn 2 hàng xe đọc được),
     * 'hud' = 2/3 tính từ đáy HUD (cách đọc của A — 402×725 chỉ còn ~1 hàng xe trên thanh booster; ảnh so sánh ../review-v0.9.181/wave18/LY18/). Ô chờ + hàng xe + thanh booster chia 1/3 còn lại. */
    /* v0.9.181 đợt 19 (D540, người chơi: "tất cả các level đều cố định phải show được ít nhất 3 hàng … tiêu chuẩn như level 2 tôi đã sửa" + "hàng 3 xe ý là user luôn nhìn thấy 3 màu xe đầu
     * mỗi hàng í (xe hàng 3 có thể bị khuất gần nửa)"): mỗi cột luôn thấy màu `minRows` xe đầu (cột ít xe hơn: đủ số xe nó có) — hàng 1 … `fullRows` trọn vẹn, các hàng sau lộ ≥ `rowShow` chiều
     * cao thùng xe trên phần che của cột (nút booster / thanh booster), cách mép che ≥ `rowsGap` % bề ngang; thiếu chỗ thì dời hàng xe lên (không sát ô chờ hơn màn 2) rồi thu nhỏ xe hàng đợi
     * vừa đủ (Render.computeLayout). minRows 0 = tắt (như đợt 18); fullRows 3 = cả 3 hàng trọn vẹn (bản đầu đợt 19, xe nhỏ hơn ở khung thấp).
     * `picClear` (A, cùng đợt): khung tranh không bao giờ đè dãy ô chờ khi look.slotsY đưa ô chờ lên trong dải — tranh chạm tới thì thu nhỏ / dời lên vừa đủ (false = như đợt 18). */
    layout: { band: 2 / 3, bandFrom: 'screen', minRows: 3, fullRows: 2, rowShow: 0.5, rowsGap: 1, picClear: true },
    // Ô cùng màu chạm GÓC CHÉO cũng tính là liền vùng (v0.4, cho thư viện tranh pixel 32×32): nét viền chéo bậc
    // thang thành MỘT vùng. Tắt (false) = chỉ chạm cạnh như bản gốc → tranh trung bình 112 vùng thay vì 32.
    diagonal: true,
    // v0.9.46 (người chơi: "logic lan tỏa theo màu", thay a ≤ b của v0.9.1, "dư < 5 tự nhảy" của v0.8): tô xong vùng tại chỗ thả còn dư, phần dư men theo đường gem cùng màu
    // tới mọi ô chưa tô nối được, còn dư mới vào ô chờ; không ô nào nối tới → cả phần dư vào ô chờ như bản gốc
    // (rules.pour). false = tắt. Hàng đợi hết xe, chỉ còn xe trong ô chờ → các xe đó tự sort nốt, v0.9.6 cả đợt cùng
    // lúc (game.js autoWave).
    autoJump: true,
    // v0.9.13 (người chơi: "Logic auto sort khi chỉ còn xe trên slot thừa, bạn thêm 1 điều kiện là level đó phải có > 5 xe"):
    // màn có ít hơn số xe này (tính cả xe đã đổ xong) thì xe trong ô chờ không tự sort — người chơi tự kéo (game.js lastBlock).
    autoSortMinCarts: 6,

    // --- Kinh tế (giống bản gốc, chỉnh được) ---
    coinsPerWin: 40,
    /* v0.9.180 (người chơi: "hiện giờ đang để win level hard, very hard cũng 40 coin à, đổi lại level hard cho 60, super hard 100 coin, nhớ cài lại logic các nút xem ads để x3 xu"):
     * thắng màn Khó coinsHard, Siêu khó coinsSuper (màn thường coinsPerWin); nút xem quảng cáo ở bảng thắng vẫn ×3 đúng số của màn (Game.winCoins → UI.showWin: 180 / 300)
     * v0.9.181 đợt monet (D551): nút quảng cáo ×2 (CONFIG.winAd.mult) — 80 / 120 / 200 */
    coinsHard: 60,
    coinsSuper: 100,
    // Mở thêm ô chờ để chơi tiếp sau khi thua. Bản gốc 900 (video "Fail gameplay"). v0.9.8 (người chơi: "nên để 500 mua 1
    // booster"): 500 = đúng giá mua 1 Thêm ô (boosterShop.slot) — trước đó mua Thêm ô 500 rồi dùng ở bảng thua rẻ hơn trả 900.
    // v0.9.10: Thêm ô không còn (thành Chọn xe); giữ 500. Nắp ô khoá còn đóng thì bảng thua mời xem quảng cáo trước (adSlot).
    // v0.9.11 (người chơi: "slot thứ 5 này được chọn giữa xem ad hoặc tốn 900 coin"): 900 = giá mở ô khoá bằng coin (chạm nắp
    // lúc đang chơi hoặc ở bảng thua) — không còn mở thêm ô nào khác.
    continueCost: 900,
    // v0.9.34 (người chơi: "Dùng mạng thật đi. 1 tim hồi mất 10 phút. Mua tim mất 900 coin hoặc 1 lần xem ad"): tối đa theo ảnh mẫu Home ("5 Full"); js/lives.js
    lives: { max: 5, regenMin: 10, cost: 900 },
    // v0.9.48 gói coin ở shop (assets/coinshop/panel.png, đúng thứ tự trong ảnh; js/horus.js): sku trên store (trùng horus-game.json, không đổi sau khi lên store), giá USD, chữ giá khi store chưa trả giá
    // v0.9.62 (người chơi: "bạn đổi coin và các gói như bạn đề xuất"): gói 1 đủ một lần mở ô 5 / một mạng (900), gói to hơn nhiều coin hơn mỗi USD (~500 → ~800), giá theo các mức game cùng thể loại đang bán
    // (trước: 200 / 1.100 / 2.400 / 5.000 / 10.000 / 30.000 coin giá 1,99 / 9,99 / 17,99 / 34,99 / 59,99 / 119,99 — gói 1 chưa mua nổi một booster). Số coin vẽ trên ảnh shop (tools/build-panels-ui.ps1 -Only coinshop)
    /* v0.9.102 (người chơi hỏi "cùng số tiền mua gói bundle nhưng chỉ mua đc hơn vài nghìn coin mà k có booster" → đề xuất của mình → "ok đổi đi"): gói coin = nhiều xu nhất mỗi USD
     * (cho người chỉ cần xu hồi sinh / mua tim), bundle = tổng giá trị cao nhất (ít xu hơn nhưng kèm booster + tim); giá giữ, gói 2–6 thêm xu: 503 → 688 / 767 / 834 / 900 / 1.000 xu mỗi USD
     * (trước 4.500 / 9.500 / 20.000 / 36.000 / 80.000 — Mini 7.000 / 9,99 còn nhiều xu mỗi USD hơn gói 2–4). Cùng 29,99: gói 4 = 25.000 xu, Venti = 16.000 xu + 24 booster + 6 giờ tim */
    // v0.9.122 (đề xuất sửa shop được duyệt): label = giá hiện khi store chưa trả giá (bản web) — mọi gói một kiểu "$9.99" (trước gói coin / bundle / gói lúc thua "9,99 US$" theo ảnh mẫu, 2 gói No Ads "$9.99")
    coinPacks: [
      { sku: 'coins_pack_1', coins: 1000, usd: 1.99, label: '$1.99' },
      { sku: 'coins_pack_2', coins: 5500, usd: 7.99, label: '$7.99' },
      { sku: 'coins_pack_3', coins: 11500, usd: 14.99, label: '$14.99' },
      { sku: 'coins_pack_4', coins: 25000, usd: 29.99, label: '$29.99' },
      { sku: 'coins_pack_5', coins: 45000, usd: 49.99, label: '$49.99' },
      { sku: 'coins_pack_6', coins: 100000, usd: 99.99, label: '$99.99' },
    ],
    // v0.9.56 (người chơi: "thêm UI gói no ads"): gói mua một lần (assets/noads/panel.png, js/horus.js › grant ghi Save.data.noAds).
    // v0.9.62 (người chơi đồng ý đề xuất: "được"): 7,99 USD (trước 5,99), kèm quà cho đúng dòng "More rewards!" của bảng: coins coin + mỗi booster boosters lượt
    // v0.9.72 (người chơi: "phần gói no ads có chỗ "more reward" bạn đổi lại thành như hình này, 800 xu đổi thành 2000 xu"): ô "More rewards!" của bảng thành BONUS + đống xu + dải số xu; quà 2.000 coin (trước 1.500), booster giữ nguyên
    // v0.9.74 (người chơi: "phần chữ ở gói no ads đang sai phần thưởng, bạn cập nhật lại"): quà đúng như ô BONUS của bảng — 2.000 coin, không kèm booster (trước mỗi booster 1 lượt); hàng No Ads trong shop ghi "+2,000 coins"
    // v0.9.78 (người chơi: "có nên thêm quà là 4 booster trong gói no ads không" → đề xuất của mình "nên" → "ok thêm vào nhé"): thêm mỗi booster 1 lượt, hiện trên bảng ở ô riêng (4 icon "x1"); shop ghi "+2,000 coins + 4 boosters"
    /* v0.9.96 (người chơi: "gói no ads có 2 loại: 1 gói chỉ xóa ads gọi là gói "Remove Ads" gói này chỉ remove ads thôi, 2 là gói "No ads pack" ngoài remove ads ra còn tặng thêm 2000 xu và booster" + ảnh mẫu):
     * noAds = "No Ads Pack" (bảng No Ads tự mở / nút No Ads ở Home vẫn bán gói này): tắt quảng cáo + 2.000 coin + mỗi booster 3 lượt, 11,99 USD (giá + số booster theo ảnh mẫu; trước: 7,99 USD, mỗi booster 1 lượt, sku remove_ads).
     * removeAds = "Remove Ads": chỉ tắt quảng cáo, không quà, 7,99 USD (ảnh mẫu), sku remove_ads. Cả 2 mua một lần; mua gói nào cũng ghi Save.data.noAds — đã tắt quảng cáo thì nút cả 2 gói ghi Purchased
     * v0.9.98 (người chơi duyệt đề xuất giá: "ok làm đi"): No Ads Pack 9,99 USD (trước 11,99 — gói game tự mời nhiều nhất: bảng No Ads tự mở + nút Home, để dưới mốc 10 USD), quà giữ nguyên;
     * Remove Ads 5,99 USD (trước 7,99 — chỉ tắt quảng cáo xen giữa vốn thưa: từ màn 12, cách ≥ 2 màn và ≥ 2 phút; bằng giá No Ads hồi chưa kèm quà). Thêm 4 USD lên No Ads Pack được ~10.000 xu giá trị
     * (2.000 xu + mỗi booster 3 lượt = 8.000 xu theo giá gói 3 lượt của boosterShop) */
    noAds: { sku: 'no_ads_pack', usd: 9.99, label: '$9.99', coins: 2000, boosters: 3 },
    removeAds: { sku: 'remove_ads', usd: 5.99, label: '$5.99' },
    /* v0.9.84 (người chơi: "thiết lập trả phí đi để user bấm mua gói (hiện tôi đang bấm vào là hiện đã mua ngay rồi)"): trên trình duyệt Horus SDK mua giả — 0,7 giây sau báo thành công, không có bước trả tiền
     * (SDK cấm cổng thanh toán khác trên web). true: trước khi SDK mua giả hiện bảng xác nhận mua thử (UI.showPaySheet: tên gói, giá, Buy / Cancel) như bảng thanh toán của store.
     * Trong app (module billing) không dùng: Google Play tự hiện bảng thanh toán thật. Test tự động tắt (như adSlot.seconds). */
    webPaySheet: true,
    // v0.9.62 link Privacy Policy (nút Privacy ở Settings; luật SDK Horus): phải đúng link khai trên store, cũng là privacyUrl trong horus-game.json. Chưa có: nút báo sắp có
    // v0.9.116 link từ bảng ID quảng cáo của người chơi (Google Sheet, mục MAX: "Enable MAX Terms and Privacy Policy Flow" + URL)
    privacyUrl: 'https://horusent.com/privacy-policy/',
    /* v0.9.62 gói bundle ở shop (người chơi: "Bạn giúp mình gen thêm các gói mới, bundle, ect… thêm hiệu ứng lấp lánh + anim nhảy nhảy nút mua ở những gói có giá trị hời"; số theo đề xuất v0.9.60):
     * coin + mỗi booster `boosters` lượt; giá theo các mức game cùng thể loại đang bán. Gói khởi đầu: mua một lần, hiện từ lần thắng `fromWins`, mở `hours` giờ (đếm từ lần đầu thấy trong shop).
     * promo = nút mua nhảy + lấp lánh (gói hời nhất). icon = ảnh assets/coinshop/icon-<icon>.png; tag = dải góc thẻ. js/ui.js › showCoinShop, js/horus.js › grant */
    /* v0.9.70 (người chơi chọn "Xu + No Ads + Starter": shop chỉ còn gói coin, gói No Ads và gói khởi đầu; bỏ Small / Medium / Large): gói khởi đầu theo ảnh mẫu người chơi gửi —
     * off = số trên nhãn "% OFF" (người chơi: "Phần 95% off chỉ là thêm tag vào thôi. Còn giá trị gói vẫn giữ nguyên"), infMin = phút vô hạn tim kèm gói (người chơi: "nên thêm cả vô hạn tim vào"; js/lives.js).
     * Đồng hồ nằm ở chỗ dải "One-time!" cũ (người chơi: "bộ đếm thời gian gắn vào chỗ one-time để dễ thấy"). */
    /* v0.9.160 (người chơi: "bỏ starter pack"): bỏ gói khởi đầu khỏi game — shop, pop-up tự bật, băng chuyền gói mời dưới bảng Out of space, store (horus-game.json).
     * Trước: { id: 'starter', sku: 'starter_pack', usd: 4.99, label: '$4.99', coins: 3000, boosters: 2, infMin: 60, title: 'Starter Pack', icon: 'pile', once: true, fromWins: 15, hours: 48, promo: true, off: 95 }.
     * Code gói mua một lần (once: thẻ .st-card, đồng hồ, BR.Horus.starterLeft) giữ nguyên, không còn gói nào dùng: thêm lại dòng trên là gói hiện lại như cũ */
    bundles: [
      /* v0.9.96 (người chơi: "thêm gói Mini Pack, Grand Bundle và gói Venti Bundle Dùng asset sẵn và sắp xếp như ảnh mẫu này"): mua nhiều lần; số coin, vô hạn tim, booster, giá theo ảnh mẫu
       * (Mini 6.000 + ∞ 1h · 9,99 — Large 10.000 + ∞ 3h + mỗi booster 3 · 19,99 — Super 16.000 + ∞ 6h + mỗi booster 6 · 29,99). art = hình gói trên thẻ (assets/coinshop/coin-<art>.png),
       * band = màu khung + dải tên (js/ui.js › showCoinShop, css/style.css › .bc-card)
       * v0.9.98 (người chơi duyệt đề xuất: "ok làm đi"): Mini 7.000 coin (trước 6.000 = ~600 coin mỗi USD, ngang mua gói coin 7,99 / 14,99 → bundle không lời hơn mua xu); nay lời hơn gói coin
       * cùng tầm giá ~10–25%, gói to lời dần: Mini ~1,2× → Grand ~1,4× → Venti ~1,6× (booster tính theo giá gói 3 lượt của boosterShop, chưa tính vô hạn tim)
       * v0.9.100 (người chơi: "đổi asset hiển thị phần coin reward gói Mini pack / Venti pack trong shop sang asset này (thêm cả tag MUST HAVE trong ảnh)… Cho các nút mua của gói Venti sáng lấp lánh,
       * nảy nảy lên"): art = tên ảnh trong assets/coinshop/ (pack-* = hình gói cắt từ ảnh người chơi gửi, tools/build-panels-ui.ps1 -Only packs; trước: số hình gói coin-N), tag 'must' = huy hiệu
       * "MUST HAVE!" góc thẻ, promo = nút giá nảy + lấp lánh
       * v0.9.110 (người chơi gửi ảnh "Bank icons": "đổi asset coin của gói grand và gói venti… gói grand là asset túi nâu, gói venti là asset thùng tím"): Grand = túi da nâu đầy xu (coin-4),
       * Venti = thùng tím đầy xu (coin-5) — cùng bộ hình gói coin của shop (trước: Grand coin-5, Venti pack-venti = bao xu từ ảnh mẫu v0.9.100); Venti giữ huy hiệu MUST HAVE
       * v0.9.122 (đề xuất sửa shop được duyệt): Grand band 'purple' — mỗi cấp một màu Mini vàng → Grand tím → Venti đỏ (trước Grand đỏ như Venti) */
      /* v0.9.180 (người chơi: "thêm UI gói starter pack [ảnh Colorful Starter Pack Game Offer] vào shop"): gói khởi đầu trở lại theo ảnh người chơi gửi — 1.500 coin, ∞ tim 30 phút, mỗi booster ×1,
       * $1.99, đồng hồ 48 giờ, dấu BEST DEAL; luật cũ đã duyệt (v0.9.62): hiện từ lần thắng thứ 15, mở 48 giờ, mua một lần. Chỉ ở shop (thẻ nổi bật dưới SPECIAL OFFERS) — không pop-up tự bật,
       * không ở băng chuyền bảng thua (người chơi: "gói revive giá trị ngang starter nhưng giá đắt hơn nên không để gói starter ở cùng được"). Store: thêm sản phẩm starter_pack $1.99 (horus-game.json) */
      /* v0.9.180 đợt 12 (người chơi: "Chỉ cho starter pack vào shop. K đếm ngược nữa"): hours: 0 = KHÔNG giới hạn giờ, không đồng hồ — thẻ ở Shop từ lần thắng thứ fromWins tới khi mua
       * (vẫn chỉ ở Shop: không pop-up tự bật, không ở băng chuyền bảng thua). hours > 0 (trước: 48) = luật cũ: mở `hours` giờ rồi thôi, có đồng hồ đếm ngược (js/horus.js › starterLeft;
       * thẻ ảnh cần dựng lại có ô giờ — tools/build-shop-cards.py 'starter' bỏ place=False) */
      { id: 'starter', sku: 'starter_pack', usd: 1.99, label: '$1.99', coins: 1500, boosters: 1, infMin: 30, title: 'Starter Pack', icon: 'pile', once: true, fromWins: 15, hours: 0, promo: true },
      { id: 'mini', sku: 'mini_pack', usd: 9.99, label: '$9.99', coins: 7000, boosters: 0, infMin: 60, title: 'Mini Pack', art: 'pack-mini', band: 'yellow' },
      { id: 'grand', sku: 'grand_bundle', usd: 19.99, label: '$19.99', coins: 10000, boosters: 3, infMin: 180, title: 'Grand Bundle', art: 'coin-4', band: 'purple' },
      { id: 'venti', sku: 'venti_bundle', usd: 29.99, label: '$29.99', coins: 16000, boosters: 6, infMin: 360, title: 'Venti Bundle', art: 'coin-5', band: 'red', tag: 'must', promo: true },
    ],
    // v0.9.62 gói lúc thua (đề xuất v0.9.60 được duyệt cùng): bảng Out of space mà thiếu coin mở ô 5 → mời mua: mở ô 5 ngay + `coins` coin, tối đa `perDay` lần mỗi ngày. v0.9.70 + vô hạn tim infMin phút
    /* v0.9.102 (người chơi: "thêm logic hiển thị gói offer ở màn hình pre-lose gói này, bạn đề xuất giá tiền và phần thưởng để thay giúp mình. đổi hard level -> "Special Revive offer" ý là user mua offer
     * này ngay sẽ được revive free và nhận phần thưởng… setup kiểu dưới UI pre-lose như này"): thẻ "Special Revive Offer!" dưới bảng Out of space (ảnh người chơi gửi, assets/fail/revive-offer.png).
     * Mua = hồi sinh ngay (mở ô như trả coin / xem quảng cáo) + `coins` coin + mỗi booster `boosters` lượt; giá + quà = đề xuất của mình: 1,99 USD, 1.000 coin + 4 booster × 1
     * (≈ 900 hồi sinh + 1.000 + 2.667 xu giá trị theo giá gói 3 lượt của boosterShop — gói mời lúc thua, 1 khung giờ mỗi ngày). Hiện từ màn `from` (màn 7 = màn đầu thua được — CONFIG.ftue),
     * ở mọi bảng Out of space trong khung `mins` phút (đồng hồ trên thẻ) — khung mở ở lần đầu gặp bảng trong ngày, tối đa `perDay` khung / ngày; mua xong thôi tới hôm sau (js/horus.js › failOfferLeft).
     * Bên cạnh: thẻ No Ads Pack mini (chưa tắt quảng cáo; nhãn "`noAdsOff`% OFF" sáng + lấp lánh — chỉ là nhãn, giá gói giữ). (Trước: "Special Offer" trong bảng, chỉ khi thiếu coin, 1 lần/ngày,
     * +1 ô + 1.000 coin + ∞ tim 30 phút.) */
    // (v0.9.180 đợt 6, làm lại màn 1–21: from 7 → 15 — màn Khó đầu tiên = lần thua thật đầu tiên; trước màn 15 kéo bừa vẫn thắng)
    failOffer: { sku: 'fail_offer', usd: 1.99, label: '$1.99', coins: 1000, boosters: 1, title: 'Special Revive Offer', from: 10, mins: 60, perDay: 1, noAdsOff: 95 }, // (v0.9.181 đợt 15 D518: from 15 → 10 — màn Khó đầu nay là 10)
    /* v0.9.60 quảng cáo xen giữa (người chơi duyệt đề xuất: "ok bạn thêm vào đi"): một chỗ duy nhất, lúc bấm Next Level ở bảng thắng (placement level_end, js/horus.js › afterWin).
     * Luật = monetize.interDue của Horus SDK, Remote Config ghi đè được (khoá ads_<tên>, horus-game.json › remoteConfig; thử trên trình duyệt: ?ads=interFromRun:1).
     * interFromRun: từ màn 12 (v0.9.74, người chơi: "chỉ tính bắt đầu từ level 12 thôi" — số màn vừa thắng, trước v0.9.74: tổng lần thắng của bản lưu) · interEvery + interCooldown: cách lần trước ít nhất 2 màn và 120 giây · sessionWarmup: không trong 90 giây đầu mỗi phiên ·
     * rewardedGrace: không trong 45 giây sau quảng cáo thưởng · interOnX2Skip: chỉ khi bảng thắng không xem AD Coins x3. Màn kế có hướng dẫn / bảng booster mới: không chèn. Đã mua No Ads: không bao giờ. */
    // (v0.9.180 đợt 6, làm lại màn 1–21 — đề xuất tong-hop.md màn 16: interFromRun 12 → 16, quảng cáo xen giữa bắt đầu sau màn thở 16; Remote Config ads_interFromRun chạy A/B 12 ↔ 16 được)
    /* v0.9.181 đợt monet (D550 + D553; sheet "[Crystal] Kịch bản Monet" › Inter: "Cooldown: 150s · Chặn ads sau reward ads: 200s · Số level tối thiểu giữa 2 Ads: 2 · Sau level 80 thì Cooldown 60s" /
     * "Show khi fail level … Sau level 16 … thua lần thứ 2 liên tiếp tại cùng level, hệ thống bắt đầu tính Interval … Cooldown: 60s"; Reward: "Back up show inter khi reward fail"; 4 câu trả lời của chủ dự án
     * 2026-11-26 — ../review-v0.9.181/wave-monet/IN/inter-rules.md). Quảng cáo xen giữa nay tự hiện trên bảng thắng khi hết hiệu ứng (js/horus.js › winInter), không còn lúc bấm CLAIM.
     * interFromRun 16 (ad đầu tiên của bản lưu ở lần thắng màn 16) · interEvery 2 (ad ở màn 16 → sớm nhất màn 18) · interCooldown 120 → 150 giây · sessionWarmup 90 (giữ) ·
     * rewardedGrace 45 → 200 giây sau quảng cáo thưởng · interOnX2Skip 1 → 0: quảng cáo nay đến TRƯỚC lựa chọn ×2 nên không còn điều kiện "không xem ×2" (bấm ×2 trước lúc kiểm thì lần thắng đó không có quảng cáo) ·
     * lateFrom 80 + interCooldownLate 60: màn > 80 cooldown 60 giây · failFrom 16 + failStreak 2 + failCooldown 60: luật thua (js/horus.js › failNote, interRule) ·
     * firstForce 1: ad đầu tiên chỉ cần màn ≥ interFromRun + chưa mua No Ads + quảng cáo sẵn sàng (bỏ qua đầu phiên, chặn sau quảng cáo thưởng, màn kế có hướng dẫn); 0 = như mọi lần sau ·
     * interAfterFx 2: giây (đồng hồ game) từ lúc bảng thắng hiện tới lúc hết hiệu ứng (đếm coin, chữ GOOD JOB giật, pháo nổ) = lúc kiểm + hiện quảng cáo ·
     * rvBackup: các chỗ đặt quảng cáo thưởng có quảng cáo xen giữa dự phòng khi quảng cáo thưởng không có / lỗi (D553 — chỉ bảng thắng ×2 + Refill tim; không continue_slot / unlock_slot / daily_reward).
     * Mọi khoá: Remote Config ads_<tên> (horus-game.json › remoteConfig), thử trên trình duyệt ?ads=interCooldown:20,lateFrom:3 */
    ads: { interFromRun: 16, interEvery: 2, interCooldown: 150, sessionWarmup: 90, rewardedGrace: 200, interOnX2Skip: 0, lateFrom: 80, interCooldownLate: 60, failFrom: 16, failStreak: 2, failCooldown: 60, firstForce: 1, interAfterFx: 2, rvBackup: 'win_coins_x3,extra_life' },
    // (v0.9.181 đợt 15 D525 A/B lịch quảng cáo xen giữa — CONFIG.abInter, khoá abinter_*, ?abinter= — chủ dự án bỏ ngày 2026-11-26 (đợt monet D550): "xoá code nhóm B đi, làm theo nhóm A là ad từ level 16")
    /* v0.9.60 tự mở bảng No Ads ngay sau quảng cáo xen giữa (người chơi: "trong 3 ngày đầu user chơi thì follow theo luật đó, đến ngày thứ 4-5 bắt đầu tăng lên 2l/ ngày"):
     * ngày 1–3 (tính từ ngày đầu chơi) tối đa 1 lần/ngày, ở quảng cáo xen giữa thứ firstAt trong ngày; từ ngày rampDay tối đa 2 lần/ngày, lần 2 ở quảng cáo thứ secondAt.
     * Đã mua thì thôi. Khoá Remote Config offer_<tên>; on 0 = tắt. */
    noAdsOffer: { on: 1, firstAt: 3, secondAt: 6, rampDay: 4 },
    /* v0.9.112 pop-up bán gói (người chơi gửi 4 ảnh UI gói IAP: "set up phần pop up"; chỗ bật = bảng đề xuất v0.9.102, js/offers.js, ảnh assets/offers/ — js/ui.js › showOffer):
     * starter: về Home khi gói khởi đầu đang mở (thắng đủ fromWins lần, 48 giờ) — perDay lần / ngày · venti: người đã từng mua, mở game (Home) — 1 lần mỗi everyDays ngày ·
     * mini: hết tim, đóng bảng mua tim mà vẫn hết — perDay lần / ngày · grand: vào màn Khó / Siêu khó (sau dải HARD) khi đã mở đủ 4 booster, hoặc hết booster mà không đủ xu mua — perDay lần / ngày.
     * Chung: không bật trước màn fromLevel (6 màn đầu), mỗi lần mở game tự bật tối đa perSession pop-up (tính cả bảng No Ads tự mở; không tính bảng thua), không chồng bảng khác. on 0 = tắt. */
    // (v0.9.160 bỏ gói khởi đầu: không còn starter: { perDay: 1 })
    // (v0.9.174 launch 1 = mở game khi đã qua màn 6: Home + pop-up No Ads Pack / Mini Pack — js/offers.js › launch)
    // (v0.9.180 đợt 6, làm lại màn 1–21: fromLevel 7 → 11 — pop-up gói tự bật sau chuyến về Home giới thiệu sổ ở màn 9)
    /* v0.9.181 đợt 15 (D523; người chơi: "Starter giữ trong Shop (không biến mất) + pop-up Starter Pack không đếm ngược"): starter: { perDay } — pop-up Starter Pack (js/ui.js › showStarter, ảnh
     * assets/offers/starter.png = ảnh mẫu gốc của người chơi, gỡ đồng hồ) tự bật ở Home khi gói đang hiện trong Shop (BR.Horus.starterLeft > 0: thắng đủ fromWins lần, chưa mua), tối đa perDay lần / ngày,
     * nằm trong perSession + fromLevel như các gói khác, trước Venti (js/offers.js › home). Thẻ trong Shop giữ nguyên (CONFIG.bundles starter, hours: 0). Bỏ khoá starter = không tự bật. */
    /* v0.9.181 đợt 18 (D538; người chơi: "Sửa lại logic hiện gói no ads (hiện tại đang là hiện gói sau loading scene) -> đổi thành sau khi pop up gói theo logic hiện theo mốc level, user đang ở màn hình chơi,
     * ra home thì hiện. user mới từ ngoài vào thì sau loading -> màn home -> 1s rồi mới pop up lên gói no ads, sau đó là UI gói starter"): launchDelay = số ms đợi sau khi màn loading gỡ hẳn (Home đã hiện) rồi mới
     * bật pop-up lúc mở game (No Ads / Mini) · launchSeq 1 = đóng pop-up đó xong → Starter Pack (nếu can('starter'): đủ fromLevel + thắng đủ lần + chưa mua + perDay + perSession), 0 = như v0.9.174 (chỉ 1 bảng) ·
     * seqGap = ms nghỉ giữa hai bảng · deferPlay 1 = pop-up đến hạn lúc đang chơi (Grand ở dải HARD) không chen vào ván, hiện lúc về Home (wave 21 D562: khoá này không còn tác dụng — KHÔNG pop-up gói nào hiện trên màn chơi, 0 cũng vậy). Không có khoá Remote Config
     * (các khoá offer_* hiện có là của CONFIG.noAdsOffer — bảng No Ads sau quảng cáo xen giữa — và không phải của khối này). */
    offers: { on: 1, fromLevel: 11, perSession: 1, launch: 1, launchDelay: 1000, launchSeq: 1, seqGap: 350, deferPlay: 1, starter: { perDay: 1 }, venti: { everyDays: 3 }, mini: { perDay: 2 }, grand: { perDay: 1 } },
    /* v0.9.181 đợt 15 (D520; người chơi: "Rate Us pop-up" + ảnh mẫu rate-us-mock.png): mời đánh giá sau khi THẮNG màn (js/offers.js › rateWin, bảng js/ui.js › showRateUs). Khoá phẳng (Remote Config rate_<tên>):
     * on 0 = tắt · mode 'store' = nút Rate Us mở trang game trên Google Play (`url`, mở như link Privacy Policy của Settings) | 'review' = gọi hộp đánh giá trong app của SDK (platform.review —
     * tài liệu SDK: không gắn review() vào nút, nên mặc định 'store') · afterLevel = lần đầu sau khi thắng màn này trở đi · max = tối đa số lần mời cả đời bản lưu · gapDays = cách nhau ít nhất số ngày.
     * Bấm Rate Us một lần là thôi mãi (Save.data.rate.done). Không thưởng. iOS: KHÔNG hiện bảng tự làm (Apple cấm) — tới lượt thì gọi thẳng platform.review(). Không mời sau khi thua, lúc có hướng dẫn,
     * cùng phiên với pop-up tự bật khác (offers.perSession), khi tới lượt quảng cáo xen giữa, khi bảng khác đang mở. Số liệu: rate_show / rate_tap / rate_close. */
    rateUs: { on: 1, mode: 'store', afterLevel: 10, max: 3, gapDays: 3, url: 'https://play.google.com/store/apps/details?id=com.horus.crystal.fill' },
    /* v0.9.181 Daily Reward (D517; người chơi chốt ../review-daily-reward/decisions.md — js/daily.js): mỗi ngày 1 quà miễn phí (free coin) + 4 nấc xem quảng cáo nhận lần lượt s1 → s4,
     * làm mới 0 giờ giờ máy. Hiện khi maxLevel ≥ fromLevel (11 = đã thắng màn 10). Nấc ghi '<coins|hand|shuffle|pick|fill>:<số>'; 'shuffle|pick:1' = đổi loại theo ngày (chẵn / lẻ).
     * Booster người chơi chưa mở (boosterUnlock, chưa xem bảng BOOSTER MỚI) → lockedCoins coin, thẻ hiện đúng thứ sẽ nhận. Số "cân kinh tế" (quyết định 7): 50 · 75 · Bốc khối ×1 · Xáo / Chọn xe ×1 · 250.
     * Remote Config: daily_on, daily_fromLevel, daily_free, daily_s1..daily_s4, daily_lockedCoins (horus-game.json › remoteConfig); thử trên trình duyệt: ?daily=free:80,s3:pick:2. on 0 = tắt (ẩn nút Home). */
    daily: { on: 1, fromLevel: 11, free: 50, s1: 'coins:75', s2: 'hand:1', s3: 'shuffle|pick:1', s4: 'coins:250', lockedCoins: 100 },
    /* v0.9.181 đợt 16 (D526, người chơi: "đổi luôn bây giờ đi, để tích hợp remote config update level online"): Level online của Horus SDK (HorusSDK.levels — cổng duy nhất js/horus.js,
     * định dạng file js/level-json.js, hợp đồng ../review-v0.9.181/wave16/level-format.md). PM sửa / thêm / phát level trên trang admin cloud save › Level online, không ra bản store.
     * on: 1 = dùng bộ level online đã tải (0 = chỉ level có sẵn trong app, từ phiên sau — Remote Config levels_on) · check: 1 = máy hỏi server bộ mới (0 = giữ bộ đang có, không tải bộ mới —
     * levels_check) · app: tên gói trên trang admin · lockUpTo: màn hướng dẫn 1..9 (+ màn có kịch bản hướng dẫn / giới thiệu cơ chế) luôn chơi màn có sẵn, file online của chúng bị bỏ qua ·
     * bootWaitMs: lúc mở app chờ tối đa chừng này để đọc bộ online đang dùng trước màn đầu · waitMs: vào màn chưa đọc xong thì chờ tối đa chừng này ("Loading level…") rồi chơi màn có sẵn.
     * Thử trên trình duyệt: ?levels=on:0. Chỉ on / check nhận Remote Config. */
    /* Khoá thử Remote Config (như remote_test bên Idle Galaxy): đổi số `remote_test` trên Firebase → mở phiên mới → Dev Settings / Game Log hiện giá trị nhận được. Không ảnh hưởng gameplay. */
    remote: { test: 0 },
    levelsOnline: { on: 1, check: 1, app: 'com.horus.crystal.fill', appIos: 'com.horusent.crystal.fill', lockUpTo: 9, bootWaitMs: 600, waitMs: 1500 },
    /* v0.9.181 đợt 15 (D524; người chơi: "5. bắt đầu dùng thông báo của Horus") — nhắc chơi LOCAL (js/notify.js, platform.notif của SDK; không push server). Đặt lịch lúc ra nền (pause 'bg'), xoá lúc quay lại.
     * 3 loại: lives (tim đầy lại) · daily (Daily Reward chưa nhận hết: tối nay dailyEve giờ nếu quà free chưa nhận, không thì sáng mai dailyAt giờ) · comeback (days = ngày sau lúc ra nền, kênh 'comeback').
     * Giờ máy: không gửi trong đêm [nightFrom, nightTo) → lives / comeback đẩy sang wakeAt giờ, daily sang dailyAt giờ. Hai nhắc cách nhau < gapMin phút: giữ nhắc ưu tiên hơn (daily > lives > comeback); tối đa perDay / ngày;
     * bỏ qua quiet lần liền (liveops.noteReturn) → 1 nhắc / ngày, bỏ lives. askAfterLevel = xin quyền (Android 13+ / iOS) đúng 1 lần sau khi thắng màn này + đóng bảng thắng (0 = không xin).
     * dailyDone 1 = vẫn nhắc sáng mai khi hôm nay đã nhận hết Daily. Remote Config: notify_on, notify_askAfterLevel, notify_nightFrom … (horus-game.json › remoteConfig); thử trên trình duyệt / app: ?notify=on:0 hoặc ?notify=days:2,4,askAfterLevel:1. */
    notify: { on: 1, askAfterLevel: 3, nightFrom: 22, nightTo: 8, wakeAt: 8, dailyAt: 10, dailyEve: 19, dailyDone: 0, minLead: 15, livesOn: 1, dailyOn: 1, comebackOn: 1, days: '1,3,7', gapMin: 180, perDay: 2, quiet: 3, respond: 240 },
    startCoins: 400, // v0.9.11 (người chơi: "user mới vào game bạn cho sẵn 400 coin"; trước 1000)
    /* v0.9.68 (người chơi: "khi user vào game lần đầu -> đến thẳng màn hình chơi level 1 cho user chơi 1 mạch, đến khi done level x mới cho user về màn hình home. Bạn đề xuất level x"):
     * chưa thắng màn homeAfter thì mở game là vào thẳng màn đang chơi (không qua Home); thắng màn đó, bấm Next Level → về Home một lần (main.js › BR.Ftue).
     * 6 = hết khối màn hướng dẫn / siêu dễ 1–6 (mục tiêu thua 0%, ~5 phút chơi liền); màn 7 là màn đầu tiên có thể thua → người chơi gặp Home (tim, coin, shop) ngay trước lúc tim có ý nghĩa. 0 = tắt (luôn qua Home). */
    /* v0.9.180 đợt 6 (người chơi, làm lại màn 1–20: "để user chơi tuột đi, không cho về home, nếu cố tình bấm vào setting -> quit thì cho về home bình thường, nếu không thì cho chơi tuột luôn,
     * chỉ cho ra home khi giới thiệu collection thôi" → chọn "Màn 9 → ra Home giới thiệu sổ"): chơi liền màn 1–9 (mở game vào thẳng màn chơi), thắng màn 9 (đủ trang sổ 1) → CLAIM → về Home một lần:
     * bảng "COLLECTION – New feature!" + nút sổ nhún (UI.collIntro — chỉ khi trang 1 đã đủ), người chơi mở sổ nhận thưởng trang 1 rồi bấm Level chơi tiếp; trang 2 trở đi: màn nhận thưởng
     * (Claim later / Claim now — UI.showCollReward). Settings → Quit vẫn về Home như thường. (v0.9.68 – đợt 5: 6) */
    /* v0.9.181 (người chơi: "thêm 1 logic tắt nút quit trong setting in game khi user chơi cho đến level khi user được đẩy ra home"): lockQuit 1 = còn trong đoạn chơi liền (BR.Ftue.active(),
     * chưa qua màn homeAfter) thì nút Quit ở Settings trong màn chơi xám + bấm không được (UI.showSettings o.noQuit); Replay giữ nguyên. Thắng màn homeAfter (về Home giới thiệu sổ) → Quit bật lại. 0 = tắt luật. */
    ftue: { homeAfter: 9, lockQuit: 1 },
    /* v0.9.180 đợt 9 (người chơi: "level 1,2 user chơi xong hiện UI win rồi auto chuyển sang level tiếp luôn (UI win ở level 1,2 thì ẩn 2 nút claim và coin), bắt đầu đến level 3 mới về UI win bình thường"):
     * thắng màn ≤ upTo → bảng thắng như thường (GOOD JOB, tranh, số coin, Next Unlock) nhưng không có nút CLAIM / COINS ×3; delay giây sau khi bảng hiện (bảng bung ~0,4 s, số coin đếm ~1,1 s,
     * còn ~1 s nhìn tranh) thì tự nhận như bấm CLAIM (coin bay vào thanh coin → màn kế — UI.showWin / claimWin). Android Back trên bảng đó = nhận ngay. 0 = tắt (mọi màn có nút). */
    winAuto: { upTo: 2, delay: 2.4 },
    /* v0.9.181 đợt monet (D551, sheet "[Crystal] Kịch bản Monet" › Reward › Win Screen: "x2 coin khi win · Level số 4 bắt đầu có x2 coin · Reward ads hiện không giới hạn số lần xem"):
     * nút xem quảng cáo COINS của bảng thắng chỉ có từ màn `from` (màn tự nhận ≤ winAuto.upTo vẫn không có nút; màn giữa hai mốc — hôm nay màn 3 — chỉ có nút CLAIM, giữa bảng); xem xong nhận
     * thêm coin thắng × (mult − 1), bảng đếm tới coin thắng × `mult` (40 → 80, Khó 60 → 120, Siêu khó 100 → 200; trước ×3). Không giới hạn số màn được xem (mỗi bảng thắng một lần). Mã chỗ đặt
     * quảng cáo giữ 'win_coins_x3' (dữ liệu liền mạch). Remote Config chỉ winad_from (horus-game.json; js/horus.js › applyConfig — MO khoá mult, không có khoá winad_mult). `mult` PHẢI khớp nhãn "x2" vẽ sẵn trong
     * assets/win/btn-ad.png — đổi mult thì dựng lại ảnh (tools/theme-panels/panels.html › win/btn-ad seal.text; pwsh tools/build-theme-panels.ps1 -Only win/btn-ad). */
    winAd: { from: 4, mult: 2 },
    /* v0.9.180 đợt 10 (người chơi hỏi "có nên bỏ thanh next unlock từ level 20 đổ đi không", rồi "bạn đề xuất xem" → đề xuất: không bỏ hẳn, chỉ hiện gần mốc): thanh Next Unlock của
     * đoạn bắt đầu từ màn `from` trở đi (mốc trước ≥ from) chỉ hiện `last` màn cuối trước mốc kế và đếm trên `last` màn đó — 41–50 máy hút (mở 51), 56–65 kệ (66), 71–80 khoá màu (81);
     * 21–40, 51–55, 66–70 không có thanh; màn 1–20 như cũ (đoạn 1 → 5, 5 → 7, 7 → 21). Mục tiêu gần thì mỗi lần thắng thanh nhích 10 % (đoạn 30 màn chỉ nhích ~3 %). last 0 = hiện mọi màn như trước. */
    nextUnlockWin: { from: 21, last: 10 },
    /* v0.9.180 thưởng Collection (người chơi duyệt đề xuất giả lập 50 phút / ngày — review-v0.9.180/collection-economy-sim.py: "Ok duyệt theo bạn đề xuất. Nhớ lấy các asset coin, tim, booster đang
     * dùng trong game"): mỗi trang sổ đủ 9 tranh → nút CLAIM dưới dải "LEVELS a – b COMPLETED!" (js/ui.js › collPageEl, claimColl): coins coin + infMin phút vô hạn tim; trang thứ boosterEvery,
     * 2·boosterEvery… thêm boosters lượt MỘT booster (chọn theo số trang trong các booster đã mở tới hết trang đó). Mức cố định, không tăng theo số trang (tăng dần → lạm phát giai đoạn sau). */
    collReward: { coins: 100, infMin: 15, boosterEvery: 5, boosters: 1 },
    /* v0.9.180 thẻ gói trong shop + băng chuyền dưới Out of space: 'art' = thẻ ảnh người chơi gửi dựng lại cỡ wireframe (assets/coinshop/wide-*.webp — tools/build-shop-cards.py; người chơi:
     * "Các thẻ trong wireframe shop, bạn thử giữ nguyên như các thẻ cũ nhưng đổi size lại cho giống size của wireframe hiện tại đi") · 'compact' = thẻ HTML gọn của wireframe A (Packs.pk / pt) */
    shopCards: 'art',
    startBoosters: { fill: 2, pick: 2, hand: 2, shuffle: 2 },
    /* Mở booster theo màn (v0.9.6, người chơi: "booster không mở từ đầu mà mở theo mốc level"; số do mình đề xuất — xem
     * DESIGN D94): booster dùng được từ màn này trở đi. Màn thấp hơn: nút có ổ khoá + "Màn N", bấm chỉ báo màn mở (không
     * mua được, bảng thua không mời dùng). Vào đúng màn mở: bảng "BOOSTER MỚI", nút nhấp nháy tới lần dùng đầu; lần đầu mở
     * có ít nhất boosterGift lượt để dùng thử. Thiếu / 0 = mở từ đầu.
     * Thứ tự: Thêm ô (8 — chống đúng nỗi sợ tràn ô chờ, ngay trước màn Khó đầu tiên 10) → Xáo (15, trước Khó 20) → Bốc khối
     * (25, sau xe nối xích 21, trước Khó 30) → Tô màu (33, mạnh nhất, khi tranh 32×32 bắt đầu, trước hộp băng 36 / Khó 40).
     * v0.9.7: thanh booster xếp theo đúng thứ tự này (trái → phải, UI.orderBoosters); giá mua cũng tăng dần theo thứ tự này
     * (boosterShop). Vào đúng màn mở: bảng "BOOSTER MỚI" rồi hướng dẫn dùng thử ngay (js/tutorial.js, beginBooster).
     * v0.9.10 (người chơi: "Booster 'thêm slot' bạn đổi thành Booster có tính năng chọn 1 xe bất kỳ… sau đó được chọn 1 khu vực
     * bất kỳ trên tranh cùng màu với xe đó để mở"): Thêm ô → Chọn xe ('pick', js/booster-pick.js), giữ chỗ của Thêm ô (màn 8,
     * nút đầu, giá rẻ nhất); +1 ô chờ nay là ô khoá xem quảng cáo (adSlot) + mở thêm ô ở bảng thua.
     * v0.9.12 (người chơi: "bạn đổi chỗ booster như đề xuất nhé" — DESIGN D111): Bốc khối ↔ Chọn xe. Chọn xe làm được mọi việc
     * Bốc khối làm và hơn (cứu 66% ván thua so với 43%) → mở sau, giá cao hơn: Bốc khối (8) → Xáo (15) → Chọn xe (25) → Tô màu
     * (33) = sức mạnh tăng dần theo màn mở và giá; dạy cái đơn giản trước (bốc xe bất kỳ) rồi mới tới đổ vào vùng chưa mở.
     * v0.9.180 đợt 6 (làm lại màn 1–21, người chơi chọn "Kiểu Shredder: 14 / 19 / 24 / 29–33"): mỗi booster mở ngay trước một màn Khó — Bốc khối 14 (Khó 15, tặng 2 lượt) → Xáo 19 (Khó 20)
     * → Chọn xe 24 (Khó 25) → Tô màu 29 (Khó 30). Thứ tự thanh / giá giữ nguyên. Mọi chỗ dùng mốc này đọc từ đây (Game.newBooster / boosterLock, nhãn "Lv N", UI.nextUnlock, thưởng sổ). */
    // v0.9.181 đợt 15 (D518, người chơi: "9 = Grab unlock … 10 = HARD #1"): Bốc khối 14 → 9 (ngay trước màn Khó đầu 10); Xáo 19, Chọn xe 24, Tô màu 29 giữ
    boosterUnlock: { hand: 9, shuffle: 19, pick: 24, fill: 29 },
    boosterGift: 2,

    // --- Cảm giác / hoạt ảnh (giây) ---
    anim: {
      flyTime: 0.26, // khối bay ra tranh khi không kéo tay (tự chơi)
      sinkTime: 0.18, // thả tay: khối to thu nhỏ chui vào ô bắt đầu rồi biến mất (như bản gốc)
      ringTime: 0.42, // ô vừa mở: loé sáng rồi về màu — đủ lâu để mắt bắt được chỗ vừa mở
      hopTime: 0.26, // tô xong cả khối: mỗi khối nhỏ nảy nhẹ một nhịp, lan từ chỗ thả ra (gợn sóng)
      hopHeight: 0.32, // độ cao nảy (tính theo cỡ ô)
      afterFill: 0.2, // dừng một nhịp sau mỗi khối để nhìn phần tranh vừa mở
      parkTime: 0.32, // khối dư bay vào ô chờ
      shiftTime: 0.18, // cột khối dồn lên
      revealTime: 0.32, // lật khối "?"
      dropBack: 0.22, // thả ra ngoài tranh: khối bay về chỗ cũ
      autoJump: 0.3, // phần dư tự nhảy vòng sang vùng cùng màu khác (CONFIG.autoJump)
      autoFinishDelay: 0.35, // hàng đợi hết xe: chờ chừng này rồi xe trong ô chờ tự lên tranh (v0.8.9)
      autoWaveStagger: 0.07, // v0.9.6: các xe ô chờ cùng bay lên một lúc, đổ gem lệch nhau chừng này (giây) cho tự nhiên
    },
    /* Tốc độ tô (đổi trong Menu ⚙). Bản gốc tô theo SÓNG: mỗi nhịp cả một lớp ô (cùng khoảng cách
     * loang tới ô bắt đầu) lật sang từ ô bên cạnh — nhìn như vết loang hình thoi. Nhịp giữa hai lớp =
     * max(step, số ô của lớp × perCell), tối đa maxStep → lớp đông thì chậm lại, nhịp hé tranh không vượt
     * ~1/perCell ô mỗi giây; cả khối không quá maxTotal giây. Khối nhỏ lật trong max(roll, nhịp × 1,1) giây
     * (lật chậm theo nhịp nên sóng luôn chuyển động liền mạch); ripple = độ trễ gợn nảy giữa hai lớp khi xong.
     * Đo video gốc: ~0,05 s/lớp ≈ 35–75 ô/giây. Người chơi thấy v0.1 (~33 ô/giây, tô từng ô) rồi v0.2 (12,5 ô/giây)
     * vẫn nhanh; nhưng khi đã tô theo sóng + lật như bản gốc (v0.3) thì chơi thử thấy tốc độ "Như bản gốc" ổn
     * → mặc định từ v0.3.1. */
    fillSpeeds: [
      { name: 'Slow', step: 0.26, perCell: 0.12, maxStep: 0.9, maxTotal: 8, roll: 0.46, ripple: 0.07 },
      { name: 'Medium', step: 0.2, perCell: 0.09, maxStep: 0.7, maxTotal: 6, roll: 0.4, ripple: 0.055 },
      { name: 'Fast', step: 0.12, perCell: 0.05, maxStep: 0.4, maxTotal: 3.5, roll: 0.3, ripple: 0.045 },
      { name: 'Original', step: 0.05, perCell: 0, maxStep: 0.05, maxTotal: 2, roll: 0.2, ripple: 0.04 },
    ],
    defaultSpeed: 3, // "Như bản gốc"

    // --- Kéo thả ---
    // Thả ở đâu trên tranh cũng được: khối tô từ ô mở cùng màu gần chỗ thả nhất (v0.5 bỏ giới hạn "thả trong 3 ô").
    drag: {
      startDist: 6, // px: nhích quá mức này mới tính là kéo (ít hơn = chạm → chỉ gợi ý)
      touchLift: 44, // px: kéo bằng tay thì khối (và chỗ thả) nổi cao hơn đầu ngón để ngón tay không che
    },
    // Bản gốc chỉ làm sáng các ô đang mở cùng màu khi kéo. Bật để hiện thêm bóng các ô SẼ tô,
    // phần dư vào ô chờ nào và cảnh báo thua (Menu ⚙ › Xem trước) — dễ hơn bản gốc.
    previewDefault: false,
    // v0.9.76 (đề xuất v0.9.62, người chơi: "chưa thêm tut/logic hiển thị để user hiểu có thể sort được bao nhiêu slot với số trên xe"): màn 1 → previewLevels luôn bật Xem trước
    // (bật / tắt ở Dev Settings chỉ có tác dụng từ màn sau đó)
    previewLevels: 14, // (v0.9.180 đợt 6: 10 → 14 — Xem trước bật sẵn suốt đoạn kéo bừa vẫn thắng, tới trước màn Khó 15; v0.9.181 đợt 15 D518: giữ 14 — màn 11–14 vẫn kéo bừa vẫn thắng, màn Khó 10 mới có Xem trước cũng giúp màn đó dịu hơn)

    // --- Tạo màn ---
    gen: {
      candidates: 12, // số phương án thử cho mỗi màn
      sims: 24, // số ván mô phỏng để ước độ khó mỗi phương án (~2 ms/ván kể cả tranh 32×32)
      finalSims: 40, // v0.8.1: 3 phương án gần mục tiêu nhất được mô phỏng thêm chừng này ván rồi mới chọn
      maxSmartFail: 0.4, // v0.8.1: bot "giỏi" thua quá tỉ lệ này = màn gần như không qua được → không chọn (nếu còn cách khác)
      budgetMs: 1800, // thời gian tối đa tạo một màn (tranh 32×32); màn đã tạo được lưu lại trên máy
      // Cỡ khối (v0.8). boxMin: hạn chế khối nhỏ hơn số này (người chơi: "hạn chế các box < 5") — vùng nhỏ được tô
      // bằng phần dư tự nhảy của khối cùng màu; chỉ còn khối nhỏ khi không tránh được (màu đó chỉ có vài ô).
      // boxMax: khối không lớn hơn số này (số lớn khó ước vùng vừa khít; bản gốc khoảng 3–33). Màn chơi nhanh 1–5
      // không giới hạn trên (giữ đúng số khối quickBoxes).
      boxMin: 5,
      boxMax: 40,
      // v0.8.9 (luật nhảy mới, xem autoJump): khối của vùng nhỏ hơn boxMin được mang thêm tối đa smallHop gem để nhảy
      // sang vùng cùng màu khác; gộp khối ưu tiên cặp mà khối gộp lớn hơn vùng ít nhất spillMin gem (phần dư thật sự)
      smallHop: 4,
      spillMin: 5,
      // v0.8.1 cân lại độ khó: màn Khó / Siêu khó được GỘP khối tới số này (khối to hơn vùng → phần dư lớn phải vào ô
      // chờ — nguồn căng chính của bản gốc; phần dư < 5 nay tự nhảy nên chỉ phần dư lớn mới tạo áp lực)
      boxMaxHard: 80,
      /* v0.9.15 (người chơi: "sắp xếp các xe tí hon không nằm gần nhau… (hoặc có thể gộp vào với xe to, để khi sort xong còn thừa
       * user tự sort chi tiết nhỏ)"): xe tí hon (< boxMin gem) luôn được giãn ra trong hàng xe (generator.spreadColumns — dời thứ
       * tự, không đổi xe). spreadMerge: true = xe tí hon không giãn được thì gộp vào xe to cùng màu (phần dư vào ô chờ). Đo bằng
       * bot (36 phương án / màn): gộp làm màn Dễ bot thua 45–50% (mục tiêu 5–7%; bot "ẩu" thua ~100% vì quên xe trong ô chờ),
       * chỉ giãn thì độ khó giữ nguyên → mặc định tắt. */
      spreadMerge: false,
      /* v0.9.62 (người chơi: "mình cần bạn xếp lại các xe màu bên dưới. vì mình thấy có nhiều xe lẻ gem (khiến user phải thao tác
       * sort nhiều) -> bạn rà soát hết 100 level đầu và sửa lại số, vị trí xe, mechanic, ect để phù hợp hơn với độ khó level"):
       * wholePool — cỡ xe tính theo cả phần mảng cùng màu nối đường gem (không còn mẩu lẻ sau khi cắt mảng to) · evenChop — màn Dễ
       * chia mảng to thành ít xe nhất · blastExtra — xe màu máy hút mang thêm số đạn (không còn xe lẻ tô lại ô bị hút) · splitEasy —
       * tỉ lệ chia đôi vùng vừa một xe ở màn Dễ / Thường theo độ khó 0 → 100 (màn Khó giữ 20–55%) · bigCartsUpTo — xe tới 1,5 × boxMax
       * cho màn Dễ / Thường tranh > 600 ô tới màn này (trước: màn ≤ 30 — phương án C) · bundleMax / bundleMaxHard — số màu có chi tiết
       * cô lập (mắt, nút…) gom chung MỘT xe đặt cuối hàng xe, màu có ≥ bundleMinDetails chi tiết (generator.bundleDetails; màn Khó:
       * màu khác giữ bẫy D88 c) · soften — các phương án đầu khó quá mục tiêu thì thử phương án gộp / đào ít hơn, rồi bớt xe gom.
       * Gói 100 màn (tools/bake-levels.ps1, 400 ván bot / màn): xe 2602 → 2024, xe < 5 gem 712 → 335, lần kéo theo lời giải 3455 → 2765. */
      wholePool: true,
      evenChop: true,
      blastExtra: true,
      splitEasy: [0.05, 0.3],
      bigCartsUpTo: 100,
      bundleMax: 2,
      bundleMaxHard: 2,
      bundleMinDetails: 3,
      bundleTut: 1, // v0.9.181 đợt 17 (D528): màn hướng dẫn từ màn 4 (trừ 'park' / 'bands' / 'spread') gom chi tiết cô lập của 1 màu thành một xe cuối hàng (vd. 4 hạt dưa màn 5)
      soften: true,
      // (onboarding 2026-11-17) màn "kéo bừa vẫn thắng" (rules.spamSafeUpTo): phương án 0% đo lại chừng này ván (tools/bake-levels.html dùng 2000)
      zeroSims: 400,
      /* v0.9.181 đợt 17 (D528, người chơi: "Rà soát lại tất cả các level sau level hard, super hard số xe xếp bên dưới không được quá nhiều xe tí hon, không có xe nào sort xong còn thừa 1-2 gem"):
       * spillStrict — gộp xe (generator.mergeBlocks) chỉ nhận cặp mà phần dư thật ≥ spillMin hoặc không dư (trước: chỉ "ưu tiên", hết cặp thì gộp cả cặp dư 1–4 gem).
       * tidy — bước dọn xe cuối mỗi phương án (generator.tidyCarts): chơi lời giải như ván thật (xe cuối hàng đợi bay lấp, rồi đợt tự sort — Rules.sweep — không tính), lượt đổ nào để lại
       * 1–leftBad gem trong ô chờ (kể cả lượt đổ lại từ ô chờ) thì chuyển gem giữa các xe cùng màu / gộp xe / dời xe chi tiết xuống cuối hàng đợi, mỗi lần sửa phải còn giải được với
       * ≤ planParks ô chờ. Cùng lúc giữ xe tí hon (< boxMin) ≤ tinyMax VÀ ≤ tinyFrac số xe, xe ≤ microGems gem ≤ microMax. from: màn áp dụng (10 = màn Khó đầu — màn 1–9 giữ bố cục người chơi đã duyệt đợt 15; màn hướng dẫn không áp);
       * tries: số lần giải thử tối đa mỗi phương án; botWeight: lúc chọn phương án, mỗi lượt đổ để lại 1–2 gem trong ô chờ khi bot (ẩu / giỏi) chơi — trung bình mỗi ván — cộng chừng này vào độ lệch. Luật kiểm: generator.cartStats (tools/level-report.html, ?autotest=levels17). */
      spillStrict: true,
      tidy: { on: true, from: 10, leftBad: 2, leftRare: 4, tinyMax: 3, tinyFrac: 0.15, microGems: 2, microMax: 1, tries: 500, botWeight: 0.015 },
      /* v0.9.182 (người chơi: "fill được vài hạt là xe quay về ô chờ" — tranh nhiều chi tiết): smooth — bước dọn xe (tidyCarts) còn giảm "lượt ngắt quãng" (xe tô xong mảng mà còn dư, phần dư
       * vào ô chờ — phần dư chỉ nhảy trong MỘT mảng liền màu): cutFrac = tỉ lệ lượt đổ được phép ngắt (0,08 = 8%; 0 = mọi xe tô trọn mảng — màn dễ đến mức mất bẫy "xe dư"),
       * cutCost = điểm phạt mỗi lượt vượt mức trong tidyCost, pen = phạt mỗi lượt vượt mức khi generateBase chọn phương án. Đo: generator.patchReport (tab "🧩 Mảng màu"). on:false = hành vi cũ. */
      smooth: { on: true, cutFrac: 0.08, cutCost: 12, pen: 0.01 },
      /* v0.9.183 giấu màu ("?") trên tranh có màu to: bigCut = mảng lớn nhất của màu ≥ tỉ lệ này của tranh thì coi là màu to; bigWeight = trọng số chọn xe màu to
       * (1 = như cũ, ngẫu nhiên đều; 0 = không bao giờ giấu màu to). aim:false = tắt (như cũ). generator.decorate. */
      mystery: { aim: true, bigCut: 0.35, bigWeight: 0.15, sim: true, sims: 16, trapMin: 0.3 },
    },

    /* --- Tranh giữ đủ chi tiết (v0.9.13, người chơi: "Mình thấy tranh bị sai chi tiết hết rồi. Bạn rà soát lại tất cả tranh
     * đang dùng (không bỏ đi chi tiết nào)… fix lại cho giống tranh. Bạn chỉ nên dùng khung vuông hoặc khung chữ nhật dọc, không
     * dùng chữ nhật ngang"): tắt mọi bước làm mất chi tiết — thu nhỏ tranh (smallPicturesUpTo, màn hướng dẫn), bỏ vụn
     * (pictureMinRegion), gộp vùng màn 1–5 (quickBoxes) — và: */
    // màu: mỗi màu của tranh giữ một màu riêng (không gộp hai màu khác nhau làm một); màu gốc gần một màu bảng màu game
    // (≤ số này, OKLab) thì dùng màu bảng, không thì giữ đúng màu gốc (levels.js fidelityColors). 0 = quy màu kiểu cũ (snapColors).
    pictureColorExact: 0.07,
    // tranh nằm ngang (rộng > cao) → thêm hàng màu nền trên / dưới thành khung vuông (không cắt bớt gì). false = giữ tỉ lệ gốc.
    pictureSquare: true,
    // v0.9.181 đợt 17 (D528, người chơi: "phần background tranh nếu cắt ra bị chắn còn có 2-3 gem 1 góc thì thu nhỏ vật thể để phần gem background có thể nối liền nhau"): túi nền ở mép / góc
    // → thêm lề nền 1 ô ở cạnh đó (levels.js › padPockets; không thu nhỏ tranh pixel). from 4: màn 1–3 giữ cấu trúc xe người chơi đã chốt (màn 3 trái tim: 6 xe); minBorder: màu nền phải chiếm
    // ≥ chừng này phần ô mép (tranh tràn viền nhiều màu giữ nguyên). Đổi → khoá màn đổi → bake lại các màn có lề mới.
    picturePockets: { on: true, from: 4, minBorder: 0.5, maxCells: 9 }, // (maxCells: chỉ túi ≤ chừng này ô — mảng nền to bị hình chia đôi giữ nguyên)
    // --- Tranh to ô (v0.8): các màn thường từ 1 tới số này dùng tranh thu ĐÚNG gấp 2 (32×32 → 16×16: ô to gấp đôi
    // trên điện thoại) như màn hướng dẫn; màn sau dùng tranh gốc 32×32. 0 = tắt (v0.9.13: tắt — thu nhỏ làm mất chi tiết).
    smallPicturesUpTo: 0,
    // màn hướng dẫn thu tranh to còn ≤ 16 ô mỗi cạnh (v0.8.5). v0.9.13: false — màn hướng dẫn dùng tranh bộ vẽ sẵn nguyên cỡ.
    tutorialShrink: false,
    // --- Bỏ chi tiết vụn (v0.8.1, người chơi: "tranh nhiều chi tiết nhỏ, mỗi lần chỉ sort được 1–2 hạt gem"): vùng liền
    // màu nhỏ hơn số ô này được gộp vào vùng kề (màu xung quanh). Giữ lại tối đa keepDetails chi tiết đáng giá mỗi tranh
    // (nằm gọn trong một vùng khác, tương phản rõ: mắt, nút…) và không để mất hẳn màu nào. 0 = tắt (v0.9.13: tắt).
    pictureMinRegion: 0,
    keepDetails: 3,

    // --- Mua booster bằng coin (v0.8, người chơi đặt giá): hết booster thì nút hiện "+", bấm để mua.
    // Mỗi lựa chọn [số booster, giá coin]. v0.9.7 (người chơi: "thứ tự mở booster cũng ảnh hưởng đến giá tiền — booster mở
    // đầu nên rẻ nhất"): giá tăng dần theo thứ tự mở = thứ tự thanh booster (trái → phải). Giữ các mức giá cũ của người chơi:
    // Thêm ô nhận mức rẻ nhất (của Xáo cũ, trước là 700 / 1900), Xáo lên mức mới 600 / 1700 (trước 500 / 1500), Bốc khối và
    // Tô màu giữ nguyên. v0.9.10: Chọn xe thay chỗ Thêm ô → nhận giá của Thêm ô. v0.9.12: Bốc khối ↔ Chọn xe đổi chỗ (màn mở)
    // → đổi luôn giá: Bốc khối 500 / 1500 (mở đầu, rẻ nhất), Chọn xe 700 / 1900.
    boosterShop: {
      hand: [[1, 500], [3, 1500]],
      shuffle: [[1, 600], [3, 1700]],
      pick: [[1, 700], [3, 1900]],
      fill: [[1, 1000], [3, 2900]],
    },
    // wave 20 (D559, người chơi: "booster nam châm chỉ để nút buy 3 thôi, xoá nút buy 1 đi"): booster ghi ở đây chỉ bán đúng gói có số lượt này — bảng mua còn 1 nút nằm giữa
    // (js/game.js › shopOffers, js/ui.js › showBoosterShop). Bảng giá boosterShop giữ đủ 2 mức (giá gói 3 không đổi; công cụ + phép tính giá trị gói vẫn đọc như cũ). Bỏ trống ({}) = bán đủ 2 gói.
    boosterShopOnly: { fill: 3 },

    // --- Màn chơi nhanh (v0.6.1, người chơi yêu cầu): màn 1–5 ít khối để chơi trung bình < 1 phút. Số khối tối đa
    // của màn 1, 2, 3, 4, 5 (màn hướng dẫn: mỗi vùng màu = một khối → tranh được gộp bớt vùng nhỏ cho đủ ít vùng).
    // Màn 1 = 2: chỉ còn hai nửa nền xanh / vàng (bỏ chữ "Hi!"). Bỏ trống ([]) = tắt.
    // v0.9.13 (người chơi: "không bỏ đi chi tiết nào"): tắt — gộp vùng làm mất mặt / mắt của ngôi sao, chim cánh cụt, cá mập,
    // hải cẩu (màn 2–5); trước [2, 3, 4, 5, 6].
    quickBoxes: [],

    // --- Hướng dẫn từng bước (v0.8.5, js/tutorial.js): màn 1–3 (kéo xe lên tranh; cất xe vào ô chờ; thua) + màn giới thiệu
    // cơ chế (xe "?", xe nối xích, hộp băng, máy hút). Hiện một lần (thắng màn là xong); vào màn bằng công cụ (Chọn màn, Bảng
    // độ khó) thì luôn hiện (v0.8.6); Menu ⚙ › Xem lại hướng dẫn.
    // loseCarts: số xe màn 3 (người chơi: "> 5 xe") — slotCount − 1 xe đầu cột chưa có ô mở (v0.9.11: 3, trước 4). loseWarnAt (v0.8.6, người chơi: "để user tự
    // chơi trước, sau khi user cất 3 xe → show tutorial cảnh báo"): cất đủ số xe này mới hiện cảnh báo thua.
    // slotTutFree (v0.9.8, người chơi: "nên để ô đầy rồi mới mở tut"): hướng dẫn booster Thêm ô không mở đầu màn mà đợi lúc
    // ô chờ chỉ còn chừng này ô trống (0 = ĐẦY), từ màn mở Thêm ô trở đi, lần đầu gặp; null = mở đầu màn như các booster khác.
    // v0.9.10: không còn booster Thêm ô → null (Chọn xe mở hướng dẫn đầu màn như các booster khác).
    // wholeRegions (v0.9.13): mọi màn hướng dẫn: một vùng liền màu = một xe (xe không chia nhỏ) — tranh nay giữ đủ chi tiết (không
    // gộp vùng nữa): ít xe nhất, mỗi xe vừa khít một vùng (chia vùng to thành nhiều xe cùng màu khác cỡ → người mới / bot dễ thả
    // nhầm vùng, dư gem đầy ô chờ).
    // colorCartsUpTo (v0.9.180, người chơi: "thiết kế 2 level đầu có bao nhiêu màu trên tranh thì cho bấy nhiêu xe thôi (để user kéo bừa cũng win)"): màn 1 → số này
    // MỖI MÀU MỘT XE chở đủ mọi ô màu đó (generator.colorCartsLayout) — màn 1: 2 xe (trước 5), màn 2: 4 xe (trước 7, vẫn dạy cất xe). 0 = tắt.
    // loseCarts v0.9.180 (người chơi: "màn 3 thì 3 xe trong ô chờ như hướng dẫn + 4 xe nữa"): 6 → 7 — 3 xe màu chưa mở cất vào ô chờ (hướng dẫn đầy ô), sau đó 4 xe
    // (tranh paw: xe trắng 177 chia đôi 89 + 88 — generator.tutorialLayout chia xe to nhất trước; trước: 3 + 3)
    /* v0.9.180 đợt 6 (làm lại màn 1–21, người chơi duyệt 2026-11-17) — hướng dẫn theo cấu hình, không còn gắn cứng màn 1–3 (../review-v0.9.180/level-redesign/tutorial-plan.md):
     * scripts: màn → kịch bản js/tutorial.js (1 chỉ bàn tay, 3 lan truyền, 4 cất xe, 13 nhắc ô chờ sắp đầy; màn giới thiệu cơ chế vẫn theo Difficulty.unlock; bài nắp ô 5 'lid' tự gắn vào màn
     * adSlot.from — BR.tutScriptMap). layouts: màn hướng dẫn (≤ tutorialCount) → bố cục generator.tutorialLayout: (2026-11-26: bài cất xe 'park' dời màn 4 → 3, bỏ 'spread') 3 'park' (đầu cột là
     * màu chưa mở → phải cất). lidAt: bài nắp ô 5 hiện khi ô chờ có ≥ lidAt xe. (bỏ loseCarts, loseWarnAt — minh hoạ "1 more cart and you LOSE" màn 3 đã bỏ)
     * v0.9.180 đợt 8 preParked (người chơi: "level 9 … xếp sẵn 3 xe ở trên ngay từ đầu, sau đó show tut + free 1 slot"): màn → số xe màu chưa mở đỗ sẵn trong ô chờ lúc vào màn
     * (màn bố cục 'lid' — generator.tutorialLayout; lời giải / bot tính cả ô 5 mà bài nắp mở miễn phí — layout.freeSlot, AdSlot.apply) */
    // v0.9.180 đợt 9 idleHint: bước có bàn tay kiểu playable ad (màn 1 basic1) — chạm là ẩn, yên (không chạm, game rảnh) idleHint giây thì bàn tay hiện lại chỉ nước kế (js/tutorial.js › idleGate; PLA idleHint 3)
    // (v0.9.180 đợt 13: + màn 2 'hint2' — bàn tay như màn 1, không chữ, CONFIG.hint.first)
    /* v0.9.181 đợt 15 (D518, người chơi 2026-11-25 — màn 1–10 xếp lại; hợp đồng với hướng dẫn T15: ../review-v0.9.181/L15/contract.md): 'warn' (ô chờ sắp đầy) 13 → 8; bỏ bài nắp màn 9
     * (layouts 9 'lid', preParked 9 — bài thua / "+" nay ở màn 1 / 2, js/tutorial.js); màn 2 bố cục 'bands' (5 dải màu, mỗi dải 1 xe, MỘT cột — cols 2: 1 — dải trên cùng đứng đầu: bandParks 2: 4
     * xe phải cất trước xe dải đáy → cất xe thứ 4 là đầy ô chờ nếu chưa mở ô 5 "+"; 3 = cất 3 xe, thắng được không cần "+"; 0 = không phải cất — đổi số thì bake lại màn 2);
     * màn 3 trái tim: 2 cột (trước cols 3: 1 — một cột chia đôi xe to) → đúng 6 xe = 6 vùng; carts chỉ còn màn 1 (5 xe; màn 2 mỗi dải một xe). */
    // v0.9.181 đợt 17 (D528): màn 1 = hai khối màu Pink | Cyan 50 + 50 ô → carts 1: 4 (4 xe × 25 gem, mỗi cột một màu; cất 4 xe = đầy 4/4 ô chờ → bài thua / "+" đợt 15 vẫn chạy). Trước: 5 (cây 3 màu).
    /* v0.9.181 đợt 18 (người chơi: "thêm option tắt text i2 của tutorial level 1"): fillText — câu của bước 2 màn 1 "This cart fills N slots" (bài "một xe tô bao nhiêu ô", js/tutorial.js › basic1):
     * 1 = hiện (mặc định, như trước) · 0 = tắt câu — bàn tay, ô nhấp nháy và số trên xe đập vẫn chạy, chỉ không có khung chữ (bước đó thành tut-notext như bước lặp sau). Câu ở bước 1
     * ("Hold and drag gem to the board") không đổi. Thử nhanh không đổi file: thêm &fillText=0 vào link game (js/main.js). */
    /* wave 21 (D561 — FX21; người chơi: "từ level 10 trở đi bỏ hết chỉ dẫn bằng icon tay") — tutorial.handUntil: màn cuối cùng còn hiện icon bàn tay (js/tutorial.js › handAllowed / drawHand). Từ màn
     * handUntil + 1: không bài hướng dẫn, bài booster hay gợi ý ngồi yên nào vẽ bàn tay nữa — khung chữ, lỗ sáng trong lớp tối, ô nhấp nháy giữ nguyên; gợi ý ngồi yên (CONFIG.hint — chỉ có bàn tay) không
     * hiện. Bỏ khoá này / đặt số rất lớn = bàn tay ở mọi màn như trước. */
    /* v0.9.181 đợt 19 (người chơi: "thêm phần dim ở bên ngoài khung đỏ, để mục tiêu tập trung được vào action tương tác theo tut — dim tối vùng bên ngoài, không đen xì, phần bên trong để sáng; khi kéo và thả cart
     * vào vị trí → vùng dim từ từ sáng dần → gameplay chạy như bình thường"): spot — lớp tối của bước kéo đầu màn 1 (js/tutorial.js › spotTick, css #tut-spot): on 1 = có · 0 = tắt (như trước),
     * alpha = độ đậm vùng ngoài (0–1; 0,55 = tối vừa, vẫn thấy tranh — HUD / bàn cũng tối), fadeIn = giây tối dần lúc vào màn, fadeOut = giây sáng dần sau khi thả xe lên tranh.
     * Vùng sáng = phần dưới tranh (ô mở) + dãy ô chờ + xe đầu cột (js/tutorial.js › l1Spot). Thử nhanh không đổi file: &spot=0 / &spot=1 trên link game (js/main.js). */
    tutorial: { handUntil: 9, idleHint: 3, fillText: 1, spot: { on: 1, alpha: 0.55, fadeIn: 0.35, fadeOut: 1 }, scripts: { 1: 'basic1', 2: 'hint2', 3: 'basic2', 8: 'warn' }, layouts: { 2: 'bands', 3: 'park' }, bandParks: { 2: 4 }, lidAt: 3, preParked: {}, slotTutFree: null, wholeRegions: true, colorCartsUpTo: 2, carts: { 1: 4 }, cols: { 2: 1 } },
    /* v0.9.180 đợt 13 bàn tay gợi ý (người chơi: "tut level 1 xuất hiện 1 lần text ban đầu thôi, icon hand sẽ xuất hiện chỉ dẫn khi mới vào và khi user không chạm vào cart quá 3s. level 2 vẫn có
     * icon hand … quá 5s. level 3 k cần icon hand. các level sau giữ logic là sau x thời gian sẽ xuất hiện hand chỉ dẫn (x có thể thay đổi theo số level, độ khó level, số xe … càng những level
     * sau càng x nên lớn để không ảnh hưởng đến feel chơi game)" → duyệt đề xuất: "ok duyệt theo bạn gợi ý"; js/tutorial.js › idleWait / idleTick):
     * first: màn có bàn tay ngay lúc vào, chạm là ẩn, yên N giây thì hiện lại (màn 1: 3 — câu chữ chỉ lúc đầu; màn 2: 5 — không chữ). Màn 3 không bàn tay.
     * Từ màn `from` (lúc không có bài hướng dẫn / bài booster đang chạy): không hiện lúc vào; yên x giây mới hiện, x = bands (màn ≤ a → b giây) + hard (Khó) / superHard (Siêu khó)
     * + carts (mỗi `per` xe trên `over` xe: +1, tối đa `max`), trần `cap`. Mỗi màn tối đa `shows` lần, lần sau chờ gấp `grow` lần trước. Chỉ gợi ý xe đổ thẳng được vào vùng đang mở
     * (xe trong ô chờ trước, rồi đầu cột) — không có thì không hiện. Không hiện khi có bảng mở, xe đang đổ, đang xem hàng xe. on 0 = tắt gợi ý ở các màn sau. */
    // v0.9.181 đợt 21b (A, người chơi: "không, tay chỉ xuất hiện ở những màn có tut thôi"): TẮT bàn tay gợi ý khi ngồi yên ở màn không có bài hướng dẫn (on 0); bài hướng dẫn màn 1–9 giữ bàn tay (first: màn 1, 2 như cũ)
    hint: { on: 0, first: { 1: 3, 2: 5 }, from: 5, bands: [[10, 8], [20, 10], [40, 12], [99999, 15]], hard: 3, superHard: 5, carts: { over: 20, per: 10, max: 5 }, cap: 25, shows: 3, grow: 2 },

    /* v0.9.181 đợt 17 (D530; người chơi: "thêm các chữ exellent, great khi sort được combo (phần này bạn đề xuất)") — chữ khen combo (js/combo.js; chữ dịch ở tools/i18n/11-combo.txt).
     * Một lần "sort" = người chơi thả xe (từ hàng xe hoặc parking lot) lên board và CẢ xe đổ hết (cặp xe xích = một lần). Combo = các lần sort liên tiếp, mỗi lần thả cách lần thả trước
     * không quá `window` giây. Đứt: cất xe, xe đổ còn dư gem về parking lot, quá `window` giây, vào màn / thắng / thua / hồi sinh / rời màn. Thả trượt và booster không tính, không đứt.
     * Không hiện: đợt tự sort cuối màn, nước thả thắng màn, khung chữ hướng dẫn đang có chữ, có bảng mở.
     *   on: 0 = tắt hẳn · from: màn đầu tiên có chữ khen · window: giây giữa hai lần thả để còn combo
     *   tiers: bậc chữ — at = số combo bắt đầu bậc đó (dòng cuối cùng có at ≤ số combo); word = chữ tiếng Anh (khoá dịch); scale = cỡ chữ × size; sparks = số lấp lánh; glow = quầng sáng sau chữ;
     *     over = độ phóng quá tay lúc bật lên (bỏ = overshoot). Màu từng bậc: css/style.css › .cb-t1 … .cb-t5 (thứ tự dòng trong bảng). Thêm / bớt bậc: thêm dòng + khối màu + câu dịch.
     *   countFrom: từ combo này hiện thêm số "x N" nhỏ dưới chữ (0 = không hiện) · upper: 1 = chữ VIẾT HOA như tiêu đề của game
     *   size: cỡ chữ gốc (% bề ngang khung game) · maxWidth: chữ rộng tối đa (tỉ lệ bề ngang board — dài hơn thì tự thu nhỏ) · lift: tâm chữ nằm trên tâm các ô vừa đổ chừng này ô
     *   popIn / hold / out: giây bật lên / đứng yên / trôi lên + mờ (tổng ≈ 1 giây) · overshoot: phóng quá tay · tilt: độ nghiêng (độ, âm = ngả trái) · rise: đoạn trôi lên (% bề ngang khung game) */
    combo: {
      on: 1,
      from: 1,
      window: 3.0,
      tiers: [
        { at: 2, word: 'Good!', scale: 0.8, sparks: 0 },
        { at: 3, word: 'Great!', scale: 0.9, sparks: 2 },
        { at: 4, word: 'Excellent!', scale: 1, sparks: 4 },
        { at: 5, word: 'Amazing!', scale: 1.08, sparks: 6, glow: 1 },
        { at: 7, word: 'Incredible!', scale: 1.16, sparks: 8, glow: 1, over: 1.26 },
      ],
      countFrom: 0,
      upper: 1,
      size: 11.5,
      maxWidth: 0.86,
      lift: 1.5,
      popIn: 0.2,
      hold: 0.5,
      out: 0.32,
      overshoot: 1.18,
      tilt: -5,
      rise: 7,
      /* v0.9.181 đợt 18 (D537; người chơi: "các chữ good, exellent, ect thì cho cao lên, bé lại đảm bảo không bị che tranh (phần chữ này hiện ra khi hoàn thành 1 màu…)"):
       *   trigger: 'color' = chữ hiện khi XONG MỘT MÀU (viên gem cuối của màu đó chạm tranh — cùng lúc tiếng chuông xong màu); 'drop' = như đợt 17 (hiện ngay lúc thả, theo combo).
       *     Chữ nào: theo chuỗi combo đang giữ lúc đó (bảng tiers ở trên; chưa có combo → bậc đầu "Good!"); combo còn tính tới `colorGrace` giây sau lần thả cuối + window (xe còn đang đổ).
       *     Nước thắng màn không hiện chữ. countFrom ở trên về 0 (chữ nhỏ, bỏ số "x N"; đặt lại 3 nếu muốn).
       *   place: 'top' = chữ nằm TRÊN khung tranh, trong khe giữa HUD và tranh (không che ô nào của tranh, không đè HUD); 'pour' = như đợt 17 (trên các ô vừa đổ).
       *   top: số cho kiểu 'top' — size: cỡ chữ gốc (% bề ngang khung game; khe hẹp thì tự thu — dưới `min` thì tắt câu gợi ý đầu màn đang chiếm chỗ để lấy thêm khe; không bao giờ dưới `floor`) · fill: chữ cao tối đa chừng này của khe · gap: hở tối thiểu với HUD và với hàng ô
       *     trên cùng (% bề ngang) · tilt / rise: nghiêng + đoạn trôi lên (nhỏ hơn kiểu cũ để không chạm HUD) · sparks: 0 = bỏ lấp lánh, 1 = giữ (nửa số của bậc, chỉ phía trên chữ) · glow: 0 = bỏ quầng sáng */
      trigger: 'color',
      colorGrace: 3,
      place: 'top',
      /* wave 20 (D557 — FX20; người chơi: "chữ compliment bạn cho hiện random không theo logic cũ"): pick 'random' = mỗi lần xong một màu bốc ngẫu nhiên một trong 5 chữ của bảng tiers,
       * không trùng chữ vừa hiện trước đó; mỗi chữ giữ kiểu riêng của nó. 'streak' = theo chuỗi combo như đợt 18 (chưa có combo → Good!). Combo vẫn được đếm (BR.Combo.best) nhưng không còn chọn chữ. */
      pick: 'random',
      top: { size: 7.2, min: 4.2, floor: 3.2, fill: 0.86, gap: 0.6, tilt: -3, rise: 1.2, sparks: 1, glow: 0 },
    },
    /* v0.9.181 đợt 18 (D537; người chơi: "bỏ logic sáng bóng khi hoàn thành 1 màu như cũ đi -> logic sáng bóng giờ chỉ còn hiện khi hoàn thành tranh. Phần phát sáng slot thể hiện cho user biết ->
     * bỏ 2 logic phát sáng thêm vào sau đi, chỉ giữ lại phần logic phát sáng slot đang mở cùng màu thôi, và cho ánh sáng nhẹ thôi") — hiệu ứng trên bảng tranh (js/render-board.js, js/drag.js):
     *   colorShine: 1 = xong một màu thì mọi gem màu đó loé trắng bóng (v0.9.26); 0 = bỏ (tiếng chuông xong màu vẫn kêu, nay đi cùng chữ khen). Sáng bóng CẢ tranh lúc xong màn (FX.ending) không đổi.
     *   dragPreview: 1 = lúc kéo xe hiện gem mờ ở các ô sẽ tô + làn sáng chạy qua các ô sẽ mở (v0.9.76); 0 = bỏ cả hai (chỉ còn viền sáng các ô ĐANG MỞ cùng màu). Cảnh báo ô chờ (xe mờ / nháy đỏ) giữ.
     *   glow: viền sáng ô đang mở cùng màu lúc kéo xe / chạm xe — độ đậm nhịp từ min tới max (trước 0,5 → 1), speed: nhịp nháy (trước 8), grow: viền phồng thêm lúc sáng nhất (trước 0,16),
     *     target: ô sẽ bắt đầu tô to hơn chừng này (trước 1,32 + 0,12 theo nhịp). Ánh sáng của booster (Pick & Pour, Grab, Magnet — sáng cả ô chưa mở) giữ như cũ. */
    /* v0.9.181 đợt 19 (D541 — GL19; người chơi: "phần ánh sáng hiệu ứng cho các slot mở -> vòng sáng nhấp nháy đổi thành nhấp nháy sáng ở ô vuông bên trong (hiện tại đang sáng hết viền ngoài)"):
     *   glow.shape: 'inner' = ô ĐANG MỞ cùng màu (kéo xe / chạm xe) nháy sáng ở Ô VUÔNG BÊN TRONG, viền màu của ô giữ nguyên màu; 'ring' = viền sáng phủ lên viền ô như đợt 18 (các số min / max /
     *     speed / grow / target ở trên — giữ để bật lại). Ánh sáng của booster luôn là viền như cũ.
     *   glow.fill (kiểu 'inner'): min ↔ max = độ đậm của ánh sáng theo nhịp (0 = tắt hẳn, 1 = trắng đặc); speed = nhịp nháy (5 ≈ 1,26 giây một nhịp, như đợt 18); tint = phần màu ô pha vào ánh
     *     sáng (0 = trắng, 1 = đúng màu ô); hot = ô SẼ BẮT ĐẦU TÔ sáng thêm chừng này (một tấm sáng nữa chồng lên, độ đậm hot × hotLow ↔ hot theo cùng nhịp; 0 = như các ô khác);
     *     size = cạnh tấm sáng theo cạnh ô (lỗ vuông của viền ô 0,52; để lớn hơn một chút — phần thò ra nằm dưới viền ô, bị viền che); z = độ cao tấm sáng (mặt viền ô 0,17, nền ô −0,2:
     *     phải thấp hơn mặt viền); grow = tấm phồng thêm theo nhịp (0 = chỉ đổi độ đậm). */
    boardFx: {
      colorShine: 0,
      dragPreview: 0,
      /* wave 20 (D557 — FX20; người chơi: "có, đổi hết" + "cho độ nháy của các slot mở sáng lên xíu nữa" + "quầng sáng khi ending level đang sáng quá, cho bớt chói lại"):
       *   glow.fill nay dùng cho MỌI ánh sáng ô: kéo / chạm xe, booster Pick & Pour + Magnet (sáng cả ô chưa mở), bài hướng dẫn màn 1 "This cart fills n slots". shape 'ring' = tất cả về như đợt 18.
       *   fill.min / max: 0,1 ↔ 0,6 (đợt 19) → 0,14 ↔ 0,74 — sáng lên một nấc, vẫn nhẹ. hot (ô sẽ bắt đầu tô) giữ 0,4.
       *   fill.sizeClosed / zClosed: ô CHƯA MỞ (chỉ có chấm màu, không viền) sáng ở ô vuông cạnh sizeClosed, cao zClosed (sát nền ô, chấm màu nổi lên trên).
       *   fill.tintOn: Magnet — phần màu ô pha vào ánh sáng (mỗi ô sáng theo màu của nó; 0 = trắng như các chỗ khác, 1 = đúng màu ô).
       *   ending: sáng bóng cả tranh lúc hết màn (BoardView.shineAll) — shine = gem pha trắng tới chừng này ở đỉnh (trước 0,88: trắng đặc), gain = sáng thêm (trước 0,35). */
      /* wave 21 (D561 — FX21; người chơi: "đổi lại logic sáng viền slot mở như ban đầu"): shape về 'ring' — mọi ánh sáng ô trở lại như trước đợt 19: ô đang mở cùng màu lúc kéo / chạm xe = viền
       * sáng nhẹ của đợt 18 (min / max / speed / grow / target dưới đây — D537), booster Pick & Pour / Magnet = viền sáng của chúng (0,5 ↔ 1, phồng 1,16; Magnet đúng màu ô), bài màn 1
       * "This cart fills n slots" = lớp ô vuông trắng nhấp nháy của đợt 17. Kiểu ô vuông bên trong (đợt 19–20, các số trong `fill`) còn nguyên sau công tắc: shape 'inner' để so lại.
       * Giữ của wave 20: sáng bóng hết màn dịu (`ending`), chữ khen ngẫu nhiên (combo.pick). */
      glow: { shape: 'ring', min: 0.26, max: 0.5, speed: 5, grow: 0.08, target: 1.2, fill: { min: 0.14, max: 0.74, speed: 5, tint: 0, tintOn: 0.4, hot: 0.4, hotLow: 0.5, size: 0.6, z: 0.1, sizeClosed: 0.56, zClosed: 0.015, grow: 0 } },
      ending: { shine: 0.32, gain: 0.06 },
    },
    /* v0.9.181 đợt 18 (D537; người chơi: "Màu gem dùng màu đậm như mới sửa, các màu phớt phớt hơi neon thì giảm độ chói xuống") — giảm chói màu VẼ RA (js/levels.js › vivid → calm; tranh + xe + màn thắng
     * dùng chung một màu nên vẫn khớp nhau — ?autotest=colors). Dữ liệu màn / tranh không đổi. Tính trong OKLCH, giữ sắc:
     *   from / keep: màu có sắc sáng hơn `from` thì phần sáng vượt chỉ giữ `keep` (0,5 = hạ nửa đoạn vượt; 1 = không đổi) — màu phớt (hồng nhạt, đào, bạc hà, vàng nhạt) bớt bệt trắng;
     *   neon / neonFrom / neonS: màu sáng (độ sáng từ neonFrom[0], đủ mức ở neonFrom[1]) mà độ đậm sát trần màn hình (tỉ lệ so với trần từ neonS[0], đủ ở neonS[1] — neon: xanh lá chói, cyan,
     *     vàng chanh) thì tối thêm `neon`. Độ đậm giữ nguyên: màu tối đi (đậm lại) chứ không nhạt đi;
     *   neutral: trắng / xám (độ đậm dưới neutral[0]) giữ nguyên, từ neutral[1] trở lên áp đủ. Màu đậm (đỏ, xanh dương, tím, navy…) không đổi. on: 0 = tắt (màu như v0.9.181 đợt 17). */
    glare: { on: 1, from: 0.78, keep: 0.5, neon: 0.04, neonFrom: [0.76, 0.86], neonS: [0.85, 0.98], neutral: [0.03, 0.08] },

    // --- Bảng màu (v0.6, người chơi chọn): mọi tranh quy về 14 màu này — màu gần nhất theo mắt nhìn (xem levels.js). ---
    palette: [
      ['Red', '#FF4140'], ['Green', '#01C500'], ['Cyan', '#55D5F9'], ['Blue', '#4288F7'],
      ['Purple', '#B74BFA'], ['Pink', '#F88AE5'], ['Yellow', '#FDE417'], ['Brown', '#BC7162'], ['Orange', '#FF9325'],
      ['White', '#F8F8F8'], ['Gray', '#544E5B'], ['Teal', '#1E4E50'], ['Navy', '#0D285C'], ['Burgundy', '#711329'],
    ],
    /* v0.9 (người chơi: "sau level 50 bạn có thể thêm nhiều màu tuỳ bạn"): từ màn paletteExtraFrom, tranh quy về 14 màu
     * trên + các màu dưới đây. Chọn theo số liệu tranh màn 51–1000: 18,8% số ô có màu gốc lệch > 0,07 (OKLab) so với 14 màu;
     * gom nhóm các màu lệch đó, lấy nhóm gặp ở nhiều màn nhất mà vẫn khác hẳn màu cũ (≥ 0,075): nõn chuối 206 màn (đang
     * thành Vàng), đỏ đậm 186, hồng đậm 179, cam nhạt 123, nâu đậm 74, xanh da trời 67, xám nhạt 48 (đang lệch 0,13), tím
     * nhạt 23. Bỏ: xanh lá vừa (199 màn nhưng chỉ lệch Xanh lá 0,078 — dễ lẫn), cam đất, xám đậm (tối trên nền tối). */
    paletteExtraFrom: 51,
    shownGapUpTo: 100, // v0.9.31: tới màn này hai màu vẽ ra trong một màn lệch nhau đủ xa (Pictures: pushApart), xe không giống nhau quá
    paletteExtra: [
      ['Lime', '#B8F95E'], ['Dark Red', '#D62C26'], ['Deep Pink', '#F463DB'], ['Light Orange', '#F8B36B'],
      ['Dark Brown', '#9D5D51'], ['Sky Blue', '#60A4FD'], ['Light Gray', '#D3C8D8'], ['Light Purple', '#CC80FD'],
    ],

    // --- Hình ---
    look: {
      /* v0.9.180 đợt 12 (người chơi, iPhone Safari: "tỉ lệ trên điện thoại bị sao vậy. Đã test chưa"): cột giao diện trên điện thoại khung thấp (trình duyệt còn thanh địa chỉ) —
       * khung rộng hơn uiColumnFrom × chiều cao thì cột = chiều cao × uiColumn (0,5 = tỉ lệ khung chuẩn của app), nền phủ hết bề ngang (js/screen-fit.js, body.pcol).
       * uiColumn: 0 = tắt (khung 9:16 như v0.9.179). Thử nhanh trên link: ?col=old (tắt), ?col=0.52 (ép tỉ lệ). */
      uiColumn: 0.5,
      uiColumnFrom: 0.52,
      frame: '#e9f1ff',
      /* v0.9.13 (người chơi: "Phần nền của tranh trong game bạn làm sáng lên hoặc ít tương phản hơn (vì slot màu đen trong tranh
       * sẽ bị chìm luôn user không thấy gì)"): ô trống sáng lên — #3a3358 (sáng 0,35: Navy lệch nền chỉ 0,077, Teal 0,095, Xám
       * 0,098) → #837da8 (sáng 0,61: màu nào trong 22 màu cũng lệch nền ≥ 0,13; Navy 0,32) — nền giữa các ô bớt tối cho đỡ gắt. */
      // v0.9.32 (người chơi: "bạn giữ ô mở theo kiểu vuông, nhưng làm nền sáng hơn"): #5d5784 → #6d6894, #837da8 → #928cb6 (phương án 3 trong ảnh so sánh); dãy ô chờ giữ màu cũ (slotFill)
      /* v0.9.136 (người chơi: "Xám trung tính chuyển sang màu kiểu cam tối (không đậm, giống màu nút Play ban đầu)" — nút PLAY gốc mặt #fdc62b → #feaa13, môi #cc6e14):
       * bàn + ô chờ cùng họ cam tối dịu (OKLCH sắc 55–62°, độ đậm 0,07–0,10): ô trống #b37646 (sáng 0,62 ≈ cũ 0,66), nền giữa ô #8e5b36, ô chờ #7b4f30, viền ô chờ #be9571.
       * Gem lệch màu ô trống < TILE_GAP (vd. Brown) tự đổi độ sáng khi vẽ (js/levels.js › pushApart — tranh + xe cùng đổi). Trước: tím xám #6d6894 / #928cb6 / #5d5784 / #8d94bd. */
      /* v0.9.152 (người chơi: "bảng sort gem đang bị đổi màu, back về màu cũ cho tôi, màu giống bản online ấy"): về lại đúng màu bản online v0.9.118 — tím xám của v0.9.32
       * (cam tối v0.9.136 – v0.9.150: #8e5b36 / #b37646 / #7b4f30 / #be9571) */
      panel: '#6d6894',
      tile: '#928cb6',
      slotFill: '#5d5784',
      slotFrame: '#8d94bd',
      slotWarn: '#ff9f1c',
      slotFull: '#ff3b5c',
      mystery: '#7b61d9',
      // Hình khối số: 'cart3d' (v0.8.8, người chơi: "xe đẩy gem làm model 3D giống y hệt và xoay góc top-down") = xe đẩy 3D
      // dựng theo asset "Xe chở gem.png", nằm ngửa nhìn từ trên xuống, khối "?" = xe tô đen + dấu "?"; 'cart' (v0.8.3) = ảnh
      // xe đẩy lấy thẳng từ asset; 'rubik' = khối rubik thạch (v0.7.1)
      box: 'cart3d',
      // Hộp băng / máy hút: '3d' (v0.8.7, người chơi: "gen 3D giống hệt, set-up góc top-down") = khối 3D nhìn từ trên xuống,
      // vật liệu cắt từ asset; 'sprite' (v0.8.5) = ảnh asset dán phẳng
      obstacles: '3d',
    },

    /* v0.9.180 đa ngôn ngữ (js/i18n.js, js/i18n-data.js): auto = lần đầu mở game theo ngôn ngữ máy. Tắt tới khi chữ vẽ sẵn trong ảnh các bảng cũng dịch xong (bước 2) —
     * giờ người chơi tự chọn ở Settings › LANGUAGES */
    i18n: { auto: false },

    // Mở thêm chế độ dev: hiện nút chọn màn, thống kê
    devTools: true,
    /* v0.9.180 (người chơi: "bấm 5 lần xong phải gõ mật khẩu"): mật khẩu vào Dev Settings do người chơi đặt. Ở đây chỉ giữ 2 mã băm FNV-1a 32 bit
     * (BR.util.hashString của 'cf-dev:' + mật khẩu và mật khẩu + ':cf-dev'), không ghi chữ của mật khẩu trong repo. Đổi mật khẩu = tính lại 2 số này. */
    devPassHash: [2694570228, 710947010],
    // v0.9.180 đợt 8 (người chơi: "bỏ bóng mờ nhấp nháy xe trên slot (vì nó khiến user rối mắt)"): tắt bóng xe mờ trong ô chờ lúc kéo (js/render-pieces.js › showSlotGhosts). 1 = bật lại
    slotGhosts: 0,
  };
  /* v0.9.180 đợt 12 — THỬ cho playtest, chưa commit (người chơi: "thử giảm ánh sáng lên bảng tranh 1 tí xem để tôi playtest"): nền bảng tối hơn 1 tí — ô trống, nền giữa ô,
   * mặt khung giảm độ sáng OKLab 0,04, giữ sắc: tile #928cb6 → #8680a9, panel #6d6894 → #625d88, frame #e9f1ff → #dce4f2. Gem / chấm / xe KHÔNG đổi (màu ô = màu xe;
   * gem nào gần màu ô trống quá TILE_GAP vẫn tự đẩy sáng — js/levels.js › pushApart, tranh + xe cùng đổi). Xem bản cũ để so: thêm ?board=old vào link. */
  if (!(typeof location !== 'undefined' && /[?&]board=old\b/.test(location.search))) Object.assign(BR.CONFIG.look, { tile: '#8680a9', panel: '#625d88', frame: '#dce4f2' });
})();
