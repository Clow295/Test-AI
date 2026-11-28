# economy-sheet — 2 sheet "Hệ thống monet" + "Giả định economy" của Crystal Fill

Làm theo sheet `Hệ thống monet hiện tại` của `FairShot_Economy_Monetization.xlsx`: quy đổi mọi nguồn vào/ra (Gold = coin của game, booster, tim ∞, gói IAP, Daily, Collection) về Gold và phút chơi. Tab `Giả định economy` (theo `Giả định economy theo từng kịch`): Gold nhận sau mỗi màn theo curve pacing 100 màn, 3 kịch bản (config cũ 40/40/40, hiện tại 40/60/100, hiện tại + AD x3).

- `data.py` — nạp số liệu (không gõ tay): `private/economy/cf_config_latest.json` (CONFIG của repo game thật `~/Project/crystal-fill-sort-puzzle/js/config.js`) + CF-X xlsx (số màn mỗi tier, thời lượng ước, tỉ lệ thua ước).
- `xl.py`, `consts.py`, `blocks_a.py` (mục 1–3), `blocks_b.py` (mục 4–7), `blocks_c.py` (tab Giả định), `build_economy_sheet.py` — dựng sheet bằng công thức sống.
- Làm mới config: `node --permission --allow-fs-read=<config.js> --allow-fs-read=tools/game-compare/cf_config.js tools/game-compare/cf_config.js <config.js> > private/economy/cf_config_latest.json`
- Dựng: `/tmp/rea_venv/bin/python -I tools/economy-sheet/build_economy_sheet.py private/economy/CrystalFill_Economy_Monetization.xlsx`
- Tính lại giá trị đệm (để xem được ở trình xem không tự tính): `soffice --headless --calc --convert-to xlsx:"Calc MS Excel 2007 XML" --outdir <thư mục mới> <file>` rồi chép đè.
- Đầu ra nằm trong `private/` (gitignore) vì là config nội bộ.

## Ô GIẢ ĐỊNH (nền đỏ nhạt) — chưa có số đo CF
- WinRate = 1 − 18,4 % (0,75 × bot ẩu của CF-X, đo ở L15 rồi ngoại suy) → quyết định giá trị ∞ tim (109,6 Coin/phút); xem bảng độ nhạy.
- Time/level (cột D tab Giả định, kéo vào Avg Timeplay) = công thức CF-X `(xe + lần cất) × 2,4 s + 6 s`, không phải số đo.
- Session model (20 phút × 1,75 phiên) mượn từ FairShot; tỉ giá VND mượn từ cache của file FairShot.
