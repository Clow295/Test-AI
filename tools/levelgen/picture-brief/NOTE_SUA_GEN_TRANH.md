# #sửa gen tranh — note bàn giao (17/12/2026, GD: "tạm ổn", lưu lại để khi nào làm tiếp sẽ lôi ra)

Đọc cùng: `RULES_GEN_TRANH.md` (mọi rule GD + ai thực thi), `README.md` (công cụ), memory `feedback-picture-gen-rules`, `crystalfill-picture-brief-pack`. WorkAI: GBR2-856 (In Progress).

## Trạng thái
- **Đã commit, đã sync pack sang repo game, CHƯA push (17/12):** repo crystalfill `9e00e01` + `adc224e` (picture-brief: --seed, balance / deepen, khung vuông ≤ 42×42, palette game, đổi màu chủ thể có so sánh, gen thật làm trọng tài, RULES / NOTE); repo game `afa7fdb` + `9a7cb21` (Studio nhiều phương án, ghi chú khung chữ nhật, tab 🗺 Gán màn: kiểm + gợi ý + áp dụng sửa màu gần nhau `lib/color-near.mjs`, `test/color-near.test.mjs`).
- Studio 8130 CHƯA restart (cần restart mới thấy tính năng mới). Repo game còn file của luồng khác chưa đụng: `tools/studio/public/tab-images.js`, `tools/studio/args`.
- Chạy lại kiểm thử: `bash tests/selftest.sh` (57 PASS) + `node --test tools/studio/test/color-near.test.mjs` (3 PASS) + `node --test tools/studio/test/picture-batch.test.mjs`.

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
