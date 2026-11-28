# game-compare — so sánh config Crystal Fill · Block Reveal! · DyePop!

- `cf_config.js` — nạp `CONFIG` của bản web đã tải (`tools/playtest/.cache/site/js/config.js`) trong sandbox `node --permission` (chỉ đọc), ghi `private/compare/cf_config.json`.
- `compare_data.py` — nạp dữ liệu 3 game (CF-X xlsx v0.9.180, CF-C config v0.9.179, BR dữ liệu giải mã, DP-X xlsx); không chép khoá SDK / app id.
- `build_compare.py <out.xlsx>` — dựng `private/compare/Config_Compare_3_Games_v1.xlsx` (12 sheet). Chạy: `/tmp/rea_venv/bin/python -I tools/game-compare/build_compare.py private/compare/Config_Compare_3_Games_v1.xlsx`
- Đầu ra nằm trong `private/` (gitignore) vì chứa config nội bộ của Crystal Fill.
- Lệch phiên bản: CF-X mới hơn CF-C; khi mâu thuẫn dùng CF-X (xem sheet "Sources & Caveats").
