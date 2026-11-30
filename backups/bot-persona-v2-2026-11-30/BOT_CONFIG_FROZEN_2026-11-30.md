# Cấu hình bot Crystal Fill — chốt tạm 2026-11-30

**Trạng thái: CHỐT TẠM.** Người dùng xác nhận giữ cấu hình bot hiện tại. Mốc `bot-persona-v2-2026-11-30` đóng băng 16 persona P01–P16 và bot tham chiếu P00, harness schema v2 đã sửa timing `actions`. Không thay tham số runtime ở lượt lưu này.

Nguồn cấu hình: `tools/levelgen/lab/persona/personas.json`. Bản nguyên trạng và bản đã gộp defaults được lưu trong backup; mọi thay đổi sau mốc này là phiên bản mới, không ghi đè backup đã chốt.

## Phạm vi chốt

| Thiết lập | Giá trị đã dùng |
|---|---|
| Game được đo | 0.9.182; dữ liệu lịch sử theo fingerprint |
| Màn | L1–100 |
| Ô mở | 5 (`slotCount` dữ liệu = 4) |
| Journey | 60 bot/persona; seed 1; 17 persona gồm P00 |
| Pure difficulty | 200 lượt/mode/màn; smart, casual, ε=.75, ε=.05 |
| Độ nhạy ads | `aScale=1` |
| Bấm bảng thắng | sau 3 giây [GT]; coin flight CLAIM = 0,6 giây [GT] |
| Loop / override | tắt / không override config hoặc ads |
| Purchase, No Ads, paid offer | tắt trong mô phỏng |
| Timing attempt | `actions × 2.4 × t + 6` giây [GT] |

`actions` là số input bot thành công, không tính sweep tự động; `moves` vẫn là nước luật có sweep. `moveTol` dùng actions. ε là xác suất chọn bot casual mỗi action, cộng slip/ảnh hưởng cảm xúc; **không đồng nhất** với hệ số `0,75 × thua bot casual` trong GDD. `_doc` của JSON gốc còn nhãn v1 và câu hiệu chỉnh cũ; giữ nguyên để backup khớp byte, cách hiểu đúng theo tài liệu này và README harness v2.

## Danh mục và tham số nổi bật

Các giá trị không ghi ở từng persona kế thừa defaults ở phần sau. Xác suất là tham số nền, có thể bị điều chỉnh bởi trạng thái cảm xúc trong harness.

| ID | Hành vi | ε | Slip | Explore | moveTol | pWinAd | pReviveAd | Ngưỡng revive | Màn/phiên |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| P00_ref | Tham chiếu: người trung bình (ε=0,75), không cảm xúc | 0.75 | 0 | 0 | 60 | 0 | 0 | 0 | 8 |
| P01_newbie | Người mới lạ lẫm (FTUE) | 0.9 | 0.1 | 0 | 60 | 0.2 | 0.3 | 0 | 4 |
| P02_casual | Casual thư giãn | 0.7 | 0.05 | 0 | 40 | 0.5 | 0.3 | 0 | 6 |
| P03_impatient | Không kiên nhẫn | 0.85 | 0.1 | 0 | 25 | 0.3 | 0.5 | 0 | 8 |
| P04_purist | Cao thủ / Spike | 0.05 | 0.01 | 0 | 200 | 0.3 | 0 | 0 | 6 |
| P05_grinder | Cày dài / hardcore | 0.3 | 0.02 | 0 | 60 | 0.7 | 0.5 | 0 | 15 |
| P06_explorer | Tò mò thử nhiều kiểu | 0.6 | 0.05 | 0.35 | 60 | 0.5 | 0.4 | 0 | 8 |
| P07_tilt | Dễ bực / tilt | 0.6 | 0.08 | 0 | 60 | 0.3 | 0.6 | 0 | 8 |
| P08_stubborn | Cứng đầu, không nhìn gợi ý | 0.5 | 0.03 | 0 | 60 | 0.2 | 0 | 0 | 8 |
| P09_hoarder | Cày chay, không tiêu tài nguyên | 0.55 | 0.03 | 0 | 60 | 0.95 | 0 | 0 | 10 |
| P10_adfarmer | Xem quảng cáo nhiều | 0.65 | 0.03 | 0 | 60 | 0.95 | 0.9 | 0 | 12 |
| P11_adaverse | Ghét quảng cáo | 0.65 | 0.03 | 0 | 60 | 0 | 0 | 0 | 8 |
| P12_nearmiss | Suýt thắng mới chi | 0.65 | 0.03 | 0 | 60 | 0.5 | 0.8 | 0.9 | 8 |
| P13_spender | Chi tiền (dolphin/whale) | 0.55 | 0.03 | 0 | 60 | 0.2 | 0.2 | 0 | 10 |
| P14_interrupted | Bị ngắt quãng | 0.6 | 0.05 | 0 | 60 | 0.4 | 0.4 | 0 | 6 |
| P15_returner | Quay lại sau thời gian nghỉ | 0.55 | 0.04 | 0 | 60 | 0.4 | 0.4 | 0 | 6 |
| P16_collector | Sưu tầm tranh | 0.55 | 0.03 | 0 | 60 | 0.5 | 0.4 | 0 | 9 |

Các knob `pBuyNoAds`, `pOffer`, `pStarter`, `buyBoostCoins` có thể tồn tại trong JSON nhưng purchase/booster chưa được thực thi. P13 chỉ thể hiện xu hướng dùng xu hồi sinh từ số dư mô phỏng, chưa phải bot mua IAP thật. P00 không churn nhưng journey vẫn có hồi sinh miễn phí; dùng báo cáo pure riêng khi đánh giá không cứu trợ. P12 giới hạn revive trả phí/QC ở ≥90% tiến độ, có ngoại lệ hồi sinh miễn phí đầu tiên.

## Toàn bộ defaults và overrides đã chốt

JSON sau giữ nguyên tham số đầu vào; `personas-effective.json` trong backup ghi đầy đủ tham số sau kế thừa cho từng bot.

```json
{
  "_doc": "Bộ tham số persona bot v1 [GT] — xem docs/PLAYER_BEHAVIOR_BOT_PERSONAS.md. Mọi số là giả thuyết khởi điểm, chưa hiệu chỉnh bằng người thật. ε hiệu chỉnh theo DIFFICULTY_FORMULA: người thật thua ≈ 0,75 × bot ẩu ⇒ người \"trung bình\" ε≈0,75; cao thủ ε≈0,05.",
  "_defaults": {
    "eps": 0.2,
    "slip": 0.03,
    "epsF": 0,
    "explore": 0,
    "t": 1.0,
    "moveTol": 60,
    "secTol": 240,
    "gF": 0.16,
    "gB": 0.0,
    "bStruct": 0.0,
    "gT": 0.0,
    "Fs": 0.65,
    "Bs": 0.6,
    "Ts": 0.5,
    "As": 0.6,
    "wF": 1.0,
    "wB": 1.0,
    "wT": 1.0,
    "wA": 1.0,
    "hb": 0.0015,
    "hmax": 0.5,
    "pWinAd": 0.5,
    "pReviveAd": 0.4,
    "pHeartAd": 0.5,
    "reviveCoin": 0,
    "reviveMinProgress": 0,
    "hoard": 0,
    "buyBoostCoins": 0,
    "pBuyNoAds": 0,
    "gA": 1.0,
    "waitTol": 0.6,
    "levelsPerSession": 8,
    "leave0": 0.01,
    "epsEnd": null,
    "learnLevels": 0,
    "sticky": 0,
    "pOffer": 0,
    "pStarter": 0,
    "interruptP": 0,
    "gapDays": 0,
    "leaveGap": 0,
    "rustEps": 0,
    "collector": 0,
    "gRepeat": 0.07
  },
  "personas": {
    "P00_ref": {
      "name": "Tham chiếu: người trung bình (ε=0,75), không cảm xúc",
      "eps": 0.75,
      "slip": 0,
      "gF": 0,
      "hb": 0,
      "hmax": 0,
      "pWinAd": 0,
      "pReviveAd": 0,
      "pHeartAd": 0,
      "waitTol": 1,
      "leave0": 0,
      "noChurn": true
    },
    "P02_casual": {
      "name": "Casual thư giãn",
      "eps": 0.7,
      "slip": 0.05,
      "t": 1.5,
      "moveTol": 40,
      "pWinAd": 0.5,
      "pReviveAd": 0.3,
      "Fs": 0.6,
      "Bs": 0.6,
      "As": 0.6,
      "levelsPerSession": 6,
      "leave0": 0.01
    },
    "P03_impatient": {
      "name": "Không kiên nhẫn",
      "eps": 0.85,
      "slip": 0.1,
      "t": 0.4,
      "moveTol": 25,
      "secTol": 90,
      "gB": 0.16,
      "Fs": 0.5,
      "Bs": 0.45,
      "As": 0.4,
      "pWinAd": 0.3,
      "pReviveAd": 0.5,
      "pHeartAd": 0.3,
      "levelsPerSession": 8,
      "waitTol": 0.35,
      "leave0": 0.02
    },
    "P04_purist": {
      "name": "Cao thủ / Spike",
      "eps": 0.05,
      "slip": 0.01,
      "t": 3.0,
      "moveTol": 200,
      "gT": 0.06,
      "Ts": 0.45,
      "Fs": 0.8,
      "pWinAd": 0.3,
      "pReviveAd": 0,
      "pHeartAd": 0.2,
      "levelsPerSession": 6,
      "waitTol": 0.8,
      "leave0": 0.005
    },
    "P06_explorer": {
      "name": "Tò mò thử nhiều kiểu",
      "eps": 0.6,
      "slip": 0.05,
      "explore": 0.35,
      "t": 1.8,
      "bStruct": 0.007,
      "Bs": 0.5,
      "Fs": 0.65,
      "pWinAd": 0.5,
      "pReviveAd": 0.4,
      "levelsPerSession": 8,
      "leave0": 0.01
    },
    "P07_tilt": {
      "name": "Dễ bực / tilt",
      "eps": 0.6,
      "slip": 0.08,
      "epsF": 0.3,
      "t": 0.6,
      "gF": 0.22,
      "Fs": 0.55,
      "pWinAd": 0.3,
      "pReviveAd": 0.6,
      "pHeartAd": 0.3,
      "levelsPerSession": 8,
      "waitTol": 0.3,
      "leave0": 0.02
    },
    "P09_hoarder": {
      "name": "Cày chay, không tiêu tài nguyên",
      "eps": 0.55,
      "slip": 0.03,
      "t": 1.5,
      "Fs": 0.75,
      "pWinAd": 0.95,
      "pReviveAd": 0,
      "pHeartAd": 0.8,
      "reviveCoin": 0,
      "hoard": 3000,
      "levelsPerSession": 10,
      "waitTol": 0.85,
      "leave0": 0.007
    },
    "P10_adfarmer": {
      "name": "Xem quảng cáo nhiều",
      "eps": 0.65,
      "slip": 0.03,
      "pWinAd": 0.95,
      "pReviveAd": 0.9,
      "pHeartAd": 0.9,
      "As": 0.7,
      "levelsPerSession": 12,
      "leave0": 0.007
    },
    "P11_adaverse": {
      "name": "Ghét quảng cáo",
      "eps": 0.65,
      "slip": 0.03,
      "pWinAd": 0,
      "pReviveAd": 0,
      "pHeartAd": 0,
      "As": 0.4,
      "gA": 1.5,
      "pBuyNoAds": 0.3,
      "levelsPerSession": 8,
      "waitTol": 0.5,
      "leave0": 0.015
    },
    "P12_nearmiss": {
      "name": "Suýt thắng mới chi",
      "eps": 0.65,
      "slip": 0.03,
      "reviveMinProgress": 0.9,
      "pReviveAd": 0.8,
      "reviveCoin": 0.5,
      "pWinAd": 0.5,
      "Fs": 0.6,
      "levelsPerSession": 8,
      "leave0": 0.01
    },
    "P01_newbie": {
      "name": "Người mới lạ lẫm (FTUE)",
      "eps": 0.9,
      "epsEnd": 0.7,
      "learnLevels": 10,
      "slip": 0.1,
      "t": 2.0,
      "Fs": 0.4,
      "Bs": 0.5,
      "As": 0.4,
      "gF": 0.25,
      "pWinAd": 0.2,
      "pReviveAd": 0.3,
      "pHeartAd": 0.2,
      "levelsPerSession": 4,
      "leave0": 0.03,
      "waitTol": 0.3
    },
    "P05_grinder": {
      "name": "Cày dài / hardcore",
      "eps": 0.3,
      "slip": 0.02,
      "t": 0.9,
      "bStruct": 0.006,
      "Bs": 0.55,
      "Fs": 0.8,
      "pWinAd": 0.7,
      "pReviveAd": 0.5,
      "pHeartAd": 0.7,
      "reviveCoin": 0.3,
      "levelsPerSession": 15,
      "leave0": 0.004,
      "waitTol": 0.8
    },
    "P08_stubborn": {
      "name": "Cứng đầu, không nhìn gợi ý",
      "eps": 0.5,
      "slip": 0.03,
      "sticky": 0.7,
      "gF": 0.2,
      "Fs": 0.7,
      "pWinAd": 0.2,
      "pReviveAd": 0,
      "pHeartAd": 0.1,
      "levelsPerSession": 8,
      "leave0": 0.01,
      "waitTol": 0.7
    },
    "P13_spender": {
      "name": "Chi tiền (dolphin/whale)",
      "eps": 0.55,
      "slip": 0.03,
      "reviveCoin": 0.9,
      "pReviveAd": 0.2,
      "pOffer": 0.5,
      "pStarter": 0.6,
      "pWinAd": 0.2,
      "As": 0.5,
      "gA": 1.2,
      "levelsPerSession": 10,
      "leave0": 0.006
    },
    "P14_interrupted": {
      "name": "Bị ngắt quãng",
      "eps": 0.6,
      "slip": 0.05,
      "interruptP": 0.12,
      "pWinAd": 0.4,
      "levelsPerSession": 6,
      "leave0": 0.012
    },
    "P15_returner": {
      "name": "Quay lại sau thời gian nghỉ",
      "eps": 0.55,
      "slip": 0.04,
      "gapDays": 4,
      "leaveGap": 0.035,
      "rustEps": 0.15,
      "t": 1.6,
      "levelsPerSession": 6,
      "leave0": 0.012,
      "pWinAd": 0.4
    },
    "P16_collector": {
      "name": "Sưu tầm tranh",
      "eps": 0.55,
      "slip": 0.03,
      "t": 2.2,
      "collector": 1,
      "bStruct": 0.004,
      "Bs": 0.5,
      "pWinAd": 0.5,
      "levelsPerSession": 9,
      "leave0": 0.008
    }
  }
}
```

## Bằng chứng và giới hạn

- 11 nhóm regression PASS; kiểm độc lập lifecycle Game thật 300 trial theo biên bản review. Bộ parity regression dùng chung helper nên không tự chứng minh helper độc lập.
- Journey đã chạy 63.425 attempt; 4.279 OOS = 2.380 terminal fail + 1.899 revive; guard/noMove/errors được kiểm = 0.
- Pure đã chạy 80.000 lượt hợp lệ; dùng sàng lọc theo thang bot, không coi là tỷ lệ thua người thật. Chưa có telemetry thật hiệu chỉnh tham số timing/cảm xúc/churn.
- Tutorial forced actions/holdsAuto, booster/purchase chưa mô hình; P14 chỉ ngắt sau attempt. Không dùng số mô phỏng làm dự báo doanh thu hoặc retention.
- Fingerprint journey đã nghiệm thu: `6308e69f9e5d5a00f46efa8a97469df45f57ce8e7bc968e26554af4e7293d497`. Fingerprint pure là snapshot lịch sử trước sửa timing; không sửa hash hồi tố.

## Backup và khôi phục

Backup giữ cấu trúc đường dẫn workspace: mã harness, ba dependency playtest, tham số gốc/đã resolve, run config, báo cáo + JSON journey hiện hành, pure/resume và validation. `manifest.json` ghi SHA256 từng file. Game source, SDK, thông tin đăng nhập không được chép vào gói; chỉ có đường dẫn/hash lịch sử. Muốn tái lập toàn bộ cần đúng snapshot repo game theo fingerprint; lấy game hiện tại không đảm bảo lặp đúng số lịch sử.

Giải nén gói vào **thư mục riêng**, kiểm manifest rồi đối chiếu trước khi khôi phục vào workspace. Khôi phục config dùng `tools/levelgen/lab/persona/personas.json` trong gói; hành vi tương ứng cần khôi phục cùng harness/dependencies. `personas-effective.json` là bản tra cứu, không thay file input runtime.

Chạy lại trên đúng snapshot game, xuất vào thư mục mới:

```bash
node tools/levelgen/lab/persona/regression-test.cjs
node tools/levelgen/lab/persona/persona-sim.cjs --root /path/to/matching-game-snapshot --levels 1-100 --runs 60 --seed 1 --aScale 1 --winActionSeconds 3 --out /tmp/persona-recheck/persona-sim.json
node tools/levelgen/lab/persona/report.cjs --dir /tmp/persona-recheck
```

Ngày chốt cấu hình không đồng nghĩa ngày dữ liệu được đo. Các sửa đổi game hiện tại không thuộc quyết định chốt bot này. Chưa commit/push/phát hành ở lượt backup.

Đối chiếu lúc backup: cấu hình persona hiện tại khớp toàn bộ params baseline. Số file nguồn khác/không còn so với fingerprint lịch sử: 1. Danh sách ở `manifest.json`; không tuyên bố game hiện tại là snapshot đã đo.
