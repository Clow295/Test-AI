# economy-sheet — 2 sheet "Hệ thống monet" + "Giả định economy" của Crystal Fill

Làm theo sheet `Hệ thống monet hiện tại` của `FairShot_Economy_Monetization.xlsx`: quy đổi mọi nguồn vào/ra (Gold = coin của game, booster, tim ∞, gói IAP, Daily, Collection) về Gold và phút chơi. Tab `Giả định economy` (theo `Giả định economy theo từng kịch`): Gold nhận sau mỗi màn theo curve pacing 100 màn, 3 kịch bản (config cũ 40/40/40, hiện tại 40/60/100, hiện tại + xem AD x`winAd.mult` từ màn `winAd.from`).

- Tab `Giả định economy` còn kịch bản ĐỀ XUẤT (cột O–S, ô nhập vàng O3:S3 = Normal / Hard / Super Hard / Gold khởi đầu; tổng hợp theo mốc ở cột U–AC). Hiện là 20 / 60 / 100 và 600 (chủ dự án chốt tạm 2026-11-28, chưa áp vào game); số nhập tay nằm trong `PROPOSAL` của `blocks_c.py`, không phải config game.
- `data.py` — nạp số liệu (không gõ tay), cả hai nguồn đều lấy từ repo game thật `~/Project/crystal-fill-sort-puzzle`:
  - `private/economy/cf_config_latest.json` = CONFIG của `js/config.js`;
  - `private/economy/cf_level_data_latest.json` = dữ liệu từng màn do chính logic game tính (`BR.Difficulty.tierOf`, số xe, lần cất của lời giải, tỉ lệ thua của bot) — file `level-data.json` của `tools/export-level-design-vi.py`. (Thay cho CF-X xlsx cũ: CF-X sinh trước các commit "Update level" nên lệch tier 28/100 màn.)
- `xl.py`, `consts.py`, `blocks_a.py` (mục 1–3), `blocks_b.py` (mục 4–7), `blocks_c.py` (tab Giả định), `build_economy_sheet.py` — dựng sheet bằng công thức sống. Script dựng dừng nếu hai file dữ liệu khác phiên bản game hoặc số màn ≠ `levelLoop.end` (100).
- Venv (mất sau khi khởi động lại máy): `uv venv /tmp/rea_venv && uv pip install --offline --python /tmp/rea_venv/bin/python openpyxl`.
- Làm mới config: `node --permission --allow-fs-read=<config.js> --allow-fs-read=tools/game-compare/cf_config.js tools/game-compare/cf_config.js <config.js> > private/economy/cf_config_latest.json`
- Làm mới dữ liệu màn (~5 phút, 1000 ván bot / màn): `/tmp/rea_venv/bin/python -I tools/export-level-design-vi.py --to 100 --sims 1000 --out /tmp/cf_lv/x.xlsx`, rồi `cp /tmp/cf_lv/level-data.json private/economy/cf_level_data_latest.json`. Lưu ý: từ config 0.9.182 (xoá `abInter`) bước ghi workbook của công cụ này lỗi `KeyError: 'abInter'` — phần Node đã ghi xong `level-data.json` trước đó nên vẫn dùng được; `--out` để ngoài `report/` kẻo đè báo cáo.
- Dựng: `/tmp/rea_venv/bin/python -I tools/economy-sheet/build_economy_sheet.py private/economy/CrystalFill_Economy_Monetization.xlsx`
- Tính lại giá trị đệm (để xem được ở trình xem không tự tính): `soffice --headless --calc --convert-to xlsx:"Calc MS Excel 2007 XML" --outdir <thư mục mới> <file>` rồi chép đè.
- Đầu ra nằm trong `private/` (gitignore) vì là config nội bộ.

## Ô GIẢ ĐỊNH (nền đỏ nhạt) — chưa có số đo CF
- WinRate = 1 − 0,75 × tỉ lệ thua của bot ẩu (hệ số 0,75 chỉ đo ở L15 rồi ngoại suy) → quyết định giá trị ∞ tim; xem bảng độ nhạy. Đổi khi level đổi (0.9.182: 78,7 %).
- Time/level (cột D tab Giả định, kéo vào Avg Timeplay) = `(xe + lần cất) × 2,4 s + 6 s`, không phải số đo.
- Session model (20 phút × 1,75 phiên) mượn từ FairShot; tỉ giá VND mượn từ cache của file FairShot.

## Điểm dễ lệch khi game đổi (kiểm 2026-11-28, config 0.9.182)
- Nút xem AD ở bảng thắng: `winAd { from: 4, mult: 2 }` (trước đó bản dump cũ không có `winAd`, nhân x3 từ màn 3). Màn 1–2 tự nhận (`winAuto.upTo`), màn 3 chỉ CLAIM.
- Hồi sinh: mọi lần 900 (`revive.cost` = `continueCost`), tối đa 2 lần / màn, lần chết thật đầu miễn phí; không còn nắp ô 5 (`adSlot.count` 0).
- `daily.on = 0` (Daily tắt mặc định), `abInter` đã xoá, Magnet chỉ bán gói x3 (`boosterShopOnly`).
- Tier Hard / Super Hard lấy từ `BR.Difficulty.tierOf` (79 / 12 / 9 màn Normal / Hard / Super Hard), không phải từ cột Difficulty của CF-X.
