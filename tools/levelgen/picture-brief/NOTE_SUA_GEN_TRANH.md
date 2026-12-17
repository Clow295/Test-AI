# #sửa gen tranh — note bàn giao (17/12/2026, GD: "tạm ổn", lưu lại để khi nào làm tiếp sẽ lôi ra)

Đọc cùng: `RULES_GEN_TRANH.md` (mọi rule GD + ai thực thi), `README.md` (công cụ), memory `feedback-picture-gen-rules`, `crystalfill-picture-brief-pack`. WorkAI: GBR2-856 (In Progress).

## Trạng thái
- **Đã commit (chưa push):** repo crystalfill `9e00e01` (picture-brief: bản khởi tạo `--seed`, nhiều phương án, balance_bg, picture_simplify, cảnh báo colourSpread / sameLayerDup / bigDeep); repo game `afa7fdb` (Studio nhiều phương án + bộ picture-brief đã sync).
- **CHƯA commit / CHƯA sync (repo crystalfill, `tools/levelgen/picture-brief/`):** `picture_gen.cjs`, `picture_layers.py` (deepen_bg, game_colours, outpaint `subj_cap`/`big`, spread khung, tông cap), `picture-spec.json` (bigFrame, maxSquare, ngưỡng 17/12), `BRIEF*.md`/template, `README.md`, `tests/selftest.sh` (57 PASS), file mới `RULES_GEN_TRANH.md`, `game-palette.json`, `picture_compare.py`, `NOTE_SUA_GEN_TRANH.md`.
- **CHƯA commit (repo game `tools/studio/`):** `lib/picture-batch.mjs` + `public/tab-picture-batch.js` (ghi chú khung chữ nhật trên thẻ + khi thêm vào kho ảnh); tab 🗺 Gán màn: `server.mjs` (+ `GET /api/pictures/:n/color-near`, `POST …/color-near/fix`), `public/tab-levels.js` (khối "Màu gần nhau" + 💡 Gợi ý + ✔ Áp dụng), `lib/color-near.mjs`, `test/color-near.test.mjs` (3 test PASS). Muốn sync bộ pack sang game: `bash sync-to-game.sh`. Studio 8130 chưa restart (cần restart để thấy tính năng mới). Không stage `tools/studio/args` và ~200 file khác.

## Kết quả đo gần nhất (tranh GD 980 / 979 / 978 / 974, mức Khó)
- Chạy thật `--verify-gen`: cả 4 qua cổng gen (D★ 0,85–0,94; 318–371 s); 980 + 974 chỉ bản khởi tạo (0 token); 979 tự chuyển khung chữ nhật 38×46 (ghi chú); 978 qua 2 vòng agent. 16 tranh seed-only: 7 ĐẠT / 6 CHẤP NHẬN / 3 KHÔNG ĐẠT.
- Ảnh so sánh: `/tmp/s12/real4.png` (có thể đã mất; chạy lại: `node picture_gen.cjs --jobs jobs.json --out OUT --backend api --verify-gen`, `PICTURE_GEN_BASE_URL=http://192.168.10.29:40741`).

## Việc còn mở khi làm tiếp
1. **Nền sặc:** palette game (26 màu bão hoà) làm vài nền quá rực (326, 476, 177). Thử giới hạn độ bão hoà / ưu tiên màu cùng họ với nền.
2. **Mảng to cất sâu mới là một phần:** `deepen_bg` chỉ nâng `bigDeep` ~5→6/12; chưa tự bọc mảng to bằng 1–2 lớp mảng to; cân nhắc thêm màu tông mới cho dải.
3. **Bản sửa màu bị loại:** lv-251, lv978 (rule màu kế thừa) bản khởi tạo giữ lỗi vì phần so sánh nhanh loại bản sửa; xem ngưỡng `art` (50) và điều kiện `mustFail`.
4. **Vật lạ do agent thêm** (mảng cam 974, olive 979): nếu còn gặp, hạn chế agent chỉ đổi màu / chèn dải, bắt đo trước–sau từng chi tiết.
5. **Khung chữ nhật** mới chỉ hiện ghi chú ở thẻ + toast; chưa có chỗ ghi trong tab Gán màn / khi gán vào level (cần xếp lại layout).
6. **Ngưỡng 17/12 mới dò trên 16 tranh** (spreadTopMax 0,22; dupLayerMax 0,5; bigL0Max 0,35; bigMeanMin 0,35; khung 1.764 ô): cần mẫu lớn hơn.
7. Tab Gán màn: nút sửa màu hiện đổi cả 5 màu cho 1 cặp vi phạm (fixPalette) — có thể thêm lựa chọn "đổi tối thiểu" / khoá màu viền.
8. BRIEF.md system prompt ~31 KB (tăng chi phí mỗi lượt agent): cân nhắc rút gọn.
