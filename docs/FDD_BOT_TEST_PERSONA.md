# FDD — Bot test theo persona (Crystal Fill)

Ngày 2026-11-30 · Trạng thái: **chốt tạm** (mốc `bot-persona-v2-2026-11-30`) · Game đo: 0.9.182, L1–100, **5 ô mở** · Dữ liệu đo ngày 2026-11-28/29.

**Nhãn.** **[SỐ]** đọc từ mã, báo cáo hoặc tính lại từ file kết quả · **[LT]** lý thuyết từ notebook GD assistant · **[GT]** giả thuyết, chưa hiệu chỉnh bằng người thật.

**Nguồn chuẩn (doc này chỉ tóm tắt, không chép lại):**
- Cấu hình đầy đủ + cách khôi phục: [BOT_CONFIG_FROZEN_2026-11-30.md](BOT_CONFIG_FROZEN_2026-11-30.md).
- Danh mục hành vi, cơ sở lý thuyết: [PLAYER_BEHAVIOR_BOT_PERSONAS.md](PLAYER_BEHAVIOR_BOT_PERSONAS.md).
- Báo cáo đo: [PERSONA_SIM_v2.md](../report/persona/v2/actions/PERSONA_SIM_v2.md), [pure-difficulty.md](../report/persona/v2/pure-difficulty.md).
- Mã harness: `tools/levelgen/lab/persona/` (README cùng thư mục). Đích độ khó: [GDD_CRYSTAL_FILL.md](GDD_CRYSTAL_FILL.md) §8.5.

---

## 0. Tóm tắt

| | |
|---|---|
| **Là gì** | Bộ bot mô phỏng người chơi (17 hồ sơ: P00 tham chiếu + P01–P16) chạy trên **luật và SDK quảng cáo thật** của game, tất định theo seed, chỉ đọc repo game. |
| **Vì sao** | Bot cũ (casual/smart + ε → D★) chỉ đo thắng/thua. Không có kiên nhẫn, cảm xúc, ví, thái độ với quảng cáo nên không thấy churn, quảng cáo khó chịu, vòng bực bội. Game chưa có telemetry người thật để thay thế. |
| **Mục tiêu** | So sánh **tương đối** màn với màn, bản với bản; sàng lọc màn lệch đích độ khó; kiểm lifecycle (hồi sinh, quảng cáo xen giữa, lưu/tiếp tục ván); chọn kịch bản đáng A/B và đáng cho người chơi thử. |
| **Đạt được** | Chạy xong 63.425 attempt (17 persona × 60 người ảo × L1–100) và 80.000 attempt độ khó thuần (4 chế độ × 100 màn × 200). 11 nhóm regression PASS, 0 lỗi guard/noMove/errors, review độc lập PASS có giới hạn. |
| **Phát hiện chính** | Theo thang bot, 60/98 màn có tỉ lệ thua ε=0,75 **thấp hơn** đích GDD; chỉ L43 và L65 vượt đích. Bot giỏi gần như không thua ở Hard/Super (Hard 1/12 màn ≥ 10%, Super 0/9 màn ≥ 25%). |
| **Độ tin** | **Cao** cho tính đúng kỹ thuật (luật, lifecycle, tái lập). **Trung bình** cho xếp hạng tương đối giữa các màn. **Thấp / giả thuyết** cho thời gian, cảm xúc, churn, quảng cáo khó chịu. **Không có** cho doanh thu và retention thật. |

---

## 1. Lý do thiết kế

### 1.1 Vấn đề
- Công cụ đo cũ: bot `smart` (giỏi) và `casual` (ẩu), trộn theo xác suất ε → tỉ lệ thua F(ε) → D★ ([DIFFICULTY_FORMULA.md](DIFFICULTY_FORMULA.md)). Nó trả lời "màn này khó cỡ nào với kỹ năng X", không trả lời "người chơi có bỏ game không".
- Crystal Fill **chưa có dữ liệu người chơi thật** (chưa soft-launch). Mọi quyết định về độ khó, quảng cáo, kinh tế đang dựa vào giả thuyết.

### 1.2 Bot kỹ năng thuần không thấy gì [LT]
| Điều bị che | Hệ quả khi chỉ có bot kỹ năng |
|---|---|
| **Phương sai**: trung bình 3,3 lần thử trông ổn, nhưng một nửa qua ngay, nửa kia kẹt 15+ lần | Số trung bình đẹp mà vẫn mất người |
| **Vách churn**: người thật tích lũy nguy cơ bỏ sau chuỗi thua dài | Bot thua 30 lần liên tiếp không bỏ |
| **Near-miss / far-miss**: người dễ xem quảng cáo hoặc chi tiền khi suýt thắng, bỏ khi còn xa | Không biết lời mời hồi sinh rơi vào lúc nào |
| **Quảng cáo xen giữa tích lũy** | Không thấy mệt vì quảng cáo, chỉ thấy thắng/thua |
| **Lỗi thao tác, quá tải bộ nhớ làm việc** | Bot không bao giờ "thả nhầm" |

### 1.3 Nguyên tắc thiết kế
1. **Bọc, không thay** bot kỹ năng hiện có bằng 5 lớp hành vi (mục 3.2); mỗi persona là một bộ tham số.
2. **Chạy luật thật**: lifecycle dùng chung `afterAction` với playtest; quảng cáo chạy `Horus.interRule/failNote` và `SDK monetize.interDue` thật qua VM.
3. **Tất định và tái lập**: seed cố định, SHA256 từng file nguồn game, git HEAD, Node version ghi vào JSON.
4. **Chỉ đọc repo game**, không sửa, không bake lại.
5. **Mọi tham số hành vi/cảm xúc là [GT]** — dùng để so sánh tương đối và tìm điểm gãy, không dự báo tuyệt đối.

---

## 2. Mục tiêu

| # | Mục tiêu | Đầu ra |
|---|---|---|
| G1 | **Sàng lọc độ khó thuần** từng màn L1–100 theo tier, so với đích GDD §8.5 | `pure-difficulty.json/.md` |
| G2 | **So hành vi 16 kiểu người chơi**: còn chơi tới hết L100 không, số lần thử, quảng cáo/người, điểm rời | `PERSONA_SIM_v2.md` |
| G3 | **Kiểm lifecycle luật**: hồi sinh, quảng cáo xen giữa, lưu/tiếp tục ván | `regression-test`, `resume-test` |
| G4 | **Cổng QA level** (kế hoạch [GT]): màn mới chạy bộ rút gọn P02, P03, P04, P09 | chưa gắn thành cổng tự động |
| G5 | **Tái lập và lưu mốc** | fingerprint + backup `backups/bot-persona-v2-2026-11-30.tar.gz` |

**Không phải mục tiêu:** dự báo retention, doanh thu, tỉ lệ thua của người thật; thay playtest người; mô hình booster, mua hàng, thao tác hướng dẫn.

---

## 3. Cách bot hoạt động (tóm tắt)

### 3.1 Hai chế độ đo
| | **Journey** (hành vi) | **Pure difficulty** (độ khó thuần) |
|---|---|---|
| Quy mô | 17 persona × 60 người ảo × L1–100, seed 1 | 4 chế độ × L1–100 × 200 attempt/màn |
| Có gì | tim, xu, hồi sinh, quảng cáo, nghỉ, churn | không churn, không quảng cáo, không hồi sinh, không booster |
| Trả lời | G2, G3 | G1 |
| Chế độ bot | persona | `smart`, `casual`, ε=0,75, ε=0,05 |

### 3.2 Năm lớp hành vi bọc quanh bot kỹ năng
| Lớp | Nội dung | Tham số tiêu biểu |
|---|---|---|
| **S** Kỹ năng | chọn nước đi; ε = xác suất mỗi thao tác đi như bot ẩu; slip = thả nhầm; explore = thử nước lạ | `eps`, `slip`, `explore` |
| **T** Nhịp | thời gian = `actions × 2,4 × t + 6` giây [GT] | `t`, `moveTol`, `secTol` |
| **E** Cảm xúc | F bực, B chán, T tin, A khó chịu quảng cáo → xác suất rời game (hazard) | `gF`, `gB`, `gT`, `gA`, `leave0` |
| **R/Q** Tài nguyên + quảng cáo | xem quảng cáo thưởng khi thắng/hồi sinh/hồi tim; dùng xu hồi sinh | `pWinAd`, `pReviveAd`, `reviveCoin`, `hoard` |
| **M** Phiên | số màn/phiên, nghỉ nhiều ngày, bị ngắt | `levelsPerSession`, `gapDays`, `interruptP` |

`actions` = số thao tác bot thành công, không tính nước sweep tự động. ε = 0,75 coi là "người chơi trung bình", ε = 0,05 là cao thủ [GT].

---

## 4. Các profile bot

Tham số đầy đủ, mặc định, giá trị kế thừa: xem doc chốt. Cột ε/Màn-phiên lấy nguyên từ `personas.json`.

| ID | Hồ sơ | ε | Màn/phiên | Đặc trưng chính | Dùng để kiểm |
|---|---|---:|---:|---|---|
| **P00_ref** | Tham chiếu: người trung bình, không cảm xúc, không churn | 0,75 | 8 | không xem quảng cáo, không bị bực | mốc so sánh |
| **P01_newbie** | Người mới lạ lẫm (FTUE) | 0,9→0,7 | 4 | slip 0,1; ε giảm trong 10 màn đầu | onboarding L1–10 |
| **P02_casual** | Casual thư giãn | 0,7 | 6 | chậm (t 1,5); chịu ≤ 40 thao tác/màn | răng cưa độ khó, màn thở |
| **P03_impatient** | Không kiên nhẫn | 0,85 | 8 | nhanh (t 0,4); chịu ≤ 25 thao tác, ≤ 90 giây | màn dài, mệt |
| **P04_purist** | Cao thủ / Spike | 0,05 | 6 | rất chậm (t 3,0); không hồi sinh bằng quảng cáo; nhạy bất công | công bằng ("khó mà công bằng") |
| **P05_grinder** | Cày dài / hardcore | 0,3 | 15 | xem quảng cáo nhiều, chịu chơi lâu | hết nội dung, lặp lại |
| **P06_explorer** | Tò mò thử nhiều kiểu | 0,6 | 8 | explore 0,35 (chọn ngẫu nhiên nước hợp lệ) | độ bền của luật với nước lạ |
| **P07_tilt** | Dễ bực | 0,6 | 8 | bực thì ẩu hơn (epsF 0,3), hay hồi sinh bằng quảng cáo | vòng xoắn bực bội |
| **P08_stubborn** | Cứng đầu, không nhìn gợi ý | 0,5 | 8 | lặp lại 70% chiến thuật vừa thua | công bằng, bí do lặp sai |
| **P09_hoarder** | Cày chay, không tiêu tài nguyên | 0,55 | 10 | xem quảng cáo thắng 95%, không hồi sinh, giữ 3.000 xu | đường miễn phí có thông không |
| **P10_adfarmer** | Xem quảng cáo nhiều | 0,65 | 12 | quảng cáo thắng 95%, hồi sinh 90% | quảng cáo có khó chịu không |
| **P11_adaverse** | Ghét quảng cáo | 0,65 | 8 | không xem quảng cáo thưởng, nhạy quảng cáo xen giữa | ngưỡng chịu quảng cáo ép buộc |
| **P12_nearmiss** | Suýt thắng mới chi | 0,65 | 8 | chỉ hồi sinh khi tiến độ ≥ 90% | lời mời hồi sinh đúng lúc không |
| **P13_spender** | Chi tiền (dolphin/whale) | 0,55 | 10 | ưu tiên hồi sinh bằng xu | hành vi hồi sinh bằng xu (mua hàng thật **chưa** mô hình) |
| **P14_interrupted** | Bị ngắt quãng | 0,6 | 6 | ngắt 12% sau mỗi attempt | lưu/tiếp tục ván |
| **P15_returner** | Quay lại sau nghỉ | 0,55 | 6 | nghỉ ~4 ngày, kỹ năng gỉ (ε +0,15) | quay lại sau thời gian nghỉ |
| **P16_collector** | Sưu tầm tranh | 0,55 | 9 | chậm (t 2,2), hưởng thưởng Collection | động lực sưu tầm |

Ghi chú: cột "Đặc trưng chính" là diễn giải của tôi từ tham số trong doc chốt. Persona nào nhạy với câu hỏi thiết kế nào: [PLAYER_BEHAVIOR_BOT_PERSONAS.md](PLAYER_BEHAVIOR_BOT_PERSONAS.md) §6.2.

---

## 5. Kết quả đạt được

### 5.1 Sản phẩm và quy mô [SỐ]
| Hạng mục | Kết quả |
|---|---|
| Harness | `tools/levelgen/lab/persona/` (model, persona-sim, pure-difficulty, report, regression-test, resume-test) |
| Journey v2 (đã sửa timing) | 17 persona × 60 người ảo × L1–100: **63.425 attempt**, 2.052.233 thao tác; 4.279 hết ô (OOS) = 2.380 thua hẳn + 1.899 được hồi sinh |
| Độ khó thuần | **80.000 attempt hợp lệ** (4 chế độ × 100 màn × 200) |
| Lỗi chạy | guard = 0, noMove = 0, errors = 0 ở cả hai chế độ |
| Mốc lưu | `backups/bot-persona-v2-2026-11-30.tar.gz` (21 file, SHA256 đã kiểm) |

### 5.2 Độ khó thuần theo tier (thang bot) [SỐ]
Tỉ lệ thua trung bình theo màn, mỗi màn 200 attempt/chế độ. Tính lại từ `pure-difficulty.json`: **trung bình đơn giản các màn trong tier**, không phải khoảng tin cậy.

| Tier | Số màn | smart | casual | ε=0,75 | ε=0,05 | Đích GDD §8.5 (người chơi): L5–30 → L31–100 |
|---|---:|---:|---:|---:|---:|---|
| tut | 10 | 0,0% | 0,1% | 0,0% | 0,0% | 0–2% → 0–3% |
| easy | 27 | 0,1% | 2,2% | 1,0% | 0,0% | 0–5% → 3–8% |
| normal | 42 | 0,2% | 8,6% | 4,0% | 0,2% | 5–12% → 8–18% |
| hard | 12 | 3,8% | 13,7% | 8,0% | 3,2% | 20–30% → 25–40% |
| super | 9 | 0,0% | 39,2% | 24,8% | 1,8% | — → 40–55% |

**Đọc kết quả:**
1. **Thứ tự tier đúng chiều** với bot ẩu: 0,1 → 2,2 → 8,6 → 13,7 → 39,2%. Nhãn tier xếp hạng được độ khó theo thang bot.
2. **Phần lớn màn dễ hơn đích**: ε=0,75 so với đích GDD cho **60 màn dưới đích, 36 màn chưa phân biệt được, 2 màn trên đích (L43, L65), 2 màn không có đích (L20, L30)**. Lưu ý: ε=0,75 và "0,75 × thua bot ẩu" trong GDD là hai đại lượng khác nhau, báo cáo xuất cả hai; không gọi là tỉ lệ thua người đã hiệu chỉnh.
3. **Bot giỏi gần như không thua ở màn khó**: GDD đòi bot giỏi thua ≥ 10% ở Hard, ≥ 25% ở Super. Đo được: Hard chỉ **1/12 màn** (L37) đạt, Super **0/9 màn** (cao nhất L70: 13% với ε=0,05). USP "khó mà công bằng" chỉ phạt người chơi ẩu, chưa thử được người giỏi.
4. **21/100 màn** không thua lần nào ở cả 4 chế độ.
5. **Màn lệch lớn, nên cho người xem:** L43 (normal): casual thua 90%, ε=0,75 thua 49%, ε=0,05 thua 0,5%. L65 (normal): ε=0,75 thua 31%. L37 (hard): **bot giỏi thua 24%** trong khi ε=0,75 chỉ 1% — diễn giải: bot tham lam bị bẫy ở màn này, cần người xem để biết có phải bẫy hợp lệ hay lỗi thiết kế. Review độc lập đã tái tạo đủ hàng L43 (4 chế độ × 200), khớp.

### 5.3 Hành vi theo persona (journey) [SỐ; tham số hành vi là GT]
Cột "Còn hết L100" = số người ảo còn chơi tới hết L100 / 60 (Wilson95 chỉ mô tả mẫu, các màn của cùng một người phụ thuộc nhau).

| Persona | Còn hết L100 | Hết ô / thua hẳn | Quảng cáo xen/người | Quảng cáo thưởng/người |
|---|---|---:|---:|---:|
| P00_ref (không churn) | 60/60 | 491 / 431 | 39,00 | 0,00 |
| P05_grinder | 38/60 (63,3%) | 136 / 44 | 10,52 | 50,68 |
| P10_adfarmer | 37/60 (61,7%) | 330 / 58 | 6,92 | 72,75 |
| P12_nearmiss | 20/60 (33,3%) | 244 / 180 | 12,92 | 32,38 |
| P09_hoarder | 19/60 (31,7%) | 159 / 117 | 10,22 | 49,20 |
| P02_casual | 15/60 (25,0%) | 236 / 144 | 17,35 | 28,13 |
| P03_impatient | 15/60 (25,0%) | 417 / 201 | 5,18 | 18,55 |
| P07_tilt | 15/60 (25,0%) | 317 / 126 | 9,10 | 18,80 |
| P13_spender | 14/60 (23,3%) | 163 / 17 | 16,37 | 9,77 |
| P16_collector | 14/60 (23,3%) | 156 / 73 | 17,72 | 25,95 |
| P14_interrupted | 12/60 (20,0%) | 166 / 83 | 11,63 | 20,38 |
| P04_purist | 10/60 (16,7%) | 27 / 13 | 22,03 | 16,50 |
| P11_adaverse | 4/60 (6,7%) | 141 / 101 | 14,23 | 0,00 |
| P01_newbie | 3/60 (5,0%) | 142 / 76 | 12,43 | 8,40 |
| P08_stubborn | 3/60 (5,0%) | 211 / 170 | 12,62 | 8,98 |
| P06_explorer | 1/60 (1,7%) | 883 / 525 | 8,72 | 23,23 |
| P15_returner | 1/60 (1,7%) | 60 / 21 | 6,37 | 10,67 |

**Đọc kết quả (so sánh tương đối):**
1. **Người trung bình (P00) thắng ngay lần đầu 92–99% theo dải** (98,8% L1–10 → 92,2% L31–60 → 93,8% L61–100) — game ít gây bực ở 5 ô mở.
2. **P06 tò mò là hồ sơ mong manh nhất**: 525 lần thua hẳn trên 2.936 attempt (≈ 18%, tự tính) so với P00 431/6.431 (≈ 6,7%); 23/59 lần rời của P06 là hết tim. Theo mô hình, nước đi lạ làm thua nhiều hơn nước đi thường rõ rệt.
3. **Quảng cáo xen giữa không né được bằng thái độ**: P11 ghét quảng cáo (không xem quảng cáo thưởng) vẫn nhận 14,2 quảng cáo xen/người. Persona còn chơi lâu thì nhận nhiều hơn (P00 không churn: 39,0/người).
4. **Điểm rời chủ yếu là "không quay lại sau phiên"** ở mọi persona. Nhãn `dominantContribution` (thường là "ads") chỉ là thành phần cảm xúc lớn nhất lúc rời, **không phải nguyên nhân**.
5. **Còn hết L100 thấp nhất**: P06 và P15 (1/60), P01 và P08 (3/60), P11 (4/60) — nhóm cần người thật xác nhận trước tiên (các tham số rời là [GT]).

### 5.4 Điều đã rút lại
Bản v1 (2026-11-29) bị review độc lập tìm ra **8 nhóm lỗi harness**: (1) pha cuối màn thiếu `plainEnd`/`afterAction`; (2) thắng lần đầu và near-miss trộn với hồi sinh; (3) timing ×2 và quảng cáo xen giữa; (4) nhãn nguyên nhân churn không có cơ sở; (5) chữ ký P06 và guard; (6) tổng hợp, tier, đơn vị; (7) No Ads miễn phí; (8) khoảng tin cậy ±6% cố định sai. v1 đã bị đánh dấu **không dùng để quyết định** (kể cả what-if 4 ô vs 5 ô, và các kịch bản lịch quảng cáo rút ra từ v1). v2 sửa cả 8 nhóm; sau đó review phát hiện thêm timing tính theo nước luật (có sweep) và đã sửa sang đếm thao tác (`actions`). Sửa này **không đổi kết quả thắng/thua** (hàng L43 chạy lại khớp từng số).

### 5.5 Chưa đạt
- Chưa có telemetry hay playtest người để hiệu chỉnh tham số thời gian, cảm xúc, churn, ε.
- Chưa mô hình: booster, mua hàng / No Ads / gói trả phí, hướng dẫn thao tác (tutorial forced actions), Daily Reward.
- P14 chỉ ngắt **sau** attempt, không ngắt giữa ván (lưu/tiếp tục ván kiểm riêng bằng `resume-test`).
- G4 (cổng QA tự động cho màn mới) mới là kế hoạch.

---

## 6. Tính xác thực — dùng được tới đâu

### 6.1 Đã kiểm chứng [SỐ]
| Kiểm | Kết quả | Bằng chứng |
|---|---|---|
| Regression | **11 nhóm PASS**, gồm parity 300 attempt | `actions/validation.json` |
| Bất biến luật mỗi thao tác (gem bảo toàn, không lấp hai lần…) | guard/noMove/errors = **0** trên 63.425 + 80.000 attempt | `validation.json` |
| Tất định | cùng seed → cùng kết quả (P06, L31/L35, 2 lần) | `validation.json` (determinism) |
| Lifecycle Game thật | reviewer độc lập chạy **300 trial** trong VM riêng, khớp | WORKLOG 2026-11-29 |
| Lưu/tiếp tục ván | **800/800** khớp từng byte; **1.000/1.000** bản lưu bị phá trả `null`, không ném lỗi; chữ ký ổn định | `resume-test.json` |
| Độ khó thuần | review độc lập **PASS có giới hạn**; tái tạo đủ hàng L43 (4 × 200) | WORKLOG 2026-11-29 |
| Tái lập nguồn | SHA256 từng file JS của game + SDK + harness; 0 lệch lúc chạy | `sourceHashMismatches: []` |

**Giới hạn của chính các kiểm này:** regression parity dùng chung helper nên **không tự chứng minh helper độc lập** (đã bù bằng 300 trial reviewer độc lập). Hiện còn **1 file nguồn game khác so với lúc đo** (`generator.js`); số liệu là snapshot lịch sử, muốn lặp lại cần đúng snapshot theo fingerprint `6308e69f…93d497`.

### 6.2 Là giả thuyết [GT]
- Thời gian: 2,4 giây/thao tác + 6 giây/attempt; bấm bảng thắng sau 3 giây; coin flight 0,6 giây.
- Cảm xúc F/B/T/A, hazard rời game, `leave0`, `waitTol`, số màn/phiên, thời gian nghỉ, độ gỉ kỹ năng.
- Ánh xạ ε=0,75 ↔ "người chơi trung bình": GDD ghi hệ số 0,75 là *"đo ở L15; ngoại suy"*, **không phải dữ liệu người chơi thật**; [DIFFICULTY_FORMULA.md](DIFFICULTY_FORMULA.md) §2 cũng nêu chưa có dữ liệu người.
- Quảng cáo luôn sẵn sàng và xem trọn; không mô hình mạng hay độ trễ SDK.

### 6.3 Mức tin theo loại kết luận
| Loại kết luận | Mức tin | Dùng cho |
|---|---|---|
| Luật, lifecycle, resume chạy đúng; kết quả tái lập được | **Cao** | hồi quy trước mỗi bản |
| Xếp hạng tương đối độ khó giữa các màn; phát hiện màn lệch (vd L43) | **Trung bình** | ưu tiên màn cho người chơi thử |
| So trước/sau khi đổi màn hoặc config, cùng harness | **Trung bình–thấp** | chiều hướng, không con số tuyệt đối |
| "Người thật thua x% ở màn y" | **Thấp** (chưa hiệu chỉnh) | **không dùng** |
| Churn, thời gian chơi, quảng cáo khó chịu | **Rất thấp** ([GT]) | chọn kịch bản đáng A/B, không kết luận |
| Doanh thu, IAP, retention thật | **Không có** | không dùng |

Khoảng tin cậy Wilson95 ghi ngay trong báo cáo chỉ mô tả mẫu mô phỏng; **không hiệu chỉnh cho 100 phép so sánh**, và không phải khoảng tin cậy cho người thật.

### 6.4 Điều kiện để nâng mức tin
1. **Telemetry thật**: `game_end` đã có `progress`, `lose_reason`; đặc tả đo near/far-miss đã áp dụng local ([TELEMETRY_SPEC_PROGRESS_AT_FAIL.md](TELEMETRY_SPEC_PROGRESS_AT_FAIL.md)), chưa commit/deploy. Dùng để thay hệ số 0,75 và ε tham chiếu.
2. **Playtest 5–10 người** (quy tắc "5 người") ở các màn bot đánh dấu: L43, L65, L37.
3. **A/B lịch quảng cáo** theo thiết kế [LT] ở PLAYER_BEHAVIOR_BOT_PERSONAS.md §11 (cài mới chia ngẫu nhiên; ≥ 5.000–10.000 người/nhánh; 14–21 ngày; không kết luận sau 3 ngày).
4. **Chạy lại** harness trên snapshot game hiện tại trước khi dùng số liệu để so sánh với bản mới.

---

## 7. Áp dụng vào dự án

**Dùng ngay (độ tin đủ):**
1. **Hồi quy lifecycle** trước mỗi bản: `node tools/levelgen/lab/persona/regression-test.cjs` (11 nhóm) + `resume-test.cjs`.
2. **Sàng lọc màn** bằng pure difficulty: màn mới nằm trong/ngoài đích tier ở ε=0,75 và `smart`; màn lệch (như L43) **cho người xem trước khi sửa**.
3. **Chọn kịch bản A/B** quảng cáo bằng journey v2. Các kịch bản gợi ý trước đây ("mỗi 3 màn", "cooldown 300 giây") rút ra từ v1 đã bị rút lại, **chưa chạy lại trên v2**.

**Chưa dùng:** chỉnh đường độ khó, lịch quảng cáo, kinh tế tự động từ số bot; dự báo retention hoặc doanh thu.

**Đề xuất bước kế (cần chủ dự án duyệt):**
| Việc | Lý do |
|---|---|
| Chạy lại journey + pure trên snapshot game hiện tại | `generator.js` đã đổi sau lần đo |
| Người chơi thử L37, L43, L65 | outlier lớn nhất, bot không tự giải thích được |
| Xem lại đích Hard/Super cho người giỏi (§8.5) | bot giỏi gần như không thua → USP chỉ phạt người ẩu |
| Mô hình booster và hướng dẫn thao tác nếu cần cho G4 | hiện chưa có trong bot |

---

## 8. Phụ lục

### 8.1 Tái lập
```bash
node tools/levelgen/lab/persona/regression-test.cjs
node tools/levelgen/lab/persona/persona-sim.cjs --root /path/to/matching-game-snapshot --levels 1-100 --runs 60 --seed 1 --aScale 1 --winActionSeconds 3 --out /tmp/persona-recheck/persona-sim.json
node tools/levelgen/lab/persona/report.cjs --dir /tmp/persona-recheck
node tools/levelgen/lab/persona/pure-difficulty.cjs --levels 1-100 --runs 200 --seed 1 --out /tmp/persona-recheck/pure-difficulty.json
node tools/levelgen/lab/persona/resume-test.cjs --levels 1-100 --snaps 8 --out /tmp/persona-recheck/resume-test.json
```
Xuất ra thư mục mới; chạy lại cùng `--out` sẽ ghi đè file đó. Chi tiết khôi phục từ backup: doc chốt, mục "Backup và khôi phục".

### 8.2 Thuật ngữ
| Từ | Nghĩa |
|---|---|
| ε | Xác suất mỗi thao tác bot đi như bot ẩu (casual); 0 = giỏi, 1 = ẩu |
| OOS | Hết ô chờ (out of space): có thể được hồi sinh hoặc thua hẳn |
| Thua hẳn (terminal fail) | Attempt kết thúc ở trạng thái failed |
| Pure difficulty | Độ khó của màn khi không cứu trợ, không churn, không quảng cáo |
| Wilson95 | Khoảng tin cậy 95% cho tỉ lệ k/n của mẫu mô phỏng |
| [GT] | Giả thuyết khởi điểm, chưa hiệu chỉnh bằng người thật |
