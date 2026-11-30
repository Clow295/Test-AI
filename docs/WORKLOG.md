# WORKLOG — Crystal Fill (tool playtest + auto-gen level + Level Editor)

Nhật ký theo ngày, mới nhất ở trên. Chi tiết kỹ thuật ở [tools/levelgen/PROGRESS.md](../tools/levelgen/PROGRESS.md), lỗi / mâu thuẫn logic (study case) ở [tools/levelgen/ERRORS.md](../tools/levelgen/ERRORS.md). Mỗi mục: làm gì, kết quả đo, việc dở.

## 2026-11-24 — Chạy test tổng thể tool
- Kết quả: e2e Chrome `editor/e2e-editor.cjs` 6/6 (sau đổi `diag`), `lg-image.test.cjs` 128/128, `test-custom.cjs` PASS, `test-swap.cjs` chạy được.
- Đo swap (tranh #150, không kệ, 4 cột, 6 cặp, 30 ván/ô, nhiễu ±8%): ngưỡng 30%: ẩu 30→50%, giỏi 0→3%; 40%: 30→50%, 0→0%; 50%: 30→23%, 0→7%; 60%: 30→40%, 0→0%. Màn mặc định (có kệ): 0 cặp đổi trong 71 ván.
- Kết luận: swap chỉ nâng nhẹ bot ẩu, bot giỏi gần như không thua ⇒ chưa đạt mục tiêu "tốn hết ô chờ, không qua được". Chế độ `mustSolve` và "bẫy" cho kết quả gần nhau ⇒ heuristic chọn cặp chưa tìm được bẫy mạnh.
- Dở: xem HANDOFF mục 1.

## 2026-11-25 — Công thức độ khó, pacing, "sequence"
- Làm: `tools/levelgen/lab/` (đo 1000 màn: cấu trúc, replay, bait, 4 bot dẫn hướng, đường ε), `lab/model.cjs` (D★, D̂), `pacing.cjs`, `docs/DIFFICULTY_FORMULA.md`.
- Kết quả: D̂ CV Spearman 0,79 (slack, C, cơ chế, cleanSolRate); bot dẫn hướng ≈ smart (Δ −0,01) ⇒ sequence là thang dẫn hướng, không phải thang kỹ năng; 540/1000 màn slack 0; pacing hiện có đã gần lý thuyết.
- Lỗi mới: ERRORS #20–#23. Chưa commit.

## 2026-11-23 — Pha B: Level Editor
- Làm: `tools/levelgen/editor/` (server + panel tiêm vào trang game thật), `lib/custom.cjs` (màn 500 = màn tuỳ biến), `lib/swap.cjs` (auto-swap theo tiến trình), `editor/lg/lg-image.js` (import tranh, 128/128 test).
- Kết quả: e2e Chrome thật `editor/e2e-editor.cjs` 6/6 (panel, chơi màn 500, hợp lệ, swap kích hoạt ở 61%, không lỗi trang). Đo bot tranh #150 (không kệ, 4 cột, swap 50%): thua ẩu 30,0 → 36,7%, người 1,7 → 6,7%, giỏi 0 → 0%.
- Lỗi mới: ERRORS #14–#19 (kệ chặn swap, heuristic vs đo bot, ALPHA, thiếu CSS/ảnh, test headless chậm, swap bị giới hạn bởi số xe ẩn).
- Dở: swap yếu (xem HANDOFF), diag mặc định panel vừa đổi theo `CONFIG.diagonal` (chưa chạy lại e2e sau đổi này).

## 2026-11-22/23 — Pha A: bake 1000 màn
- `gen.cjs`/`bake.cjs`/`verify.cjs`: 1000 màn tất định, nạp ≤ 4 ms (trước 6 s), Spearman(độ khó, thua ẩu) 0,46 → 0,83, 0 màn Khó mà 2 bot thắng 100%. Gói: `tools/levelgen/out/bake/level-pack.js` (chưa chép vào repo game).
- Còn: `calibrate.cjs`, `curve.cjs`, 9–11 màn super bot giỏi thua > 40% (ERRORS #12).

## 2026-11-21/22 — Playtest game
- `tools/playtest/`: logic 1000 màn 0 lỗi nghiêm trọng, cases 32/32, e2e Chrome 11/11. Phát hiện 4 vấn đề dẫn tới làm tool gen (xem plan).

## 2026-11-25 — Đưa thuật toán vào game thật, cất editor riêng
- Người dùng: chỉ thêm thuật toán auto-generate + liên quan vào phần editor của game `/home/longvv/Project/crystal-fill-sort-puzzle`; editor đang phát triển cất đi.
- Cất `tools/levelgen/editor` → `_shelved/editor`. Codex (gpt-6.1-sol) port `gen-core/eval-core/mutate/spec/model/pacing` → `js/levelgen.js` (lần giao đầu lỗi "workspace routing discovery failed", giao lại được). Tôi nghiệm thu: chạy lại selftest PASS, tự viết tab 🎲 Tự sinh, kiểm Chrome thật. Chưa commit.

## 2026-11-26 — So sánh cấu trúc tranh với DyePop
- Người dùng cung cấp game tham khảo DyePop (`~/Desktop/DataHDD/ModGame/CrystalFill`); Block Reveal! sẽ do thread khác phân tích nguồn, chờ output rồi so ba game.
- Mô phỏng DyePop + đặc trưng tranh dùng chung + thí nghiệm có kiểm soát (`tools/levelgen/lab/dyepop/`). Kết quả nội bộ ở `private/DYEPOP_VS_CRYSTALFILL_PICTURE_STRUCTURE.md`. Không chép khoá SDK trong bảng cấu hình DyePop.
- Chưa commit.
- (cùng ngày, sau) Thread Block Reveal! đã giải mã level; so sánh tĩnh ba game ghi ở mục 7 của doc private. Chưa có luật/bot BR.
- (cùng ngày, sau nữa) Thí nghiệm thứ tự hộp × phân bổ màu trên DyePop + đo điểm lựa chọn quan trọng: mục 8 doc private. Chưa thử trên Crystal Fill / Block Reveal!. Chưa commit.

## 2026-11-26 — Sheet economy/monetization theo mẫu FairShot
- Người dùng gửi `FairShot_Economy_Monetization.xlsx`, yêu cầu làm 1 sheet tương tự cho config của project. Làm theo sheet `Hệ thống monet hiện tại`: `tools/economy-sheet/` → `private/economy/CrystalFill_Economy_Monetization.xlsx` (7 mục: source/sink, reward + pacing, giá trị ∞ tim, 13 gói IAP, Daily, Collection thay Festival, config khác). 242 công thức, LibreOffice tính lại 0 lỗi; công tắc reward cũ/mới và booster lẻ/gói 3 chạy đúng.
- Nguồn: CONFIG của repo game thật (`~/Project/crystal-fill-sort-puzzle/js/config.js`, mới hơn bản cache 0.9.179: có Daily, Starter lại, failOffer L10) + CF-X.
- Lệch mẫu (ghi để khỏi lặp): mẫu FairShot có 2 lỗi công thức (O14 dùng N11 thay O11; K15 trống nên 9 level/vòng thay vì 10) và J11 = 0 làm cột Bonus Value luôn 0. Bản CF sửa cả ba.
- Dở: WinRate / thời lượng level / session là giả định (ô đỏ nhạt) — cần telemetry. Chưa commit.
- (cùng ngày, sau) Người dùng chỉnh: bảng Sink và Reward phải đúng format mẫu (Sink | Gold | Value to Time | Gold x3; Level Type | Reward | Reward x3 | Config cũ), tên + giá lấy đúng project, Content ID họ tự sửa; thêm tab `Giả định economy` (Gold nhận sau mỗi màn theo curve pacing). Đã làm: gọi tiền tệ là Gold như mẫu, Sink = Grab / Swap / Pick & Pour / Magnet + Hồi sinh Prelose 900 / 1800 + mua 1 tim 900 (giá gói 3 lượt lấy từ boosterShop), Weight/Avg Timeplay đọc từ curve 100 màn của tab mới, value booster trong gói theo giá 1 lượt như mẫu. Chưa commit.

- (2026-11-26) Viết kịch bản dạy trải nghiệm Block Reveal! L1–L50 từ tranh + bố cục: `private/BLOCKREVEAL_LEVEL_TEACHING_SCENARIOS.md` (digest `brdigest.cjs`). Mẫu "phòng sạch" cho màn giới thiệu cơ chế, nhịp thở sau Hard, Hard cách 3–6 màn. Ý đồ là suy diễn, chưa kiểm bằng bot.

- 2026-11-26: Game repo — tab "📝 Chữ hướng dẫn" ở công cụ Sửa màn (sửa / xoá / khôi phục 32 câu hướng dẫn), tắt tut màn 3. Chi tiết: `tools/levelgen/PROGRESS.md`.

- 2026-11-26: bảng "Mảng màu" + smooth (CONFIG.gen.smooth) giảm lượt xe quay về ô chờ; đo 91 màn: ngắt 28%→13%. Chi tiết tools/levelgen/PROGRESS.md.

## 2026-11-26 — Game repo: Level Studio + Paint, tab Xếp xe tách cơ chế, tắt câu i2, dim tutorial màn 1
- Repo game `/home/longvv/Project/crystal-fill-sort-puzzle` (nhánh GD). Level Studio `tools/studio/` (Node, 127.0.0.1:8130, 5 tab, nút Build ghi `pictures.js` / `level-pack.js` / `difficulty-data.js` / `edits-data.js`) + trình vẽ pixel Paint trong Studio; `node --test tools/studio/test/*.test.mjs` 34/34.
- Tab "Xếp xe" của công cụ Sửa màn (`js/edit-tool.js`, `js/level-edit.js`): tách "Di chuyển & chia gem" khỏi "⚙ Cơ chế"; 3 cơ chế đầu: xe "?", nối xích (nối / bỏ xích 2 xe), hộp băng (sơ đồ kéo-dời + form, lưu `levels[n].ices`). Codex gpt-6.2-sol làm, tôi nghiệm thu: `?autotest=edittool` 29/29. DESIGN D535.
- `CONFIG.tutorial.fillText` (0 = tắt câu "This cart fills N slots" ở bước 2 màn 1; `&fillText=0`). "i2" hiểu là câu bước 2 — người dùng chưa xác nhận.
- Dim tutorial màn 1 (DESIGN D536): lớp `#tut-spot` tối vùng ngoài khung sáng, tắt dần ~1 giây khi thả xe lên tranh (`Game.runAction → Tutorial.onAction`); `CONFIG.tutorial.spot`, `&spot=0`. `?autotest=tut17` 20/20 + thử chuột thật bằng Chrome.
- Hồi quy, đối chiếu HEAD với HEAD bỏ phần dim: resume 16/16, parallel 27/27, tut15 18 OK + 1 FAIL, `tut` lỗi JS cùng chỗ ở cả hai bản ⇒ không do phần dim.
- Đang đỏ, KHÔNG do phần việc này (HANDOFF mục 9): `?autotest=1` / `?autotest=tut` dừng ở `autotest.js:1203` (bài kiểm "màn 4" tìm bài cất xe `basic2` đã dời sang màn 3); `tut15` và mục C1 cũ kỳ vọng câu "This cart fills…" nhưng `edits-data.js › tutText` của người dùng đã xoá câu đó.
- Người dùng đã commit `cdb7505 Update tool editor + tut` (công cụ + dim). Còn chưa commit ở repo game: file Paint của Studio, `edits-data.js`, `level-pack.js`, `pictures.js`, `studio-project/project.json`.

## 2026-11-26 — Số cơ chế đặt tay từng màn + giấu "?" trên tranh mảng to (game repo, chưa commit)
- Editor tab 🎲 Tự sinh: khối "🔧 Đặt số cơ chế" (hộp băng, khoá màu, máy hút, kệ 0/1, cặp xích, xe "?"). Sinh màn ra ĐÚNG số và vẫn nhắm độ khó mục tiêu. Code: `Generator.applyMech/fixCounts/mechCounts/mechMismatch` (`js/generator.js`), `LevelEdit.mech/setMech` (`js/level-edit.js`, xuất `edits-data.js › mech`), áp trong `BR.getLevelDef` (`js/levels.js`), `mechanicsOk` đủ số (`js/levelgen.js`), UI `js/edit-tool.js`. Khoá màn thêm `#m<tag>` → đổi số thì màn sinh lại, bố cục chỉnh tay cũ không còn khớp.
- Kiểm bằng Node (`tools/levelgen/test-mech.cjs`): màn 80, 25, 12, 40, 60 đủ số, solve + checkLayout sạch; độ khó sát mục tiêu (màn 80 ẩu 0,767/0,768); 5 màn không đặt số vẫn sinh bình thường. Chưa kiểm trình duyệt, chưa có autotest.
- "?" trên tranh có màu to: chọn có trọng số + `aimMystery` (bot mô phỏng) — H ×2,7, trap% 7,6→13,8; bot không đo được tác dụng thật nên cần playtest người. Chi tiết: `tools/levelgen/PROGRESS.md`, `ERRORS.md`.

## 2026-11-27 — Luật tranh để sinh nhanh (từ bộ tranh Block Reveal! + thí nghiệm Crystal Fill)
- Làm: `tools/levelgen/lab/pic/` — `pfeat.cjs` (đặc trưng tranh: phân bố màu/vùng, đối xứng, nền–chủ thể–chi tiết, độ sâu mở), `br-pic.cjs` (350 tranh BR × thua của bot mô phỏng, hồi quy phần dư), `picgen.cjs` (sinh tranh theo tham số), `rules.cjs` (dải theo bậc + ngưỡng chấp nhận), `cf-exp.cjs` / `cf-gen.cjs` (thí nghiệm có kiểm soát trên Crystal Fill), `editor-test.cjs` (Chrome thật, bản sao repo game ở /tmp).
- Kết quả: BR — tranh gần như không phải đòn bẩy độ khó (tương quan thô do cỡ tranh + số màn; sau khi trừ còn |ρ| ≤ 0,22; đối xứng giảm theo màn nhưng là nhịp thiết kế). Crystal Fill, cố định bố cục: K, R chỉ làm bot ẩu thua nhiều hơn; người/giỏi gần như không đổi. Có máy sinh màn: tranh dưới ngưỡng K, R thì không chạm được đích (hard cần K ≥ 8, R ≥ 22; super K ≥ 10, R ≥ 28). Tranh theo luật v2 so với ngẫu nhiên, % màn vào dải: normal 82 vs 65, hard 55 vs 18, super 28 vs 22.
- Chi tiết + giới hạn: `private/PICTURE_RULES_FOR_LEVELGEN.md`. Chưa commit.
- (cùng ngày, sau) Bộ 120 màn bằng tranh theo luật (6 mẫu chủ thể) + máy sinh + vòng thử lại + xác nhận bằng ván bot mới: 120/120 hợp lệ, 115/120 vào dải (các lần đo độc lập: 108, 113, 115). Editor thật (Chuẩn): màn 58, 250 đạt; màn 10, 49, 150 trước đó. Ngưỡng cập nhật: hard K ≥ 10, R ≥ 32; super K ≥ 11, R ≥ 34. Chi tiết mục 2.4 của `private/PICTURE_RULES_FOR_LEVELGEN.md`. Chưa commit, chưa chép vào repo game.
- (cùng ngày, cuối) Kiểm toàn bộ 120 màn trên editor thật bằng Chrome song song (`lab/pic/editor-batch.cjs`): 120/120 sinh + Áp dụng + chơi được, editor không báo ngoài dải. Đo độc lập lại 5 lần: 108–118/120 vào dải (nhiễu sát dung sai). Chưa chép vào repo game thật (chờ người dùng), chưa có người chơi thật.
- (cùng ngày, rất cuối) Củng cố bộ 120 màn: thay 7 màn, đo bằng 2 bộ ván mới: 117 và 119/120, qua cả hai 116, không màn nào trượt cả hai. Editor 120/120 đã kiểm trước vòng thay 7 màn (các màn 68, 86, 102, 140, 190, 220, 270 đã đổi tranh sau đó; chưa chạy lại editor-batch cho riêng 7 màn này).

## 2026-11-27 — Tăng màu + chia mảng to cho bộ tranh đang dùng (folder Desktop/CrystalFill_Pictures/x8)
- Yêu cầu người dùng: tăng số màu mỗi tranh, mảng liền màu > x ô thì vẽ thêm đường kẻ chia nhỏ. Làm: `tools/picture-refine/` (xem README ở đó). Đầu ra `~/Desktop/CrystalFill_Pictures_v2/` (native, x8, index.csv, pictures-entries.json, _review); folder gốc không đụng, chưa đưa vào game.
- Số đo (X = 48, 990 tranh, màn hướng dẫn giữ nguyên): K 5,8 → 10,2; số vùng R (nối chéo) 35 → 67; vùng lớn nhất 278 → 57 ô; diện tích nằm trong vùng > X: 72,7% → 5,1%; đường kẻ chiếm 8,3% diện tích. Bảng X = 32 / 64: K 10,5 / 9,9, R 90 / 55, diện tích > X 7,1% / 4,4%, kẻ 12,7% / 5,9%.
- Qua đường xử lý của game: màn > 50 không bị thêm lề (740 tranh) K 10,2, R 68, diện tích > X 5,1%. Game tự thêm lề nền ~22% tranh (lề to nằm ngoài PNG) và gộp màu gần nhau ở màn ≤ 50 (≈ 20/29 màn mất ≥ 1 màu).
- Lỗi gặp khi làm (để khỏi lặp): (1) bước "vá vùng ≤ 2 ô" xoá các ô đường kẻ đứng lẻ → mảnh nối lại; (2) màu đường kẻ lấy "màu sẵn có gần nhất" trùng màu láng giềng → nối mảnh; (3) hết ngân sách màu thì xoá kẻ → nối mảnh; (4) "đổ sáng" chéo làm tranh vỡ (đã bỏ).
- Lưu ý khi dùng: đổi tranh ⇒ khoá màn đổi ⇒ level-pack / bố cục tay của màn đó không khớp, phải sinh / bake lại; luật "tham số R ≥ 32 / 34" ở `private/PICTURE_RULES_FOR_LEVELGEN.md` đo vùng nối 4 hướng, còn game nối cả chéo (số R tuyệt đối trong game thấp hơn) — ngưỡng nên hiểu theo cách đo của `pfeat.cjs`. Chưa commit.
- (cùng ngày, sau) ĐO ĐỘ KHÓ bộ tranh đã xử lý (`lab/pic/pics-compare.cjs`, 58 màn mẫu, cùng định nghĩa màn + `LevelGen`, cấu hình Nhanh): xử lý mạnh đồng đều (X48, +4 màu) làm màn hard QUÁ KHÓ (ẩu − đích +20 điểm, vào dải 2/18 so với 8/18 của tranh gốc) nhưng giúp easy / normal chạm đích (normal ẩu − đích −8 → 0, 10/12 so với 7/12). Đổi sang CẤU HÌNH THEO BẬC (`--tiered level_tiers.json`: easy/normal X48 +4 màu; hard/super X96 +2 màu): tổng vào dải 27/58 (gốc 23, đồng đều 21), hard ẩu − đích +3, super +1. Bản v2 trên Desktop = theo bậc; bản đồng đều đổi tên `CrystalFill_Pictures_v2_uniformX48`. hard/super vào dải thấp ở cả ba (cấu hình Nhanh + cơ chế) → cần đo bằng cấu hình Chuẩn. Chưa commit.
- (cùng ngày, sau nữa) Đo lại hard/super bằng cấu hình CHUẨN (38 màn, `pics-compare.cjs`, OPTS={}): hard 11/18 → 11/18; super 5/20 → 8/20; bot giỏi thua > 40%: super 9 → 2 màn (giỏi TB +35 → +22 điểm); lệch ẩu so với đích hard +2 → +2, super +3 → +1. v2 theo bậc không làm màn khó vượt đích. Chưa commit, chưa nạp vào game.

## 2026-11-27 — So sánh bố cục xe (theo gợi ý người dùng: "layout bên dưới cũng ảnh hưởng độ khó")
- BR (345 màn): bố cục giải thích độ khó hơn tranh (R² kiểm chéo thua ẩu 0,39 → +tranh 0,48 → +bố cục 0,52). Màn khó BR: nhiều xe hơn (32 → 54), cột cao (8,9 → 14,4), xe nhỏ, đầu cột đóng (65% → 44%). CF: màn khó = thêm cột (3 → 4) + xe to; đầu cột không đóng thêm.
- Thí nghiệm hoán thứ tự xe trong cột trên CF (51 màn, `lab/pic/cf-order.cjs`): cùng tranh, chỉ đổi thứ tự → thua ẩu 0,30 → 0,79, giỏi 0,09 → 0,71; phương sai thua do thứ tự xe 48% (ẩu) / 66% (người) / 70% (giỏi). Chi tiết mục 6 của `private/PICTURE_RULES_FOR_LEVELGEN.md`. Chưa commit.
- (cùng ngày, sau) Đo lại ảnh hưởng của TRANH khi cố định thứ tự xe (`lab/pic/cf-pic-order.cjs`, 300 tranh × 2 màn × 3 thứ tự): với thứ tự ngẫu nhiên, tranh ảnh hưởng MẠNH kể cả bot giỏi (K ρ 0,48/0,40/0,36; thua theo K ≤5 → 0,13, ≥10 → 0,55; lateShare, deepShare, top1 cũng mạnh); với thứ tự aligned thì tranh chỉ còn ảnh hưởng bot ẩu. SỬA kết luận 'tranh ảnh hưởng ít' trước đó (máy sinh bù qua bố cục). Mục 6.6 của `private/PICTURE_RULES_FOR_LEVELGEN.md`. Chưa commit.
- (cùng ngày, sau nữa) Can thiệp trực tiếp tỉ lệ màu lộ muộn dưới thứ tự xe cố định (`cf-pic-order.cjs` OPEN=1, 150 tranh × 2 màn): hạ lateShare 0,68 → 0,50 giảm thua ≈ 12 điểm ở cả ẩu / người / giỏi dưới thứ tự ngẫu nhiên, ≈ 0 dưới aligned. Giải mâu thuẫn với e3 (thứ tự mặc định của máy sinh tự bám độ sâu). Mục 6.7 của `private/PICTURE_RULES_FOR_LEVELGEN.md`. Chưa commit.
- (cùng ngày, sau nữa) Thử chỉnh số màu ở 2 hàng đáy (openColors 0/1/2/5) trong pipeline có máy sinh, 38 màn hard + super: số màn vào dải không đổi (hard 4–5/12, super 9–11/26) → máy sinh bù qua thứ tự xe; không đưa openColors vào preset tranh (mục 6.8). Chưa commit.

## 2026-11-28 — Kiểm lại sheet kinh tế với game thật (người dùng: "check lại game, xem đã đúng config trong game chưa")
- Sheet dựng 11-26 lệch repo game (nhãn 0.9.180 → 0.9.182): nút xem AD bảng thắng nay `winAd {from 4, mult 2}` (trước x3 từ màn 3), hồi sinh mọi lần 900 (trước lần 2+ = 1800, không còn nắp ô 5), `daily.on = 0`, `abInter` đã xoá, Magnet chỉ bán gói x3; giá booster / IAP / SKU không đổi (13/13 SKU khớp `horus-game.json`).
- Tier màn: lấy thẳng `BR.Difficulty.tierOf` (79 Normal / 12 Hard / 9 Super Hard), không còn CF-X (lệch 28/100 màn sau các commit "Update level"). Dữ liệu từng màn = `level-data.json` của `tools/export-level-design-vi.py` → `private/economy/cf_level_data_latest.json`; `data.py` / `build_economy_sheet.py` sửa theo, thêm kiểm cùng phiên bản + 100 màn.
- Số mới: Gold/Cycle 4.000 (cũ) / 4.780 (hiện tại) / 9.560 (xem AD x2); kho Gold tại màn 100: 4.400 / 5.180 / 9.840 (đối chiếu độc lập 100 màn × 3 kịch bản, 0 lệch). WinRate ước 78,7 %, ∞ tim 76 Gold/phút (còn là giả định).
- Lỗi công cụ ghi nhận, chưa sửa: `tools/export-level-design-vi.py` lỗi `KeyError: 'abInter'` ở bước ghi workbook (config 0.9.182 đã xoá `abInter`); phần Node ghi `level-data.json` xong trước đó nên vẫn dùng được. Chưa commit.
- (cùng ngày, sau) Chủ dự án chốt TẠM kịch bản thưởng mới, CHƯA áp vào game: thưởng thắng màn Normal / Hard / Super Hard = 20 / 60 / 100 (tỉ lệ x1 / x3 / x5, tag trên nút Play), Gold khởi đầu 600 (`startCoins` 400 → 600) → hết 15 màn có 900 Gold = đúng 1 lần Hồi sinh; giá Gold (booster, hồi sinh, tim) giữ nguyên; booster chỉ bán gói 3 (bỏ mua lẻ). So với config hiện tại (kho Gold gồm khởi đầu, chơi chay): màn 10 = 0 %, màn 15 −10 %, màn 20 −12,5 %, màn 50 −22 %, màn 100 −27 % (3.800 vs 5.180); xem AD x2 từ màn 4: −13 % … −30 %. Đã thêm kịch bản vào tab "Giả định economy" (cột O–S, ô nhập O3:S3, bảng tổng hợp U–AC). Cần sửa khi áp vào game: `coinsPerWin` 40 → 20, `startCoins` 400 → 600, test khoá cứng `autotest.js:3374, 5316, 6280, 17426`. Chưa commit.


## 2026-11-29 — Nghiệm thu telemetry local
- Theo yêu cầu “check và tiếp tục tiến trình”, đã áp dụng bản vá first fail vào repo game (`js/game.js`, `js/tracking.js`), có lưu qua snapshot/resume. Parent đọc diff và chạy lại regression Node (PASS), syntax, diff-check, reverse-check patch đều đạt.
- Giữ nguyên sửa đổi sẵn trong config/editor/generator; chưa commit/push/deploy, chưa đổi luật 5 ô/bake level. Chưa xác minh SDK/dashboard hoặc chạy lại browser E2E phần snapshot.
- Mâu thuẫn spec cũ đã được ghi rõ trong mục Trạng thái thực thi: quit/retry có progress và field first fail nếu từng thua; `revives=state.upper` chỉ số ô thêm; chưa có event out_of_space/cờ tutorial mới. Review persona đang chạy, sẽ nghiệm thu riêng.


## 2026-11-29 — Review phát hiện sai lệch harness persona v1
- Review độc lập tìm được 8 nhóm lỗi: end phase thiếu plainEnd/afterAction; firstTry/near-miss trộn revive; timing ×2/interstitial; attribution churn; signature P06/guard; aggregate/tiers/units; NoAds miễn phí; CI ±6% sai. Xem ERRORS #44.
- Tạm rút kết luận từ v1 về 4/5 ô, Normal và nguyên nhân churn. Đánh dấu đầu báo cáo và doc persona, giữ baseline cũ làm lịch sử.
- Đã giao sửa harness + regression và baseline schema v2 ở thư mục riêng, đo difficulty thuần không cứu trợ/churn/ads theo từng tier, fingerprints source. Chưa đổi gameplay/bake, không ghi đè số liệu v1.


## 2026-11-29 — Baseline persona v2 đã tạo, đang nghiệm thu độc lập
- Harness đã sửa 8 nhóm findings, xuất riêng `report/persona/v2/`, giữ dữ liệu v1 làm lịch sử. Thêm lifecycle chung, OOS trước revive, timing ads dùng Horus/SDK thật, nhãn exitPoint, sums/counts, Wilson và dấu vân tay source.
- Parent đọc code model/pure-difficulty và README, chạy lại `node tools/levelgen/lab/persona/regression-test.cjs`: 10 nhóm PASS, gồm parity 300 attempt. Parent tính lại từng SHA256 trong hai dataset persona/pure: không có file lệch, cùng digest `98fca8d0c68a8d7e80846d96381e3e5a1969da7ac5963b727b8b4f6fd1e87e69`.
- Worker báo baseline 17 persona × 60 runs / 63.191 attempt; pure difficulty 80.000 attempt (4 mode × 100 màn × 200); guard/noMove/error = 0. Resume 800/800, malformed snapshot 1.000/1.000 từ validation.json; parent chưa chạy lại full batch vì chưa có lý do.
- Lưu ý GDD dùng 0,75 × casual fail; ε=.75 theo action là đại lượng khác. Report xuất cả hai, không gọi là số người chơi đã hiệu chỉnh. Mẫu 200/level và nhiều phép so sánh chỉ phục vụ sàng lọc; chưa dùng để chốt chỉnh game.
- Đã giao review độc lập v2 chỉ đọc; chờ kết quả để nghiệm thu cuối. Giới hạn: tutorial forced actions/holdsAuto, booster/purchase, P14 interrupt giữa ván chưa mô hình; timing/cảm xúc/churn là [GT]. Game giữ nguyên ngoài bản vá telemetry đã nghiệm thu; chưa bake/commit/push/deploy.


## 2026-11-29 — Nghiệm thu độc lập v2 và sửa timing actions
- Review độc lập PASS có giới hạn: pure-difficulty v2 dùng sàng lọc level theo thang bot; không phải bằng chứng human fail. Review tái tạo đầy đủ row L43 và kiểm lifecycle Game thật trong VM riêng 300 trial, khớp. Tám lỗi v1 đã đóng trong phạm vi công bố.
- Review phát hiện timing journey tính từ Rules.moves gồm sweep. Parent sửa: đếm `actions` sau mỗi input bot thành công và trước afterAction; timing = actions × 2.4 × P.t + 6 [GT], moveTol dùng actions. `moves` vẫn giữ số nước luật. Fixture L5 seed 108107: 7 actions/8 moves; regression mới kiểm riêng. Không đổi fail-rate pure.
- Baseline journey đang chạy lại ở `report/persona/v2/actions/`, không ghi đè snapshot cũ; report cũ không dùng để kết luận timing/churn. Fingerprint pure cũ là source lịch sử trước sửa timing, không còn khớp toàn bộ source harness hiện tại; không sửa metadata hồi tố.


## 2026-11-30 — Checkpoint compact: đã cấu hình, chờ quan sát lifecycle thật
- Đã triển khai utility/test và hợp đồng `/home/longvv/Project/game-design-ssot/shared/compact-checkpoint.md`; canonical ssot-build đã đồng bộ 3 bản cài bằng `--no-desktop`, active CLAUDE.md yêu cầu lưu ngữ nghĩa sau mỗi mốc.
- Active settings giữ nguyên UserPromptSubmit decision-context, thêm PreCompact manual|auto và SessionStart compact, timeout 10 giây. Parent chạy lại 18 test PASS; kiểm JSON/cấu trúc/command/bảo toàn hook cũ PASS. Pipe-test dự án thật manual/auto/recall PASS; đã seed checkpoint đúng phiên trong private gitignore.
- Gate quyền từ chối private/ mode 775; chỉ bỏ group-write thành 755 rồi lưu thành công, không đổi nội dung. Không đọc/copy transcript, raw summary hay khóa. Thiếu checkpoint hợp lệ ở dự án opt-in cố ý exit 2; phiên mới phải khởi tạo checkpoint riêng.
- Đã rebuild SSOT registry: 521 entries. Strict check chưa đạt: 3 con trỏ Sand Loop thiếu tệp và 56 mục chưa phân loại; không sửa chéo dự án. Shared utility/reference không nằm trong phạm vi scanner nguồn game; đã nối từ SSOT overview, không đăng ký checkpoint private.
- Chưa quan sát host chạy lifecycle compact thật; có thể cần mở /hooks hoặc restart để reload. Hook không force gọi skill/model, không cứu ngữ nghĩa chưa ghi. Human-inspired bot/playtest allocation mới vẫn pending; chưa có bằng chứng UX mới. Không chỉnh game/bake/commit/push.

## 2026-11-29 — Hoàn tất nghiệm thu persona v2 sau sửa actions
- Baseline journey hiện hành: `report/persona/v2/actions/PERSONA_SIM_v2.md`, dữ liệu `actions/persona-sim.json`, kiểm chứng `actions/validation.json`. Đã chạy đủ 17 persona × 60 runs L1–100: 63.425 attempts; 4.279 OOS = 2.380 terminal fail + 1.899 revive; guard/noMove/errors = 0. Parent kiểm tổng, actionSum ≤ Rules.movesSum, SHA256 từng source khớp (digest 6308e69f9e5d5a00f46efa8a97469df45f57ce8e7bc968e26554af4e7293d497).
- 11 nhóm regression PASS; sửa actions không đổi luật. L43 rerun 4 mode × 200 giữ nguyên toàn bộ row pure baseline. Pure v2 được review độc lập chấp nhận sàng lọc bot; source hash lịch sử giữ nguyên. Review parity shared-helper đã đổi nhãn chính xác, kiểm độc lập Game lifecycle 300 trial do reviewer thực hiện.
- Bộ nghiên cứu/bot/telemetry local đã hoàn tất trong phạm vi hiện tại. Chưa có telemetry người thật/SDK dashboard xác minh, timing/churn là giả thuyết; không dùng để tự động chỉnh game. Không còn batch/delegate chạy. Giữ 5 ô, chưa chỉnh/bake level, chưa commit/push/deploy.


## 2026-11-30 — Người dùng chốt tạm config bot, lưu doc và backup
- Quyết định người dùng: “tạm thời chốt config bot như vậy, backup lưu ra doc”. Giữ nguyên 16 persona + P00 và tham số hiện tại; không sửa runtime config.
- Doc canonical: `docs/BOT_CONFIG_FROZEN_2026-11-30.md`, gồm thiết lập chạy, bảng persona, defaults/overrides đầy đủ, knobs inactive, bằng chứng/giới hạn và khôi phục.
- Snapshot `backups/bot-persona-v2-2026-11-30/`; gói `backups/bot-persona-v2-2026-11-30.tar.gz` + SHA256. Đã kiểm đủ 21 payload file trong archive theo manifest. Có config gốc/effective, harness/dependencies và dữ liệu/báo cáo hiện hành; không chép game source/SDK/secret.
- Config khớp params baseline. Manifest ghi khác biệt source sau lần đo; fingerprint lịch sử giữ nguyên. Không chạy lại mô phỏng hoặc đổi game; chưa commit/push/deploy. Không còn tác vụ nền của lượt này.
- Không tạo checkpoint semantic theo session: không có trusted current parent session_id từ hook/filename metadata trong ngữ cảnh; không đoán session id từ thread hay dùng lại session khác. Quyết định đã lưu trong doc/WORKLOG/HANDOFF và memory.

- Làm mới registry SSOT đã chạy; kiểm strict chưa đạt do 3 con trỏ thiếu ở sand-loop và 59 mục chưa phân loại trên các dự án. Con trỏ doc bot mới hợp lệ/đã phân loại; không tự sửa dữ liệu dự án khác. Backup riêng đã kiểm đầy đủ, không phụ thuộc trạng thái registry toàn cục.

## 2026-11-30 — Doc FDD bot test persona
- Viết `docs/FDD_BOT_TEST_PERSONA.md` theo yêu cầu người dùng: lý do thiết kế → mục tiêu → 17 profile bot → kết quả đạt được → tính xác thực để áp dụng. Chỉ tóm tắt và trỏ tới doc chốt, danh mục persona, báo cáo v2; số theo tier và các tỉ lệ P06/P00 tự tính lại từ `report/persona/v2/pure-difficulty.json` và bảng journey, đã ghi rõ trong doc.
- Không đổi cấu hình bot, harness, game. Chưa commit/push. Registry SSOT chưa làm mới cho file này.

## 2026-11-30 — Gói bot test portable
- Người dùng hỏi gói backup bot đưa sang máy/chat khác có chạy được không. Thử giải nén sạch: nguyên trạng **không chạy** (thiếu `docs/GDD_CRYSTAL_FILL.md` cho fingerprint; 4 script gán cứng đường dẫn máy tác giả, `regression-test` không có `--root`). Link playgame nằm sau Cloudflare Access nên bot không tự tải game từ link được.
- Làm gói mới `backups/crystalfill-bot-test-pack-2026-11-30.{tar.gz,zip,sha256}` (backup gốc `bot-persona-v2-2026-11-30` giữ nguyên, không ghi đè): thêm `run.cjs` (check / regression / quick / full), README, MANIFEST SHA256, docs kèm GDD; sửa 4 dòng đường dẫn mặc định (hash trước/sau ở MANIFEST). Không chứa mã game/SDK/khoá.
- Kiểm: giải nén tar.gz và zip vào thư mục sạch, MANIFEST khớp 29 file, regression 11 nhóm PASS, quick 5 giây; `full` trên game chép ở đường dẫn khác chạy 435 giây và **trùng baseline từng số** (pure 0/400 lệch, journey 17/17 persona, resume 800/800). Chưa kiểm trên máy/hệ điều hành khác thật, chưa kiểm tải game thủ công từ link playgame.
- Chưa commit/push.
