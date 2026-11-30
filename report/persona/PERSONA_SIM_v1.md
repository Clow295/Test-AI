# Mô phỏng persona bot v1 — kết quả trên 100 màn hiện tại

> **Kiểm toán 2026-11-29: kết quả mô phỏng v1 chưa đạt để ra quyết định.** Review phát hiện thiếu `plainEnd`/bước auto-sort cuối màn, trộn thắng sau revive với thắng không cứu trợ, thiếu failure event được cứu, giả định sai thời điểm ×2/interstitial, nhãn churn không chứng minh nguyên nhân, sai mẫu số/đơn vị và so toàn bộ tier với đích Normal. Chưa dùng các số v1 (kể cả what-if 4/5 ô) để chỉnh difficulty/ads hay kết luận USP; đang sửa harness và đo baseline schema v2. Đây là lỗi công cụ ngoài giới hạn giả thuyết cảm xúc. Dữ liệu v1 được giữ làm lịch sử.


Sinh tự động bởi `tools/levelgen/lab/persona/report.cjs` từ `persona-sim.json` (60 người ảo/persona, màn 1–100, game v0.9.182, `openSlots` 5, `slotCount` 4).
Đặc tả persona: `docs/PLAYER_BEHAVIOR_BOT_PERSONAS.md`. **Mọi hằng số cảm xúc / hành vi là giả thuyết [GT], chưa hiệu chỉnh bằng người thật.** Dùng để **so sánh tương đối** (persona với persona, màn với màn, lịch QC với lịch QC), không dùng làm dự báo tuyệt đối. Chưa mô hình booster và hướng dẫn (tutorial) màn 1–3.

## 0. Kết luận chính (đọc trước)

1. **Độ khó hiện tại gần như không gây bực.** Người "trung bình" (ε = 0,75, không cảm xúc) thắng ngay lần đầu 100% (L1–10), 99% (L11–30), 93% (L31–60), 93% (L61–100). Khớp phát hiện trước: với 5 ô mở sẵn, màn dễ hơn nhiều so với số đo 4 ô; **P2 "ô chờ là sinh mạng" và USP "khó mà công bằng" chưa được giữ lời hứa** (GDD §8.8).
2. **Lượt thua phần lớn là "xa", ít khi "suýt".** Gộp mọi persona: 2298 lượt thua, trong đó suýt thắng (≥90% tiến độ) chỉ 5%, xa (<50%) 43%. Lý thuyết nói quảng cáo/hồi sinh chỉ "đáng giá" ở near-miss (90–95%); ở đây phần lớn lời mời hồi sinh rơi vào far-miss — dễ bị cảm nhận là vô nghĩa/khó chịu (nguồn: *Tóm tắt video Match 3 & Analytics*).
3. **Trong mô hình, QC xen giữa là nguồn rời game chính**, vì bực bội do độ khó hầu như không kích hoạt. Còn lại ở L100 (trung bình các persona trừ P00): **31%** với lịch hiện tại, 59% nếu không có QC xen giữa. **Đây là hệ quả của hằng số khó chịu tôi đặt [GT]**: khi giảm một nửa thang khó chịu (độ nhạy), con số là 49% (lịch hiện tại) và 61% (không QC). Thứ tự (không QC > có QC) giữ nguyên, biên độ thì không đáng tin.
4. **Điều đáng làm tiếp** không phải tin con số, mà là thử A/B thật: lịch QC (mục 6) và đo tiến độ lúc thua thật (near/far-miss) trong game.

## 1. Còn bao nhiêu người ở các mốc (đường sống sót, % người ảo còn chơi khi tới màn)

| Persona | L5 | L10 | L16 | L20 | L30 | L50 | L75 | L100 | Còn ở L100 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| P00 Tham chiếu: người trung bình (ε=0,75), không cảm xúc | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| P02 Casual thư giãn | 100% | 100% | 100% | 97% | 85% | 57% | 45% | 27% | 27% |
| P03 Không kiên nhẫn | 98% | 97% | 97% | 78% | 73% | 47% | 25% | 10% | 10% |
| P04 Cao thủ / Spike | 100% | 100% | 100% | 97% | 83% | 55% | 40% | 30% | 30% |
| P06 Tò mò thử nhiều kiểu | 100% | 100% | 98% | 90% | 80% | 18% | 7% | 5% | 5% |
| P07 Dễ bực / tilt | 98% | 97% | 95% | 83% | 80% | 60% | 47% | 40% | 40% |
| P09 Cày chay, không tiêu tài nguyên | 98% | 98% | 97% | 97% | 92% | 83% | 65% | 63% | 62% |
| P10 Xem quảng cáo nhiều | 100% | 100% | 97% | 95% | 88% | 83% | 80% | 77% | 77% |
| P11 Ghét quảng cáo | 100% | 100% | 98% | 90% | 68% | 52% | 47% | 38% | 38% |
| P12 Suýt thắng mới chi | 100% | 100% | 98% | 93% | 85% | 73% | 58% | 37% | 37% |
| P01 Người mới lạ lẫm (FTUE) | 97% | 90% | 85% | 82% | 58% | 33% | 22% | 7% | 7% |
| P05 Cày dài / hardcore | 98% | 98% | 93% | 93% | 93% | 88% | 85% | 83% | 83% |
| P08 Cứng đầu, không nhìn gợi ý | 100% | 100% | 97% | 90% | 78% | 45% | 25% | 8% | 8% |
| P13 Chi tiền (dolphin/whale) | 98% | 98% | 98% | 98% | 82% | 60% | 30% | 20% | 13% |
| P14 Bị ngắt quãng | 95% | 90% | 85% | 75% | 73% | 47% | 30% | 18% | 18% |
| P15 Quay lại sau thời gian nghỉ | 100% | 90% | 75% | 62% | 52% | 22% | 12% | 3% | 3% |
| P16 Sưu tầm tranh | 98% | 97% | 97% | 93% | 83% | 60% | 47% | 30% | 30% |

Lưu ý: nền nhỏ (P00 = bot tham chiếu không cảm xúc) giữ 100%. Mọi mất người ở các persona khác đến từ mô hình cảm xúc [GT], nên **độ dốc tương đối** mới đáng đọc.

## 2. Vì sao rời game (số người ảo, theo nguồn cảm xúc chiếm ưu thế)

| Persona | bực (thua) | quảng cáo | chán | bất công | hết mạng | bị ngắt | nền |
|---|---:|---:|---:|---:|---:|---:|---:|
| P00 Tham chiếu: người trung bình (ε=0,75), không cảm xúc | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| P02 Casual thư giãn | 1 | 40 | 0 | 0 | 0 | 0 | 3 |
| P03 Không kiên nhẫn | 3 | 8 | 41 | 0 | 0 | 0 | 2 |
| P04 Cao thủ / Spike | 0 | 40 | 0 | 0 | 0 | 0 | 2 |
| P06 Tò mò thử nhiều kiểu | 3 | 14 | 1 | 0 | 33 | 0 | 6 |
| P07 Dễ bực / tilt | 1 | 21 | 0 | 0 | 1 | 0 | 13 |
| P09 Cày chay, không tiêu tài nguyên | 5 | 7 | 0 | 0 | 0 | 0 | 11 |
| P10 Xem quảng cáo nhiều | 0 | 9 | 0 | 0 | 0 | 0 | 5 |
| P11 Ghét quảng cáo | 5 | 25 | 0 | 0 | 3 | 0 | 4 |
| P12 Suýt thắng mới chi | 2 | 30 | 0 | 0 | 0 | 0 | 6 |
| P01 Người mới lạ lẫm (FTUE) | 0 | 44 | 0 | 0 | 2 | 0 | 10 |
| P05 Cày dài / hardcore | 0 | 6 | 0 | 0 | 0 | 0 | 4 |
| P08 Cứng đầu, không nhìn gợi ý | 0 | 40 | 0 | 0 | 10 | 0 | 5 |
| P13 Chi tiền (dolphin/whale) | 0 | 51 | 0 | 0 | 0 | 0 | 1 |
| P14 Bị ngắt quãng | 1 | 31 | 0 | 0 | 0 | 12 | 5 |
| P15 Quay lại sau thời gian nghỉ | 0 | 37 | 0 | 0 | 0 | 0 | 21 |
| P16 Sưu tầm tranh | 0 | 39 | 0 | 0 | 0 | 0 | 3 |

## 3. Chỉ số theo dải màn

### P00 — Tham chiếu: người trung bình (ε=0,75), không cảm xúc

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 60 | 100% | 1.00 | 12 | 35 | 0% | 0% | 0.00 | 0.00 | 0.00 | 0.00 | 0.0% |
| 11–20 | 60 | 99% | 1.00 | 39 | 106 | 14% | 0% | 0.30 | 0.00 | 0.07 | 0.00 | 0.0% |
| 21–30 | 60 | 98% | 1.00 | 36 | 102 | 0% | 50% | 0.50 | 0.00 | 0.26 | 0.00 | 0.0% |
| 31–50 | 60 | 91% | 1.00 | 40 | 116 | 11% | 20% | 0.50 | 0.00 | 0.24 | 0.00 | 0.0% |
| 51–70 | 60 | 93% | 1.00 | 35 | 100 | 4% | 48% | 0.45 | 0.00 | 0.24 | 0.00 | 0.0% |
| 71–100 | 60 | 94% | 1.00 | 41 | 117 | 9% | 48% | 0.50 | 0.00 | 0.26 | 0.00 | 0.0% |

### P02 — Casual thư giãn

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 60 | 100% | 1.00 | 12 | 63 | — | — | 0.00 | 0.35 | 0.00 | 0.00 | 0.0% |
| 11–20 | 60 | 100% | 1.00 | 39 | 165 | — | — | 0.17 | 0.48 | 0.05 | 0.00 | 0.3% |
| 21–30 | 54 | 99% | 1.00 | 36 | 153 | 0% | 50% | 0.20 | 0.45 | 0.13 | 0.00 | 1.5% |
| 31–50 | 43 | 93% | 1.00 | 40 | 175 | 6% | 31% | 0.22 | 0.50 | 0.11 | 0.01 | 1.9% |
| 51–70 | 31 | 95% | 1.00 | 35 | 154 | 6% | 49% | 0.23 | 0.45 | 0.12 | 0.01 | 1.0% |
| 71–100 | 22 | 96% | 1.00 | 42 | 178 | 9% | 48% | 0.23 | 0.48 | 0.12 | 0.01 | 1.8% |

### P03 — Không kiên nhẫn

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 59 | 100% | 1.00 | 13 | 19 | — | — | 0.00 | 0.21 | 0.00 | 0.00 | 0.3% |
| 11–20 | 54 | 100% | 1.00 | 40 | 50 | 0% | 100% | 0.13 | 0.30 | 0.03 | 0.00 | 2.2% |
| 21–30 | 45 | 100% | 1.00 | 36 | 44 | 0% | 100% | 0.08 | 0.32 | 0.06 | 0.00 | 0.4% |
| 31–50 | 35 | 91% | 1.00 | 41 | 54 | 9% | 26% | 0.06 | 0.38 | 0.03 | 0.02 | 2.3% |
| 51–70 | 23 | 93% | 1.00 | 35 | 50 | 3% | 38% | 0.06 | 0.35 | 0.04 | 0.02 | 1.7% |
| 71–100 | 12 | 94% | 1.00 | 42 | 55 | 3% | 39% | 0.11 | 0.31 | 0.07 | 0.01 | 3.8% |

### P04 — Cao thủ / Spike

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 60 | 100% | 1.00 | 12 | 92 | — | — | 0.00 | 0.21 | 0.00 | 0.00 | 0.0% |
| 11–20 | 60 | 100% | 1.00 | 37 | 282 | — | — | 0.23 | 0.28 | 0.06 | 0.00 | 0.3% |
| 21–30 | 53 | 100% | 1.00 | 34 | 264 | — | — | 0.40 | 0.24 | 0.21 | 0.00 | 2.4% |
| 31–50 | 41 | 99% | 1.00 | 38 | 300 | 0% | 0% | 0.41 | 0.27 | 0.18 | 0.00 | 1.5% |
| 51–70 | 28 | 100% | 1.00 | 32 | 257 | 0% | 100% | 0.39 | 0.27 | 0.18 | 0.00 | 1.4% |
| 71–100 | 21 | 100% | 1.00 | 38 | 299 | 0% | 100% | 0.40 | 0.27 | 0.18 | 0.00 | 1.1% |

### P06 — Tò mò thử nhiều kiểu

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 60 | 99% | 1.00 | 13 | 78 | 50% | 0% | 0.00 | 0.37 | 0.01 | 0.00 | 0.0% |
| 11–20 | 58 | 92% | 1.00 | 41 | 208 | 8% | 41% | 0.13 | 0.58 | 0.04 | 0.01 | 1.0% |
| 21–30 | 50 | 94% | 1.00 | 37 | 190 | 3% | 45% | 0.23 | 0.50 | 0.13 | 0.01 | 1.2% |
| 31–50 | 33 | 83% | 1.17 | 35 | 289 | 1% | 45% | 0.17 | 0.98 | 0.10 | 0.07 | 5.6% |
| 51–70 | 10 | 84% | 1.19 | 34 | 230 | 4% | 44% | 0.20 | 0.74 | 0.13 | 0.05 | 2.6% |
| 71–100 | 3 | 88% | 1.06 | 41 | 276 | 0% | 17% | 0.16 | 0.73 | 0.10 | 0.04 | 3.0% |

### P07 — Dễ bực / tilt

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 59 | 100% | 1.00 | 12 | 24 | — | — | 0.00 | 0.20 | 0.00 | 0.00 | 0.3% |
| 11–20 | 55 | 100% | 1.00 | 39 | 70 | — | — | 0.16 | 0.31 | 0.04 | 0.00 | 1.5% |
| 21–30 | 49 | 99% | 1.00 | 36 | 64 | 0% | 50% | 0.13 | 0.27 | 0.09 | 0.00 | 0.6% |
| 31–50 | 40 | 96% | 1.00 | 40 | 72 | 10% | 18% | 0.15 | 0.33 | 0.08 | 0.01 | 1.4% |
| 51–70 | 33 | 97% | 1.00 | 35 | 64 | 3% | 70% | 0.11 | 0.34 | 0.07 | 0.01 | 0.9% |
| 71–100 | 26 | 97% | 1.00 | 42 | 76 | 6% | 58% | 0.17 | 0.30 | 0.09 | 0.01 | 0.8% |

### P09 — Cày chay, không tiêu tài nguyên

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 59 | 100% | 1.00 | 12 | 70 | — | — | 0.00 | 0.65 | 0.02 | 0.00 | 0.3% |
| 11–20 | 58 | 100% | 1.00 | 39 | 174 | 33% | 33% | 0.04 | 0.93 | 0.05 | 0.00 | 0.3% |
| 21–30 | 56 | 99% | 1.00 | 35 | 163 | 0% | 25% | 0.04 | 0.92 | 0.06 | 0.00 | 0.5% |
| 31–50 | 51 | 96% | 1.00 | 40 | 181 | 20% | 16% | 0.03 | 0.93 | 0.05 | 0.00 | 0.8% |
| 51–70 | 44 | 95% | 1.05 | 34 | 164 | 4% | 71% | 0.02 | 0.93 | 0.04 | 0.01 | 0.7% |
| 71–100 | 39 | 96% | 1.00 | 41 | 184 | 11% | 46% | 0.02 | 0.94 | 0.05 | 0.01 | 0.2% |

### P10 — Xem quảng cáo nhiều

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 60 | 100% | 1.00 | 12 | 56 | — | — | 0.00 | 0.67 | 0.02 | 0.00 | 0.0% |
| 11–20 | 59 | 100% | 1.00 | 39 | 128 | — | — | 0.04 | 0.90 | 0.05 | 0.00 | 0.5% |
| 21–30 | 55 | 99% | 1.00 | 36 | 121 | 0% | 50% | 0.04 | 0.93 | 0.07 | 0.00 | 0.7% |
| 31–50 | 52 | 98% | 1.00 | 41 | 134 | 0% | 32% | 0.02 | 1.00 | 0.05 | 0.00 | 0.3% |
| 51–70 | 50 | 98% | 1.00 | 35 | 120 | 0% | 94% | 0.00 | 1.04 | 0.03 | 0.00 | 0.1% |
| 71–100 | 47 | 99% | 1.00 | 41 | 135 | 20% | 50% | 0.01 | 0.98 | 0.04 | 0.00 | 0.2% |

### P11 — Ghét quảng cáo

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 60 | 100% | 1.00 | 12 | 35 | — | — | 0.00 | 0.00 | 0.00 | 0.00 | 0.0% |
| 11–20 | 58 | 99% | 1.00 | 39 | 105 | 50% | 0% | 0.29 | 0.00 | 0.10 | 0.00 | 1.0% |
| 21–30 | 46 | 99% | 1.00 | 35 | 96 | 0% | 0% | 0.32 | 0.00 | 0.34 | 0.00 | 2.8% |
| 31–50 | 34 | 95% | 1.00 | 40 | 103 | 12% | 22% | 0.06 | 0.00 | 0.07 | 0.01 | 1.5% |
| 51–70 | 30 | 93% | 1.05 | 34 | 93 | 5% | 55% | 0.00 | 0.00 | 0.00 | 0.01 | 0.5% |
| 71–100 | 25 | 95% | 1.00 | 41 | 106 | 7% | 62% | 0.00 | 0.00 | 0.00 | 0.01 | 0.7% |

### P12 — Suýt thắng mới chi

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 60 | 100% | 1.00 | 12 | 51 | — | — | 0.00 | 0.36 | 0.01 | 0.00 | 0.0% |
| 11–20 | 58 | 99% | 1.00 | 39 | 119 | 33% | 33% | 0.14 | 0.49 | 0.05 | 0.00 | 0.7% |
| 21–30 | 53 | 99% | 1.00 | 35 | 113 | 0% | 17% | 0.15 | 0.48 | 0.12 | 0.00 | 0.9% |
| 31–50 | 49 | 95% | 1.00 | 41 | 127 | 1% | 28% | 0.13 | 0.51 | 0.09 | 0.01 | 0.7% |
| 51–70 | 39 | 96% | 1.00 | 35 | 112 | 0% | 52% | 0.12 | 0.50 | 0.08 | 0.01 | 1.0% |
| 71–100 | 29 | 95% | 1.04 | 41 | 130 | 0% | 54% | 0.14 | 0.50 | 0.09 | 0.01 | 1.6% |

### P01 — Người mới lạ lẫm (FTUE)

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 58 | 99% | 1.00 | 12 | 66 | — | — | 0.00 | 0.13 | 0.00 | 0.00 | 1.4% |
| 11–20 | 50 | 100% | 1.00 | 39 | 203 | 50% | 0% | 0.23 | 0.20 | 0.06 | 0.00 | 2.4% |
| 21–30 | 37 | 99% | 1.00 | 36 | 193 | 0% | 50% | 0.39 | 0.18 | 0.12 | 0.00 | 1.3% |
| 31–50 | 27 | 94% | 1.00 | 40 | 215 | 9% | 29% | 0.38 | 0.22 | 0.14 | 0.02 | 2.7% |
| 51–70 | 18 | 95% | 1.00 | 35 | 191 | 0% | 50% | 0.39 | 0.21 | 0.14 | 0.01 | 1.4% |
| 71–100 | 9 | 91% | 1.01 | 41 | 222 | 7% | 29% | 0.38 | 0.21 | 0.13 | 0.02 | 3.9% |

### P05 — Cày dài / hardcore

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 59 | 100% | 1.00 | 12 | 52 | — | — | 0.00 | 0.51 | 0.01 | 0.00 | 0.2% |
| 11–20 | 58 | 100% | 1.00 | 38 | 115 | — | — | 0.10 | 0.69 | 0.06 | 0.00 | 0.5% |
| 21–30 | 56 | 100% | 1.00 | 35 | 108 | 0% | 50% | 0.06 | 0.65 | 0.16 | 0.00 | 0.5% |
| 31–50 | 53 | 100% | 1.00 | 40 | 118 | 25% | 0% | 0.05 | 0.67 | 0.05 | 0.00 | 0.0% |
| 51–70 | 52 | 99% | 1.00 | 34 | 107 | 0% | 77% | 0.03 | 0.70 | 0.05 | 0.00 | 0.2% |
| 71–100 | 51 | 99% | 1.00 | 40 | 120 | 0% | 71% | 0.05 | 0.69 | 0.06 | 0.00 | 0.1% |

### P08 — Cứng đầu, không nhìn gợi ý

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 60 | 100% | 1.00 | 12 | 36 | 0% | 0% | 0.00 | 0.15 | 0.00 | 0.00 | 0.0% |
| 11–20 | 57 | 100% | 1.00 | 38 | 105 | — | — | 0.21 | 0.19 | 0.05 | 0.00 | 1.0% |
| 21–30 | 50 | 99% | 1.00 | 35 | 100 | 0% | 44% | 0.33 | 0.16 | 0.21 | 0.00 | 1.4% |
| 31–50 | 36 | 97% | 1.00 | 39 | 113 | 4% | 22% | 0.34 | 0.18 | 0.19 | 0.01 | 2.8% |
| 51–70 | 22 | 96% | 1.04 | 32 | 102 | 0% | 58% | 0.30 | 0.15 | 0.17 | 0.02 | 2.5% |
| 71–100 | 10 | 96% | 1.00 | 40 | 117 | 7% | 78% | 0.32 | 0.19 | 0.21 | 0.03 | 3.7% |

### P13 — Chi tiền (dolphin/whale)

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 59 | 100% | 1.00 | 12 | 35 | — | — | 0.00 | 0.15 | 0.00 | 0.00 | 0.2% |
| 11–20 | 59 | 100% | 1.00 | 39 | 106 | — | — | 0.22 | 0.20 | 0.12 | 0.00 | 1.5% |
| 21–30 | 50 | 100% | 1.00 | 36 | 100 | — | — | 0.31 | 0.17 | 0.24 | 0.00 | 2.0% |
| 31–50 | 38 | 99% | 1.00 | 40 | 115 | 20% | 40% | 0.32 | 0.19 | 0.25 | 0.00 | 1.2% |
| 51–70 | 28 | 99% | 1.00 | 34 | 98 | 0% | 100% | 0.32 | 0.18 | 0.26 | 0.00 | 2.3% |
| 71–100 | 15 | 99% | 1.00 | 41 | 116 | 25% | 50% | 0.32 | 0.18 | 0.27 | 0.00 | 2.2% |

### P14 — Bị ngắt quãng

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 57 | 99% | 1.00 | 12 | 47 | 0% | 0% | 0.00 | 0.33 | 0.00 | 0.00 | 1.1% |
| 11–20 | 51 | 99% | 1.00 | 38 | 118 | 0% | 67% | 0.16 | 0.41 | 0.05 | 0.00 | 1.8% |
| 21–30 | 45 | 99% | 1.00 | 35 | 110 | 0% | 33% | 0.22 | 0.37 | 0.12 | 0.00 | 1.3% |
| 31–50 | 35 | 94% | 1.00 | 40 | 126 | 11% | 29% | 0.20 | 0.44 | 0.08 | 0.01 | 1.6% |
| 51–70 | 24 | 95% | 1.00 | 34 | 110 | 6% | 61% | 0.21 | 0.40 | 0.10 | 0.01 | 2.1% |
| 71–100 | 15 | 96% | 1.00 | 41 | 127 | 15% | 30% | 0.22 | 0.43 | 0.11 | 0.01 | 1.6% |

### P15 — Quay lại sau thời gian nghỉ

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 58 | 100% | 1.00 | 12 | 57 | — | — | 0.00 | 0.29 | 0.00 | 0.00 | 1.0% |
| 11–20 | 45 | 100% | 1.00 | 39 | 170 | 100% | 0% | 0.19 | 0.38 | 0.06 | 0.00 | 3.8% |
| 21–30 | 33 | 99% | 1.00 | 35 | 163 | 0% | 50% | 0.24 | 0.41 | 0.15 | 0.00 | 3.9% |
| 31–50 | 18 | 96% | 1.00 | 39 | 175 | 27% | 20% | 0.24 | 0.43 | 0.12 | 0.00 | 3.1% |
| 51–70 | 10 | 97% | 1.00 | 34 | 156 | 17% | 50% | 0.26 | 0.38 | 0.13 | 0.00 | 2.5% |
| 71–100 | 4 | 95% | 1.04 | 41 | 189 | 0% | 14% | 0.26 | 0.38 | 0.13 | 0.01 | 5.3% |

### P16 — Sưu tầm tranh

| Dải | Người tới | Thắng lần đầu | Lần thử TB (thắng) | Nước/lượt | Giây/màn | Thua: suýt (≥90%) | Thua: xa (<50%) | QC xen giữa/người | QC thưởng/người | A (khó chịu QC) | F (bực) | Rời trong dải |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 59 | 100% | 1.00 | 12 | 85 | — | — | 0.00 | 0.34 | 0.00 | 0.00 | 0.3% |
| 11–20 | 58 | 99% | 1.00 | 38 | 226 | 0% | 0% | 0.17 | 0.49 | 0.05 | 0.00 | 0.3% |
| 21–30 | 54 | 100% | 1.00 | 36 | 213 | 0% | 50% | 0.28 | 0.42 | 0.17 | 0.00 | 1.1% |
| 31–50 | 42 | 96% | 1.00 | 40 | 240 | 16% | 19% | 0.24 | 0.47 | 0.16 | 0.01 | 1.7% |
| 51–70 | 32 | 97% | 1.00 | 34 | 209 | 0% | 63% | 0.24 | 0.49 | 0.15 | 0.01 | 1.1% |
| 71–100 | 23 | 97% | 1.00 | 41 | 242 | 5% | 68% | 0.25 | 0.50 | 0.16 | 0.01 | 1.6% |

## 4. Đọc theo từng câu hỏi thiết kế

**P03 không kiên nhẫn — màn dài/mệt?** Nước đi trung vị/lượt: 13 (L1–10) → 42 (L71–100); giây/màn 19 → 55. Rời vì "chán": 41/60; vì quảng cáo 8; vì bực 3.

**P06 tò mò — đa dạng chiến lược & độ bền luật:** số mở màn khác nhau (6 nước đầu) trung bình/màn ≈ 15.2 trong 60 người; rời vì hết mạng 33/60 (hành vi thử nước lạ thua nhiều hơn và cạn mạng). Không có lỗi/kẹt luật trong 60×100 lượt chơi (mọi lượt kết thúc thắng/thua bình thường).

**P09 cày chay — đường miễn phí & kinh tế:** lần thử TB để thắng 1.01; ví xu cuối dải 9017 (khởi đầu 400, không tiêu); hồi sinh dùng: miễn phí 48, QC 0, xu 0 (kỳ vọng QC/xu = 0). Rời vì bực 5/60.

**P10 xem QC nhiều — độ khó chịu:** QC xen giữa/người (cả hành trình) = 1.3; QC thưởng/lượt-màn = 0.95; A trung bình sau mỗi màn 0.04 (ngưỡng persona 0,7). Rời vì quảng cáo 9/60.

**P11 ghét QC:** QC xen giữa/người 5.9; A trung bình 0.07 (ngưỡng 0,4); rời vì quảng cáo 25/60; mua No Ads trong mô hình khi A > 0,5.

**P12 suýt thắng — near-miss:** trong số lượt thua, 1% là suýt thắng (≥90%), 43% là xa (<50%); tiến độ trung bình lúc thua 55%. Hồi sinh: miễn phí 50, QC 17, xu 3.

**P01 người mới — FTUE:** còn chơi ở L5 97%, L10 90%, L16 85%; thắng lần đầu L1–10 99%; thua 0 lần/60 người ở L1–10. (Chưa mô hình tay chỉ, bài học thua, màn 1–3 tutorial — chỉ đo độ khó thuần.)

**P05 cày dài — hết nội dung/lặp:** rời vì chán 0/60; mô hình chán theo cấu trúc lặp bật bằng tham số bStruct 0,006/màn nên 100 màn chưa đủ chạm ngưỡng (cần chạy màn >100 mới thấy hết nội dung); còn 83% ở L100; QC xen giữa/người 4.5.

**P08 cứng đầu — telegraph:** lặp lại đúng chiến thuật vừa thua (70% số lần thử lại) nên thua liên tiếp dài hơn: lần thử p90 ở dải L31–100 = 6; thua 213 lần; rời vì bực 0/60, hết mạng 10/60.

**P13 người chi tiền:** chi trung bình 2.02 USD/người ảo (Starter Pack $1,99 và Special Revive Offer $1,99), 98% người có chi (tỉ lệ do xác suất mua tôi đặt [GT], **không phải tỉ lệ chuyển đổi thực**); còn 13% ở L100. (Gói coin/bundle lớn chưa mô hình.)

**P14 bị ngắt quãng:** trung bình 6.5 lần ngắt/người; rời do ngắt 12/60. **Không kiểm được lưu/tiếp tục ván dở** (cần test resume.js trong game thật; mô phỏng giả định trạng thái giữ nguyên).

**P15 quay lại sau nghỉ:** nghỉ trung bình ~4 ngày giữa các phiên, kỹ năng "gỉ" 3 màn đầu; còn 3% ở L100, 52% ở L30 — rời chủ yếu vì khoảng nghỉ dài chứ không vì độ khó.

**P16 sưu tầm tranh:** còn 30% ở L100 (Collection mỗi 9 màn hạ chán/bực/khó chịu QC cho persona này); giây/màn 206.

**P07 dễ bực — vòng xoắn:** F trung bình 0.01; rời vì bực 1/60.

**P04 cao thủ — công bằng:** thắng lần đầu 100% (cả 100 màn); thua 10 lần/60 người (rất ít ⇒ P2 "ô chờ là sinh mạng" chưa phát huy; khớp GDD §8.8). Rời vì bất công 0.

### Chi tiêu trong mô hình (USD/người ảo, tỉ lệ có chi)

| Persona | USD/người | Tỉ lệ có chi |
|---|---:|---:|
| P13 Chi tiền (dolphin/whale) | 2.02 | 98% |

## 5. Màn có tỉ lệ rời cao nhất (gộp persona, trừ P00)

| Màn | Nhãn | Rời / Tới | Tỉ lệ |
|---|---|---:|---:|
| 24 | easy | 57/824 | 6.9% |
| 43 | normal | 34/603 | 5.6% |
| 80 | super | 21/380 | 5.5% |
| 48 | normal | 30/560 | 5.4% |
| 40 | easy | 34/651 | 5.2% |
| 90 | hard | 16/334 | 4.8% |
| 36 | easy | 31/686 | 4.5% |
| 30 | hard | 33/753 | 4.4% |
| 70 | normal | 18/434 | 4.1% |
| 72 | normal | 17/416 | 4.1% |
| 56 | easy | 20/502 | 4.0% |
| 16 | easy | 35/906 | 3.9% |

## 6. Đổi lịch quảng cáo xen giữa — còn bao nhiêu người ở L100 và L50

| Persona | Nền L50 / L100 | Không QC xen giữa L50 / L100 | QC xen giữa mỗi 3 màn L50 / L100 | Bỏ luật QC sớm sau chuỗi thua L50 / L100 | Cooldown 300 s (150 s sau L80) L50 / L100 |
|---|---:|---:|---:|---:|---:|
| P02 | 57% / 27% | 92% / 78% | 60% / 38% | 57% / 27% | 60% / 32% |
| P03 | 47% / 10% | 68% / 35% | 45% / 13% | 47% / 10% | 58% / 18% |
| P04 | 55% / 30% | 93% / 78% | 52% / 28% | 55% / 30% | 55% / 30% |
| P06 | 18% / 5% | 15% / 10% | 15% / 7% | 18% / 5% | 15% / 5% |
| P07 | 60% / 40% | 80% / 70% | 58% / 40% | 60% / 40% | 62% / 45% |
| P09 | 83% / 62% | 85% / 60% | 83% / 62% | 83% / 62% | 83% / 62% |
| P10 | 83% / 77% | 85% / 73% | 83% / 77% | 83% / 77% | 83% / 77% |
| P11 | 52% / 38% | 78% / 73% | 52% / 38% | 52% / 38% | 47% / 28% |
| P12 | 73% / 37% | 78% / 70% | 75% / 40% | 73% / 37% | 75% / 38% |
| P01 | 33% / 7% | 55% / 35% | 42% / 18% | 33% / 7% | 32% / 7% |
| P05 | 88% / 83% | 85% / 82% | 85% / 78% | 88% / 83% | 85% / 77% |
| P08 | 45% / 8% | 75% / 38% | 43% / 13% | 45% / 8% | 45% / 12% |
| P13 | 60% / 13% | 92% / 83% | 70% / 38% | 60% / 13% | 70% / 38% |
| P14 | 47% / 18% | 63% / 52% | 50% / 27% | 47% / 18% | 43% / 15% |
| P15 | 22% / 3% | 23% / 12% | 20% / 2% | 22% / 3% | 22% / 2% |
| P16 | 60% / 30% | 95% / 85% | 80% / 60% | 60% / 30% | 62% / 32% |

Cách đọc: khác biệt nhỏ hơn ~±10 điểm % nằm trong nhiễu (60 người/persona). Đây là **độ nhạy của mô hình annoyance [GT]**, không phải kết quả thực nghiệm; dùng để biết lịch QC nào *đáng thử A/B thật*.


### 6b. Kiểm độ nhạy: giảm một nửa thang khó chịu quảng cáo (aScale 0,5)

| Persona | Lịch hiện tại, thang 1 → 0,5 (L100) | Không QC, thang 1 → 0,5 (L100) |
|---|---:|---:|
| P02 | 27% → 63% | 78% → 78% |
| P03 | 10% → 13% | 35% → 37% |
| P04 | 30% → 60% | 78% → 78% |
| P06 | 5% → 12% | 10% → 10% |
| P07 | 40% → 53% | 70% → 70% |
| P09 | 62% → 77% | 60% → 72% |
| P10 | 77% → 82% | 73% → 82% |
| P11 | 38% → 33% | 73% → 73% |
| P12 | 37% → 60% | 70% → 73% |
| P01 | 7% → 28% | 35% → 37% |
| P05 | 83% → 87% | 82% → 87% |
| P08 | 8% → 28% | 38% → 38% |
| P13 | 13% → 63% | 83% → 87% |
| P14 | 18% → 37% | 52% → 53% |
| P15 | 3% → 7% | 12% → 10% |
| P16 | 30% → 78% | 85% → 85% |

Biên độ ảnh hưởng của QC co lại rõ khi giảm thang, nghĩa là **kết luận định lượng về QC phụ thuộc hằng số giả định**. Chỉ nên dùng để chọn kịch bản đáng thử A/B.

## 6c. Nếu chơi với luật 4 ô mở (như lúc đo/bake màn) thay vì 5 ô hiện tại

`--cfg openSlots=4` chỉ đổi trong mô phỏng. Dữ liệu màn được sinh và đo với `slotCount` 4; game hiện cho 5 ô mở sẵn (D558/D560). Bảng so sánh L31–100:

| Persona | Thắng lần đầu 5 ô → 4 ô | Số lượt thua 5 ô → 4 ô | Thua suýt (≥90%) 5 ô → 4 ô | Thua xa (<50%) 5 ô → 4 ô | Còn ở L50: 5 ô → 4 ô | Còn ở L100: 5 ô → 4 ô |
|---|---|---|---|---|---|---|
| P00 | 93% → 74% | 473 → 3363 | 8% → 10% | 37% → 27% | 100% → 100% | 100% → 100% |
| P02 | 95% → 80% | 151 → 705 | 7% → 11% | 39% → 29% | 57% → 55% | 27% → 20% |
| P03 | 92% → 81% | 173 → 425 | 6% → 7% | 31% → 36% | 47% → 33% | 10% → 7% |
| P04 | 99% → 97% | 10 → 74 | 0% → 1% | 20% → 57% | 55% → 63% | 30% → 28% |
| P06 | 83% → 66% | 562 → 457 | 1% → 2% | 43% → 61% | 18% → 2% | 5% → 0% |
| P07 | 96% → 88% | 112 → 324 | 7% → 10% | 43% → 38% | 60% → 47% | 40% → 30% |
| P09 | 96% → 80% | 154 → 1206 | 11% → 11% | 47% → 31% | 83% → 75% | 62% → 42% |
| P10 | 99% → 94% | 46 → 222 | 4% → 10% | 59% → 39% | 83% → 85% | 77% → 73% |
| P11 | 95% → 82% | 169 → 313 | 8% → 7% | 47% → 33% | 52% → 13% | 38% → 5% |
| P12 | 95% → 80% | 185 → 660 | 1% → 1% | 44% → 30% | 73% → 35% | 37% → 3% |
| P01 | 94% → 80% | 107 → 310 | 7% → 8% | 34% → 33% | 33% → 22% | 7% → 2% |
| P05 | 99% → 96% | 34 → 175 | 3% → 11% | 65% → 45% | 88% → 88% | 83% → 82% |
| P08 | 96% → 86% | 200 → 333 | 3% → 9% | 49% → 23% | 45% → 8% | 8% → 0% |
| P13 | 99% → 95% | 13 → 141 | 15% → 11% | 62% → 35% | 60% → 57% | 13% → 30% |
| P14 | 95% → 83% | 98 → 364 | 10% → 9% | 40% → 36% | 47% → 38% | 18% → 13% |
| P15 | 96% → 85% | 28 → 149 | 18% → 15% | 25% → 30% | 22% → 20% | 3% → 3% |
| P16 | 97% → 87% | 89 → 453 | 8% → 11% | 46% → 36% | 60% → 63% | 30% → 35% |

**Đọc:** (1) Người trung bình (P00, ε 0,75) thắng lần đầu **93% với 5 ô** và **74% với 4 ô** ở L31–100, tức thua ~7% và ~26%. Đích GDD §8.5 cho màn Normal ở L31–100 là thua **8–18%**: 5 ô nằm **dưới** đích (quá dễ), 4 ô nằm **trên** đích (quá khó với nhiều người) — đích nằm giữa hai luật, nên độ khó nên chỉnh bằng **slack / cấu trúc màn** chứ không bằng cách đổi số ô cả game. (2) Dù số lượt thua tăng nhiều lần ở 4 ô, tỉ lệ **thua suýt** vẫn chỉ ~10%: lượt thua đến từ **tràn ô chờ giữa màn**, không phải từ "gần xong mà hụt", nên đổi số ô không tự tạo near-miss — cần đo thật (telemetry) và có thể cần thiết kế màn để nút thắt dồn về cuối. (3) Mọi con số là thang bot + giả thuyết cảm xúc; dùng để định hướng, không để chốt.

## 8. Hết nội dung / lặp lại (mô phỏng 200 màn: sau L100 game quay lại L31–100)

Bản phát hành có 100 màn; `CONFIG.levelLoop` {end 100, start 31} đưa người thắng L100 về L31. Mô phỏng này phát lại L31–100 cho L101–200 và cộng **chán vì lặp lại** (B += 0,07 mỗi màn đã gặp). Chạy bằng `--loop`.

| Persona | Còn ở L100 | L150 | L200 | Rời vì chán (trong 200 màn) | Rời vì QC |
|---|---:|---:|---:|---:|---:|
| P02 Casual thư giãn | 27% | 8% | 0% | 4/60 | 52/60 |
| P03 Không kiên nhẫn | 10% | 5% | 0% | 46/60 | 9/60 |
| P04 Cao thủ / Spike | 30% | 7% | 3% | 1/60 | 55/60 |
| P06 Tò mò thử nhiều kiểu | 5% | 2% | 0% | 1/60 | 15/60 |
| P07 Dễ bực / tilt | 40% | 17% | 5% | 6/60 | 34/60 |
| P09 Cày chay, không tiêu tài nguyên | 63% | 48% | 37% | 6/60 | 11/60 |
| P10 Xem quảng cáo nhiều | 77% | 63% | 43% | 19/60 | 9/60 |
| P11 Ghét quảng cáo | 38% | 22% | 10% | 12/60 | 25/60 |
| P12 Suýt thắng mới chi | 37% | 18% | 10% | 3/60 | 41/60 |
| P01 Người mới lạ lẫm (FTUE) | 7% | 0% | 0% | 1/60 | 47/60 |
| P05 Cày dài / hardcore | 83% | 67% | 45% | 13/60 | 14/60 |
| P08 Cứng đầu, không nhìn gợi ý | 8% | 2% | 0% | 0/60 | 42/60 |
| P13 Chi tiền (dolphin/whale) | 20% | 7% | 2% | 1/60 | 57/60 |
| P14 Bị ngắt quãng | 18% | 7% | 2% | 4/60 | 36/60 |
| P15 Quay lại sau thời gian nghỉ | 3% | 0% | 0% | 1/60 | 38/60 |
| P16 Sưu tầm tranh | 30% | 13% | 7% | 2/60 | 50/60 |

**P05 cày dài:** ở 100 màn đầu rời vì chán 0/60; khi nội dung lặp (L101–200) con số này thành **13/60** và còn 45% ở L200. Xác nhận giả thuyết GDD §8.8: người chơi nhiều chạm giới hạn nội dung ngay sau L100, nên cần cơ chế/màn mới thay vì chỉ lặp lại.

## 9. Lưu / tiếp tục ván dở (P14) — kiểm trên mã `js/resume.js` thật

Chạy `node lab/persona/resume-test.cjs --levels 1-100 --snaps 18`: **1800/1800 ca khớp**.

| Thành phần | Kết quả |
|---|---|
| Trạng thái ván đã thử khi lưu | đang chơi 679 · **ở bảng thua 176** · **sau hồi sinh 119** · đã thắng 826 |
| pack(khôi phục) so với pack(gốc), qua JSON như lúc ghi Save | giống từng byte ở mọi ca |
| Chơi tiếp cả hai bằng cùng hạt giống (thắng/thua, số nước, ô đã tô, ô chờ) | y hệt ở mọi ca |
| Bản lưu bị phá (sai cỡ bảng, thiếu xe, mất trường, null) | 1000/1000 trả null (game bỏ bản lưu, vào màn từ đầu), 0 ném lỗi |
| Chữ ký màn (`Resume.sig`) giữa hai lần sinh cùng màn | ổn định ở mọi màn |

**Chưa kiểm được** (cần DOM/trình duyệt, nằm ở `js/game.js`, `fixView`): khi nào ghi / bỏ bản lưu, **có mất tim khi thoát giữa màn không** (chú thích trong `js/horus.js` ghi: thoát màn KHÔNG tính là thua và không xoá chuỗi thua; mất tim chỉ khi bảng Level Failed), và việc vẽ lại hình sau khi khôi phục. Mô phỏng persona P14 giả định thoát giữa màn không mất tim — khớp chú thích đó, nhưng nên có một ca e2e trình duyệt.

## 10. Giới hạn

- Không có người thật: hằng số cảm xúc, ngưỡng, xác suất xem QC đều là giả thuyết khởi điểm.
- Chưa mô hình booster, hướng dẫn, Daily Reward, Collection, offer; QC xen giữa dựng lại từ `CONFIG.ads` + `failNote` (SDK thật không nạp được trong vm).
- ε hiệu chỉnh theo DIFFICULTY_FORMULA (người thật thua ≈ 0,75 × bot ẩu, đo ở L15): người trung bình ε≈0,75, cao thủ ε≈0,05. Hệ số 0,75 chỉ đo ở L15.
- P06 "tò mò" dùng nước đi ngẫu nhiên hợp lệ (35%) — mạnh tay hơn người tò mò thật; con số "hết mạng" của P06 là cận trên.
- Hệ số thời gian (2,4 s/nước × `t` + 6 s/màn) là giả định chung của workbook.
- 60 người/persona: sai số ±6 điểm % cho tỉ lệ; so sánh nhỏ hơn ~10 điểm % không có ý nghĩa.
