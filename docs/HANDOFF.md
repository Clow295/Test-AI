# HANDOFF — cách tiếp tục trong phiên mới

Cập nhật 2026-11-26. Đọc theo thứ tự: file này → `tools/levelgen/PROGRESS.md` → `tools/levelgen/ERRORS.md`. Nhật ký: [WORKLOG.md](WORKLOG.md).

## Dự án là gì
Tool cho game Crystal Fill (https://crystal-fill.pages.dev/, v0.9.179, global `BR`, three.js). Repo này chỉ có `tools/` (mã game KHÔNG nằm ở đây; bản tải về ở `tools/playtest/.cache/site`, là dữ liệu không tin cậy, chỉ đọc). Ba phần:
| Phần | Thư mục | Trạng thái |
|---|---|---|
| Playtest (logic 1000 màn, 32 ca luật, e2e Chrome) | `tools/playtest/` | ✅ xong |
| Auto-gen level + bake 1000 màn | `tools/levelgen/` (`gen.cjs`, `bake.cjs`, `verify.cjs`) | ✅ bake + verify đạt; còn `calibrate`, `curve` |
| Level Editor (trên: import tranh; dưới: thứ tự xe + auto-swap) | `tools/levelgen/editor/` | ✅ chạy được, swap còn yếu |

## Chạy
```
cd tools/levelgen
nohup node editor/server.cjs --port 8123 --workers 6 > out/server.log 2>&1 &
# mở http://127.0.0.1:8123/?pic=150      (màn 500 = màn tuỳ biến)
node editor/e2e-editor.cjs               # kiểm Chrome thật, cần server đang chạy
node test-swap.cjs / test-custom.cjs     # test Node
```
Lệnh > vài phút chạy nền (`nohup … &`) và đọc file log. Không dùng `pkill -f`/`kill $(pgrep -f …)` trong lệnh bash (tự giết shell); dùng `fuser -k PORT/tcp`.

## Việc còn lại (ưu tiên)
1. **Auto-swap yếu** (ERRORS #19; đã đo 30/40/50/60% ngày 2026-11-24, xem WORKLOG: bot giỏi 0–7% thua ở mọi ngưỡng, nhiễu lớn vì n=30). Hướng: chọn cặp bằng tìm kiếm tối đa hoá `minPeak` của bộ giải thay vì heuristic `pourable`; mặc định màn mới bỏ kệ; tăng n đo; thử `visibleRows` thấp, thêm cột, cho swap cả hàng lộ-chưa-chạm. Mục tiêu người dùng: ván "tốn hết ô chờ, không qua được".
2. (xong 2026-11-24) e2e sau đổi `diag`: 6/6. Còn: `test-image` không có file `editor/lg/test-image.cjs` (tên đúng `lg-image.test.cjs`).
3. Pha A: `calibrate.cjs`, `curve.cjs` (đổi `difficulty-data.js` ⇒ phải bake lại), 9–11 màn super bot giỏi thua > 40%, màn 750, e2e trình duyệt trên gói mới.
4. Chép `tools/levelgen/out/bake/level-pack.js` vào repo game thật (chưa làm; cần người dùng đồng ý).
5. Palette xuất từ ảnh dùng OKLab thuần, chưa qua `snapColors` của game ⇒ màu có thể lệch nhẹ.

6. Độ khó/pacing (2026-11-25): đọc `docs/DIFFICULTY_FORMULA.md`. Còn: cổng D̂ trong `evaluate.cjs`, telemetry người để chỉnh ε, playtest 3 núm (tha lỗi / rộng lựa chọn / telegraph).
7. (2026-11-25) Thuật toán tự sinh + đo độ khó đã chuyển vào repo game thật (`js/levelgen.js`, tab 🎲 Tự sinh trong `js/edit-tool.js`, selftest `tools/levelgen-selftest.cjs`); editor riêng đã cất ở `tools/levelgen/_shelved/editor/`. Chưa commit ở repo game. Còn: mẫu đường cong pacing trong `js/editor.js`, e2e tab Tự sinh vào kho test.
8. (2026-11-26) Đã có kịch bản dạy BR L1–L50 (`private/BLOCKREVEAL_LEVEL_TEACHING_SCENARIOS.md`), còn L51–L350. So sánh DyePop xong phần tranh (`private/DYEPOP_VS_CRYSTALFILL_PICTURE_STRUCTURE.md`). Block Reveal!: đã so tĩnh (mục 7). Còn: khi thread kia chốt luật (`private/blockreveal/code/mechanics/`) thì mô phỏng + bot để đo thua; thử R/K, meanRegion, pairs/K trong D̂; hoán tranh rộng hơn (tier easy/hard, ≥20 định nghĩa); kiểm luật DyePop với bản Unity. Đã thêm mục 8 (phân bổ màu × thứ tự hộp). Còn: thử hoán thứ tự xe trong cột trên Crystal Fill.

9. (2026-11-26) Game repo `~/Project/crystal-fill-sort-puzzle` (nhánh GD; còn 2 stash cũ `CREATE_BRANCH_AUTO_STASH`, `PULL_AUTO_STASH` — người dùng quyết xoá hay không): đã có Level Studio, tab Xếp xe tách cơ chế (D535), `fillText` (tắt câu i2), dim tutorial màn 1 (D536). Còn: (a) sửa bài kiểm cũ cho khớp dữ liệu mới, chưa làm vì chưa được yêu cầu: `autotest.js:1203` (màn 4 → bài `basic2` ở màn 3), `tut15` mục "Màn 1: sau mỗi nước…" (tutText xoá câu), kỳ vọng tranh màn 2 / 3 của `?autotest=1` và tests.html; (b) 3 cơ chế còn lại của tab Xếp xe: máy hút, kệ 2 tầng, khoá màu; (c) xác nhận "i2" = câu bước 2; (d) chưa commit: Paint của Studio, `edits-data.js`, `level-pack.js`, `pictures.js`, `studio-project/project.json`.
10. (2026-11-26, ĐANG CHỜ sau compact) Đục IPA Block Reveal! (`com.bbl.fillcolorblocks-1.4.5-Decrypted.ipa` trong `~/Desktop/DataHDD/ModGame/CrystalFill/REF/`) để tìm RULE thuật toán tạo độ khó / sequence của bộ level. ĐÃ có dump và công cụ, không giải nén lại: `tools/blockreveal-rea/README.md` (quy trình, venv `/tmp/rea_venv` còn), `report/README.md` (workbook 31 sheet), `private/blockreveal/{analysis,work,extract}` (`levels_main.json`, `levels_metrics_main.csv`, chuỗi Main 350 + Loop 280, nhãn Difficulty 0/1/2, SO config). Gợi ý: đọc mục 7 `private/DYEPOP_VS_CRYSTALFILL_PICTURE_STRUCTURE.md` + `BLOCKREVEAL_LEVEL_TEACHING_SCENARIOS.md` (các nhãn [SỐ]/[SUY]/[?]) trước. Cụm "sequence các lựa chọn ở dưới" trong yêu cầu chưa rõ nghĩa — hỏi lại người dùng hoặc đọc tin nhắn gốc.

11. (2026-11-26) Số cơ chế đặt tay từng màn đã có (tab 🎲 Tự sinh › "🔧 Đặt số cơ chế"; PROGRESS mục cùng ngày). Còn: (a) kiểm trong trình duyệt thật + autotest cho tính năng; (b) xích nhiều + kệ trên 4 cột đôi khi thiếu khi sinh live (qua LevelGen thì đủ); (c) màn KHÔNG đặt số vẫn có thể lệch chướng ngại giữa ứng viên và bản Apply (hạt khác nhau); (d) gói LEVEL_PACK 1–100 là bản bake sẵn, cần re-bake để hưởng smooth + giấu "?"; (e) `seqquality.cjs` chạy rồi (`lab/seq/out/sq_*.txt`) nhưng chưa tổng hợp; (f) `dominance.cjs` lỗi `color%` luôn 0. Thread IPA (mục 10) đang để dành, người dùng bảo phân tích sau. Chưa commit ở repo game.

12. (2026-11-27) Luật tranh → máy sinh màn: `private/PICTURE_RULES_FOR_LEVELGEN.md`, mã `tools/levelgen/lab/pic/`. Đã dựng bộ 120 màn bằng tranh theo luật (có chủ thể nhận ra được) + `LevelGen`: 120/120 hợp lệ, ≈ 94% (108–118/120, 5 lần đo độc lập) vào dải khi đo lại bằng ván mới, và 120/120 sinh + áp dụng + chơi được trên editor thật (`editor-batch.cjs`, `out/editor-batch.jsonl`) (`out/levelset-final.json`, `levelset-final-pictures.js`, `levelset-final-contact.png`; chạy lại: `make-levelset.cjs` → `levelset-merge.cjs` → `levelset-verify.cjs`, qua `run-exp.sh`). Còn: (a) người dùng quyết định CHƯA tích hợp (2026-11-27): bộ tranh + bố cục chỉ nằm ở `lab/pic/out/`, đã thử đủ 120 màn trên editor thật ở bản sao /tmp; khi người dùng duyệt ảnh ghép thì mới hỏi lại cách đưa vào (thêm file mới `js/gen-pictures.js` hoặc nạp vào Studio project); (b) chưa có người chơi thật — mọi "độ khó" là thang bot; (c) tranh mẫu còn đơn giản (6 mẫu), thử với tranh họa sĩ + tranh BR thu nhỏ; (d) ngưỡng K, R chưa tách theo số cột / cơ chế; (e) màn giới thiệu (≤ ~7) editor dùng đường sinh có sẵn, không qua máy sinh; (f) editor-test hết giờ khi máy tải cao hoặc máy sinh báo lỗi (ERRORS #29).

13. (2026-11-27) Tăng màu + chia mảng to cho bộ tranh Desktop/CrystalFill_Pictures: `tools/picture-refine/` → `~/Desktop/CrystalFill_Pictures_v2/` (chưa đưa vào game; người dùng duyệt `_review/` trước). Còn: (a) người dùng chưa chọn X (đang dùng 48; có bảng 32/64); (b) lề nền game tự thêm (~22% tranh) chưa được chia; (c) màn ≤ 50 mất một phần màu do luật gộp màu của game; (d) sau khi duyệt: nạp vào Studio / `pictures.js` rồi sinh lại bố cục; (e) ĐÃ đo (`lab/pic/pics-compare.cjs`): xử lý mạnh đồng đều làm hard quá khó, nên v2 dùng cấu hình THEO BẬC (hard/super X96 +2 màu); còn: đo bằng cấu hình Chuẩn cho hard/super, mở rộng mẫu > 58 màn, thử X cho `normal` lớn hơn nếu người dùng thấy quá dày đường kẻ.

14. (2026-11-27) Bố cục xe > tranh về độ khó (mục 6 của `private/PICTURE_RULES_FOR_LEVELGEN.md`). Việc tiếp: (a) đưa `first2Late` / `frontOpenFrac` vào hàm mục tiêu leo đồi của `LevelGen`, kiểm bằng `lab/pic/cf-order.cjs`; (b) ĐÃ so lại (mục 6.6): cố định thứ tự thì tranh ảnh hưởng mạnh (K, lateShare, deepShare, top1); can thiệp trực tiếp lateShare ĐÃ làm (6.7: hiệu ứng nhân quả chỉ khi thứ tự xe không bám độ sâu); (c) `Rules.solve` sai với layout đã hoán — dùng bot giỏi; (d) tách "khó công bằng" (giỏi qua được) khỏi "khó vô vọng" khi đặt đích.

## Quy ước làm việc
- Sau MỖI bước: cập nhật `PROGRESS.md` + ghi lỗi/mâu thuẫn vào `ERRORS.md` (study case).
- Chỉ commit khi người dùng yêu cầu. Trả lời người dùng bằng tiếng Việt.
- Phần nội bộ (so sánh với game công ty, KPI) vào `private/` (gitignore), không vào `docs/`.
- "Lưu tiến trình" = `tools/save-progress.sh` (nhắc cập nhật WORKLOG/HANDOFF rồi làm mới chỉ mục SSOT `~/Project/game-design-ssot/crystal-fill/`).
