# Crystal Fill — bộ playtest

Playtest tự động cho https://crystal-fill.pages.dev/ (v0.9.179, 1000 màn). Ba tầng, không cần cài gói nào ngoài `playwright-core` (cho tầng e2e).

| Tầng | Lệnh | Làm gì |
|---|---|---|
| fetch | `node fetch-game.cjs` | Tải `index.html` + 48 file JS của game về `.cache/site` |
| logic | `node logic.cjs --levels 1-1000 --sims 6` | Nạp logic game vào Node `vm`, sinh từng màn, kiểm bất biến layout, `Rules.solve`, chạy bot casual/smart/spam/parkAll/chaos/booster, kiểm tính tất định, đo độ khó. Chạy song song bằng worker threads. |
| cases | `node cases.cjs [--only a,b] [--verbose]` | 32 ca luật dựng tay (đổ vùng, chéo, mở hàng, xích, xe bí ẩn, kệ, băng, máy bắn, booster, thua/hồi sinh, nước sai…) |
| e2e | `node e2e.cjs [--only boot,play] [--levels 1,2,3] [--autotest]` | Chrome thật: kéo thả bằng chuột, bảng thắng/thua, booster, cài đặt, nav, lưu/khôi phục, ma trận cỡ màn hình, nạp mẫu màn, chạm bừa. `--autotest` chạy thêm `?autotest=1` có sẵn của game (chậm). |
| tất cả | `node run-all.cjs [--skip e2e]` | Chạy cả 4 rồi gộp `out/summary.md` |

## Kết quả
Trong `out/` (đã `.gitignore`): `logic-report.json`, `logic-summary.md`, `levels.csv` (số đo từng màn — đầu vào cho tool auto-gen level), `cases-report.json`, `e2e-report.json`, `e2e-summary.md`, `shots/*.png`.

## Ghi chú
- `playwright-core` được tìm theo thứ tự: `node_modules` → `$PLAYWRIGHT_CORE` → vài chỗ cài sẵn. Chrome: `$CHROME_PATH` hoặc `/usr/bin/google-chrome`. Headless dùng swiftshader.
- Test chạy trên bản đang chạy trên mạng; `--src dir` (logic) hoặc `--url` (e2e) trỏ tới bản khác.
- Màn > 100 được sinh lúc chạy bằng tìm kiếm có ngân sách thời gian nên có thể không tất định giữa các máy (đã gặp màn 201, 776).
