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
